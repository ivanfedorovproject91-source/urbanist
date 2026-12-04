import { describe, expect, it } from 'vitest';
import { createBuilding, LIMITS, sanitizePatch, totalHeight } from '@/modules/buildings/building';
import { BUILDING_TEMPLATES, getTemplate, getUserTemplates, setUserTemplates } from '@/modules/library/templates';
import { parseTemplate, templateFromBuilding } from '@/modules/library/userTemplates';

const count = (cat: string): number => BUILDING_TEMPLATES.filter((t) => t.category === cat).length;

describe('встроенная библиотека', () => {
  it('состав соответствует техническому заданию', () => {
    expect(count('residential')).toBe(17); // 12 типов, три кирпичных дома и «произвольное»
    expect(count('public')).toBe(11);
    expect(count('industrial')).toBe(12);
    expect(count('transport')).toBe(8); // 5 зданий + 3 платформы
    for (const id of ['khrushchevka-4', 'khrushchevka-5', 'panel-5', 'panel-9', 'panel-12', 'panel-16', 'panel-17', 'brick-residential', 'brezhnevka', 'modern-apartment', 'highrise', 'skyscraper']) {
      expect(getTemplate(id)).not.toBeNull();
    }
  });

  it('идентификаторы уникальны, а размеры и этажность — в допустимых пределах', () => {
    expect(new Set(BUILDING_TEMPLATES.map((t) => t.id)).size).toBe(BUILDING_TEMPLATES.length);
    for (const t of BUILDING_TEMPLATES) {
      expect(t.length).toBeGreaterThanOrEqual(LIMITS.sideMin);
      expect(t.width).toBeGreaterThanOrEqual(LIMITS.sideMin);
      expect(t.length).toBeLessThanOrEqual(LIMITS.sideMax);
      expect(t.floors).toBeGreaterThanOrEqual(LIMITS.floorsMin);
      expect(t.floors).toBeLessThanOrEqual(LIMITS.floorsMax);
      expect(t.floorHeight).toBeGreaterThanOrEqual(LIMITS.floorHeightMin);
      expect(t.floorHeight).toBeLessThanOrEqual(LIMITS.floorHeightMax);
      expect(t.name.length).toBeGreaterThan(0);
      const b = createBuilding({ projectId: 'p', template: t, center: { x: 0, y: 0 } });
      const clean = sanitizePatch(b);
      expect(clean.length).toBe(b.length);
      expect(clean.width).toBe(b.width);
      expect(clean.floors).toBe(b.floors);
      expect(clean.floorHeight).toBe(b.floorHeight);
    }
  });

  it('этажность задаёт реальную высоту', () => {
    const h = (id: string): number => totalHeight(createBuilding({ projectId: 'p', template: getTemplate(id)!, center: { x: 0, y: 0 } }));
    expect(h('khrushchevka-5')).toBe(14);
    expect(h('khrushchevka-4')).toBe(11.2);
    expect(h('panel-9')).toBe(25.2);
    expect(h('panel-17')).toBe(47.6);
    expect(h('chimney')).toBe(60);
    expect(h('skyscraper')).toBe(216);
    expect(h('platform-passenger')).toBe(1.1);
  });

  it('жилые дома и «хрущёвка» отличаются от шаблонов других категорий', () => {
    expect(getTemplate('school')?.category).toBe('public');
    expect(getTemplate('chp')?.category).toBe('industrial');
    expect(getTemplate('depot')?.category).toBe('transport');
  });
});

describe('пользовательские шаблоны', () => {
  const b = createBuilding({ projectId: 'p', template: getTemplate('panel-9')!, center: { x: 123, y: -45 }, rotation: 33, id: 'b1', now: '2026-01-01T00:00:00.000Z' });

  it('шаблон хранит параметры здания, но не положение и поворот', () => {
    const t = templateFromBuilding({ ...b, floors: 11, name: 'Мой дом' }, '  Моя башня  ', 'user:1', '2026-03-01T00:00:00.000Z');
    expect(t.id).toBe('user:1');
    expect(t.name).toBe('Моя башня');
    expect(t.floors).toBe(11);
    expect(t.length).toBe(70);
    expect(t.user).toBe(true);
    expect('center' in t).toBe(false);
    expect('rotation' in t).toBe(false);
  });

  it('пустое название заменяется названием здания', () => {
    expect(templateFromBuilding(b, '   ', 'user:2').name).toBe(b.name);
  });

  it('запись из хранилища проверяется и приводится к допустимым значениям', () => {
    const t = templateFromBuilding(b, 'Шаблон', 'user:3');
    expect(parseTemplate(JSON.parse(JSON.stringify(t)))).toEqual(t);
    const wild = parseTemplate({ ...t, floors: 9999, length: 99999, facadeColor: 'x', material: '???', category: '???' });
    expect(wild?.floors).toBe(LIMITS.floorsMax);
    expect(wild?.length).toBe(LIMITS.sideMax);
    expect(wild?.facadeColor).toBe('#a8a8a8');
    expect(wild?.material).toBe('other');
    expect(wild?.category).toBe('residential');
    expect(parseTemplate(null)).toBeNull();
    expect(parseTemplate({ ...t, length: -1 })).toBeNull();
    expect(parseTemplate({ ...t, id: '' })).toBeNull();
  });

  it('размещение из пользовательского шаблона находится наравне со встроенными', () => {
    const t = templateFromBuilding(b, 'Моя башня', 'user:4');
    setUserTemplates([t]);
    expect(getTemplate('user:4')?.name).toBe('Моя башня');
    expect(getTemplate('panel-9')?.name).toBe('Панельный дом, 9 этажей');
    const placed = createBuilding({ projectId: 'p', template: getTemplate('user:4')!, center: { x: 0, y: 0 } });
    expect(placed.templateId).toBe('user:4');
    expect(placed.floors).toBe(9);
    setUserTemplates([]);
    expect(getTemplate('user:4')).toBeNull();
    expect(getUserTemplates()).toHaveLength(0);
  });
});
