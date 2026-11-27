import type { Bounds } from '@/engine/camera/camera';

/**
 * Равномерная сетка ячеек для быстрого поиска объектов по области (выбор, отрисовка чанков).
 * Объект записывается во все ячейки, которые пересекает его ограничивающий прямоугольник.
 */
export class SpatialGrid {
  readonly cellSize: number;
  private cells = new Map<string, Set<string>>();
  private entries = new Map<string, [number, number, number, number]>();

  constructor(cellSize = 256) {
    this.cellSize = cellSize;
  }

  get size(): number {
    return this.entries.size;
  }

  private range(b: Bounds): [number, number, number, number] {
    const k = this.cellSize;
    return [Math.floor(b.minX / k), Math.floor(b.minY / k), Math.floor(b.maxX / k), Math.floor(b.maxY / k)];
  }

  insert(id: string, b: Bounds): void {
    this.remove(id);
    const r = this.range(b);
    this.entries.set(id, r);
    for (let x = r[0]; x <= r[2]; x++) {
      for (let y = r[1]; y <= r[3]; y++) {
        const key = `${x},${y}`;
        let set = this.cells.get(key);
        if (!set) { set = new Set(); this.cells.set(key, set); }
        set.add(id);
      }
    }
  }

  remove(id: string): void {
    const r = this.entries.get(id);
    if (!r) return;
    for (let x = r[0]; x <= r[2]; x++) {
      for (let y = r[1]; y <= r[3]; y++) {
        const key = `${x},${y}`;
        const set = this.cells.get(key);
        if (set) { set.delete(id); if (set.size === 0) this.cells.delete(key); }
      }
    }
    this.entries.delete(id);
  }

  /** Идентификаторы объектов, чьи ячейки пересекают область (кандидаты; точная проверка — на вызывающем). */
  query(b: Bounds): string[] {
    const r = this.range(b);
    const out = new Set<string>();
    for (let x = r[0]; x <= r[2]; x++) {
      for (let y = r[1]; y <= r[3]; y++) {
        const set = this.cells.get(`${x},${y}`);
        if (set) for (const id of set) out.add(id);
      }
    }
    return [...out];
  }

  clear(): void {
    this.cells.clear();
    this.entries.clear();
  }
}
