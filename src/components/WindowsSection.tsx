import { useState } from 'react';
import { cellKey, MAX_BLANK_CELLS, resolveStyle, WALL_SIDE_NAMES, WALL_SIDES, wallBays, type WallSide } from '@/modules/buildings/facade';
import type { BuildingObject } from '@/types/objects';

const button = 'rounded border border-ink-600 px-2 py-1 text-[12px] hover:bg-ink-700';
const SHORT: Record<WallSide, string> = { front: 'Фасад', back: 'Задняя', left: 'Левый торец', right: 'Правый торец' };

/**
 * Окна и глухие стены: любую сторону можно сделать сплошной целиком
 * или убрать окна по одному, рядами и столбцами на схеме стены.
 */
export function WindowsSection({ b, onChange }: { b: BuildingObject; onChange: (patch: Partial<BuildingObject>, label: string) => void }) {
  const [side, setSide] = useState<WallSide>('front');
  const [open, setOpen] = useState(false);
  const walls = new Set(b.blankWalls ?? []);
  const cells = new Set(b.blankCells ?? []);
  const bays = wallBays(b, side);
  const floors = Math.max(1, Math.round(b.floors));
  const solid = walls.has(side);
  // стиль нужен для пересчёта сетки: у разных фасадов разный шаг окон
  const style = resolveStyle(b);

  const toggleWall = (s: WallSide, on: boolean): void => {
    onChange({ blankWalls: WALL_SIDES.filter((x) => (x === s ? on : walls.has(x))) }, on ? 'Глухая стена' : 'Окна на стене');
  };
  /** Группа окон: если все уже убраны — вернуть, иначе убрать. */
  const toggle = (keys: string[]): void => {
    const next = new Set(cells);
    const restore = keys.every((k) => next.has(k));
    for (const k of keys) { if (restore) next.delete(k); else next.add(k); }
    onChange({ blankCells: [...next].slice(0, MAX_BLANK_CELLS) }, restore ? 'Вернуть окна' : 'Убрать окна');
  };
  const column = (bay: number): string[] => Array.from({ length: floors }, (_, f) => cellKey(side, bay, f));
  const row = (floor: number): string[] => Array.from({ length: bays }, (_, i) => cellKey(side, i, floor));
  const removed = [...cells].filter((c) => c.startsWith(`${side}:`)).length;

  return (
    <div className="space-y-2 rounded border border-ink-700 p-2" data-testid="windows-section">
      <button className="flex w-full items-center justify-between text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="text-ink-100">Окна и глухие стены</span>
        <span className="text-ink-400">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <>
          <p className="text-[12px] text-ink-400">Отметьте стену, чтобы сделать её сплошной — без окон и балконов.</p>
          <div className="space-y-1">
            {WALL_SIDES.map((s) => (
              <label key={s} className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={walls.has(s)} onChange={(e) => toggleWall(s, e.target.checked)} />
                {WALL_SIDE_NAMES[s]} — сплошная стена
              </label>
            ))}
          </div>
          <div className="border-t border-ink-700 pt-2">
            <p className="mb-1 text-[12px] text-ink-300">Окна по одному. Выберите стену:</p>
            <div className="flex flex-wrap gap-1">
              {WALL_SIDES.map((s) => (
                <button key={s} aria-pressed={side === s} onClick={() => setSide(s)} className={`${button} ${side === s ? 'border-accent-dim bg-ink-700 text-ink-100' : ''}`}>{SHORT[s]}</button>
              ))}
            </div>
          </div>
          {solid ? (
            <p className="text-[12px] text-ink-300">Эта стена сейчас сплошная. Снимите отметку выше, чтобы выбирать окна по одному.</p>
          ) : (
            <>
              <div className="max-h-72 overflow-auto rounded bg-ink-900 p-1" data-style={style}>
                <div className="inline-grid gap-[2px]" style={{ gridTemplateColumns: `28px repeat(${bays}, 22px)` }}>
                  <span />
                  {Array.from({ length: bays }, (_, i) => (
                    <button key={i} className="h-5 text-[10px] text-ink-400 hover:text-ink-100" title={`Столбец ${i + 1}: убрать или вернуть`} aria-label={`Столбец ${i + 1}`} onClick={() => toggle(column(i))}>▼</button>
                  ))}
                  {Array.from({ length: floors }, (_, k) => floors - 1 - k).map((f) => (
                    <div key={f} className="contents">
                      <button className="text-[11px] text-ink-400 hover:text-ink-100" title={`Этаж ${f + 1}: убрать или вернуть`} aria-label={`Этаж ${f + 1}`} onClick={() => toggle(row(f))}>{f + 1} ▶</button>
                      {Array.from({ length: bays }, (_, i) => {
                        const key = cellKey(side, i, f);
                        const off = cells.has(key);
                        return (
                          <button
                            key={key} aria-pressed={off} aria-label={`Окно: этаж ${f + 1}, ось ${i + 1}${off ? ', убрано' : ''}`}
                            onClick={() => toggle([key])}
                            className={`h-[22px] w-[22px] rounded-sm border ${off ? 'border-ink-700 bg-ink-800' : 'border-sky-300/60 bg-sky-500/60 hover:bg-sky-400/80'}`}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
              <p className="text-[12px] text-ink-400">Схема — вид на стену снаружи. Голубая клетка — окно, тёмная — глухой участок. Стрелки убирают целый этаж или столбец.</p>
            </>
          )}
          <div className="flex flex-wrap gap-1">
            <button className={button} disabled={removed === 0} onClick={() => onChange({ blankCells: [...cells].filter((c) => !c.startsWith(`${side}:`)) }, 'Вернуть окна')}>Вернуть окна на этой стене{removed ? ` (${removed})` : ''}</button>
            <button className={button} disabled={walls.size === 0 && cells.size === 0} onClick={() => onChange({ blankWalls: [], blankCells: [] }, 'Вернуть все окна')}>Вернуть все окна</button>
          </div>
        </>
      )}
    </div>
  );
}
