/**
 * Мир кубиков одного города. Хранит только отличия от естественного состояния: выше земли — поставленные
 * блоки, ниже земли — поставленные блоки и вырытые пустоты (значение 0).
 * Координаты ячеек — целые метры в той же системе, что и город: X — восток, Y — север, Z — вверх.
 */
import { AIR, blockById, blockIndex, defOfValue, isOpaqueValue, lightOfValue, makeValue, stateOfValue } from './blocks';
import { BEDROCK_Z, MAX_Z, naturalValue } from './terrain';

export const CHUNK = 16;
export const COORD_LIMIT = 500_000;
export const MAX_EDITS = 250_000;

const H = 524_288;
const SPAN = 1_048_576;

export const cellKey = (i: number, j: number, k: number): number => ((i + H) * SPAN + (j + H)) * 1024 + (k + 512);
export const columnKey = (i: number, j: number): number => (i + H) * SPAN + (j + H);

export interface Cell { i: number; j: number; k: number; value: number }

export interface ChunkData { ci: number; cj: number; ck: number; cells: Map<number, Cell> }

export const chunkId = (ci: number, cj: number, ck: number): string => `${ci},${cj},${ck}`;
export const chunkOf = (v: number): number => Math.floor(v / CHUNK);

/** Формат сохранения: список идентификаторов и пятёрки чисел [i, j, k, номер в списке (−1 — пустота), состояние]. */
export interface VoxelData { v: 1; palette: string[]; cells: number[] }

export interface WorldChange { cells: Array<{ i: number; j: number; k: number }>; reset: boolean }

export const inBounds = (i: number, j: number, k: number): boolean =>
  Number.isInteger(i) && Number.isInteger(j) && Number.isInteger(k)
  && Math.abs(i) < COORD_LIMIT && Math.abs(j) < COORD_LIMIT && k >= BEDROCK_Z && k <= MAX_Z;

export class VoxelWorld {
  private cells = new Map<number, Cell>();
  readonly chunks = new Map<string, ChunkData>();
  /** Источники света: ключ ячейки → ячейка. */
  readonly lights = new Map<number, Cell>();
  /** Вырытые или заменённые ячейки верхнего слоя грунта: там в плоскости земли нужно отверстие. */
  readonly surface = new Map<number, Cell>();
  /** Непрозрачные поставленные блоки по столбцам — для расчёта неба над ячейкой. */
  private columns = new Map<number, Set<number>>();
  private listeners = new Set<(c: WorldChange) => void>();

  get size(): number { return this.cells.size; }

  subscribe(l: (c: WorldChange) => void): () => void {
    this.listeners.add(l);
    return () => { this.listeners.delete(l); };
  }

  private emit(c: WorldChange): void { for (const l of this.listeners) l(c); }

  /** Значение ячейки с учётом изменений игрока. */
  get(i: number, j: number, k: number): number {
    const c = this.cells.get(cellKey(i, j, k));
    return c ? c.value : naturalValue(i, j, k);
  }

  /** Изменена ли ячейка игроком (у вырытой или поставленной ячейки есть запись). */
  edited(i: number, j: number, k: number): Cell | undefined { return this.cells.get(cellKey(i, j, k)); }

  /** Высота самого верхнего непрозрачного поставленного блока в столбце или −∞. */
  roofAt(i: number, j: number): number {
    const s = this.columns.get(columnKey(i, j));
    if (!s) return -Infinity;
    let top = -Infinity;
    for (const k of s) if (k > top) top = k;
    return top;
  }

  /** Видит ли ячейка небо по вертикали. */
  seesSky(i: number, j: number, k: number): boolean {
    if (this.roofAt(i, j) > k) return false;
    for (let z = k + 1; z < 0; z++) if (isOpaqueValue(this.get(i, j, z))) return false;
    return true;
  }

