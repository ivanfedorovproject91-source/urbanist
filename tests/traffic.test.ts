import { describe, expect, it } from 'vitest';
import { carState, cycleLength, pedState, trafficHeads } from '@/modules/features/traffic';

const o = { spacing: 25, beach: 0, tiers: 1 };
describe('светофор', () => {
  it('две дороги никогда не зелёные одновременно', () => {
    for (let t = 0; t < cycleLength(25) * 2; t += 0.25) {
      const a = carState(o, 0, t); const b = carState(o, 1, t);
      const green = (s: string) => s === 'green' || s === 'greenBlink' || s === 'yellow';
      expect(green(a) && green(b)).toBe(false);
    }
  });
  it('последовательность: зелёный, мигающий зелёный, жёлтый, красный, красный с жёлтым', () => {
    expect(carState(o, 0, 1)).toBe('green');
    expect(carState(o, 0, 25 + 3.6)).toBe('yellow');
    expect(carState(o, 0, 25 + 7)).toBe('red');
    expect(carState(o, 0, cycleLength(25) - 1)).toBe('redYellow');
  });
  it('пешеходам горит зелёный, пока у машин их дороги красный', () => {
    expect(pedState(o, 0, 25 + 20)).toBe('walk');
    expect(pedState(o, 0, 5)).toBe('stop');
  });
  it('режимы: жёлтое мигание и выключен', () => {
    expect(carState({ ...o, tiers: 2 }, 0, 0.5)).toBe('yellowBlink');
    expect(carState({ ...o, tiers: 3 }, 0, 0.5)).toBe('off');
  });
  it('у перекрёстка четыре столба', () => {
    const heads = trafficHeads({ variant: 'cross4', length: 22, width: 22 });
    expect(heads.filter((h) => h.kind === 'car').length).toBe(4);
  });
});
