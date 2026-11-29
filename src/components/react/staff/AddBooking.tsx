import { useMemo, useState } from "react";

type FormEvent = { preventDefault(): void };
import { AlertTriangle, MessageCircle, Phone, Footprints, PenLine } from "lucide-react";
import { expected, type BookingsResponse, type ManualBookingResult, type StaffBooking } from "@/lib/staff-types";
import { api, ApiError, fmtDate, peso } from "./lib";
import { Alert, Button, Drawer, Field, inputCls, Spinner } from "./ui";

const SOURCE_ICONS: Record<string, typeof Phone> = { Phone, Messenger: MessageCircle, "Walk-in": Footprints, Other: PenLine };

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `m-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

/**
 * "Add booking" for bookings taken by phone, Messenger or at the dock. Saves into the same website bookings
 * sheet, so the date is counted everywhere (website availability, this page, Google Calendar).
 */
export default function AddBooking({ data, initialDate, onClose, onSaved }: {
  data: BookingsResponse; initialDate?: string; onClose: () => void; onSaved: (b: StaffBooking | undefined, r: ManualBookingResult) => void;
}) {
  const s = data.settings;
  const ready = s.rate != null && Array.isArray(s.sources);
  const sources = s.sources ?? ["Phone", "Messenger", "Walk-in", "Other"];
  const methods = s.paymentMethods ?? ["GCash", "Cash", "Other"];
  const rentalsCfg = s.rentals ?? [];
  const rate = s.rate ?? 4500, included = s.includedGuests ?? 25, extraFee = s.extraGuestFee ?? 100, maxGuests = s.maxGuests ?? 45;

  const [submissionId] = useState(newId);
  const [source, setSource] = useState("");
  const [date, setDate] = useState(initialDate ?? s.today);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [facebook, setFacebook] = useState("");
  const [guests, setGuests] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [paid, setPaid] = useState("");
  const [method, setMethod] = useState("");
  const [payRef, setPayRef] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [full, setFull] = useState<{ taken: number; cottages: number } | null>(null);

  const g = Math.floor(Number(guests)) || 0;
  const extra = Math.max(0, g - included);
  const lines = rentalsCfg.filter((r) => (qty[r.id] ?? 0) > 0).map((r) => ({ ...r, qty: qty[r.id]!, amount: r.price * qty[r.id]! }));
  const total = rate + extra * extraFee + lines.reduce((t, l) => t + l.amount, 0);
  const paidNum = paid === "" ? 0 : Number(paid);

  // What this page already knows about the date. The backend re-checks (it also counts blocked dates).
  const sameDay = useMemo(() => data.bookings.filter((b) => b.date === date && expected(b)), [data.bookings, date]);
  const looksFull = sameDay.length >= s.cottages;

  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setError(""); };

  async function submit(allowOverbook: boolean) {
    setError("");
    if (!source) return setError("Choose where the booking came from: Phone, Messenger, Walk-in or Other.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Choose the booking date.");
    if (name.trim().length < 2) return setError("Enter the guest's name.");
    if (!(g >= 1 && g <= maxGuests)) return setError(`Guests must be between 1 and ${maxGuests}.`);
    if (!(paidNum >= 0 && paidNum <= total)) return setError(`Downpayment must be between ₱0 and the total (${peso(total)}).`);
    if (paidNum > 0 && !method) return setError("Choose how the downpayment was paid.");
    setBusy(true);
    try {
      const r = await api<ManualBookingResult>("/api/staff/manual", {
        method: "POST",
        body: {
          submissionId, date, name: name.trim(), mobile: mobile.trim(), facebook: facebook.trim(), guests: g,
          rentals: lines.map((l) => ({ id: l.id, qty: l.qty })), source, amountPaid: paidNum,
          paymentMethod: paidNum > 0 ? method : "", paymentReference: paidNum > 0 ? payRef.trim() : "", notes: notes.trim(), allowOverbook,
        },
      });
      onSaved(r.booking, r);
    } catch (err) {
      const e = err as ApiError;
      if (e.code === "date_full") {
        setFull({ taken: Number(e.body?.taken) || sameDay.length, cottages: Number(e.body?.cottages) || s.cottages });
      } else {
        setError(e.message);
      }
    } finally {
      setBusy(false);
    }
  }

  const onSubmit = (e: FormEvent) => { e.preventDefault(); if (!busy) void submit(false); };

  return (
    <Drawer open onClose={onClose}
      title={<><h2 className="font-display text-xl font-semibold">Add booking</h2><div className="mt-0.5 text-xs text-muted">For bookings taken by phone, Messenger or at the dock</div></>}
      footer={full ? (
        <div className="space-y-2">
          <p className="flex items-start gap-2 text-sm font-semibold text-red-800"><AlertTriangle size={18} className="mt-0.5 shrink-0" />
            {fmtDate(date)} already has {full.taken} of {full.cottages} cottages taken. Saving makes it {full.taken + 1} groups on that day.</p>
          <div className="flex gap-2">
            <Button kind="danger" className="flex-1" disabled={busy} onClick={() => void submit(true)}>{busy ? <Spinner /> : null} Save anyway</Button>
            <Button kind="outline" disabled={busy} onClick={() => setFull(null)}>Change date</Button>
          </div>
        </div>
      ) : (
        <Button kind="dark" className="w-full" disabled={busy || !ready} onClick={() => { if (!busy) void submit(false); }}>
          {busy ? <><Spinner /> Saving…</> : `Save booking · ${peso(total)}`}
        </Button>
      )}>
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {!ready && <Alert>The booking script needs updating before this form can be used. Ask the owner to paste the new script and deploy a new version.</Alert>}

        <fieldset>
          <legend className="mb-1.5 block text-sm font-bold text-deep-900">Booking came from</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {sources.map((x) => {
              const Icon = SOURCE_ICONS[x] ?? PenLine;
              return (
                <button key={x} type="button" onClick={() => change(setSource)(x)} aria-pressed={source === x}
                  className={`flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold ring-1 transition ${source === x ? "bg-deep-900 text-white ring-deep-900" : "bg-white text-deep-900 ring-deep-900/15 hover:ring-deep-900/40"}`}>
                  <Icon size={16} /> {x}
                </button>
              );
            })}
          </div>
        </fieldset>

        <section className="space-y-2">
          <Field label="Date">
            <input className={inputCls} type="date" required value={date} onChange={(e) => { change(setDate)(e.target.value); setFull(null); }} />
          </Field>
          {/^\d{4}-\d{2}-\d{2}$/.test(date) && (
            <div className={`rounded-xl px-3.5 py-2.5 text-sm ring-1 ${looksFull ? "bg-red-50 text-red-800 ring-red-200" : "bg-white text-deep-900 ring-sand-200"}`}>
              <div className="font-bold">{looksFull ? <AlertTriangle size={14} className="mr-1 inline" /> : null}
                {fmtDate(date)}: {sameDay.length} of {s.cottages} cottages taken{looksFull ? ". You can still save, it will ask you first." : ""}</div>
              {sameDay.length > 0 && <ul className="mt-1 text-xs text-muted">{sameDay.map((b) => <li key={b.reference}>{b.name || "No name"} · {b.status || "no status"}{b.source && b.source !== "website" ? ` · ${b.source}` : ""}</li>)}</ul>}
              {date < s.today && <div className="mt-1 text-xs font-semibold">This date has passed. That's fine for keeping records.</div>}
            </div>
          )}
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Guest name"><input className={inputCls} required autoComplete="off" maxLength={80} value={name} onChange={(e) => change(setName)(e.target.value)} /></Field></div>
          <Field label="Mobile" hint="Optional"><input className={inputCls} type="tel" inputMode="tel" autoComplete="off" maxLength={20} placeholder="09XX XXX XXXX" value={mobile} onChange={(e) => change(setMobile)(e.target.value)} /></Field>
          <Field label="Facebook / Messenger name" hint="Optional"><input className={inputCls} autoComplete="off" maxLength={300} value={facebook} onChange={(e) => change(setFacebook)(e.target.value)} /></Field>
          <Field label="Guests" hint={`₱${rate.toLocaleString("en-PH")} covers up to ${included}. ₱${extraFee} for each extra guest. Max ${maxGuests}.`}>
            <input className={inputCls} type="number" inputMode="numeric" min={1} max={maxGuests} required value={guests} onChange={(e) => change(setGuests)(e.target.value)} />
          </Field>
        </section>

        {rentalsCfg.length > 0 && (
          <section>
            <div className="mb-1.5 text-sm font-bold text-deep-900">Rentals <span className="font-normal text-muted">(optional)</span></div>
            <div className="divide-y divide-sand-200 rounded-xl bg-white ring-1 ring-sand-200">
              {rentalsCfg.map((r) => (
                <label key={r.id} className="flex items-center gap-3 px-3.5 py-2">
                  <span className="min-w-0 flex-1 text-sm"><span className="font-semibold">{r.name}</span> <span className="text-muted">· {peso(r.price)}{r.unit ? ` / ${r.unit}` : ""}</span></span>
                  <input className="w-20 rounded-lg bg-white px-2 py-1.5 text-right ring-1 ring-deep-900/15 focus:ring-2 focus:ring-sea-400 focus:outline-none" type="number" inputMode="numeric" min={0} max={r.maxQty}
                    aria-label={`${r.name} quantity`} value={qty[r.id] ?? ""} placeholder="0"
                    onChange={(e) => { const n = Math.max(0, Math.min(r.maxQty, Math.floor(Number(e.target.value)) || 0)); setQty((q) => ({ ...q, [r.id]: n })); setError(""); }} />
                </label>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-2xl bg-white p-4 ring-1 ring-sand-200">
          <h3 className="mb-2 font-bold">Price</h3>
          <dl className="space-y-1 text-sm">
            <Line k={`Cottage, day use (up to ${included})`} v={peso(rate)} />
            {extra > 0 && <Line k={`Extra guests × ${extra}`} v={peso(extra * extraFee)} />}
            {lines.map((l) => <Line key={l.id} k={`${l.name} × ${l.qty}`} v={peso(l.amount)} />)}
            <div className="my-2 border-t border-sand-200" />
            <Line k="Total" v={peso(total)} strong />
            <Line k="Balance on the day" v={peso(Math.max(0, total - (paidNum || 0)))} strong />
          </dl>
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <Field label="Downpayment received (₱)" hint="Leave blank if nothing was paid yet.">
            <input className={inputCls} type="number" inputMode="decimal" min={0} max={total} step="any" value={paid} placeholder="0" onChange={(e) => change(setPaid)(e.target.value)} />
          </Field>
          {paidNum > 0 && (
            <Field label="Paid via">
              <select className={inputCls} value={method} onChange={(e) => change(setMethod)(e.target.value)}>
                <option value="">Choose…</option>
                {methods.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </Field>
          )}
          {paidNum > 0 && method && method !== "Cash" && (
            <div className="sm:col-span-2"><Field label="Transaction / reference number" hint="Optional"><input className={inputCls} autoComplete="off" maxLength={60} value={payRef} onChange={(e) => change(setPayRef)(e.target.value)} /></Field></div>
          )}
        </section>

        <Field label="Notes" hint="Only staff see these. E.g. birthday, arriving late, who took the call.">
          <textarea className={`${inputCls} min-h-20`} maxLength={2000} value={notes} onChange={(e) => change(setNotes)(e.target.value)} />
        </Field>

        {error && <Alert>{error}</Alert>}
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Drawer>
  );
}

function Line({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return <div className={`flex justify-between gap-4 ${strong ? "font-bold" : ""}`}><dt>{k}</dt><dd className="whitespace-nowrap">{v}</dd></div>;
}
