import { useState } from 'react';
import { Field, inputClass } from '@/components/Field';
import { useT } from '@/i18n/ru';
import type { PassportInput } from '@/modules/city/createProject';
import type { CityKind } from '@/types/project';

const KINDS: CityKind[] = ['city', 'urbanSettlement', 'town', 'village'];

export function CityForm({ onSubmit, onCancel }: { onSubmit: (p: PassportInput) => void; onCancel: () => void }) {
  const t = useT();
  const [name, setName] = useState('');
  const [region, setRegion] = useState('');
  const [country, setCountry] = useState('Россия');
  const [year, setYear] = useState('');
  const [kind, setKind] = useState<CityKind>('city');
  const [population, setPopulation] = useState('');
  const [history, setHistory] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<{ name?: string; year?: string; pop?: string }>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: typeof errors = {};
    if (name.trim() === '') errs.name = t.city.errNameRequired;
    let foundedYear: number | null = null;
    if (year.trim() !== '') {
      const y = Number(year);
      if (!Number.isInteger(y) || y < 1 || y > 2200) errs.year = t.city.errYear;
      else foundedYear = y;
    }
    let initialPopulation: number | null = null;
    if (population.trim() !== '') {
      const p = Number(population);
      if (!Number.isInteger(p) || p < 0) errs.pop = t.city.errPopulation;
      else initialPopulation = p;
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    onSubmit({ name: name.trim(), region, country, foundedYear, kind, history, initialPopulation, description });
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded border border-ink-700 bg-ink-800 p-4">
      <Field label={t.city.name} error={errors.name}>
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={t.city.region}>
          <input className={inputClass} value={region} onChange={(e) => setRegion(e.target.value)} />
        </Field>
        <Field label={t.city.country}>
          <input className={inputClass} value={country} onChange={(e) => setCountry(e.target.value)} />
        </Field>
        <Field label={t.city.foundedYear} error={errors.year}>
          <input className={inputClass} inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} />
        </Field>
        <Field label={t.city.kind}>
          <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as CityKind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>{t.city.kinds[k]}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label={t.city.population} error={errors.pop}>
        <input className={inputClass} inputMode="numeric" value={population} onChange={(e) => setPopulation(e.target.value)} />
      </Field>
      <Field label={t.city.history}>
        <textarea className={inputClass} rows={2} value={history} onChange={(e) => setHistory(e.target.value)} />
      </Field>
      <Field label={t.city.description}>
        <textarea className={inputClass} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <div className="flex gap-2">
        <button type="submit" className="rounded bg-accent-dim px-3 py-1.5 text-ink-100 hover:bg-accent">{t.city.create}</button>
        <button type="button" onClick={onCancel} className="rounded border border-ink-600 px-3 py-1.5 hover:bg-ink-700">{t.city.cancel}</button>
      </div>
    </form>
  );
}
