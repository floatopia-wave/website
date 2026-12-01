import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ImageDown, Plus, Receipt, Share2, Trash2, X } from "lucide-react";
import { rentals as siteRentals } from "@/config/pricing";
import { expected, fromCalendar, type BookingsResponse, type StaffBooking } from "@/lib/staff-types";
import {
  drawReceipt, EDEN_LABEL, lineId, pesoCents, receiptFileName, receiptFromBooking, blankReceipt, receiptPdf, receiptPng, receiptTotals, saveBlob, balanceLabel,
  type ReceiptData, type ReceiptLine, type ReceiptLineKind,
} from "./receipt";
import { Alert, Button, Field, inputCls, Spinner } from "./ui";

type Props = { booking: StaffBooking | null; data: BookingsResponse; onClose: () => void };

/** The guest's group number on their day, counted the same way as the dock manifest. */
function groupNumber(data: BookingsResponse, b: StaffBooking | null, date: string) {
  const day = data.bookings.filter((x) => x.date === date && expected(x))
    .sort((a, c) => Number(fromCalendar(c)) - Number(fromCalendar(a)) || a.createdAt.localeCompare(c.createdAt));
  const i = b ? day.findIndex((x) => x.reference === b.reference) : -1;
  return i >= 0 ? i + 1 : day.length + 1;
}

