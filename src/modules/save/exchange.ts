import { parseObjects } from '@/modules/city/objects';
import type { BuildingTemplate } from '@/modules/library/templates';
import { parseTemplate } from '@/modules/library/userTemplates';
import { migrateProject, ProjectFormatError } from '@/modules/save/schema';
import { parseVoxelData, type VoxelData } from '@/modules/voxel/world';
import type { CityObject } from '@/types/objects';
import type { CityProject } from '@/types/project';

/**
 * Файл проекта для экспорта и импорта (резервная копия, перенос между устройствами).
 * Содержит: паспорт и параметры города, все объекты (здания, дороги, пути, районы, предприятия с геометрией,
 * годами и историей) и пользовательские шаблоны. Версия формата файла — formatVersion; версия схемы проекта —
 * project.schemaVersion (старые проекты мигрируют при импорте).
 */
export const EXPORT_FORMAT = 'urbanist-project';
export const EXPORT_VERSION = 1;
export const MAX_IMPORT_CHARS = 60_000_000;
export const MAX_IMPORT_OBJECTS = 500_000;
export const MAX_IMPORT_TEMPLATES = 1000;

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  formatVersion: number;
  app: 'urbanist';
  exportedAt: string;
  project: CityProject;
  objects: CityObject[];
  templates: BuildingTemplate[];
  /** Кубики кубического режима; в файлах без них поля нет. */
  blocks?: VoxelData;
}

export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportError';
  }
}

/** Экспортируются только живые объекты и неудалённые шаблоны. */
export function buildExport(project: CityProject, objects: CityObject[], templates: BuildingTemplate[], now = new Date(), blocks: VoxelData | null = null): ExportFile {
  return {
    format: EXPORT_FORMAT,
    formatVersion: EXPORT_VERSION,
    app: 'urbanist',
    exportedAt: now.toISOString(),
    project,
    objects: objects.filter((o) => o.deletedAt === null),
    templates: templates.filter((t) => !t.deletedAt),
    ...(blocks && blocks.cells.length > 0 ? { blocks } : {}),
  };
}

export const serializeExport = (file: ExportFile): string => JSON.stringify(file);

/** Имя файла: «название-ГГГГММДД.urbanist.json», без символов, недопустимых в именах файлов. */
export function exportFileName(project: CityProject, now = new Date()): string {
  const slug = project.name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'gorod';
  const d = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  return `${slug}-${d}.urbanist.json`;
}

export interface ImportResult {
  project: CityProject;
  objects: CityObject[];
  templates: BuildingTemplate[];
  skippedObjects: number;
  skippedTemplates: number;
  blocks: VoxelData | null;
  warnings: string[];
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Проверка и разбор файла проекта. Любые данные из файла считаются недоверенными. */
export function parseImport(text: string): ImportResult {
  if (typeof text !== 'string' || text.length === 0) throw new ImportError('Файл пуст');
  if (text.length > MAX_IMPORT_CHARS) throw new ImportError('Файл слишком большой');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ImportError('Файл не является корректным JSON');
  }
  if (!isRec(raw) || raw.format !== EXPORT_FORMAT) throw new ImportError('Это не файл проекта URBANIST');
  if (!Number.isInteger(raw.formatVersion) || (raw.formatVersion as number) < 1) throw new ImportError('Не указана версия формата файла');
  if ((raw.formatVersion as number) > EXPORT_VERSION) throw new ImportError('Файл создан в более новой версии URBANIST');

  let project: CityProject;
  try {
    project = migrateProject(raw.project);
  } catch (e) {
    throw new ImportError(e instanceof ProjectFormatError ? `Повреждён проект: ${e.message}` : 'Повреждён проект');
  }
  if (!Array.isArray(raw.objects)) throw new ImportError('В файле нет списка объектов');
  if (raw.objects.length > MAX_IMPORT_OBJECTS) throw new ImportError('В файле слишком много объектов');
  const parsed = parseObjects(raw.objects, project.id);

  const rawTemplates = Array.isArray(raw.templates) ? raw.templates.slice(0, MAX_IMPORT_TEMPLATES) : [];
  const templates: BuildingTemplate[] = [];
  let skippedTemplates = 0;
  for (const r of rawTemplates) {
    const t = parseTemplate(r);
    if (t && !t.deletedAt) templates.push(t); else skippedTemplates++;
  }

  const warnings: string[] = [];
  if (parsed.skipped > 0) warnings.push(`Пропущено повреждённых объектов: ${parsed.skipped}`);
  if (skippedTemplates > 0) warnings.push(`Пропущено повреждённых шаблонов: ${skippedTemplates}`);
  const blocks = raw.blocks === undefined ? null : parseVoxelData(raw.blocks);
  if (raw.blocks !== undefined && !blocks) warnings.push('Кубики из файла повреждены и пропущены');
  return { project, objects: parsed.objects, templates, skippedObjects: parsed.skipped, skippedTemplates, blocks, warnings };
}

export interface PreparedImport { project: CityProject; objects: CityObject[]; templates: BuildingTemplate[]; blocks: VoxelData | null }

/**
 * Импорт всегда создаёт НОВЫЙ проект: у проекта и объектов новые идентификаторы, поэтому импорт никогда не
 * перезаписывает существующие данные (в том числе повторный импорт того же файла). Шаблоны с уже существующими
 * идентификаторами не заменяются.
 */
export function prepareImport(res: ImportResult, opts: { existingTemplateIds?: Iterable<string>; now?: Date; newId?: () => string } = {}): PreparedImport {
  const newId = opts.newId ?? (() => crypto.randomUUID());
  const now = (opts.now ?? new Date()).toISOString();
  const projectId = newId();
  const project: CityProject = { ...res.project, id: projectId, ownerId: null, rev: 0, updatedAt: now };
  const objects = res.objects.map((o) => ({ ...o, id: newId(), projectId, rev: 0 }) as CityObject);
  const existing = new Set(opts.existingTemplateIds ?? []);
  const templates = res.templates.filter((t) => !existing.has(t.id));
  return { project, objects, templates, blocks: res.blocks };
}
