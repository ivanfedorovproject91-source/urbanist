import { db, outboxRow } from '@/database/db';
import type { CityProject } from '@/types/project';
import type { CityObject } from '@/types/objects';

export interface ProjectSummary {
  id: string;
  name: string;
  cityName: string;
  updatedAt: string;
}

export const projectRepository = {
  async list(): Promise<ProjectSummary[]> {
    const docs = await db.projects.orderBy('updatedAt').reverse().toArray();
    return docs.map((d) => ({
      id: d.id,
      name: d.name ?? '',
      cityName: d.passport?.name ?? '',
      updatedAt: d.updatedAt ?? '',
    }));
  },
  /** Возвращает «сырой» документ; проверка и миграция — в migrateProject. */
  async get(id: string): Promise<unknown | undefined> {
    return db.projects.get(id);
  },
  async put(project: CityProject): Promise<void> {
    await db.transaction('rw', db.projects, db.outbox, async () => {
      await db.projects.put(project);
      await db.outbox.put(outboxRow('projects', project.id, null));
    });
  },
  /** Записи объектов проекта, включая «надгробия»; разбор — parseObjects. */
  async listObjects(projectId: string): Promise<unknown[]> {
    return db.objects.where('projectId').equals(projectId).toArray();
  },
  /** Проект и изменённые объекты записываются одной транзакцией: либо всё, либо ничего. */
  async commit(project: CityProject, objects: CityObject[]): Promise<void> {
    await db.transaction('rw', db.projects, db.objects, db.outbox, async () => {
      await db.projects.put(project);
      if (objects.length > 0) await db.objects.bulkPut(objects);
      // всё, что записано локально, ставится в очередь отправки в облако (в той же транзакции)
      await db.outbox.bulkPut([outboxRow('projects', project.id, null), ...objects.map((o) => outboxRow('objects', o.id, project.id))]);
    });
  },
  async remove(id: string): Promise<void> {
    await db.transaction('rw', db.projects, db.objects, db.outbox, db.voxels, async () => {
      await db.voxels.delete(id);
      await db.objects.where('projectId').equals(id).delete();
      await db.projects.delete(id);
      // накопленные отправки этого проекта больше не нужны; вместо них — удаление проекта в облаке
      await db.outbox.where('projectId').equals(id).delete();
      await db.outbox.delete(`projects:${id}`);
      await db.outbox.put(outboxRow('projects', id, null, 'delete'));
    });
  },
};
