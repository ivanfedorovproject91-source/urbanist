import { describe, expect, it } from 'vitest';
import { contentHash } from '@/modules/rating/snapshot';
import type { MeResponse, PublishResponse, TopResponse } from '@/modules/rating/protocol';
import { cleanText, weekKey } from '../server/core';
import { verifyAuth } from '../server/auth';
import { nodeCrypto, telegramInitData, testServer, TG_TOKEN, VK_APP, VK_KEY, vkLaunchParams } from './helpers/ratingServer';
import { house, row, snapshotOf } from './helpers/cityFixtures';

const guest = (c: string) => ({ type: 'guest', data: c.repeat(40) });
const ann = guest('a');
const bob = guest('b');
const eve = guest('e');

function setup() {
  const t = testServer();
  const call = <T = unknown>(action: string, body: Record<string, unknown> = {}): T => {
    const r = t.server.handle(JSON.parse(JSON.stringify({ action, ...body })));
    if (!r.ok) throw new Error(r.error.code);
    return r.data as T;
  };
  const publish = (auth: unknown, name: string, n: number, extra: Record<string, unknown> = {}, y = 0) =>
    call<PublishResponse>('publish', { auth, playerName: name, projectId: `proj-${name}`, snapshot: snapshotOf(`Город ${name}`, row(n, 'p1', y)), ...extra });
  return { ...t, call, publish };
}

describe('вход', () => {
  const cfg = { telegramBotToken: TG_TOKEN, vkSecureKey: VK_KEY, vkAppId: VK_APP };
  const now = Date.parse('2026-12-01T10:00:00Z');
  const ts = now / 1000;

  it('Telegram: верная подпись принимается, чужой токен и старая подпись — нет', () => {
    expect(verifyAuth({ type: 'telegram', data: telegramInitData(42, ts) }, cfg, nodeCrypto, now)).toEqual({ id: 'tg:42', platform: 'telegram' });
    expect(() => verifyAuth({ type: 'telegram', data: telegramInitData(42, ts, 'other') }, cfg, nodeCrypto, now)).toThrow();
    expect(() => verifyAuth({ type: 'telegram', data: telegramInitData(42, ts - 10 * 86400) }, cfg, nodeCrypto, now)).toThrow();
  });

  it('ВК: верная подпись принимается, подмена пользователя и чужой ключ — нет', () => {
    const good = vkLaunchParams(7, ts);
    expect(verifyAuth({ type: 'vk', data: good }, cfg, nodeCrypto, now)).toEqual({ id: 'vk:7', platform: 'vk' });
    expect(() => verifyAuth({ type: 'vk', data: good.replace('vk_user_id=7', 'vk_user_id=8') }, cfg, nodeCrypto, now)).toThrow();
    expect(() => verifyAuth({ type: 'vk', data: vkLaunchParams(7, ts, 'wrong') }, cfg, nodeCrypto, now)).toThrow();
  });

  it('без секретов на сервере вход платформы не принимается', () => {
    expect(() => verifyAuth({ type: 'vk', data: vkLaunchParams(7, ts) }, {}, nodeCrypto, now)).toThrow(/VK_SECURE_KEY/);
  });
});

