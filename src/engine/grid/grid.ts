export interface GridSpec { minor: number; major: number }

/**
 * Шаг сетки в метрах — степень десяти, при которой промежуток между
 * тонкими линиями на экране не меньше minPx (по умолчанию 10). Крупные линии — каждая десятая.
 */
export function gridSpec(zoom: number, minPx = 10): GridSpec {
  let minor = 1;
  while (minor * zoom < minPx && minor < 1e7) minor *= 10;
  return { minor, major: minor * 10 };
}

/** Координаты линий, кратные step, в диапазоне [min, max]. Расчёт через целые индексы — без накопления ошибки. */
export function gridLines(min: number, max: number, step: number, cap = 4000): number[] {
  const from = Math.ceil(min / step);
  const to = Math.floor(max / step);
  const out: number[] = [];
  for (let k = from; k <= to && out.length < cap; k++) out.push(k * step);
  return out;
}

/** Длина для масштабной линейки: 1, 2 или 5 × 10^n метров, не длиннее maxPx на экране. */
export function niceLength(zoom: number, maxPx = 140): { meters: number; px: number } {
  const raw = maxPx / zoom;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  let meters = pow;
  for (const m of [5, 2, 1]) {
    if (m * pow <= raw) { meters = m * pow; break; }
  }
  return { meters, px: meters * zoom };
}