  private put(i: number, j: number, k: number, value: number): void {
    const key = cellKey(i, j, k);
    const natural = naturalValue(i, j, k);
    const ci = chunkOf(i); const cj = chunkOf(j); const ck = chunkOf(k);
    const id = chunkId(ci, cj, ck);
    let chunk = this.chunks.get(id);
    if (value === natural) {
      // ячейка вернулась в естественное состояние — запись не нужна
      this.cells.delete(key);
      chunk?.cells.delete(key);
      if (chunk && chunk.cells.size === 0) this.chunks.delete(id);
      this.lights.delete(key);
      if (k === -1) this.surface.delete(key);
    } else {
      let cell = this.cells.get(key);
      if (cell) cell.value = value;
      else {
        cell = { i, j, k, value };
        this.cells.set(key, cell);
        if (!chunk) { chunk = { ci, cj, ck, cells: new Map() }; this.chunks.set(id, chunk); }
        chunk.cells.set(key, cell);
      }
      if (lightOfValue(value) > 0) this.lights.set(key, cell); else this.lights.delete(key);
      if (k === -1) this.surface.set(key, cell);
    }
    const col = columnKey(i, j);
    let s = this.columns.get(col);
    if (value !== natural && isOpaqueValue(value)) {
      if (!s) { s = new Set(); this.columns.set(col, s); }
      s.add(k);
    } else if (s) {
      s.delete(k);
      if (s.size === 0) this.columns.delete(col);
    }
  }

  /** Меняет несколько ячеек одним действием. false — вне мира или превышен предел изменений. */
  setMany(list: Array<{ i: number; j: number; k: number; value: number }>): boolean {
    let added = 0;
    for (const c of list) {
      if (!inBounds(c.i, c.j, c.k)) return false;
      if (!this.cells.has(cellKey(c.i, c.j, c.k)) && c.value !== naturalValue(c.i, c.j, c.k)) added++;
    }
    if (this.cells.size + added > MAX_EDITS) return false;
    for (const c of list) this.put(c.i, c.j, c.k, c.value);
    this.emit({ cells: list.map(({ i, j, k }) => ({ i, j, k })), reset: false });
    return true;
  }

  set(i: number, j: number, k: number, value: number): boolean { return this.setMany([{ i, j, k, value }]); }

  forEach(fn: (c: Cell) => void): void { for (const c of this.cells.values()) fn(c); }

  private wipe(): void {
    this.cells.clear();
    this.chunks.clear();
    this.lights.clear();
    this.surface.clear();
    this.columns.clear();
  }

  clear(): void {
    this.wipe();
    this.emit({ cells: [], reset: true });
  }

  serialize(): VoxelData {
    const palette: string[] = [];
    const slot = new Map<string, number>();
    const out: number[] = [];
    for (const c of this.cells.values()) {
      const def = defOfValue(c.value);
      let p = -1;
      if (def) {
        const known = slot.get(def.id);
        if (known === undefined) { p = palette.length; palette.push(def.id); slot.set(def.id, p); } else p = known;
      }
      out.push(c.i, c.j, c.k, p, def ? stateOfValue(c.value) : 0);
    }
    return { v: 1, palette, cells: out };
  }

  /** Загрузка. Данные считаются недоверенными; возвращает число пропущенных записей. */
  load(data: VoxelData | null): number {
    this.wipe();
    let skipped = 0;
    if (data) {
      const n = Math.min(Math.floor(data.cells.length / 5), MAX_EDITS);
      for (let r = 0; r < n; r++) {
        const [i, j, k, p, state] = data.cells.slice(r * 5, r * 5 + 5);
        if (!inBounds(i, j, k)) { skipped++; continue; }
        let value = AIR;
        if (p !== -1) {
          const id = data.palette[p];
          const index = typeof id === 'string' && blockById(id) ? blockIndex(id) : 0;
          if (index === 0 || !Number.isInteger(state)) { skipped++; continue; }
          value = makeValue(index, state);
        }
        this.put(i, j, k, value);
      }
    }
    this.emit({ cells: [], reset: true });
    return skipped;
  }
}

/** Проверка формы сохранённых данных (из базы или файла). */
export function parseVoxelData(raw: unknown): VoxelData | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const d = raw as Partial<VoxelData>;
  if (d.v !== 1 || !Array.isArray(d.palette) || !Array.isArray(d.cells)) return null;
  if (d.palette.length > 4096 || d.cells.length > MAX_EDITS * 5 || d.cells.length % 5 !== 0) return null;
  if (!d.palette.every((p) => typeof p === 'string' && p.length <= 64)) return null;
  if (!d.cells.every((n) => Number.isInteger(n))) return null;
  return { v: 1, palette: d.palette, cells: d.cells };
}
