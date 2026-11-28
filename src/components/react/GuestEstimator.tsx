import { useState } from "react";
import { Minus, Plus } from "lucide-react";

type Props = { rate: number; included: number; fee: number; max: number };
const peso = (n: number) => `₱${n.toLocaleString("en-PH")}`;

/** Quick estimate on the cottage page. The booking page recalculates everything on the server. */
export default function GuestEstimator({ rate, included, fee, max }: Props) {
  const [guests, setGuests] = useState(included);
  const extra = Math.max(0, guests - included);
  const total = rate + extra * fee;
  const set = (n: number) => setGuests(Math.min(max, Math.max(1, n)));
  return (
    <div className="rounded-2xl bg-foam-50 p-5 ring-1 ring-deep-900/5">
      <div className="flex items-center justify-between gap-4">
        <label htmlFor="est-guests" className="text-sm font-bold text-deep-900">How many guests?</label>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => set(guests - 1)} aria-label="Fewer guests" className="grid size-10 place-items-center rounded-full bg-white ring-1 ring-deep-900/10 hover:ring-sea-400"><Minus size={16} /></button>
          <input id="est-guests" inputMode="numeric" value={guests} onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")) || 1)}
            className="w-14 rounded-lg bg-white py-2 text-center font-display text-xl font-semibold ring-1 ring-deep-900/10" />
          <button type="button" onClick={() => set(guests + 1)} aria-label="More guests" className="grid size-10 place-items-center rounded-full bg-white ring-1 ring-deep-900/10 hover:ring-sea-400"><Plus size={16} /></button>
        </div>
      </div>
      <dl className="mt-4 space-y-1.5 text-sm" aria-live="polite">
        <div className="flex justify-between"><dt className="text-muted">Overnight rate ({included} guests)</dt><dd className="font-semibold">{peso(rate)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">{extra} additional guest{extra === 1 ? "" : "s"} × {peso(fee)}</dt><dd className="font-semibold">{peso(extra * fee)}</dd></div>
        <div className="flex justify-between border-t border-deep-900/10 pt-2 text-base"><dt className="font-bold">Estimated cottage total</dt><dd className="font-display text-xl font-bold">{peso(total)}</dd></div>
      </dl>
      {extra > 0 && <p className="mt-3 text-xs text-sea-700">Additional guests are subject to our confirmation.</p>}
    </div>
  );
}
