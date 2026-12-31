/** Интерфейс кубического режима: прицел, панель быстрого доступа, инвентарь блоков, кнопки для касаний. */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Renderer3D } from '@/engine/rendering3d/Renderer3D';
import { PlayController } from '@/engine/voxel/PlayController';
import { blockIcon } from '@/components/play/blockIcons';
import { BLOCKS, blockById, CATEGORY_NAMES, CATEGORY_ORDER, type BlockCategory } from '@/modules/voxel/blocks';
import { CityColliders } from '@/modules/voxel/city';
import { voxelSession, voxelWorld } from '@/modules/voxel/session';
import { cityModel } from '@/modules/city/model';
import { usesSystemBack } from '@/modules/telegram';
import { useBackButton } from '@/modules/telegram/useBackButton';
import { HOTBAR_SIZE, usePlayStore } from '@/stores/playStore';
import { useEditorStore } from '@/stores/editorStore';
import { useSyncExternalStore } from 'react';

import { DriveHud } from '@/components/play/DriveHud';

const glass = 'border border-white/20 bg-black/45 backdrop-blur-sm';
const isTouch = (): boolean => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

function Icon({ id, size }: { id: string; size: number }) {
  const def = blockById(id);
  if (!def) return null;
  return <img src={blockIcon(def)} width={size} height={size} alt={def.name} draggable={false} style={{ imageRendering: 'pixelated' }} />;
}

function Joystick({ onChange }: { onChange: (x: number, y: number) => void }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const ref = useRef<HTMLDivElement>(null);
  const R = 46;
  const move = (e: React.PointerEvent): void => {
    const r = ref.current!.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2); let dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
    setKnob({ x: dx, y: dy });
    const dead = Math.hypot(dx, dy) < 8;
    onChange(dead ? 0 : dx / R, dead ? 0 : dy / R);
  };
  const end = (): void => { setKnob({ x: 0, y: 0 }); onChange(0, 0); };
  return (
    <div
      ref={ref} className={`pointer-events-auto relative h-[120px] w-[120px] touch-none rounded-full ${glass} opacity-70`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e); }}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
    >
      <div className="absolute h-12 w-12 rounded-full bg-white/50" style={{ left: 60 - 24 + knob.x, top: 60 - 24 + knob.y }} />
    </div>
  );
}

