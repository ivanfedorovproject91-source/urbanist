import { useEffect, useState } from 'react';
import { Field, inputClass } from '@/components/Field';
import { roundTo } from '@/engine/geometry/rect';

/** Число в русском формате: до трёх знаков, десятичная запятая. */
export const fmtNum = (v: number): string => String(roundTo(v, 3)).replace('.', ',');

/** Поле числа: правка набирается свободно, значение применяется по Enter или потере фокуса. */
export function NumberField(props: {
  label: string; value: number | null; nullable?: boolean; onCommit: (v: number | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => { setInvalid(false); }, [props.value]);
  const apply = () => {
    if (draft === null) return;
    const text = draft.trim().replace(',', '.');
    setDraft(null);
    if (text === '') {
      if (props.nullable) { setInvalid(false); props.onCommit(null); } else setInvalid(true);
      return;
    }
    const n = Number(text);
    if (!Number.isFinite(n)) { setInvalid(true); return; }
    setInvalid(false);
    props.onCommit(n);
  };
  return (
    <Field label={props.label}>
      <input
        className={`${inputClass} ${invalid ? 'border-red-500' : ''}`}
        inputMode="decimal"
        value={draft ?? (props.value === null ? '' : fmtNum(props.value))}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') { setDraft(null); setInvalid(false); e.currentTarget.blur(); }
        }}
      />
    </Field>
  );
}

export function TextField(props: { label: string; value: string; onCommit: (v: string) => void; type?: 'text' | 'color' }) {
  const [draft, setDraft] = useState<string | null>(null);
  const apply = () => {
    if (draft === null) return;
    setDraft(null);
    if (draft !== props.value) props.onCommit(draft);
  };
  return (
    <Field label={props.label}>
      <input
        type={props.type ?? 'text'}
        className={`${inputClass} ${props.type === 'color' ? 'h-9 p-1' : ''}`}
        value={draft ?? props.value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      />
    </Field>
  );
}


export function SelectField<T extends string>(props: { label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void }) {
  return (
    <Field label={props.label}>
      <select className={inputClass} value={props.value} onChange={(e) => props.onChange(e.target.value as T)}>
        {props.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );
}

export function CheckField(props: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex items-center gap-2 ${props.disabled ? 'opacity-50' : 'cursor-pointer'}`}>
      <input type="checkbox" checked={props.checked} disabled={props.disabled} onChange={(e) => props.onChange(e.target.checked)} />
      {props.label}
    </label>
  );
}

export function ReadOnly(props: { label: string; value: string; warn?: boolean }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-ink-400">{props.label}</div>
      <div className={props.warn ? 'text-amber-300' : 'text-ink-100'}>{props.value}</div>
    </div>
  );
}

/** Многострочное поле: значение применяется при потере фокуса. */
export function TextAreaField(props: { label: string; value: string; rows?: number; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const apply = () => {
    if (draft === null) return;
    setDraft(null);
    if (draft !== props.value) props.onCommit(draft);
  };
  return (
    <Field label={props.label}>
      <textarea className={inputClass} rows={props.rows ?? 3} value={draft ?? props.value} onChange={(e) => setDraft(e.target.value)} onBlur={apply} />
    </Field>
  );
}
