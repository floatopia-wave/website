import { useEffect, useRef, type ReactNode } from "react";
import { StickyNote, X } from "lucide-react";
import { PENDING } from "@/lib/staff-types";

const TONES: Record<string, string> = {
  [PENDING.toLowerCase()]: "bg-sun-300/70 text-deep-900 ring-sun-500/60",
  confirmed: "bg-sea-300/50 text-sea-700 ring-sea-500/40",
  upcoming: "bg-deep-600/10 text-deep-700 ring-deep-600/30",
  "checked in": "bg-sea-500 text-white ring-sea-600",
  completed: "bg-deep-900/5 text-muted ring-deep-900/15",
  cancelled: "bg-red-50 text-red-700 ring-red-200",
  rejected: "bg-red-50 text-red-700 ring-red-200",
  "no show": "bg-red-50 text-red-700 ring-red-200",
  "paid and done": "bg-deep-900/5 text-muted ring-deep-900/15",
  pending: "bg-sun-300/70 text-deep-900 ring-sun-500/60",
};

/** One-line preview of a booking's note (for existing-calendar rows, the note on the name cell in the sheet). */
export function NotePreview({ note }: { note: string }) {
  if (!note) return null;
  return <div className="mt-1 flex items-start gap-1 text-xs text-deep-800" title={note}><StickyNote size={12} className="mt-0.5 shrink-0 text-sun-500" aria-label="Note" /><span className="line-clamp-1">{note}</span></div>;
}

export function SourceTag({ source }: { source: string }) {
  return <span className="inline-flex items-center rounded-full bg-sun-300/50 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-deep-900">{source}</span>;
}

export function CalendarTag() {
  return <span className="inline-flex items-center rounded-full bg-deep-600/10 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-deep-700">Existing calendar</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const t = TONES[status.trim().toLowerCase()] ?? "bg-white text-deep-900 ring-deep-900/15";
  const label = status.trim().toLowerCase() === PENDING.toLowerCase() ? "Payment check" : status || "No status";
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ring-1 ${t}`}>{label}</span>;
}

export function PayBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  const t = s === "verified" || s === "fully paid" ? "text-sea-700" : s === "rejected" || s === "refunded" ? "text-red-700" : "text-deep-900/70";
  return <span className={`text-xs font-semibold ${t}`}>{status || "—"}</span>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white shadow-card ring-1 ring-sand-200 ${className}`}>{children}</div>;
}

export function Kpi({ label, value, hint, tone = "plain", onClick }: { label: string; value: ReactNode; hint?: string; tone?: "plain" | "sun" | "sea"; onClick?: () => void }) {
  const bg = tone === "sun" ? "bg-sun-300/60 ring-sun-500/40" : tone === "sea" ? "bg-deep-900 text-white ring-deep-900" : "bg-white ring-sand-200";
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={`rounded-2xl p-4 text-left shadow-card ring-1 transition ${bg} ${onClick ? "hover:-translate-y-0.5" : ""}`}>
      <div className={`text-xs font-bold tracking-wide uppercase ${tone === "sea" ? "text-sea-300" : "text-muted"}`}>{label}</div>
      <div className="mt-1 font-display text-3xl font-semibold">{value}</div>
      {hint && <div className={`mt-0.5 text-xs ${tone === "sea" ? "text-white/70" : "text-muted"}`}>{hint}</div>}
    </Tag>
  );
}

export function Button({ children, onClick, kind = "primary", disabled, type = "button", className = "", small }: {
  children: ReactNode; onClick?: () => void; kind?: "primary" | "dark" | "outline" | "danger" | "ghost"; disabled?: boolean; type?: "button" | "submit"; className?: string; small?: boolean;
}) {
  const k = {
    primary: "bg-sun-400 text-deep-900 hover:bg-sun-300",
    dark: "bg-deep-900 text-white hover:bg-deep-800",
    outline: "bg-white text-deep-900 ring-1 ring-deep-900/20 hover:ring-deep-900",
    danger: "bg-white text-red-700 ring-1 ring-red-300 hover:bg-red-50",
    ghost: "text-deep-900 hover:bg-deep-900/5",
  }[kind];
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${small ? "min-h-9 px-3.5 text-sm" : "min-h-11 px-5 text-sm"} ${k} ${className}`}>
      {children}
    </button>
  );
}

export function Alert({ kind = "error", children }: { kind?: "error" | "info" | "ok"; children: ReactNode }) {
  const t = kind === "error" ? "bg-red-50 text-red-800 ring-red-200" : kind === "ok" ? "bg-sea-300/30 text-sea-700 ring-sea-500/30" : "bg-sun-300/40 text-deep-900 ring-sun-500/40";
  return <div role={kind === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm font-medium ring-1 ${t}`}>{children}</div>;
}

export function Spinner({ className = "" }: { className?: string }) {
  return <span className={`inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} aria-hidden="true" />;
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <div className="flex items-center justify-center gap-3 p-10 text-muted"><Spinner /> {label}</div>;
}

/** Slide-over panel (full screen on phones). Escape closes it; focus moves into it. */
export function Drawer({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <button aria-label="Close" className="absolute inset-0 bg-deep-950/40" onClick={onClose} />
      <div ref={ref} tabIndex={-1} className="relative flex h-full w-full max-w-xl flex-col bg-sand-50 shadow-lift outline-none">
        <div className="flex items-start justify-between gap-3 border-b border-sand-200 bg-white px-5 py-4">
          <div className="min-w-0">{title}</div>
          <button onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-deep-900/5" aria-label="Close"><X size={20} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="border-t border-sand-200 bg-white px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold text-deep-900">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputCls = "w-full rounded-xl bg-white px-3.5 py-2.5 text-base ring-1 ring-deep-900/15 focus:ring-2 focus:ring-sea-400 focus:outline-none";
export const inlineInputCls = inputCls.replace("w-full ", "");