/** Staff fill in the guest's final receipt after their day, then save it as a PDF or picture to send. */
export default function ReceiptMaker({ booking, data, onClose }: Props) {
  const rentals = data.settings.rentals;
  const [r, setR] = useState<ReceiptData>(() => {
    const now = data.settings.today;
    // Dated the guest's day when made on or after it; today otherwise.
    const today = booking && /^\d{4}-\d{2}-\d{2}$/.test(booking.date) && booking.date <= now ? booking.date : now;
    const staff = data.user.name || data.user.email;
    const groupNo = groupNumber(data, booking, today);
    const base = booking ? receiptFromBooking(booking, { today, staff, groupNo }) : blankReceipt({ today, staff, groupNo });
    return { ...base, lines: [...base.lines, { id: lineId(), kind: "food", label: EDEN_LABEL, amount: 0 }, { id: lineId(), kind: "other", label: "", amount: 0 }] };
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const t = receiptTotals(r);

  const options = useMemo(() => (rentals?.length ? rentals : siteRentals).map((x) => ({ id: x.id, name: x.name, price: x.price })), [rentals]);
  const canShare = typeof navigator !== "undefined" && "canShare" in navigator;

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("keydown", onKey, true); prev?.focus?.(); };
  }, [onClose]);

  // Redraw the preview as staff type (slightly delayed so typing stays smooth on phones).
  useEffect(() => {
    const id = setTimeout(() => {
      canvas.current ??= document.createElement("canvas");
      drawReceipt(canvas.current, r);
      setPreview(canvas.current.toDataURL("image/png"));
    }, 150);
    return () => clearTimeout(id);
  }, [r]);

  const set = (patch: Partial<ReceiptData>) => setR((x) => ({ ...x, ...patch }));
  const setLine = (id: string, patch: Partial<ReceiptLine>) => setR((x) => ({ ...x, lines: x.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
  const removeLine = (id: string) => setR((x) => ({ ...x, lines: x.lines.filter((l) => l.id !== id) }));
  const addLine = (kind: ReceiptLineKind, label = "", amount = 0) => setR((x) => {
    // Keep each kind together, in the order cottage, add-ons, food, others.
    const order: ReceiptLineKind[] = ["cottage", "addon", "food", "other"];
    const line = { id: lineId(), kind, label, amount };
    const at = x.lines.findIndex((l) => order.indexOf(l.kind) > order.indexOf(kind));
    return { ...x, lines: at < 0 ? [...x.lines, line] : [...x.lines.slice(0, at), line, ...x.lines.slice(at)] };
  });
  const eden = r.lines.find((l) => l.kind === "food");
  const of = (k: ReceiptLineKind) => r.lines.filter((l) => l.kind === k);

  const render = () => {
    canvas.current ??= document.createElement("canvas");
    drawReceipt(canvas.current, r);
    return canvas.current;
  };
  const check = () => {
    if (!r.renter.trim()) { setError("Type the guest's name first."); return false; }
    if (!t.total) { setError("Add at least one charge with an amount."); return false; }
    setError("");
    return true;
  };
  const run = async (label: string, fn: () => Promise<void>) => {
    if (!check()) return;
    setBusy(label);
    try { await fn(); } catch (err) { if ((err as Error).name !== "AbortError") setError((err as Error).message || "Couldn't make the receipt."); } finally { setBusy(null); }
  };
  const pdf = () => run("pdf", async () => saveBlob(await receiptPdf(render(), r), `${receiptFileName(r)}.pdf`));
  const png = () => run("png", async () => saveBlob(await receiptPng(render()), `${receiptFileName(r)}.png`));
  const share = () => run("share", async () => {
    const c = render();
    const files = [new File([await receiptPdf(c, r)], `${receiptFileName(r)}.pdf`, { type: "application/pdf" })];
    const img = [new File([await receiptPng(c)], `${receiptFileName(r)}.png`, { type: "image/png" })];
    const pick = navigator.canShare?.({ files }) ? files : navigator.canShare?.({ files: img }) ? img : null;
    if (!pick) { saveBlob(files[0]!, files[0]!.name); return; }
    await navigator.share({ files: pick, title: `Floatopia Waves receipt ${r.receiptNo}` });
  });

  return (
    <div className="fixed inset-0 z-[60] flex items-stretch justify-center bg-deep-950/50 sm:p-4" role="dialog" aria-modal="true" aria-label="Guest receipt">
      <div ref={dialog} tabIndex={-1} className="flex w-full max-w-5xl flex-col overflow-hidden bg-sand-50 shadow-lift outline-none sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-sand-200 bg-white px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><Receipt size={20} className="text-sea-700" /> Guest receipt</h2>
            <p className="text-xs text-muted">Check the charges from today, add food and extras, then save it to send to the guest.</p>
          </div>
          <button onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-deep-900/5" aria-label="Close"><X size={20} /></button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="grid gap-5 p-5 lg:grid-cols-[1fr_minmax(0,400px)]">
            <div className="space-y-4">
              <section className="grid gap-3 rounded-2xl bg-white p-4 ring-1 ring-sand-200 sm:grid-cols-2">
                <Field label="Received from (guest)"><input className={inputCls} value={r.renter} maxLength={80} onChange={(e) => set({ renter: e.target.value })} /></Field>
                <Field label="Received by (staff)"><input className={inputCls} value={r.staff} maxLength={80} onChange={(e) => set({ staff: e.target.value })} /></Field>
                <Field label="Receipt no."><input className={`${inputCls} font-mono`} value={r.receiptNo} maxLength={40} onChange={(e) => set({ receiptNo: e.target.value })} /></Field>
                <Field label="Date"><input className={inputCls} type="date" value={r.date} onChange={(e) => e.target.value && set({ date: e.target.value })} /></Field>
              </section>

              <section className="space-y-2 rounded-2xl bg-white p-4 ring-1 ring-sand-200">
                <h3 className="font-bold">Cottage</h3>
                {of("cottage").map((l) => <LineRow key={l.id} line={l} onChange={setLine} onRemove={removeLine} />)}
                <Button kind="ghost" small onClick={() => addLine("cottage")}><Plus size={16} /> Add cottage line</Button>
              </section>

              <section className="space-y-2 rounded-2xl bg-white p-4 ring-1 ring-sand-200">
                <h3 className="font-bold">Add-ons</h3>
                {!of("addon").length && <p className="text-sm text-muted">No add-ons yet.</p>}
                {of("addon").map((l) => <LineRow key={l.id} line={l} onChange={setLine} onRemove={removeLine} />)}
                <div className="flex flex-wrap items-center gap-2">
                  <select className={`${inputCls} sm:w-auto`} value="" aria-label="Add a rental"
                    onChange={(e) => { const o = options.find((x) => x.id === e.target.value); if (o) addLine("addon", o.name, o.price); }}>
                    <option value="">+ Add a rental…</option>
                    {options.map((o) => <option key={o.id} value={o.id}>{o.name} ({pesoCents(o.price).replace(".00", "")})</option>)}
                  </select>
                  <Button kind="ghost" small onClick={() => addLine("addon")}><Plus size={16} /> Other add-on</Button>
                </div>
              </section>

              <section className="space-y-2 rounded-2xl bg-white p-4 ring-1 ring-sand-200">
                <h3 className="font-bold">{EDEN_LABEL}</h3>
                {eden ? (
                  <div className="flex items-center gap-2">
                    <span className="flex-1 text-sm text-muted">Amount for the food package (leave empty if none)</span>
                    <AmountInput value={eden.amount} onChange={(amount) => setLine(eden.id, { amount })} label={`${EDEN_LABEL} amount`} />
                  </div>
                ) : <Button kind="ghost" small onClick={() => addLine("food", EDEN_LABEL)}><Plus size={16} /> Add {EDEN_LABEL}</Button>}
              </section>

              <section className="space-y-2 rounded-2xl bg-white p-4 ring-1 ring-sand-200">
                <h3 className="font-bold">Others</h3>
                {of("other").map((l) => <LineRow key={l.id} line={l} placeholder="What it's for, e.g. Extra ice" onChange={setLine} onRemove={removeLine} />)}
                <Button kind="ghost" small onClick={() => addLine("other")}><Plus size={16} /> Add another</Button>
              </section>

              <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-sand-200">
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-sm font-bold">Downpayment already paid</span>
                  <AmountInput value={r.downpayment} onChange={(downpayment) => set({ downpayment })} label="Downpayment paid" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-sm font-bold">Amount paid today <span className="block text-xs font-normal text-muted">Cash or GCash received now. It's taken off the total.</span></span>
                  <AmountInput value={r.amountPaid} onChange={(amountPaid) => set({ amountPaid })} label="Amount paid" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-sm font-bold">Discount{booking?.couponCode ? ` (coupon ${booking.couponCode})` : ""}</span>
                  <AmountInput value={r.discount} onChange={(discount) => set({ discount })} label="Discount" />
                </div>
                <dl className="space-y-1 border-t border-sand-200 pt-3 text-sm">
                  <Sum k="Cottage" v={t.cottage} />
                  <Sum k="Add-ons" v={t.addons} />
                  {t.extras ? <Sum k="Food & others" v={t.extras} /> : null}
                  {t.discount ? <Sum k="Discount" v={-t.discount} /> : null}
                  <Sum k="Total" v={t.total} strong />
                  {t.downpayment ? <Sum k="Downpayment" v={-t.downpayment} /> : null}
                  {t.amountPaid ? <Sum k="Amount paid" v={-t.amountPaid} /> : null}
                  <Sum k={balanceLabel(t)} v={Math.abs(t.balance)} strong />
                </dl>
              </section>
            </div>

            <div className="lg:sticky lg:top-0 lg:self-start">
              <div className="mb-2 text-xs font-bold tracking-wide text-muted uppercase">Preview</div>
              {preview ? <img src={preview} alt="Receipt preview" className="w-full rounded-lg bg-white shadow-card ring-1 ring-sand-200" />
                : <div className="grid aspect-[0.705] place-items-center rounded-lg bg-white ring-1 ring-sand-200"><Spinner /></div>}
            </div>
          </div>
        </div>

        <div className="space-y-2 border-t border-sand-200 bg-white px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {error && <Alert>{error}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button kind="dark" className="flex-1 sm:flex-none" disabled={!!busy} onClick={() => void pdf()}>{busy === "pdf" ? <Spinner /> : <Download size={16} />} Download PDF</Button>
            <Button kind="outline" disabled={!!busy} onClick={() => void png()}>{busy === "png" ? <Spinner /> : <ImageDown size={16} />} Save as image</Button>
            {canShare && <Button kind="primary" disabled={!!busy} onClick={() => void share()}>{busy === "share" ? <Spinner /> : <Share2 size={16} />} Share</Button>}
          </div>
        </div>
      </div>
    </div>
  );
}

function LineRow({ line, onChange, onRemove, placeholder }: { line: ReceiptLine; onChange: (id: string, p: Partial<ReceiptLine>) => void; onRemove: (id: string) => void; placeholder?: string }) {
  return (
    <div className="flex items-center gap-2">
      <input className={`${inputCls} min-w-0 flex-1`} value={line.label} maxLength={80} placeholder={placeholder ?? "Description"} aria-label="Description" onChange={(e) => onChange(line.id, { label: e.target.value })} />
      <AmountInput value={line.amount} onChange={(amount) => onChange(line.id, { amount })} label={`${line.label || "Line"} amount`} />
      <button onClick={() => onRemove(line.id)} className="grid size-10 shrink-0 place-items-center rounded-full text-deep-900/60 hover:bg-red-50 hover:text-red-700" aria-label={`Remove ${line.label || "line"}`}><Trash2 size={16} /></button>
    </div>
  );
}

/** Peso amount box. Keeps what staff typed (e.g. "150.") while the number stays clean. */
function AmountInput({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const [text, setText] = useState(value ? String(value) : "");
  useEffect(() => { if ((Number(text) || 0) !== value) setText(value ? String(value) : ""); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="relative w-32 shrink-0">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">₱</span>
      <input className={`${inputCls} pl-7 text-right`} inputMode="decimal" aria-label={label} placeholder="0" value={text}
        onChange={(e) => {
          const v = e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 10);
          setText(v);
          onChange(Math.round((Number(v) || 0) * 100) / 100);
        }} />
    </div>
  );
}

function Sum({ k, v, strong }: { k: string; v: number; strong?: boolean }) {
  return <div className={`flex justify-between gap-4 ${strong ? "font-bold" : ""}`}><dt>{k}</dt><dd className="whitespace-nowrap">{v < 0 ? `– ${pesoCents(-v)}` : pesoCents(v)}</dd></div>;
}
