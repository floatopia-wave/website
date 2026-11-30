import { useCallback, useEffect, useState } from "react";
import { CalendarRange, Pencil, Plus, TicketPercent, Trash2 } from "lucide-react";
import type { CouponInput, CouponRange, StaffCoupon } from "@/lib/staff-types";
import { couponLabel, normalizeCouponCode } from "@/lib/booking-rules";
import { addDays, api, fmtDate, fmtDateTime, manilaToday } from "./lib";
import { Alert, Button, Card, Drawer, Field, inputCls, Loading, Spinner } from "./ui";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Dec 1–3, 2026", "Dec 5, 2026" or "Dec 30, 2026 – Jan 2, 2027". */
export function fmtRange(r: CouponRange) {
  if (r.from === r.to) return fmtDate(r.from, { weekday: false });
  const [fy, fm, fd] = r.from.split("-").map(Number) as [number, number, number];
  const [ty, tm, td] = r.to.split("-").map(Number) as [number, number, number];
  if (fy === ty && fm === tm) return `${MONTHS[fm - 1]} ${fd}–${td}, ${fy}`;
  if (fy === ty) return `${MONTHS[fm - 1]} ${fd} – ${MONTHS[tm - 1]} ${td}, ${fy}`;
  return `${fmtDate(r.from, { weekday: false })} – ${fmtDate(r.to, { weekday: false })}`;
}

function state(c: StaffCoupon, today: string): { label: string; tone: string } {
  if (!c.active) return { label: "Disabled", tone: "bg-deep-900/5 text-muted ring-deep-900/15" };
  if (c.ranges.every((r) => r.to < today)) return { label: "Expired", tone: "bg-deep-900/5 text-muted ring-deep-900/15" };
  return { label: "Active", tone: "bg-sea-300/50 text-sea-700 ring-sea-500/40" };
}