describe('рейтинг', () => {
  it('сервер сам считает баллы и расставляет места', () => {
    const { call, publish } = setup();
    publish(ann, 'Аня', 6);
    const b = publish(bob, 'Боб', 12, { score: 999999999 }, 50);
    expect(b.place).toBe(1);
    const top = call<TopResponse>('top', {});
    expect(top.rows.map((r) => [r.place, r.playerName])).toEqual([[1, 'Боб'], [2, 'Аня']]);
    expect(top.rows[0].score).toBe(b.details.score);
    expect(JSON.stringify(top)).not.toContain('web:');
    expect(JSON.stringify(top)).not.toContain('proj-');
  });

  it('обновление требует свежей версии; прирост за неделю считается от прошлого результата', () => {
    const { call, publish, clock } = setup();
    publish(ann, 'Аня', 6);
    expect(() => publish(ann, 'Аня', 8, { baseVersion: 1 })).toThrow('too_often');
    clock.ms += 60_000;
    expect(() => publish(ann, 'Аня', 8, { baseVersion: 0 })).toThrow('conflict');
    expect(publish(ann, 'Аня', 10, { baseVersion: 1 }).version).toBe(2);
    const week = call<TopResponse>('top', { sort: 'week' });
    expect(week.rows[0].weekGain).toBeGreaterThan(0);
    clock.ms += 8 * 86400_000;
    expect(call<TopResponse>('top', { sort: 'week' }).rows).toHaveLength(0);
  });

  it('снятый с рейтинга город не возвращается автообновлением с другого устройства', () => {
    const { publish, call, clock } = setup();
    const a = publish(ann, 'Аня', 6);
    call('unpublish', { auth: ann, cityId: a.cityId });
    clock.ms += 60_000;
    expect(() => publish(ann, 'Аня', 7, { baseVersion: 1 })).toThrow('conflict');
    expect(call<TopResponse>('top', {}).rows).toHaveLength(0);
    expect(publish(ann, 'Аня', 7, { baseVersion: 1, force: true }).version).toBe(1);
  });

  it('старые файлы городов удаляются', () => {
    const { publish, clock, store } = setup();
    publish(ann, 'Аня', 6);
    clock.ms += 60_000;
    publish(ann, 'Аня', 7, { baseVersion: 1 });
    expect(store.files.size).toBe(1);
  });

  it('не принимает маленькие города и копии чужих', () => {
    const { publish, call } = setup();
    expect(() => publish(ann, 'Аня', 2)).toThrow('too_small');
    publish(ann, 'Аня', 20);
    expect(() => publish(bob, 'Боб', 20)).toThrow('copy');
    expect(() => call('publish', { auth: bob, playerName: 'Боб', projectId: 'x', snapshot: { bad: true } })).toThrow('bad_request');
  });

  it('скрытие и блокировку нельзя обойти', () => {
    const { publish, call, store, clock } = setup();
    const a = publish(ann, 'Аня', 6);
    store.update('Cities', a.cityId, { hidden: 1 });
    expect(() => call('unpublish', { auth: ann, cityId: a.cityId })).toThrow('hidden');
    const owner = String(store.all('Cities')[0].ownerId);
    store.update('Players', owner, { banned: 1 });
    clock.ms += 60_000;
    expect(() => call('publish', { auth: ann, playerName: 'Аня', projectId: 'другой', snapshot: snapshotOf('Новый', row(6, 'p1', 700)) })).toThrow('banned');
    const { code } = (() => { publish(bob, 'Боб', 7, {}, 300); return call<{ code: string }>('linkCreate', { auth: bob }); })();
    expect(() => call('linkUse', { auth: ann, code })).toThrow('banned');
  });

  it('скрытый модератором город не виден', () => {
    const { publish, call, store } = setup();
    const a = publish(ann, 'Аня', 6);
    store.update('Cities', a.cityId, { hidden: 1 });
    expect(call<TopResponse>('top').rows).toHaveLength(0);
    expect(() => call('city', { cityId: a.cityId })).toThrow('not_found');
  });
});

