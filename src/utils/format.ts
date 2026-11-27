function ru(n: number, digits: number): string {
  return n.toFixed(digits).replace('.', ',');
}

/** Расстояние в метрах → «35 м», «1,2 км». */
export function formatDistance(meters: number): string {
  const abs = Math.abs(meters);
  if (abs >= 1000) {
    const km = meters / 1000;
    return `${ru(km, Number.isInteger(km) ? 0 : 1)} км`;
  }
  return `${ru(meters, Number.isInteger(meters) ? 0 : 1)} м`;
}

/** Координата с одним знаком после запятой, русский разделитель. */
export function formatCoord(v: number): string {
  return ru(Object.is(v, -0) || Math.abs(v) < 0.05 ? 0 : v, 1);
}

export function formatZoom(z: number): string {
  return z >= 10 ? ru(z, 0) : z >= 1 ? ru(z, 1) : ru(z, 3);
}
