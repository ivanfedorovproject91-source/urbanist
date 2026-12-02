import { parseObjects } from '@/modules/city/objects';
import { templateRepository } from '@/modules/library/templateRepository';
import { buildExport, exportFileName, ImportError, parseImport, prepareImport, serializeExport, type ExportFile } from '@/modules/save/exchange';
import { projectRepository } from '@/modules/save/projectRepository';
import { migrateProject } from '@/modules/save/schema';
import { db } from '@/database/db';
import { saveTextFile, type SaveMode } from '@/utils/download';
import { voxelSession } from '@/modules/voxel/session';
import { parseVoxelData } from '@/modules/voxel/world';

/** Чтение проекта из локальной базы в файл экспорта (включая пользовательские шаблоны). */
export async function loadProjectExport(projectId: string): Promise<{ file: ExportFile; text: string; fileName: string }> {
  const raw = await projectRepository.get(projectId);
  if (raw === undefined) throw new ImportError('Проект не найден в локальном хранилище');
  const project = migrateProject(raw);
  const objects = parseObjects(await projectRepository.listObjects(projectId), projectId).objects;
  const { templates } = await templateRepository.list();
  await voxelSession.flush();
  const row = await db.voxels.get(projectId);
  const file = buildExport(project, objects, templates, new Date(), row ? parseVoxelData(row.data) : null);
  return { file, text: serializeExport(file), fileName: exportFileName(project) };
}

export async function exportProjectToFile(projectId: string): Promise<SaveMode> {
  const { text, fileName } = await loadProjectExport(projectId);
  return saveTextFile(fileName, text);
}

export interface ImportOutcome { projectId: string; name: string; objects: number; templates: number; warnings: string[] }

/** Импорт из текста файла: всегда создаёт новый проект, существующие данные не затрагиваются. */
export async function importProjectText(text: string): Promise<ImportOutcome> {
  const res = parseImport(text);
  const existing = (await db.templates.toCollection().primaryKeys()) as string[];
  const prepared = prepareImport(res, { existingTemplateIds: existing });
  await projectRepository.commit(prepared.project, prepared.objects);
  if (prepared.blocks) await db.voxels.put({ projectId: prepared.project.id, data: prepared.blocks, updatedAt: prepared.project.updatedAt });
  for (const t of prepared.templates) await templateRepository.put(t);
  return { projectId: prepared.project.id, name: prepared.project.name, objects: prepared.objects.length, templates: prepared.templates.length, warnings: res.warnings };
}
