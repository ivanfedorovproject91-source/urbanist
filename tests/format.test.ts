import { describe, expect, it } from 'vitest';
import { formatCoord, formatDistance } from '@/utils/format';

describe('форматирование', () => {
  it('расстояния', () => {
    expect(formatDistance(35)).toBe('35 м');
    expect(formatDistance(1000)).toBe('1 км');
    expect(formatDistance(1200)).toBe('1,2 км');
    expect(formatDistance(5000)).toBe('5 км');
  });
  it('координаты без «-0»', () => {
    expect(formatCoord(-0.01)).toBe('0,0');
    expect(formatCoord(12.34)).toBe('12,3');
  });
});