export default function Coupons() {
  const [data, setData] = useState<{ coupons: StaffCoupon[]; today: string } | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<CouponInput | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try { setData(await api<{ coupons: StaffCoupon[]; today: string }>("/api/staff/coupons")); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const put = (c: StaffCoupon) => setData((d) => d && { ...d, coupons: d.coupons.some((x) => x.code === c.code) ? d.coupons.map((x) => (x.code === c.code ? c : x)) : [...d.coupons, c] });

  const toggle = async (c: StaffCoupon) => {
    if (c.active && !confirm(`Disable ${c.code}? Guests won't be able to use it. Bookings that already used it keep their discount.`)) return;
    setBusy(c.code); setNotice(""); setError("");
    try {
      const r = await api<{ coupon: StaffCoupon }>("/api/staff/coupons", { method: "POST", body: { ...c, isNew: false, active: !c.active } });
      put(r.coupon);
      setNotice(`${c.code} is now ${r.coupon.active ? "on" : "off"}.`);
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  if (!data) return error ? <Alert>{error} <button className="ml-2 font-bold underline" onClick={() => void load()}>Try again</button></Alert> : <Loading label="Loading coupons…" />;
  const today = data.today || manilaToday();
  const list = [...data.coupons].sort((a, b) => Number(state(a, today).label !== "Active") - Number(state(b, today).label !== "Active") || a.code.localeCompare(b.code));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Coupons</h1>
        <Button kind="dark" small onClick={() => { setNotice(""); setEditing({ isNew: true, code: "", type: "percent", value: 10, ranges: [{ from: today, to: today }], active: true, note: "" }); }}><Plus size={16} /> New coupon</Button>
      </div>
      <p className="text-sm text-muted">Guests type the code on the summary step of the booking page. A code only works when the booking date falls inside one of its date ranges, and the discount comes off the whole booking.</p>
      {error && <Alert>{error}</Alert>}
      {notice && <Alert kind="ok">{notice}</Alert>}

      {!list.length ? (
        <Card className="p-8 text-center">
          <TicketPercent className="mx-auto text-sea-600" />
          <p className="mt-2 font-bold">No coupons yet</p>
          <p className="text-sm text-muted">Make one for a promo, a holiday or a returning group.</p>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((c) => {
            const st = state(c, today);
            return (
              <Card key={c.code} className={`p-4 ${st.label === "Active" ? "" : "opacity-75"}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-lg font-bold tracking-wide">{c.code}</div>
                    <div className="text-sm font-bold text-sea-700">{couponLabel(c)}</div>
                  </div>
                  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${st.tone}`}>{st.label}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {c.ranges.map((r) => (
                    <span key={r.from + r.to} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${r.to < today ? "text-muted ring-sand-200 line-through" : "bg-foam-100 text-deep-900 ring-sea-500/20"}`}>
                      <CalendarRange size={12} />{fmtRange(r)}
                    </span>
                  ))}
                </div>
                {c.note && <p className="mt-2 text-sm text-muted">{c.note}</p>}
                <div className="mt-3 text-xs text-muted">Used in {c.uses} booking{c.uses === 1 ? "" : "s"}{c.updatedBy ? ` · last changed by ${c.updatedBy}${c.updatedAt ? `, ${fmtDateTime(c.updatedAt)}` : ""}` : ""}</div>
                <div className="mt-3 flex gap-2">
                  <Button kind="outline" small onClick={() => { setNotice(""); setEditing({ ...c, isNew: false }); }}><Pencil size={14} /> Edit</Button>
                  <Button kind={c.active ? "danger" : "outline"} small disabled={busy === c.code} onClick={() => void toggle(c)}>{busy === c.code ? <Spinner /> : null}{c.active ? "Disable" : "Turn on"}</Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {editing && (
        <CouponForm initial={editing} today={today} onClose={() => setEditing(null)}
          onSaved={(c, isNew) => { put(c); setEditing(null); setNotice(isNew ? `${c.code} is ready. Guests can use it for ${c.ranges.map(fmtRange).join(", ")}.` : `${c.code} saved.`); }} />
      )}
    </div>
  );
}

function CouponForm({ initial, today, onClose, onSaved }: { initial: CouponInput; today: string; onClose: () => void; onSaved: (c: StaffCoupon, isNew: boolean) => void }) {
  const [f, setF] = useState(initial);
  const [value, setValue] = useState(String(initial.value));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (p: Partial<CouponInput>) => setF((x) => ({ ...x, ...p }));
  const setRange = (i: number, p: Partial<CouponRange>) => set({
    ranges: f.ranges.map((r, j) => {
      if (j !== i) return r;
      const n = { ...r, ...p };
      // Moving the start past the end drags the end along, so a one-day range stays one tap.
      if (p.from && n.to < p.from) n.to = p.from;
      return n;
    }),
  });
  const addRange = () => {
    const last = f.ranges[f.ranges.length - 1];
    const start = last ? addDays(last.to, 1) : today;
    set({ ranges: [...f.ranges, { from: start, to: start }] });
  };

  const save = async () => {
    setError("");
    const code = normalizeCouponCode(f.code);
    if (!/^[A-Z0-9-]{3,20}$/.test(code)) return setError("Use 3 to 20 letters, numbers or dashes for the code, e.g. DEC10.");
    const v = Number(value);
    if (!Number.isInteger(v) || v < 1 || (f.type === "percent" && v > 100)) return setError(f.type === "percent" ? "Percent off must be a whole number from 1 to 100." : "Enter the pesos to take off, e.g. 500.");
    if (!f.ranges.length) return setError("Add at least one date range.");
    const bad = f.ranges.findIndex((r) => !r.from || !r.to || r.to < r.from);
    if (bad >= 0) return setError(`Check the dates in range ${bad + 1}.`);
    setBusy(true);
    try {
      const r = await api<{ coupon: StaffCoupon }>("/api/staff/coupons", { method: "POST", body: { ...f, code, value: v } });
      onSaved(r.coupon, f.isNew);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Drawer open onClose={onClose}
      title={<h2 className="font-display text-xl font-semibold">{f.isNew ? "New coupon" : `Edit ${f.code}`}</h2>}
      footer={<div className="flex gap-2"><Button kind="dark" className="flex-1" disabled={busy} onClick={() => void save()}>{busy ? <><Spinner /> Saving…</> : f.isNew ? "Create coupon" : "Save changes"}</Button><Button kind="outline" onClick={onClose}>Cancel</Button></div>}>
      <div className="space-y-5">
        {error && <Alert>{error}</Alert>}
        <Field label="Code" hint={f.isNew ? "What guests type. Letters, numbers and dashes. Not case-sensitive." : "A code can't be renamed. Make a new coupon for a different code."}>
          <input className={`${inputCls} font-mono uppercase`} value={f.code} disabled={!f.isNew} maxLength={20} autoCapitalize="characters" spellCheck={false} placeholder="DEC10"
            onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Discount">
            <select className={inputCls} value={f.type} onChange={(e) => set({ type: e.target.value as CouponInput["type"] })}>
              <option value="percent">Percent off (%)</option>
              <option value="fixed">Peso off (₱)</option>
            </select>
          </Field>
          <Field label={f.type === "percent" ? "Percent" : "Pesos"}>
            <input className={inputCls} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ""))} />
          </Field>
        </div>
        <p className="-mt-2 text-xs text-muted">Taken off the whole booking: cottage, extra guests and rentals. It never goes below ₱0.</p>

        <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-sand-200">
          <div>
            <h3 className="font-bold">Booking dates it works for</h3>
            <p className="text-xs text-muted">The date the guest is coming, not the day they book. Add as many ranges as you like. For one day, use the same date twice.</p>
          </div>
          {f.ranges.map((r, i) => (
            <div key={i} className="flex items-end gap-2">
              <label className="block min-w-0 flex-1"><span className="mb-1 block text-xs font-bold">From</span>
                <input type="date" className={inputCls} value={r.from} onChange={(e) => setRange(i, { from: e.target.value })} /></label>
              <label className="block min-w-0 flex-1"><span className="mb-1 block text-xs font-bold">To</span>
                <input type="date" className={inputCls} value={r.to} min={r.from} onChange={(e) => setRange(i, { to: e.target.value })} /></label>
              <button type="button" onClick={() => set({ ranges: f.ranges.filter((_, j) => j !== i) })} disabled={f.ranges.length === 1}
                className="grid size-11 shrink-0 place-items-center rounded-full text-red-700 hover:bg-red-50 disabled:opacity-30" aria-label={`Remove range ${i + 1}`}><Trash2 size={18} /></button>
            </div>
          ))}
          <Button kind="outline" small onClick={addRange} disabled={f.ranges.length >= 30}><Plus size={14} /> Add another date range</Button>
          {f.ranges.every((r) => r.from && r.to && r.to >= r.from) && (
            <p className="rounded-lg bg-foam-100 p-3 text-sm">Works for bookings on <b>{[...f.ranges].sort((a, b) => a.from.localeCompare(b.from)).map(fmtRange).join(", ")}</b>.</p>
          )}
        </section>

        <Field label="Note (optional)" hint="Only staff see this, e.g. who it's for.">
          <input className={inputCls} maxLength={120} value={f.note} onChange={(e) => set({ note: e.target.value })} />
        </Field>
        <label className="flex cursor-pointer items-center gap-3 text-sm font-bold">
          <input type="checkbox" className="size-5 accent-deep-900" checked={f.active} onChange={(e) => set({ active: e.target.checked })} />
          Guests can use this code
        </label>
      </div>
    </Drawer>
  );
}
