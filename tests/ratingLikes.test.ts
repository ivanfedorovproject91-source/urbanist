import { describe, expect, it } from 'vitest';
import type { MeResponse, PublishResponse, TopResponse } from '@/modules/rating/protocol';
import { assessQuality, effectiveBuildings, likeMultiplier, saturationOf } from '@/modules/rating/quality';
import { testServer } from './helpers/ratingServer';
import { row, snapshotOf } from './helpers/cityFixtures';

const guest = (c: string) => ({ type: 'guest', data: c.repeat(40) });
const ann = guest('a'); const bob = guest('b'); const eve = guest('e');

function setup() {
  const t = testServer();
  const call = <T = unknown>(action: string, body: Record<string, unknown> = {}): T => {
    const r = t.server.handle(JSON.parse(JSON.stringify({ action, ...body })));
    if (!r.ok) throw new Error(r.error.code);
    return r.data as T;
  };
  const publish = (auth: unknown, name: string, n: number, y = 0) =>
    call<PublishResponse>('publish', { auth, playerName: name, projectId: `proj-${name}`, snapshot: snapshotOf(`Город ${name}`, row(n, 'p1', y)) });
  return { ...t, call, publish };
}

describe('качество города и насыщение', () => {
  it('сотни одинаковых домов приносят всё меньше', () => {
    expect(effectiveBuildings(100)).toBe(100);
    expect(effectiveBuildings(600)).toBe(400);
    expect(saturationOf(2000)).toBeLessThan(0.4);
    expect(saturationOf(50)).toBe(1);
  });
  it('множитель лайков растёт, но ограничен', () => {
    expect(likeMultiplier(0)).toBe(1);
    expect(likeMultiplier(10)).toBeGreaterThan(1.3);
    expect(likeMultiplier(1000)).toBeLessThanOrEqual(1.6);
  });
  it('пустой город и малый город не штрафуются', () => {
    expect(assessQuality({ buildings: [], objects: [], population: 0, publicCount: 0, roadKm: 0, greenPoints: 0, buildingBase: 0 }).value).toBe(1);
  });
});

describe('лайки в рейтинге', () => {
  it('лайк повышает рейтинг, снимается, за свой город и без своего города нельзя', () => {
    const t = setup();
    const a = t.publish(ann, 'Анна', 8, 0);
    const b = t.publish(bob, 'Боб', 8, 400);
    const before = t.call<TopResponse>('top', { sort: 'score' }).rows.find((r) => r.cityId === a.cityId)!.score;
    const res = t.call<{ likes: number; liked: boolean }>('like', { auth: bob, cityId: a.cityId, on: true });
    expect(res).toEqual({ likes: 1, liked: true });
    const after = t.call<TopResponse>('top', { sort: 'score' }).rows.find((r) => r.cityId === a.cityId)!;
    expect(after.score).toBeGreaterThan(before);
    expect(after.likes).toBe(1);
    expect(t.call<MeResponse>('me', { auth: bob }).liked).toContain(a.cityId);
    expect(() => t.call('like', { auth: ann, cityId: a.cityId })).toThrow(/own_city/);
    expect(() => t.call('like', { auth: eve, cityId: a.cityId })).toThrow(/need_city/);
    expect(t.call<{ likes: number }>('like', { auth: bob, cityId: a.cityId, on: false }).likes).toBe(0);
    expect(b.cityId).toBeTruthy();
  });
  it('сортировка по лайкам показывает только понравившиеся города', () => {
    const t = setup();
    const a = t.publish(ann, 'Анна', 8, 0);
    t.publish(bob, 'Боб', 8, 400);
    t.call('like', { auth: bob, cityId: a.cityId });
    const top = t.call<TopResponse>('top', { sort: 'likes' });
    expect(top.rows.length).toBe(1);
    expect(top.rows[0].cityId).toBe(a.cityId);
  });
});
