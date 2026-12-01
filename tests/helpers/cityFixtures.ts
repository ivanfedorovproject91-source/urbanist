import { createBuilding } from '@/modules/buildings/building';
import { createProject } from '@/modules/city/createProject';
import { getTemplate } from '@/modules/library/templates';
import { buildSnapshot } from '@/modules/rating/snapshot';
import type { BuildingObject, CityObject } from '@/types/objects';

export const house = (id: string, x: number, y = 0, projectId = 'p1'): BuildingObject =>
  createBuilding({ projectId, template: getTemplate('panel-9')!, center: { x, y }, id, now: '2026-01-01T00:00:00.000Z' });

export const row = (n: number, projectId = 'p1', y = 0, prefix = 'b'): BuildingObject[] =>
  Array.from({ length: n }, (_, i) => house(`${prefix}${i}`, i * 150, y, projectId));

export const project = (name: string, id = 'p1') => ({
  ...createProject({ name, region: '', country: '', foundedYear: 1960, kind: 'city', history: '', initialPopulation: null, description: '' }),
  id,
});

export const snapshotOf = (name: string, objects: CityObject[]) => buildSnapshot(project(name), objects);
