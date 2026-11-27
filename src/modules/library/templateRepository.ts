import { db, outboxRow } from '@/database/db';
import { parseTemplate } from '@/modules/library/userTemplates';
import type { BuildingTemplate } from '@/modules/library/templates';

export const templateRepository = {
  /** Корректные шаблоны, новые первыми; повреждённые записи пропускаются (их число возвращается). */
  async list(): Promise<{ templates: BuildingTemplate[]; skipped: number }> {
    const raw = await db.templates.toArray();
    const templates: BuildingTemplate[] = [];
    let skipped = 0;
    for (const r of raw) {
      const t = parseTemplate(r);
      if (!t) skipped++;
      else if (!t.deletedAt) templates.push(t); // удалённые шаблоны хранятся для синхронизации, но не показываются
    }
    templates.sort((a, b) => ((a.createdAt ?? '') < (b.createdAt ?? '') ? 1 : -1));
    return { templates, skipped };
  },
  async put(t: BuildingTemplate): Promise<void> {
    await db.transaction('rw', db.templates, db.outbox, async () => {
      await db.templates.put(t);
      await db.outbox.put(outboxRow('templates', t.id, null));
    });
  },
  /** Мягкое удаление: запись остаётся с отметкой deletedAt, чтобы удаление дошло до других устройств. */
  async remove(id: string): Promise<void> {
    await db.transaction('rw', db.templates, db.outbox, async () => {
      const t = await db.templates.get(id);
      if (!t) return;
      const now = new Date().toISOString();
      await db.templates.put({ ...t, deletedAt: now, updatedAt: now });
      await db.outbox.put(outboxRow('templates', id, null));
    });
  },
};
