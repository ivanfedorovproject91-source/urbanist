import { describe, expect, it } from 'vitest';
import { createDistrict } from '@/modules/areas/areas';
import { createBuilding } from '@/modules/buildings/building';
import { createProject } from '@/modules/city/createProject';
import { getRailPreset, getRoadPreset } from '@/modules/library/linearPresets';
import { getTemplate } from '@/modules/library/templates';
import { templateFromBuilding } from '@/modules/library/userTemplates';
import { createRailway, createRoad } from '@/modules/linear/linear';
import { buildExport, EXPORT_VERSION, exportFileName, ImportError, MAX_IMPORT_CHARS, parseImport, prepareImport, serializeExport } from '@/modules/save/exchange';
import type { CityObject } from '@/types/objects';

const NOW = '2026-02-01T00:00:00.000Z';
const passport = { name: 'Северореченск', region: 'Область', country: 'Россия', foundedYear: 1954, kind: 'city' as const, history: 'История', initialPopulation: 12000, description: '' };

function sample() {
  const project = createProject(passport, new Date(NOW));
  const objs: CityObject[] = [
    createBuilding({ projectId: project.id, template: getTemplate('khrushchevka-5')!, center: { x: 12.5, y: -40 }, rotation: 33, id: 'b1', now: NOW }),
    createRoad({ projectId: project.id, preset: getRoadPreset('road:arterial4')!, points: [{ x: 0, y: 0 }, { x: 200, y: 30 }], curved: true, id: 'r1', now: NOW }),
    createRailway({ projectId: project.id, preset: getRailPreset('rail:double')!, points: [{ x: -50, y: 10 }, { x: 300, y: 10 }], id: 'w1', now: NOW }),
    createDistrict({ projectId: project.id, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 80 }], districtType: 'khrushchev', name: 'Район', id: 'd1', now: NOW }),
  ];
  const tpl = templateFromBuilding(objs[0] as never, 'Мой дом', 'user:t1', NOW);
  return { project, objs, tpl };
}

describe('экспорт и импорт проекта', () => {
  it('круговой обмен без потерь: проект, все виды объектов и шаблоны', () => {
    const { project, objs, tpl } = sample();
    const text = serializeExport(buildExport(project, objs, [tpl], new Date(NOW)));
    const res = parseImport(text);
    expect(res.warnings).toEqual([]);
    expect(res.project).toEqual(project);
    expect(res.objects).toEqual(objs);
    expect(res.templates).toEqual([tpl]);
  });

  it('удалённые объекты и шаблоны не экспортируются', () => {
    const { project, objs, tpl } = sample();
    const dead = { ...objs[3], deletedAt: NOW } as CityObject;
    const file = buildExport(project, [objs[0], dead], [tpl, { ...tpl, id: 'user:t2', deletedAt: NOW }]);
    expect(file.objects).toHaveLength(1);
    expect(file.templates).toHaveLength(1);
    expect(file.formatVersion).toBe(EXPORT_VERSION);
  });

  it('импорт создаёт новый проект с новыми идентификаторами и не затрагивает исходные', () => {
    const { project, objs, tpl } = sample();
    const res = parseImport(serializeExport(buildExport(project, objs, [tpl])));
    let n = 0;
    const prepared = prepareImport(res, { newId: () => `id-${++n}`, now: new Date('2026-03-01T00:00:00.000Z') });
    expect(prepared.project.id).toBe('id-1');
    expect(prepared.project.id).not.toBe(project.id);
    expect(prepared.project.ownerId).toBeNull();
    expect(prepared.objects.map((o) => o.id)).toEqual(['id-2', 'id-3', 'id-4', 'id-5']);
    expect(prepared.objects.every((o) => o.projectId === 'id-1')).toBe(true);
    expect(prepared.objects.map((o) => o.kind)).toEqual(['building', 'road', 'railway', 'district']);
    // геометрия и параметры сохранены
    expect((prepared.objects[0] as { center: unknown }).center).toEqual({ x: 12.5, y: -40 });
    expect(prepared.templates).toHaveLength(1);
    expect(prepareImport(res, { existingTemplateIds: ['user:t1'] }).templates).toHaveLength(0);
  });

  it('отклоняет файлы не того формата, повреждённые и из будущей версии', () => {
    const { project, objs } = sample();
    const ok = buildExport(project, objs, []);
    const msg = (text: string): string => { try { parseImport(text); return 'ok'; } catch (e) { return e instanceof ImportError ? e.message : 'other'; } };
    expect(msg('')).toContain('пуст');
    expect(msg('не json')).toContain('JSON');
    expect(msg('[]')).toContain('Это не файл');
    expect(msg(JSON.stringify({ format: 'other' }))).toContain('Это не файл');
    expect(msg(JSON.stringify({ ...ok, formatVersion: 99 }))).toContain('новой версии');
    expect(msg(JSON.stringify({ ...ok, formatVersion: 'x' }))).toContain('версия формата');
    expect(msg(JSON.stringify({ ...ok, project: { id: 5 } }))).toContain('Повреждён проект');
    expect(msg(JSON.stringify({ ...ok, objects: 'нет' }))).toContain('списка объектов');
    expect(msg('x'.repeat(MAX_IMPORT_CHARS + 1))).toContain('слишком большой');
  });

  it('повреждённые объекты и шаблоны пропускаются с предупреждением, остальное импортируется', () => {
    const { project, objs, tpl } = sample();
    const file = JSON.parse(serializeExport(buildExport(project, objs, [tpl])));
    file.objects.push({ kind: 'building', id: 'bad', projectId: project.id, center: { x: 1, y: 1 }, length: -5, width: 3 });
    file.objects.push({ kind: 'spaceship' }, null, 42);
    file.objects.push({ ...file.objects[0], id: 'foreign', projectId: 'другой-проект' });
    file.templates.push({ id: 'user:bad', name: 'x', length: -1, width: 1 });
    const res = parseImport(JSON.stringify(file));
    expect(res.objects).toHaveLength(4);
    expect(res.skippedObjects).toBe(5);
    expect(res.skippedTemplates).toBe(1);
    expect(res.warnings).toHaveLength(2);
  });

  it('старый проект мигрирует при импорте', () => {
    const { project, objs } = sample();
    const file = JSON.parse(serializeExport(buildExport(project, objs, [])));
    file.project.schemaVersion = 1;
    delete file.project.rev;
    delete file.project.ownerId;
    delete file.project.view.mode;
    delete file.project.view.azimuth;
    delete file.project.view.tilt;
    delete file.project.passport.livingShare;
    delete file.project.passport.areaPerPerson;
    const res = parseImport(JSON.stringify(file));
    expect(res.project.schemaVersion).toBeGreaterThan(1);
    expect(res.project.view.mode).toBe('2d');
    expect(res.project.passport.livingShare).toBe(0.7);
  });

  it('имя файла безопасно и содержит дату', () => {
    const { project } = sample();
    expect(exportFileName(project, new Date(2026, 2, 5))).toBe('северореченск-20260305.urbanist.json');
    expect(exportFileName({ ...project, name: '  ///  ' }, new Date(2026, 0, 1))).toBe('gorod-20260101.urbanist.json');
    expect(exportFileName({ ...project, name: 'Город №1: «Новый»' }, new Date(2026, 0, 1))).toBe('город-1-новый-20260101.urbanist.json');
  });
});
