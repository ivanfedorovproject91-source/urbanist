import type { Gizmo } from '@/engine/editor/gizmo3d';

const ACCENT = '#8cc4f2';
const FILL = 'rgba(22,24,27,0.55)';

/**
 * Рисунок ручек выделенного объекта в 3D. Сам не принимает касания: жесты разбирает
 * контроллер на карте, поэтому щипок и поворот двумя пальцами работают и поверх ручек.
 */
export function Gizmo3DOverlay({ gizmo }: { gizmo: Gizmo | null }) {
  if (!gizmo) return null;
  const { footprint, corners, vertices, mids, rotate, height } = gizmo;
  return (
    <svg data-gizmo className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden" aria-hidden>
      {footprint && <polygon points={footprint.map((p) => `${p.x},${p.y}`).join(' ')} fill="rgba(91,155,213,0.12)" stroke={ACCENT} strokeOpacity={0.8} strokeDasharray="5 4" />}
      {corners.map((c) => <rect key={`c${c.index}`} data-handle="corner" x={c.at.x - 8} y={c.at.y - 8} width={16} height={16} rx={4} fill={FILL} stroke={ACCENT} strokeWidth={2} />)}
      {mids.map((m) => <circle key={`m${m.index}`} data-handle="mid" cx={m.at.x} cy={m.at.y} r={5} fill={FILL} stroke={ACCENT} strokeOpacity={0.8} strokeWidth={1.5} />)}
      {vertices.map((v) => <rect key={`v${v.index}`} data-handle="vertex" x={v.at.x - 7} y={v.at.y - 7} width={14} height={14} rx={2} fill={FILL} stroke={ACCENT} strokeWidth={2} />)}
      {rotate && (
        <g data-handle="rotate" transform={`translate(${rotate.x} ${rotate.y})`}>
          <circle r={15} fill={FILL} stroke={ACCENT} strokeWidth={1.5} />
          <path d="M 6.5 -2 A 7 7 0 1 1 2 -6.7" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
          <path d="M 0 -10.5 L 6 -6 L 0 -2.5 Z" fill="#fff" />
        </g>
      )}
      {height && (
        <g>
          <line x1={height.stem.x} y1={height.stem.y} x2={height.at.x} y2={height.at.y} stroke={ACCENT} strokeOpacity={0.7} strokeDasharray="3 3" />
          <g data-handle="height" transform={`translate(${height.at.x} ${height.at.y})`}>
            <circle r={22} fill="rgba(47,91,134,0.65)" stroke="#fff" strokeOpacity={0.8} strokeWidth={1.5} />
            <path d="M 0 -14 L 8 -4 H 3 V 4 H 8 L 0 14 L -8 4 H -3 V -4 H -8 Z" fill="#fff" fillOpacity={0.92} />
            <text y={-29} textAnchor="middle" fontSize={12} fontWeight={600} fill="#fff" stroke="#101214" strokeWidth={3.5} paintOrder="stroke">{height.label}</text>
          </g>
        </g>
      )}
    </svg>
  );
}
