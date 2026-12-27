import { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '@/stores/editorStore';
import { savePhoto } from '@/utils/savePhoto';
import type { Renderer3D } from '@/engine/rendering3d/Renderer3D';

const LOOKS: Array<[string, string]> = [
  ['Обычный', 'none'], ['Сочный', 'saturate(1.35) contrast(1.08)'], ['Кино', 'contrast(1.15) saturate(0.85) sepia(0.18)'],
  ['Тёплый', 'sepia(0.3) saturate(1.25) brightness(1.04)'], ['Холодный', 'hue-rotate(12deg) saturate(0.9) brightness(1.03)'],
  ['Ретро 80-х', 'sepia(0.55) contrast(0.92) saturate(1.1)'], ['Ч/Б', 'grayscale(1) contrast(1.2)'],
];
const btn = 'rounded-md border border-white/20 bg-black/50 px-2 py-1 text-[12px] text-white';

/** Фоторежим: весь экран под город, камера управляется как обычно. */
export function PhotoMode({ renderer }: { renderer: Renderer3D }) {
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState(0);
  const [vig, setVig] = useState(true);
  const [bars, setBars] = useState(false);
  const [grid, setGrid] = useState(false);
  const [fov, setFov] = useState(0);
  const [hour, setHour] = useState(renderer.atmo.get().hour);
  const filter = LOOKS[look]![1];
  const readOnly = useEditorStore((st) => st.readOnly);
  const [msg, setMsg] = useState('');
  const [shot, setShot] = useState('');
  const pose = useRef({ x: 0, y: 0, z: 10, yaw: 0, pitch: 0 });
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const apply = (): void => { const p = pose.current; p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch)); p.z = Math.max(0.4, Math.min(900, p.z)); renderer.setPlayCamera(p); };
  const move = (fwd: number, side: number, up: number): void => {
    const p = pose.current; const k = Math.max(2, p.z * 0.2);
    p.x += (Math.sin(p.yaw) * fwd + Math.cos(p.yaw) * side) * k;
    p.y += (Math.cos(p.yaw) * fwd - Math.sin(p.yaw) * side) * k;
    p.z += up * k; apply();
  };

  useEffect(() => {
    if (!open) return;
    const before = { ...renderer.atmo.get() };
    const host = document.querySelector<HTMLElement>('[data-map-host]');
    document.body.classList.add('photo');
    pose.current = renderer.cameraPose();
    renderer.enterPlay(); renderer.setPhoto(true); renderer.setPhotoFov(45); apply();
    const key = (e: KeyboardEvent): void => {
      const m: Record<string, [number, number, number]> = { KeyW: [1, 0, 0], KeyS: [-1, 0, 0], KeyA: [0, -1, 0], KeyD: [0, 1, 0], KeyE: [0, 0, 1], KeyQ: [0, 0, -1] };
      const d = m[e.code];
      if (d) { e.preventDefault(); e.stopPropagation(); move(d[0] * 0.5, d[1] * 0.5, d[2] * 0.5); }
    };
    window.addEventListener('keydown', key, true);
    return () => {
      document.body.classList.remove('photo');
      if (host) host.style.filter = '';
      window.removeEventListener('keydown', key, true);
      renderer.setPhoto(false);
      renderer.exitPlay();
      renderer.setPhotoFov(0);
      renderer.atmo.set({ on: before.on, hour: before.hour, auto: before.auto });
    };
  }, [open, renderer]);
  useEffect(() => {
    const host = document.querySelector<HTMLElement>('[data-map-host]');
    if (open && host) host.style.filter = filter;
  }, [open, filter]);

  const shoot = (): void => {
    const src = renderer.capture();
    if (!src) return;
    const { width: w, height: h } = src;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d')!;
    g.filter = filter;
    g.drawImage(src, 0, 0);
    g.filter = 'none';
    if (vig) {
      const r = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
      r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = r; g.fillRect(0, 0, w, h);
    }
    if (bars) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h * 0.1); g.fillRect(0, h * 0.9, w, h * 0.1); }
    setShot(c.toDataURL('image/jpeg', 0.92));
    setMsg('Сохраняю…');
    savePhoto(c).then(setMsg, (e: unknown) => setMsg(e instanceof Error && e.name !== 'AbortError' ? e.message : ''));
  };

  if (!open) return (
    <button aria-label="Фоторежим" title="Фоторежим" onClick={() => setOpen(true)} className={`compact-control absolute right-3 z-20 ${readOnly ? 'bottom-44' : 'bottom-3'} flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-ink-900/40 opacity-60 backdrop-blur-sm hover:opacity-100`}>📷</button>
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-[110]">
      <div className="pointer-events-auto absolute inset-0 touch-none cursor-move"
        onContextMenu={(e) => e.preventDefault()}
        onWheel={(e) => move(e.deltaY < 0 ? 0.4 : -0.4, 0, 0)}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
        onPointerCancel={(e) => fingers.current.delete(e.pointerId)}
        onPointerUp={(e) => fingers.current.delete(e.pointerId)}
        onPointerMove={(e) => {
          const f = fingers.current.get(e.pointerId);
          if (!f) return;
          const dx = e.clientX - f.x; const dy = e.clientY - f.y;
          const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
          if (other) {
            const pinch = Math.hypot(e.clientX - other.x, e.clientY - other.y) - Math.hypot(f.x - other.x, f.y - other.y);
            move(pinch * 0.01, -dx * 0.002, dy * 0.002);
          } else if (e.buttons === 2) move(0, -dx * 0.004, dy * 0.004);
          else { pose.current.yaw -= dx * 0.004; pose.current.pitch += dy * 0.004; apply(); }
          f.x = e.clientX; f.y = e.clientY;
        }} />
      {vig && <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,.55))' }} />}
      {bars && <><div className="absolute inset-x-0 top-0 h-[10%] bg-black" /><div className="absolute inset-x-0 bottom-0 h-[10%] bg-black" /></>}
      {grid && [33.3, 66.6].map((p) => <div key={p}><div className="absolute inset-y-0 w-px bg-white/40" style={{ left: `${p}%` }} /><div className="absolute inset-x-0 h-px bg-white/40" style={{ top: `${p}%` }} /></div>)}
      <div className="absolute inset-x-0 top-3 text-center text-[12px] text-white drop-shadow">{msg || 'Тяните — поворот, колесо или два пальца — ближе и дальше'}</div>
      {shot && (
        <div className="pointer-events-auto absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/85 p-4">
          <img src={shot} alt="Снимок" className="max-h-[80%] max-w-full" />
          <p className="text-center text-[12px] text-white">{msg} · если файл не сохранился, удерживайте фото пальцем</p>
          <button className={btn} onClick={() => { setShot(''); setMsg(''); }}>Закрыть</button>
        </div>
      )}
      <div className="pointer-events-auto absolute inset-x-2 bottom-2 flex flex-wrap items-center justify-center gap-1.5">
        {LOOKS.map(([name], i) => <button key={name} className={`${btn} ${i === look ? 'bg-white/30' : ''}`} onClick={() => setLook(i)}>{name}</button>)}
        <button className={btn} onClick={() => move(0, 0, 0.5)}>▲ Выше</button>
        <button className={btn} onClick={() => move(0, 0, -0.5)}>▼ Ниже</button>
        <button className={btn} onClick={() => setVig(!vig)}>Виньетка</button>
        <button className={btn} onClick={() => setBars(!bars)}>Кинополосы</button>
        <button className={btn} onClick={() => setGrid(!grid)}>Сетка кадра</button>
        <label className={btn}>Время <input type="range" min={0} max={23.9} step={0.1} value={hour} onChange={(e) => { const v = Number(e.target.value); setHour(v); renderer.atmo.set({ on: true, auto: false, hour: v }); }} /></label>
        <label className={btn}>Объектив <input type="range" min={15} max={85} value={fov || 45} onChange={(e) => { const v = Number(e.target.value); setFov(v); renderer.setPhotoFov(v); }} /></label>
        <button className={`${btn} bg-white/90 font-semibold !text-black`} onClick={shoot}>📸 Снимок</button>
        <button className={btn} onClick={() => { setOpen(false); setFov(0); }}>✕ Выйти</button>
      </div>
    </div>
  );
}
