import type { ReactNode } from "react";
import { Minus, Plus } from "lucide-react";

export function Field({ id, label, hint, error, optional, children }: { id: string; label: string; hint?: string; error?: string; optional?: boolean; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">{label}{optional && <span className="ml-1.5 font-semibold text-muted">(optional)</span>}</label>
      {children}
      {error ? <p id={`${id}-error`} className="field-error" role="alert">{error}</p> : hint ? <p id={`${id}-hint`} className="field-hint">{hint}</p> : null}
    </div>
  );
}

export function Stepper({ value, onChange, min = 0, max, label, id }: { value: number; onChange: (n: number) => void; min?: number; max: number; label: string; id?: string }) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, Number.isFinite(n) ? n : min)));
  return (
    <div className="inline-flex items-center gap-1.5" role="group" aria-label={label}>
      <button type="button" onClick={() => set(value - 1)} disabled={value <= min} aria-label={`Decrease ${label}`}
        className="grid size-10 place-items-center rounded-full bg-white ring-1 ring-deep-900/15 transition hover:ring-sea-400 disabled:opacity-30"><Minus size={16} /></button>
      <input id={id} inputMode="numeric" value={value} aria-label={label}
        onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")) || 0)}
        className="h-10 w-12 rounded-lg bg-white text-center font-display text-lg font-semibold ring-1 ring-deep-900/10 focus:ring-2 focus:ring-sea-400 focus:outline-none" />
      <button type="button" onClick={() => set(value + 1)} disabled={value >= max} aria-label={`Increase ${label}`}
        className="grid size-10 place-items-center rounded-full bg-white ring-1 ring-deep-900/15 transition hover:ring-sea-400 disabled:opacity-30"><Plus size={16} /></button>
    </div>
  );
}

export function Row({ k, v, strong, muted }: { k: ReactNode; v: ReactNode; strong?: boolean; muted?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? "text-base font-bold text-deep-900" : muted ? "text-sm text-muted" : "text-sm text-deep-900"}`}>
      <dt>{k}</dt><dd className={`text-right whitespace-nowrap ${strong ? "font-display text-xl" : "font-semibold"}`}>{v}</dd>
    </div>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return <span className={`inline-block size-5 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} aria-hidden="true" />;
}
