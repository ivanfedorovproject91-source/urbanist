import { DEFAULT_TILT } from '@/engine/camera/orbit';
import { CURRENT_SCHEMA_VERSION } from '@/modules/save/schema';
import { DEFAULT_POPULATION } from '@/modules/city/stats';
import type { CityPassport, CityProject } from '@/types/project';

/** Данные формы «Новый город»: параметры расчёта населения задаются по умолчанию. */
export type PassportInput = Omit<CityPassport, 'livingShare' | 'areaPerPerson'> & Partial<Pick<CityPassport, 'livingShare' | 'areaPerPerson'>>;

/** Начальный вид: центр в начале координат, 1 пксл = 1 м. */
export function createProject(input: PassportInput, now = new Date()): CityProject {
  const passport: CityPassport = { ...DEFAULT_POPULATION, ...input };
  const iso = now.toISOString();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: crypto.randomUUID(),
    name: passport.name.trim(),
    createdAt: iso,
    updatedAt: iso,
    rev: 0,
    ownerId: null,
    passport: { ...passport, name: passport.name.trim() },
    view: { center: { x: 0, y: 0 }, zoom: 1, showGrid: true, greenGround: true, mode: '2d', azimuth: 0, tilt: DEFAULT_TILT },
  };
}
