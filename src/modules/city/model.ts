import { SpatialGrid } from '@/engine/spatial/SpatialGrid';
import type { Bounds } from '@/engine/camera/camera';
import type { Vec2 } from '@/types/project';
import { boundsOfObject, hitTestObject, kindRank } from '@/modules/city/objects';
import type { BuildingObject, CityObject, ObjectPatch } from '@/types/objects';

export interface ObjectChange { id: string; before: CityObject | null; after: CityObject | null }
interface Command { label: string; changes: ObjectChange[] }

/** filter — изменилась видимость объектов (слои, временная шкала): слои отрисовки перестраиваются целиком. */
export type ModelEvent = { type: 'changed'; ids: string[]; /** предпросмотр перетаскивания или откат: не зафиксированная правка */ preview?: boolean } | { type: 'reset' } | { type: 'filter' };
type Listener = (e: ModelEvent) => void;

const sameState = (a: CityObject | null, b: CityObject | null): boolean => JSON.stringify(a) === JSON.stringify(b);
/** Порядок отрисовки и выбора: дороги, пути, здания; внутри вида — по времени создания. */
const byZ = (a: CityObject, b: CityObject): number => {
  const k = kindRank(a) - kindRank(b);
  if (k !== 0) return k;
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1;
};

/**
 * Единая модель города: объекты в метрах, пространственный индекс, история (Undo/Redo)
 * и поток записей для сохранения. Не зависит от React и Pixi — 2D, 3D и интерфейс только читают её.
 * Каждая зафиксированная правка увеличивает rev объекта; удаление порождает «надгробие».
 */
export class CityModel {
  private objects = new Map<string, CityObject>();
  readonly index = new SpatialGrid(256);
  private undoStack: Command[] = [];
  private redoStack: Command[] = [];
  private listeners = new Set<Listener>();
  private persist: ((records: CityObject[]) => void) | null = null;
  private tx: Map<string, CityObject | null> | null = null;
  private revs = new Map<string, number>();
  private filter: ((o: CityObject) => boolean) | null = null;
  /** Идентификаторы по видам: перебор только нужного вида без обхода всего города. */
  private kinds = new Map<CityObject['kind'], Set<string>>();
  private clock: () => string = () => new Date().toISOString();
  private readonly maxHistory = 200;

