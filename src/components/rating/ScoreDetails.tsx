import { RULES, type CityScore } from '@/modules/rating/score';
import { num } from './ui';

const CAPS: Record<CityScore['capped'][number], string> = {
  roads: 'дороги', rail: 'железные дороги', green: 'озеленение и дворы', structures: 'сооружения',
};

export function ScoreDetails({ s }: { s: CityScore }) {
  const rows: Array<[string, number]> = [
    ['Объём застройки', s.parts.volume], ['Здания', s.parts.buildings], ['Дороги', s.parts.roads], ['Железные дороги', s.parts.rail],
    ['Озеленение и дворы', s.parts.green], ['Сооружения', s.parts.structures], ['Районы и предприятия', s.parts.zones], ['Бонус «Гармония»', s.parts.bonus], ['Поправка на качество и насыщение', s.parts.balance],
  ];
  const q = s.quality;
  const pct = (v: number): string => `${Math.round(v * 100)} %`;
  const done = s.achievements.filter((a) => a.done).length;
  return (
    <div className="space-y-3 text-[12px]">
      <div>
        <div className="mb-1 text-ink-300">Качество города: {pct(q.value)}{q.saturation < 0.99 ? ` · насыщение застройки ${pct(q.saturation)}` : ''}</div>
        <ul className="space-y-0.5 text-ink-400">
          {([['Дороги у домов', q.access], ['Школы, больницы и службы', q.services], ['Разнообразие застройки', q.variety], ['Дорог достаточно', q.roads], ['Зелень и благоустройство', q.green]] as const).map(([k, v]) => (
            <li key={k} className={v >= 0.8 ? 'text-emerald-300' : v >= 0.5 ? 'text-amber-300' : 'text-rose-300'}>{k}: {pct(v)}</li>
          ))}
        </ul>
        {q.tips.length > 0 && <ul className="mt-1 list-disc pl-4 text-amber-300">{q.tips.map((x) => <li key={x}>{x}</li>)}</ul>}
      </div>
      <div>
        <div className="mb-1 text-ink-300">Гармония города: {done} из {s.achievements.length} · +{Math.round(done * RULES.bonusPerAchievement * 100)} %</div>
        <ul className="space-y-0.5">
          {s.achievements.map((a) => (
            <li key={a.id} className={a.done ? 'text-emerald-300' : 'text-ink-400'}>
              <span aria-hidden>{a.done ? '✓' : '○'}</span> {a.name}{a.done ? '' : ` — ${a.hint}`}
            </li>
          ))}
        </ul>
      </div>
      {s.capped.length > 0 && (
        <p className="text-amber-300">Достигнут потолок: {s.capped.map((c) => CAPS[c]).join(', ')}. Постройте больше зданий — и они снова начнут приносить баллы.</p>
      )}
      <details>
        <summary className="cursor-pointer text-ink-300">Из чего складываются баллы</summary>
        <table className="mt-1 w-full tabular-nums">
          <tbody>
            {rows.filter(([, v]) => v !== 0).map(([k, v]) => <tr key={k}><td className="text-ink-400">{k}</td><td className="text-right text-ink-200">{num(v)}</td></tr>)}
          </tbody>
        </table>
        <p className="mt-1 text-ink-400">
          Объём застройки: {num(s.metrics.volume)} м³ (1 балл за {RULES.m3PerPoint} м³), ещё {RULES.pointsPerBuilding} баллов за каждое здание.
          Здания, поставленные друг в друга, объём не удваивают. Дороги и озеленение ценятся, пока соразмерны застройке.
        </p>
      </details>
    </div>
  );
}
