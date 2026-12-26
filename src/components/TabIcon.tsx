/** Маленькие значки разделов каталога: один стиль (тонкая линия, 14 пикселей). */
const PATHS: Record<string, string> = {
  all: 'M2 2h5v5H2z M9 2h5v5H9z M2 9h5v5H2z M9 9h5v5H9z',
  residential: 'M2 8L8 2l6 6 M3.5 7v7h9V7 M6.8 14v-3.6h2.4V14',
  public: 'M2 6.2L8 2l6 4.2z M3.6 7.5v5 M6.5 7.5v5 M9.5 7.5v5 M12.4 7.5v5 M2 14h12',
  industrial: 'M2 14V7.5l4 2.5V7.5l4 2.5V3.5h2.6V14z M4.2 12h1.2 M7.6 12h1.2',
  transport: 'M2 10.5l1.2-3.6h9.6l1.2 3.6V13H2z M4 13v1.3 M12 13v1.3 M3.2 6.9L4 4.6h8l.8 2.3 M4.2 10.6h.1 M11.8 10.6h.1',
  trade: 'M2 6.5l1-3.5h10l1 3.5z M3 6.5V14h10V6.5 M6.5 14v-4h3v4 M2 6.5c0 1.3 1.4 1.3 1.8 0 .4 1.3 1.8 1.3 2.1 0 .4 1.3 1.8 1.3 2.1 0 .4 1.3 1.8 1.3 2.1 0 .4 1.3 1.8 1.3 1.9 0',
  sport: 'M8 2a6 6 0 100 12A6 6 0 008 2z M2.5 6.5c3 .6 8 .6 11 0 M2.5 9.5c3-.6 8-.6 11 0 M8 2v12',
  surfaces: 'M2 3h5v4H2z M9 3h5v4H9z M4.5 9h5v4h-5z M11.5 9h2.5v4h-2.5z M2 9h.1',
  roads: 'M5.5 2L3 14 M10.5 2L13 14 M8 3v2 M8 7v2 M8 11v2',
  rail: 'M5 2L3.2 14 M11 2l1.8 12 M4.4 5h7.2 M3.9 8.5h8.2 M3.5 12h9',
  nature: 'M8 14v-3 M8 2l3.8 5.2H4.2z M8 5l4.8 6H3.2z',
  yard: 'M2.5 14V4 M13.5 14V4 M2.5 4h11 M5.5 4L4.8 10.5 M10.5 4l.7 6.5 M4 10.5h2.4 M9.6 10.5H12',
  fences: 'M2.5 3.5v10.5 M6 3.5v10.5 M9.5 3.5v10.5 M13 3.5v10.5 M2 7h12 M2 11h12',
  towers: 'M8 1.5v3 M5 14.5L8 4.5l3 10 M6.3 10.5h3.4 M6.9 7.5h2.2 M4 14.5h8',
  areas: 'M2 2h12v12H2z M2 8h12 M8 2v12',
  new: 'M8 1l1.4 4.2L13.6 4l-2.1 3.8L15 9.5l-4.3.8L9.4 15 8 10.9 4.6 14l.5-4.3L1 8l4-1.4L4.4 2.6 7.6 5z',
  mine: 'M8 2l1.9 3.9 4.1.6-3 2.9.7 4.1L8 11.5 4.3 13.5 5 9.4 2 6.5l4.1-.6z',
};

const COLORS: Record<string, string> = {
  residential: '#e0a060', public: '#b18be0', industrial: '#d0846a', transport: '#6fb6e8', trade: '#e08fb2', sport: '#9bd05e', surfaces: '#b3a894',
  roads: '#9aa3ad', rail: '#c29a7a', nature: '#6fcf7a', yard: '#5fcfc0', fences: '#d6bd6a', towers: '#e87878', areas: '#8f9bf0', new: '#ff7ad9', mine: '#f0c850',
};

export function TabIcon({ k }: { k: string }) {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0" style={{ color: COLORS[k] ?? 'currentColor' }}>
      <path d={PATHS[k] ?? PATHS.all} strokeDasharray={k === 'areas' ? '2 1.6' : undefined} />
    </svg>
  );
}