  setPersist(fn: ((records: CityObject[]) => void) | null): void { this.persist = fn; }
  setClock(fn: () => string): void { this.clock = fn; }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => { this.listeners.delete(l); };
  }

  private emit(e: ModelEvent): void { for (const l of this.listeners) l(e); }

  // ---- чтение ----
  get(id: string): CityObject | undefined { return this.objects.get(id); }
  /** Здание по идентификатору (undefined, если объект другого вида или отсутствует). */
  getBuilding(id: string): BuildingObject | undefined {
    const o = this.objects.get(id);
    return o && o.kind === 'building' ? o : undefined;
  }
  has(id: string): boolean { return this.objects.has(id); }
  get size(): number { return this.objects.size; }
  list(): CityObject[] { return [...this.objects.values()]; }

  /** Видимость задаётся слоями и временной шкалой; невидимые объекты не рисуются и не выбираются. */
  setFilter(fn: ((o: CityObject) => boolean) | null): void {
    this.filter = fn;
    this.emit({ type: 'filter' });
  }
  isVisible(o: CityObject): boolean { return !this.filter || this.filter(o); }
  /** Объекты одного вида. */
  listKind(kind: CityObject['kind']): CityObject[] {
    const out: CityObject[] = [];
    for (const id of this.kinds.get(kind) ?? []) { const o = this.objects.get(id); if (o) out.push(o); }
    return out;
  }
  visibleKind(kind: CityObject['kind']): CityObject[] { return this.listKind(kind).filter((o) => this.isVisible(o)); }
  visibleList(): CityObject[] { return this.list().filter((o) => this.isVisible(o)); }

  /** Объекты, чьи ячейки индекса пересекают область, в порядке отрисовки (нижние первыми). */
  query(b: Bounds): CityObject[] {
    const out: CityObject[] = [];
    for (const id of this.index.query(b)) {
      const o = this.objects.get(id);
      if (o) out.push(o);
    }
    return out.sort(byZ);
  }

  /** Верхний объект под точкой (tolerance — допуск в метрах). */
  pickAt(p: Vec2, tolerance = 0): CityObject | null {
    const cands = this.query({ minX: p.x - tolerance, maxX: p.x + tolerance, minY: p.y - tolerance, maxY: p.y + tolerance });
    for (let i = cands.length - 1; i >= 0; i--) {
      if (this.isVisible(cands[i]) && hitTestObject(cands[i], p, tolerance)) return cands[i];
    }
    return null;
  }

  // ---- загрузка ----
  load(objs: CityObject[]): void {
    this.objects.clear();
    this.index.clear();
    this.kinds.clear();
    this.revs.clear();
    this.undoStack = [];
    this.redoStack = [];
    this.tx = null;
    for (const o of [...objs].sort(byZ)) {
      if (o.deletedAt !== null) continue;
      this.put(o);
      this.revs.set(o.id, o.rev);
    }
    this.emit({ type: 'reset' });
  }

  clear(): void { this.load([]); }

  private put(o: CityObject): void {
    this.objects.set(o.id, o);
    let ids = this.kinds.get(o.kind);
    if (!ids) { ids = new Set(); this.kinds.set(o.kind, ids); }
    ids.add(o.id);
    this.index.insert(o.id, boundsOfObject(o));
  }

  private drop(id: string): void {
    const o = this.objects.get(id);
    if (o) this.kinds.get(o.kind)?.delete(id);
    this.objects.delete(id);
    this.index.remove(id);
  }

  // ---- история ----
  get canUndo(): boolean { return this.undoStack.length > 0; }
  get canRedo(): boolean { return this.redoStack.length > 0; }
  get undoLabel(): string | null { return this.undoStack[this.undoStack.length - 1]?.label ?? null; }
  get redoLabel(): string | null { return this.redoStack[this.redoStack.length - 1]?.label ?? null; }

  private applyChanges(changes: ObjectChange[], dir: 'forward' | 'back'): void {
    const stamp = this.clock();
    const records: CityObject[] = [];
    const ids: string[] = [];
    for (const ch of changes) {
      const target = dir === 'forward' ? ch.after : ch.before;
      const current = this.objects.get(ch.id) ?? null;
      const rev = Math.max(this.revs.get(ch.id) ?? -1, ch.before?.rev ?? -1, ch.after?.rev ?? -1, current?.rev ?? -1) + 1;
      this.revs.set(ch.id, rev);
      if (target) {
        const stamped: CityObject = { ...target, rev, updatedAt: stamp, deletedAt: null };
        this.put(stamped);
        records.push(stamped);
      } else {
        const base = current ?? ch.before ?? ch.after;
        this.drop(ch.id);
        if (base) records.push({ ...base, rev, updatedAt: stamp, deletedAt: stamp });
      }
      ids.push(ch.id);
    }
    if (ids.length > 0) this.emit({ type: 'changed', ids });
    if (records.length > 0) this.persist?.(records);
  }

  private record(label: string, changes: ObjectChange[]): void {
    this.undoStack.push({ label, changes });
    if (this.undoStack.length > this.maxHistory) this.undoStack.shift();
    this.redoStack = [];
    this.applyChanges(changes, 'forward');
  }

  /** Выполняет набор изменений как одну запись истории. Без реальных изменений ничего не делает. */
  exec(label: string, changes: ObjectChange[]): void {
    const real = changes.filter((c) => !sameState(c.before, c.after));
    if (real.length > 0) this.record(label, real);
  }

  undo(): boolean {
    const cmd = this.undoStack.pop();
    if (!cmd) return false;
    this.redoStack.push(cmd);
    this.applyChanges(cmd.changes, 'back');
    return true;
  }

  redo(): boolean {
    const cmd = this.redoStack.pop();
    if (!cmd) return false;
    this.undoStack.push(cmd);
    this.applyChanges(cmd.changes, 'forward');
    return true;
  }

  // ---- операции ----
  add(objs: CityObject[], label = 'Создание'): void {
    this.exec(label, objs.map((o) => ({ id: o.id, before: null, after: o })));
  }

  update(patches: Array<[string, ObjectPatch]>, label: string): void {
    const changes: ObjectChange[] = [];
    for (const [id, patch] of patches) {
      const before = this.objects.get(id);
      if (before) changes.push({ id, before, after: { ...before, ...patch, id } as CityObject });
    }
    this.exec(label, changes);
  }

  remove(ids: string[], label = 'Удаление'): void {
    const changes: ObjectChange[] = [];
    for (const id of ids) {
      const before = this.objects.get(id);
      if (before) changes.push({ id, before, after: null });
    }
    this.exec(label, changes);
  }

  // ---- транзакция: «живое» редактирование (перетаскивание) одной записью истории ----
  beginTransaction(ids: string[]): void {
    if (this.tx) this.cancelTransaction();
    this.tx = new Map(ids.map((id) => [id, this.objects.get(id) ?? null]));
  }

  get inTransaction(): boolean { return this.tx !== null; }

  /** Предпросмотр: меняет объекты и индекс без истории и без сохранения. */
  preview(patches: Array<[string, ObjectPatch]>): void {
    if (!this.tx) return;
    const ids: string[] = [];
    for (const [id, patch] of patches) {
      const cur = this.objects.get(id);
      if (!cur || !this.tx.has(id)) continue;
      this.put({ ...cur, ...patch, id } as CityObject);
      ids.push(id);
    }
    if (ids.length > 0) this.emit({ type: 'changed', ids, preview: true });
  }

  endTransaction(label: string): void {
    const tx = this.tx;
    this.tx = null;
    if (!tx) return;
    const changes: ObjectChange[] = [];
    for (const [id, before] of tx) {
      const after = this.objects.get(id) ?? null;
      if (!sameState(before, after)) changes.push({ id, before, after });
    }
    if (changes.length > 0) this.record(label, changes);
  }

  cancelTransaction(): void {
    const tx = this.tx;
    this.tx = null;
    if (!tx) return;
    const ids: string[] = [];
    for (const [id, before] of tx) {
      if (before) this.put(before); else this.drop(id);
      ids.push(id);
    }
    if (ids.length > 0) this.emit({ type: 'changed', ids, preview: true });
  }
}

export const cityModel = new CityModel();
