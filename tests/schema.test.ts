import { describe, expect, it } from 'vitest';
import { createProject } from '@/modules/city/createProject';
import { CURRENT_SCHEMA_VERSION, migrateProject, ProjectFormatError } from '@/modules/save/schema';
import type { CityPassport } from '@/types/project';

const passport: CityPassport = {
  name: ' Северореченск ', region: 'Область', country: 'Россия', foundedYear: 1954,
  kind: 'city', history: '', initialPopulation: 12000, description: '', livingShare: 0.7, areaPerPerson: 12,
};

describe('схема проекта', () => {
  it('новый проект имеет текущую версию и метрический вид по умолчанию', () => {
    const p = createProject(passport);
    expect(p.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(p.passport.name).toBe('Северореченск');
    expect(p.view).toEqual({ center: { x: 0, y: 0 }, zoom: 1, showGrid: true, greenGround: true, mode: '2d', azimuth: 0, tilt: 50 });
  });

  it('корректный проект проходит проверку без потерь', () => {
    const p = createProject(passport);
    expect(migrateProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('отклоняет повреждённые данные', () => {
    expect(() => migrateProject(null)).toThrow(ProjectFormatError);
    expect(() => migrateProject({})).toThrow(ProjectFormatError);
    const p = createProject(passport);
    expect(() => migrateProject({ ...p, view: { ...p.view, zoom: 0 } })).toThrow(ProjectFormatError);
    expect(() => migrateProject({ ...p, view: { ...p.view, center: { x: NaN, y: 0 } } })).toThrow(ProjectFormatError);
    expect(() => migrateProject({ ...p, id: '' })).toThrow(ProjectFormatError);
  });

  it('мигрирует проект версии 1 в текущую', () => {
    const v1 = {
      schemaVersion: 1, id: 'abc', name: 'Старый', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z',
      passport: { name: 'Старый', region: '', country: 'Россия', foundedYear: 1960, kind: 'city', history: '', initialPopulation: null, description: '' },
      view: { center: { x: 5, y: 6 }, zoom: 2, showGrid: true },
    };
    const p = migrateProject(v1);
    expect(p.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(p.rev).toBe(0);
    expect(p.ownerId).toBeNull();
    expect(p.view.center).toEqual({ x: 5, y: 6 });
    expect(p.view.mode).toBe('2d');
    expect(p.view.tilt).toBe(50);
    expect(p.passport.foundedYear).toBe(1960);
  });

  it('мигрирует проект версии 2 в версию 3: добавляет режим и углы камеры, не теряя вид', () => {
    const p = createProject(passport);
    const v2 = JSON.parse(JSON.stringify(p));
    v2.schemaVersion = 2;
    v2.view = { center: { x: 7, y: 8 }, zoom: 0.5, showGrid: false };
    const m = migrateProject(v2);
    expect(m.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(m.view).toEqual({ center: { x: 7, y: 8 }, zoom: 0.5, showGrid: false, greenGround: true, mode: '2d', azimuth: 0, tilt: 50 });
  });

  it('мигрирует проект версии 3 в версию 4: добавляет параметры расчёта населения', () => {
    const p = createProject(passport);
    const v3 = JSON.parse(JSON.stringify(p));
    v3.schemaVersion = 3;
    delete v3.passport.livingShare;
    delete v3.passport.areaPerPerson;
    const m = migrateProject(v3);
    expect(m.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(m.passport.livingShare).toBe(0.7);
    expect(m.passport.areaPerPerson).toBe(12);
    expect(migrateProject({ ...p, passport: { ...p.passport, livingShare: 9, areaPerPerson: -4 } }).passport).toMatchObject({ livingShare: 1, areaPerPerson: 1 });
  });

  it('значения 3D-вида нормализуются при чтении', () => {
    const p = createProject(passport);
    const m = migrateProject({ ...p, view: { ...p.view, mode: '3d', azimuth: -90, tilt: 500 } });
    expect(m.view.mode).toBe('3d');
    expect(m.view.azimuth).toBe(270);
    expect(m.view.tilt).toBe(80);
  });

  it('отклоняет проект из более новой версии', () => {
    const p = createProject(passport);
    expect(() => migrateProject({ ...p, schemaVersion: CURRENT_SCHEMA_VERSION + 1 })).toThrow(ProjectFormatError);
  });
});
