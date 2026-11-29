import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { dayStatus, type DayStatus } from "@/lib/booking-rules";

type Props = {
  today: string;
  taken: Record<string, number>;
  cottages: number;
  selected: string;
  onSelect: (ymd: string) => void;
  monthsAhead?: number;
  /** "public" is the read-only calendar on the home and cottage pages: no "your date" swatch, plain open / 1 left / full wording. */
  variant?: "booking" | "public";
};

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ymd = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

const styles: Record<DayStatus, string> = {
  available: "bg-white text-deep-900 ring-1 ring-deep-900/10 hover:ring-2 hover:ring-sea-400",
  partial: "bg-sun-300/45 text-deep-900 ring-1 ring-sun-500/40 hover:ring-2 hover:ring-sun-500",
  full: "bg-deep-900/[0.06] text-deep-900/45 line-through cursor-not-allowed",
  past: "text-deep-900/30 cursor-not-allowed",
};
const label: Record<DayStatus, string> = { available: "available", partial: "1 cottage left", full: "fully booked", past: "past date" };

export default function Calendar({ today, taken, cottages, selected, onSelect, monthsAhead = 9, variant = "booking" }: Props) {
  const [ty, tm] = today.split("-").map(Number) as [number, number];
  const [offset, setOffset] = useState(() => {
    if (!selected) {
      // Public calendar near the end of a month: open on next month so guests see real choices first.
      const left = new Date(Date.UTC(ty, tm, 0)).getUTCDate() - Number(today.slice(8, 10)) + 1;
      return variant === "public" && left < 7 ? 1 : 0;
    }
    const [sy, sm] = selected.split("-").map(Number) as [number, number];
    return Math.max(0, (sy - ty) * 12 + (sm - tm));
  });
  const y = ty + Math.floor((tm - 1 + offset) / 12);
  const m = (tm - 1 + offset) % 12;
  const monthName = new Date(Date.UTC(y, m, 1)).toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });
  const cells = useMemo(() => {
    const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)] as (number | null)[];
  }, [y, m]);

  const partialLabel = cottages > 2 ? "some left" : "1 left";
  return (
    <div>
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setOffset((o) => Math.max(0, o - 1))} disabled={offset === 0}
          className="grid size-11 place-items-center rounded-full ring-1 ring-deep-900/10 transition hover:bg-foam-100 disabled:opacity-30" aria-label="Previous month">
          <ChevronLeft size={20} />
        </button>
        <h3 className="font-display text-xl font-semibold" aria-live="polite">{monthName}</h3>
        <button type="button" onClick={() => setOffset((o) => Math.min(monthsAhead, o + 1))} disabled={offset >= monthsAhead}
          className="grid size-11 place-items-center rounded-full ring-1 ring-deep-900/10 transition hover:bg-foam-100 disabled:opacity-30" aria-label="Next month">
          <ChevronRight size={20} />
        </button>
      </div>

      <div className="mt-5 grid grid-cols-7 gap-1.5 text-center sm:gap-2" role="grid" aria-label={`Availability for ${monthName}`}>
        {WEEK.map((d) => <div key={d} className="pb-1 text-xs font-bold uppercase tracking-[0.08em] text-muted" role="columnheader">{d}</div>)}
        {cells.map((d, i) => {
          if (d === null) return <div key={`e${i}`} />;
          const key = ymd(y, m, d);
          const st = dayStatus(key, taken, cottages, today);
          const isSel = key === selected;
          const disabled = st === "full" || st === "past";
          return (
            <button
              key={key}
              type="button"
              role="gridcell"
              disabled={disabled}
              aria-pressed={isSel}
              aria-label={`${new Date(Date.UTC(y, m, d)).toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })}, ${st === "partial" ? partialLabel : label[st]}`}
              onClick={() => onSelect(key)}
              className={`relative flex min-h-12 flex-col sm:aspect-square sm:min-h-0 items-center justify-center rounded-xl text-sm font-semibold transition sm:text-base ${isSel ? "bg-deep-900 text-white ring-2 ring-deep-900" : styles[st]} ${key === today && !isSel ? "font-extrabold underline decoration-sea-400 decoration-2 underline-offset-4" : ""}`}
            >
              {d}
              {st === "partial" && !isSel && <span aria-hidden="true" className="absolute bottom-1.5 size-1.5 rounded-full bg-sun-500 sm:hidden" />}
              {st === "partial" && !isSel && <span className="absolute bottom-1 hidden text-[0.6rem] font-bold uppercase tracking-wide text-deep-900/75 sm:block">{partialLabel}</span>}
            </button>
          );
        })}
      </div>

      <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-muted">
        <li className="flex items-center gap-2"><span className="size-3.5 rounded bg-white ring-1 ring-deep-900/20" />{variant === "public" ? "Open" : "Available"}</li>
        <li className="flex items-center gap-2"><span className="size-3.5 rounded bg-sun-300/60 ring-1 ring-sun-500/40" />{variant === "public" ? (cottages > 2 ? "Some cottages left" : "1 cottage left") : "Partly booked"}</li>
        <li className="flex items-center gap-2"><span className="size-3.5 rounded bg-deep-900/10" />{variant === "public" ? "Full" : "Fully booked"}</li>
        {variant === "booking" && <li className="flex items-center gap-2"><span className="size-3.5 rounded bg-deep-900" />Your date</li>}
      </ul>
    </div>
  );
}
