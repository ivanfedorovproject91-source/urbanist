import { rectCorners } from '@/engine/geometry/rect';
import { MID_MIN_SEGMENT_PX } from '@/engine/editor/handles';
import { heightControl } from '@/engine/editor/height';
import { hasPoints, isClosedShape, rectOf } from '@/modules/city/objects';
import { featureAxis, isResizable, shapeOf } from '@/modules/features/feature';
import type { Viewport } from '@/engine/camera/camera';
import type { CityObject } from '@/types/objects';
import type { Vec2 } from '@/types/project';

/** Ручки выделенного объекта в 3D: где они на экране и во что попал палец. */

/** Точка мира → пиксели элемента; null — точка за камерой. */
export type Project = (x: number, y: number, z: number) => Vec2 | null;

export interface GizmoPoint { index: number; at: Vec2; /** точка на земле, которую двигает ручка */ ground: Vec2 }

export interface Gizmo {
  id: string;
  /** Пятно прямоугольного объекта на земле (экран); null — линии, площади или пятно частично за камерой. */
  footprint: Vec2[] | null;
  corners: GizmoPoint[];
  vertices: GizmoPoint[];
  mids: GizmoPoint[];
  rotate: Vec2 | null;
  height: { at: Vec2; /** верх объекта */ stem: Vec2; label: string } | null;
}

/** Углы маленького на экране объекта раздвигаются, чтобы за середину его можно было двигать. */
const MIN_CORNER_RADIUS = 36;
const ARROW_OFFSET = 52;
const ROTATE_OFFSET = 40;
const EDGE = 26;
/** Место под панель камеры в правом верхнем углу. */
const PANEL = { width: 176, height: 150 };

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

export function buildGizmo(o: CityObject, project: Project, vp: Viewport): Gizmo {
  const g: Gizmo = { id: o.id, footprint: null, corners: [], vertices: [], mids: [], rotate: null, height: null };
  const ground = (p: Vec2): Vec2 | null => project(p.x, p.y, 0);
  /** Нижняя панель (шкала времени) на узком экране перекрывает карту выше. */
  const bottom = vp.height - (vp.width < 640 ? 104 : EDGE);
  const inside = (p: Vec2): Vec2 => {
    const y = clamp(p.y, EDGE, Math.max(EDGE, bottom));
    const maxX = y < PANEL.height ? vp.width - PANEL.width : vp.width - EDGE;
    return { x: clamp(p.x, EDGE, Math.max(EDGE, maxX)), y };
  };
  const onScreen = (pts: Vec2[]): boolean =>
    pts.length > 0 && Math.max(...pts.map((p) => p.x)) >= 0 && Math.min(...pts.map((p) => p.x)) <= vp.width &&
    Math.max(...pts.map((p) => p.y)) >= 0 && Math.min(...pts.map((p) => p.y)) <= vp.height;

  const rect = rectOf(o);
  let anchor: Vec2 | null = null; // точка на земле под стрелкой высоты
  const visible: Vec2[] = [];

  if (rect) {
    anchor = rect.center;
    const world = rectCorners(rect);
    const screen = world.map(ground);
    const center = ground(rect.center);
    if (screen.every((p): p is Vec2 => !!p)) g.footprint = screen as Vec2[];
    for (const p of screen) if (p) visible.push(p);
    if (o.kind !== 'feature' || isResizable(o)) {
      screen.forEach((p, i) => {
        if (!p) return;
        let at = p;
        if (center) {
          const d = Math.hypot(p.x - center.x, p.y - center.y);
          if (d > 0.5 && d < MIN_CORNER_RADIUS) at = { x: center.x + ((p.x - center.x) * MIN_CORNER_RADIUS) / d, y: center.y + ((p.y - center.y) * MIN_CORNER_RADIUS) / d };
        }
        g.corners.push({ index: i, at, ground: world[i] });
      });
    }
    // ручка поворота — всегда под объектом: там она не спорит со стрелкой высоты и не прячется за фасадом
    if (center) {
      const low = Math.max(center.y, ...screen.map((p) => p?.y ?? center.y), ...g.corners.map((c) => c.at.y));
      visible.push(center);
      g.rotate = { x: center.x, y: low + ROTATE_OFFSET };
    }
  } else if (hasPoints(o)) {
    const screen = o.points.map(ground);
    screen.forEach((p, i) => {
      if (!p) return;
      visible.push(p);
      g.vertices.push({ index: i, at: p, ground: o.points[i] });
    });
    const segments = isClosedShape(o) ? o.points.length : o.points.length - 1;
    for (let i = 0; i < segments; i++) {
      const a = screen[i];
      const b = screen[(i + 1) % o.points.length];
      if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y) < MID_MIN_SEGMENT_PX) continue;
      const wa = o.points[i];
      const wb = o.points[(i + 1) % o.points.length];
      const mid = { x: (wa.x + wb.x) / 2, y: (wa.y + wb.y) / 2 };
      const at = ground(mid);
      if (at) g.mids.push({ index: i, at, ground: mid });
    }
    if (o.kind === 'feature') {
      // стрелка над серединой линии или центром площади (по вершинам)
      const axis = featureAxis(o);
      anchor = shapeOf(o) === 'area'
        ? { x: o.points.reduce((s, p) => s + p.x, 0) / o.points.length, y: o.points.reduce((s, p) => s + p.y, 0) / o.points.length }
        : axis[Math.floor((axis.length - 1) / 2)];
      if (shapeOf(o) === 'line' && axis.length % 2 === 0) {
        const next = axis[axis.length / 2];
        anchor = { x: (anchor.x + next.x) / 2, y: (anchor.y + next.y) / 2 };
      }
    }
  }

  const control = heightControl(o);
  if (control && anchor) {
    const top = project(anchor.x, anchor.y, control.top);
    if (top && onScreen([...visible, top])) {
      const at = inside({ x: top.x, y: top.y - ARROW_OFFSET });
      g.height = { at, stem: top, label: control.label };
    }
  }
  if (g.rotate) {
    if (!onScreen(visible)) g.rotate = null;
    else {
      g.rotate = inside(g.rotate);
      const h = g.height?.at;
      if (h && Math.hypot(h.x - g.rotate.x, h.y - g.rotate.y) < 56) g.rotate = inside({ x: h.x - 64, y: g.rotate.y });
    }
  }
  return g;
}

export type GizmoHit =
  | { type: 'height' }
  | { type: 'rotate' }
  | { type: 'corner' | 'vertex' | 'mid'; point: GizmoPoint };

/** Что под пальцем. Радиус для касаний больше, чем для мыши. */
export function hitGizmo(g: Gizmo, p: Vec2, touch: boolean): GizmoHit | null {
  const d = (q: Vec2): number => Math.hypot(p.x - q.x, p.y - q.y);
  if (g.height && d(g.height.at) <= (touch ? 30 : 22)) return { type: 'height' };
  if (g.rotate && d(g.rotate) <= (touch ? 24 : 16)) return { type: 'rotate' };
  const radius = touch ? 22 : 12;
  for (const [type, list] of [['corner', g.corners], ['vertex', g.vertices], ['mid', g.mids]] as const) {
    let best: GizmoPoint | null = null;
    let bestD: number = radius;
    for (const point of list) {
      const dist = d(point.at);
      if (dist <= bestD) { best = point; bestD = dist; }
    }
    if (best) return { type, point: best };
  }
  return null;
}
