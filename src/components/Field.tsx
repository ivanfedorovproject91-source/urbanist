import type { ReactNode } from 'react';

export const inputClass =
  'w-full rounded border border-ink-600 bg-ink-900 px-2 py-1.5 text-ink-100 placeholder-ink-400 outline-none focus:border-accent';

export function Field({ label, error, children }: { label: string; error?: string | null; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] uppercase tracking-wide text-ink-400">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-[12px] text-red-400">{error}</span> : null}
    </label>
  );
}
