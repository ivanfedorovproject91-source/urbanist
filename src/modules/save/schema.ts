import { DEFAULT_POPULATION } from '@/modules/city/stats';
import { clampTilt, DEFAULT_TILT, normalizeAzimuth } from '@/engine/camera/orbit';
import type { CityKind, CityPassport, CityProject } from '@/types/project';

export const CURRENT_SCHEMA_VERSION = 4;

export class ProjectFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProjectFormatError';
  }
}

type Doc = Record<string, unknown>;

const isRecord = (v: unknown): v is Doc => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Миграции: ключ N — функция преобразования документа версии N в версию N+1.
 * При изменении формата: увеличить CURRENT_SCHEMA_VERSION и добавить миграцию.
 */
const MIGRATIONS: Record<number, (doc: Doc) => Doc> = {
  // v1 → v2: поля для синхронизации (ревизия и владелец).
  1: (doc) => ({ ...doc, schemaVersion: 2, rev: 0, ownerId: null }),
  // v2 → v3: режим 2D/3D и углы наклонной камеры.
  2: (doc) => ({
    ...doc,
    schemaVersion: 3,
    view: { ...(isRecord(doc.view) ? doc.view : {}), mode: '2d', azimuth: 0, tilt: DEFAULT_TILT },
  }),
  // v3 → v4: параметры расчёта населения в паспорте города.
  3: (doc) => ({
    ...doc,
    schemaVersion: 4,
    passport: { ...(isRecord(doc.passport) ? doc.passport : {}), livingShare: DEFAULT_POPULATION.livingShare, areaPerPerson: DEFAULT_POPULATION.areaPerPerson },
  }),
};

const KINDS: CityKind[] = ['city', 'urbanSettlement', 'town', 'village'];

const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const numOrNull = (v: unknown): number | null => (isFiniteNum(v) ? v : null);

/** Проверяет и приводит произвольные данные (IndexedDB, импорт) к актуальной версии формата. */
export function migrateProject(raw: unknown): CityProject {
  if (!isRecord(raw)) throw new ProjectFormatError('Файл проекта повреждён: ожидался объект');
  const version = raw.schemaVersion;
  if (!Number.isInteger(version) || (version as number) < 1) {
    throw new ProjectFormatError('Не указана версия формата проекта');
  }
  if ((version as number) > CURRENT_SCHEMA_VERSION) {
    throw new ProjectFormatError('Проект создан в более новой версии URBANIST');
  }
  let doc: Doc = raw;
  for (let v = version as number; v < CURRENT_SCHEMA_VERSION; v++) {
    const step = MIGRATIONS[v];
    if (!step) throw new ProjectFormatError(`Нет миграции с версии ${v}`);
    doc = step(doc);
  }
  return validate(doc);
}

function validate(doc: Doc): CityProject {
  if (typeof doc.id !== 'string' || doc.id === '') throw new ProjectFormatError('У проекта нет идентификатора');
  if (!isRecord(doc.passport)) throw new ProjectFormatError('Нет паспорта города');
  if (!isRecord(doc.view)) throw new ProjectFormatError('Нет параметров вида');
  const p = doc.passport;
  const v = doc.view;
  const center = v.center;
  if (!isRecord(center) || !isFiniteNum(center.x) || !isFiniteNum(center.y)) {
    throw new ProjectFormatError('Некорректный центр камеры');
  }
  if (!isFiniteNum(v.zoom) || v.zoom <= 0) throw new ProjectFormatError('Некорректный масштаб камеры');

  const passport: CityPassport = {
    name: str(p.name),
    region: str(p.region),
    country: str(p.country),
    foundedYear: numOrNull(p.foundedYear),
    kind: KINDS.includes(p.kind as CityKind) ? (p.kind as CityKind) : 'city',
    history: str(p.history),
    initialPopulation: numOrNull(p.initialPopulation),
    description: str(p.description),
    livingShare: isFiniteNum(p.livingShare) ? Math.min(1, Math.max(0.1, p.livingShare)) : DEFAULT_POPULATION.livingShare,
    areaPerPerson: isFiniteNum(p.areaPerPerson) ? Math.min(200, Math.max(1, p.areaPerPerson)) : DEFAULT_POPULATION.areaPerPerson,
  };
  const now = new Date().toISOString();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: doc.id,
    name: str(doc.name, passport.name),
    createdAt: str(doc.createdAt, now),
    updatedAt: str(doc.updatedAt, now),
    rev: Number.isInteger(doc.rev) && (doc.rev as number) >= 0 ? (doc.rev as number) : 0,
    ownerId: typeof doc.ownerId === 'string' ? doc.ownerId : null,
    passport,
    view: {
      center: { x: center.x, y: center.y },
      zoom: v.zoom,
      showGrid: v.showGrid !== false,
      greenGround: v.greenGround !== false,
      mode: v.mode === '3d' ? '3d' : '2d',
      azimuth: isFiniteNum(v.azimuth) ? normalizeAzimuth(v.azimuth) : 0,
      tilt: isFiniteNum(v.tilt) ? clampTilt(v.tilt) : DEFAULT_TILT,
    },
  };
}