describe('чужой город: просмотр и правки только с разрешения', () => {
  const changes = () => {
    const origin = row(6)[0];
    return { upserts: [{ ...origin, floors: 14 }, house('fresh', 5000)], deletes: [], baseHashes: { [origin.id]: contentHash(origin) } };
  };

  it('смотреть может любой, править — только с разрешения автора', () => {
    const { publish, call } = setup();
    const a = publish(ann, 'Аня', 6);
    expect(call<{ version: number }>('city', { cityId: a.cityId }).version).toBe(1);
    const submit = () => call('submitProposal', { auth: bob, cityId: a.cityId, changes: changes() });
    expect(submit).toThrow('forbidden');
    const { requestId } = call<{ requestId: string }>('requestAccess', { auth: bob, playerName: 'Боб', cityId: a.cityId, message: 'Можно помочь?' });
    expect(submit).toThrow('forbidden');
    // сам себе разрешить нельзя
    expect(() => call('resolveRequest', { auth: bob, requestId, decision: 'approve' })).toThrow('forbidden');
    expect(call<MeResponse>('me', { auth: ann }).incoming[0]).toMatchObject({ fromName: 'Боб', message: 'Можно помочь?' });
    call('resolveRequest', { auth: ann, requestId, decision: 'approve' });
    submit();
    const inbox = call<MeResponse>('me', { auth: ann });
    expect(inbox.proposals[0]).toMatchObject({ added: 1, changed: 1, removed: 0, fromName: 'Боб' });
    // сами по себе правки город автора не меняют
    expect(call<{ version: number }>('city', { cityId: a.cityId }).version).toBe(1);
    const proposalId = inbox.proposals[0].proposalId;
    for (const auth of [bob, eve]) {
      expect(() => call('proposal', { auth, proposalId })).toThrow('forbidden');
      expect(() => call('resolveProposal', { auth, proposalId, decision: 'accept' })).toThrow('forbidden');
    }
    call('resolveProposal', { auth: ann, proposalId, decision: 'accept' });
    expect(call<MeResponse>('me', { auth: bob }).myProposals[0].status).toBe('accepted');
  });

  it('отзыв разрешения закрывает доступ и убирает нерассмотренные правки', () => {
    const { publish, call } = setup();
    const a = publish(ann, 'Аня', 6);
    const { requestId } = call<{ requestId: string }>('requestAccess', { auth: bob, playerName: 'Боб', cityId: a.cityId });
    call('resolveRequest', { auth: ann, requestId, decision: 'approve' });
    call('submitProposal', { auth: bob, cityId: a.cityId, changes: changes() });
    call('resolveRequest', { auth: ann, requestId, decision: 'revoke' });
    expect(call<MeResponse>('me', { auth: ann }).proposals).toHaveLength(0);
    expect(() => call('submitProposal', { auth: bob, cityId: a.cityId, changes: changes() })).toThrow('forbidden');
    expect(() => call('requestAccess', { auth: bob, playerName: 'Боб', cityId: a.cityId })).toThrow('too_often');
  });

  it('чужой город нельзя снять, скачать как свой или перезаписать', () => {
    const { publish, call } = setup();
    const a = publish(ann, 'Аня', 6);
    expect(() => call('unpublish', { auth: eve, cityId: a.cityId })).toThrow('forbidden');
    expect(() => call('myCity', { auth: eve, cityId: a.cityId })).toThrow('forbidden');
    call('publish', { auth: eve, playerName: 'Ева', projectId: 'proj-Аня', snapshot: snapshotOf('Подделка', row(5, 'p1', 900)) });
    expect(call<TopResponse>('top').rows.find((r) => r.cityId === a.cityId)?.cityName).toBe('Город Аня');
    call('unpublish', { auth: ann, cityId: a.cityId });
    expect(() => call('city', { cityId: a.cityId })).toThrow('not_found');
  });
});

describe('один игрок на разных устройствах', () => {
  it('код привязки объединяет сайт и ВК, работает один раз', () => {
    const { publish, call, clock } = setup();
    publish(ann, 'Аня', 6);
    const vk = { type: 'vk', data: vkLaunchParams(7, clock.ms / 1000) };
    publish(vk, 'Анна ВК', 7, {}, 400);
    const { code } = call<{ code: string }>('linkCreate', { auth: ann });
    expect(call<{ name: string }>('linkUse', { auth: vk, code: code.toLowerCase() }).name).toBe('Аня');
    expect(call<MeResponse>('me', { auth: vk }).cities).toHaveLength(2);
    expect(call<TopResponse>('top').rows.every((r) => r.playerName === 'Аня')).toBe(true);
    expect(() => call('linkUse', { auth: eve, code })).toThrow('bad_code');
  });

  it('коды нельзя подбирать', () => {
    const { call } = setup();
    for (let i = 0; i < 8; i++) expect(() => call('linkUse', { auth: eve, code: 'AAAAAAAAAA' })).toThrow('bad_code');
    expect(() => call('linkUse', { auth: eve, code: 'AAAAAAAAAA' })).toThrow('too_often');
  });
});

describe('мелочи', () => {
  it('имена очищаются', () => {
    expect(cleanText('  Ива‮н\n\tПетров  ', 40)).toBe('Ива н Петров');
    expect(cleanText(42, 40)).toBe('');
  });
  it('неделя начинается с понедельника', () => {
    expect(weekKey(Date.parse('2026-11-30T00:00:00Z'))).toBe('2026-11-30');
    expect(weekKey(Date.parse('2026-12-06T23:59:00Z'))).toBe('2026-11-30');
  });
});