function HoldButton({ label, onDown, onUp, children }: { label: string; onDown: () => void; onUp: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-label={label} title={label}
      className={`pointer-events-auto flex h-14 w-14 touch-none items-center justify-center rounded-full text-xl text-white ${glass} active:bg-white/30`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onDown(); }}
      onPointerUp={onUp} onPointerCancel={onUp} onLostPointerCapture={onUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

function Inventory({ onClose }: { onClose: () => void }) {
  const [cat, setCat] = useState<BlockCategory>('build');
  const hotbar = usePlayStore((s) => s.hotbar);
  const slot = usePlayStore((s) => s.slot);
  const pick = usePlayStore((s) => s.pick);
  const setSlot = usePlayStore((s) => s.setSlot);
  const [hint, setHint] = useState('');
  const list = useMemo(() => BLOCKS.filter((b) => b.category === cat), [cat]);
  return (
    <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-2" onPointerDown={onClose}>
      <div className="flex max-h-full w-full max-w-[640px] flex-col gap-2 rounded-lg border border-white/20 bg-ink-900/95 p-3 text-ink-100" onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <h2 className="flex-1 font-medium">Инвентарь</h2>
          <span className="hidden truncate text-[12px] text-ink-300 sm:block">{hint || 'Нажмите на блок — он станет в выбранную ячейку'}</span>
          <button className="rounded border border-ink-600 px-3 py-1" onClick={onClose}>Закрыть</button>
        </div>
        <div className="flex flex-wrap gap-1">
          {CATEGORY_ORDER.map((c) => (
            <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)} className={`rounded border px-2.5 py-1 ${cat === c ? 'border-accent bg-ink-700' : 'border-ink-600'}`}>{CATEGORY_NAMES[c]}</button>
          ))}
        </div>
        <div className="grid min-h-0 grid-cols-[repeat(auto-fill,minmax(52px,1fr))] gap-1 overflow-y-auto rounded border border-ink-700 bg-black/30 p-1.5" style={{ maxHeight: '45vh' }}>
          {list.map((b) => (
            <button
              key={b.id} title={b.name} onClick={() => pick(b.id)}
              onPointerEnter={() => setHint(b.name)}
              className={`flex aspect-square items-center justify-center rounded border ${hotbar.includes(b.id) ? 'border-accent' : 'border-ink-700'} bg-ink-800 hover:bg-ink-700`}
            >
              <Icon id={b.id} size={40} />
            </button>
          ))}
        </div>
        <div className="flex justify-center gap-1">
          {hotbar.map((id, i) => (
            <button key={i} onClick={() => setSlot(i)} className={`flex h-11 w-11 items-center justify-center rounded border-2 ${i === slot ? 'border-white' : 'border-ink-600'} bg-ink-800`}><Icon id={id} size={34} /></button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PlayOverlay({ renderer }: { renderer: Renderer3D }) {
  const surface = useRef<HTMLDivElement>(null);
  const ctl = useRef<PlayController | null>(null);
  const hotbar = usePlayStore((s) => s.hotbar);
  const slot = usePlayStore((s) => s.slot);
  const inventory = usePlayStore((s) => s.inventoryOpen);
  const [toast, setToast] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [info, setInfo] = useState('');
  const [driving, setDriving] = useState(false);
  const [, setNearCar] = useState<{ x: number; y: number } | null>(null);
  const touch = useMemo(isTouch, []);
  const store = usePlayStore;
  const saveFailed = useSyncExternalStore(voxelSession.subscribe, () => voxelSession.saveFailed);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useBackButton(usesSystemBack() ? () => store.getState().exit() : null);

  useEffect(() => {
    const colliders = new CityColliders(cityModel);
    const editor = useEditorStore.getState();
    const c = new PlayController(renderer, voxelWorld, colliders, surface.current!, { x: editor.camera.center.x, y: editor.camera.center.y, yawDeg: editor.azimuth }, {
      heldBlock: () => { const s = store.getState(); return s.hotbar[s.slot] ?? null; },
      message: (t) => { setToast(t); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(null), 2600); },
      selectSlot: (n) => store.getState().setSlot(n),
      scrollSlot: (d) => store.getState().setSlot(store.getState().slot + d),
      toggleInventory: () => store.getState().setInventory(!store.getState().inventoryOpen),
      lockChanged: setLocked,
    });
    ctl.current = c;
    c.attach();
    const poll = setInterval(() => {
      setDriving(!!c.drive);
      setNearCar(c.carButton);
      const p = c.player;
      setInfo(`X ${p.x.toFixed(1)}  Y ${p.y.toFixed(1)}  Высота ${p.z.toFixed(1)} м${p.flying ? ' · полёт' : ''}`);
    }, 250);
    return () => {
      clearInterval(poll);
      clearTimeout(timer.current);
      // возвращаемся в конструктор там, где остановились
      const p = c.player;
      const e = useEditorStore.getState();
      e.setCamera({ center: { x: p.x, y: p.y }, zoom: e.camera.zoom });
      c.detach();
      colliders.destroy();
      ctl.current = null;
      void voxelSession.flush();
    };
  }, [renderer, store]);

  useEffect(() => { ctl.current?.setPaused(inventory); }, [inventory]);

  const held = hotbar[slot];
  const heldName = held ? blockById(held)?.name : '';

  return (
    <div className="absolute inset-0 z-20 select-none">
      <div ref={surface} className="absolute inset-0 touch-none" style={{ cursor: locked ? 'none' : 'crosshair' }} />
      <div style={{ display: driving ? 'none' : undefined }} className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="h-[2px] w-5 bg-white/80 mix-blend-difference" />
        <div className="absolute left-1/2 top-1/2 h-5 w-[2px] -translate-x-1/2 -translate-y-1/2 bg-white/80 mix-blend-difference" />
      </div>

      <div className="pointer-events-none absolute left-2 top-2 text-[11px] text-white/80 [text-shadow:0_1px_2px_#000]">{info}</div>
      {saveFailed && <div className="pointer-events-none absolute left-2 top-7 rounded bg-red-900/80 px-2 py-0.5 text-[11px] text-red-100">Не удаётся сохранить постройки</div>}
      <div className="absolute right-2 top-2 flex gap-1.5">
        <button className={`pointer-events-auto h-9 w-9 rounded-lg text-white ${glass}`} aria-label="Инвентарь (E)" title="Инвентарь (E)" onClick={() => store.getState().setInventory(true)}>🎒</button>
        <button className={`pointer-events-auto h-9 w-9 rounded-lg text-white ${glass}`} aria-label="Вернуться в конструктор" title="Вернуться в конструктор" onClick={() => store.getState().exit()}>✕</button>
      </div>

      {!driving && !touch && !locked && !inventory && (
        <div className="pointer-events-none absolute left-1/2 top-[18%] -translate-x-1/2 rounded bg-black/55 px-3 py-1.5 text-center text-[12px] text-white">
          Нажмите, чтобы управлять мышью · WASD — ходьба · Пробел — прыжок (дважды — полёт) · ЛКМ — сломать · ПКМ — поставить · E — инвентарь
        </div>
      )}
      {toast && <div className="pointer-events-none absolute left-1/2 top-[26%] max-w-[90%] -translate-x-1/2 rounded bg-black/70 px-3 py-1.5 text-center text-white">{toast}</div>}

      <div style={{ display: driving ? 'none' : undefined }} data-hotbar=""><div className="pointer-events-none absolute inset-x-0 bottom-2 flex flex-col items-center gap-1" style={{ paddingBottom: 'var(--app-inset-bottom)' }}>
        {!hudHidden && <div className="rounded bg-black/40 px-2 py-0.5 text-[12px] text-white">{heldName}</div>}
        <div className="flex items-end gap-1">
          {!hudHidden && (
            <div className="pointer-events-auto flex gap-0.5 rounded-lg border border-white/20 bg-black/50 p-1">
              {hotbar.slice(0, HOTBAR_SIZE).map((id, i) => (
                <button key={i} aria-label={blockById(id)?.name} onClick={() => store.getState().setSlot(i)} className={`relative flex h-11 w-11 items-center justify-center rounded border-2 ${i === slot ? 'border-white bg-white/20' : 'border-transparent'}`} style={{ minHeight: 0 }}>
                  <Icon id={id} size={34} />
                  <span className="absolute left-0.5 top-0 text-[9px] text-white/70">{i + 1}</span>
                </button>
              ))}
            </div>
          )}
          <button
            className={`pointer-events-auto flex h-6 w-6 items-center justify-center rounded text-[11px] text-white ${glass}`} style={{ minHeight: 0, minWidth: 0 }}
            aria-label={hudHidden ? 'Показать панель блоков' : 'Скрыть панель блоков'} title={hudHidden ? 'Показать панель блоков' : 'Скрыть панель блоков'}
            onClick={() => setHudHidden((v) => !v)}
          >{hudHidden ? '▴' : '▾'}</button>
        </div>
      </div>

      </div>

      {touch && !driving && (
        <>
          <div className="pointer-events-none absolute bottom-20 left-3"><Joystick onChange={(x, y) => ctl.current?.setJoystick(x, y)} /></div>
          <div className="pointer-events-none absolute bottom-20 right-3 flex flex-col items-center gap-2">
            <button className={`pointer-events-auto h-11 w-11 rounded-full text-white ${glass}`} aria-label="Полёт" onClick={() => ctl.current?.toggleFly()}>🕊</button>
            <HoldButton label="Прыжок / вверх" onDown={() => ctl.current?.setJump(true)} onUp={() => ctl.current?.setJump(false)}>⤒</HoldButton>
            <HoldButton label="Присесть / вниз" onDown={() => ctl.current?.setDown(true)} onUp={() => ctl.current?.setDown(false)}>⤓</HoldButton>
          </div>
          <div className="pointer-events-none absolute right-3 top-14 rounded bg-black/40 px-2 py-1 text-[11px] text-white/80">Касание — поставить · удержание — сломать</div>
        </>
      )}
      {!driving && (
        <button className={`pointer-events-auto absolute h-10 w-10 rounded-full text-lg text-white opacity-50 grayscale ${touch ? 'bottom-20 right-20' : 'bottom-24 right-4'} ${glass}`} aria-label="Удар (C)" title="Удар (C)" onPointerDown={(e) => { e.stopPropagation(); ctl.current?.punch(); }}>👊</button>
      )}
      {ctl.current && <DriveHud c={ctl.current} />}
      {inventory && <Inventory onClose={() => store.getState().setInventory(false)} />}
    </div>
  );
}
