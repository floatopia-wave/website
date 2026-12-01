import { useEffect, useState } from "react";
import { Check, ExternalLink, FileImage, FileText, Phone, Receipt, StickyNote, X as XIcon } from "lucide-react";
import { fromCalendar, isBlocking, isManual, PENDING, type BookingsResponse, type StaffBooking } from "@/lib/staff-types";
import { api, ApiError, downloadReceipt, fetchProof, fmtDate, fmtDateTime, peso, safeFacebook, telLink } from "./lib";
import ReceiptMaker from "./ReceiptMaker";
import { Alert, Button, CalendarTag, Drawer, SourceTag, Field, inputCls, PayBadge, Spinner, StatusBadge } from "./ui";

type Props = { booking: StaffBooking; data: BookingsResponse; onClose: () => void; onChanged: (b: StaffBooking) => void; onReload: () => Promise<void> };

export default function BookingDrawer(props: Props) {
  const [receipt, setReceipt] = useState(false);
  const make = () => setReceipt(true);
  return (
    <>
      {fromCalendar(props.booking) ? <CalendarBooking b={props.booking} onClose={props.onClose} onReceipt={make} /> : <WebsiteBooking {...props} onReceipt={make} />}
      {receipt && <ReceiptMaker booking={props.booking} data={props.data} onClose={() => setReceipt(false)} />}
    </>
  );
}

function GuestReceiptCard({ onReceipt }: { onReceipt: () => void }) {
  return (
    <section className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-sand-200">
      <div className="min-w-0 flex-1">
        <h3 className="font-bold">Guest receipt</h3>
        <p className="text-sm text-muted">After their day: final charges, Eden's Food Package and other extras, less the downpayment.</p>
      </div>
      <Button kind="dark" small onClick={onReceipt}><FileText size={16} /> Make guest receipt</Button>
    </section>
  );
}

/** Read-only view of a row from the existing Floatopia Waves Calendar sheet. */
function CalendarBooking({ b, onClose, onReceipt }: { b: StaffBooking; onClose: () => void; onReceipt: () => void }) {
  return (
    <Drawer open onClose={onClose}
      title={<><div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-xl font-semibold">{b.name || "No name"}</h2><StatusBadge status={b.status} /><CalendarTag /></div>
        <div className="mt-0.5 text-xs text-muted">Floatopia Waves Calendar · Bookings tab, row {b.legacyRow}</div></>}>
      <div className="space-y-5">
        <Alert kind="info">This booking came in through your existing system (Messenger, walk-in or the old form). It's shown here so you see every group in one place. To change it, edit row {b.legacyRow} in the Floatopia Waves Calendar sheet.</Alert>
        <section className="rounded-2xl bg-white p-4 ring-1 ring-sand-200">
          <div className="font-display text-lg font-semibold">{fmtDate(b.date)}</div>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted">Contact</dt>
            <dd>{b.mobile ? (/^[\d+\s]{10,}$/.test(b.mobile) ? <a className="inline-flex items-center gap-1 font-semibold text-sea-700 underline" href={telLink(b.mobile)}><Phone size={14} />{b.mobile}</a> : b.mobile) : "—"}</dd>
            <dt className="text-muted">Booking rate</dt><dd>{peso(b.cottageRate)}</dd>
            <dt className="text-muted">Downpayment</dt><dd>{peso(b.amountSent)}</dd>
            <dt className="text-muted">Balance</dt><dd className="font-bold">{peso(b.balance)}</dd>
            <dt className="text-muted">Paid via</dt><dd>{b.paymentMethod || "—"}</dd>
            <dt className="text-muted">Transaction ref</dt><dd className="font-mono">{b.paymentReference || "—"}</dd>
            {!b.reference.startsWith("CAL-ROW-") && <><dt className="text-muted">Booking ID</dt><dd className="font-mono">{b.reference}</dd></>}
          </dl>
        </section>
        <section className="rounded-2xl bg-white p-4 ring-1 ring-sand-200">
          <h3 className="flex items-center gap-1.5 font-bold"><StickyNote size={16} className="text-sun-500" />Notes from the sheet</h3>
          {b.staffNotes
            ? <p className="mt-2 rounded-lg bg-foam-100 p-3 text-sm whitespace-pre-line">{b.staffNotes}</p>
            : <p className="mt-1 text-sm text-muted">No note on this guest's name in the sheet.</p>}
          <p className="mt-2 text-xs text-muted">To add or change it, right-click the name in row {b.legacyRow} of the Floatopia Waves Calendar sheet and edit the note.</p>
        </section>
        <GuestReceiptCard onReceipt={onReceipt} />
      </div>
    </Drawer>
  );
}

function WebsiteBooking({ booking: b, data, onClose, onChanged, onReload, onReceipt }: Props & { onReceipt: () => void }) {
  const [status, setStatus] = useState(b.status);
  const [payment, setPayment] = useState(b.paymentStatus);
  const [notes, setNotes] = useState(b.staffNotes);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [confirmReject, setConfirmReject] = useState(false);
  const [proof, setProof] = useState<{ url: string; type: string } | null>(null);
  const [proofErr, setProofErr] = useState("");

  // Keep the form in step with the latest saved booking.
  useEffect(() => { setStatus(b.status); setPayment(b.paymentStatus); setNotes(b.staffNotes); }, [b.reference, b.status, b.paymentStatus, b.staffNotes]);
  useEffect(() => () => { if (proof) URL.revokeObjectURL(proof.url); }, [proof]);

  const dirty = status !== b.status || payment !== b.paymentStatus || notes !== b.staffNotes;
  const releases = status !== b.status && isBlocking(b.status) && !isBlocking(status);

  async function save(change: { status?: string; paymentStatus?: string; notes?: string }, label: string) {
    setBusy(label); setError(""); setSaved("");
    try {
      const r = await api<{ booking: StaffBooking; unchanged?: boolean; receipt?: string; receiptError?: string }>("/api/staff/bookings", { method: "POST", body: { reference: b.reference, expectedStatus: b.status, ...change } });
      onChanged({ ...r.booking, items: b.items });
      if (r.receiptError) setError(r.receiptError);
      setSaved(r.unchanged ? "Nothing to change." : r.receipt === "created" ? "Approved. The PDF receipt was saved to Drive and sent to the Telegram group." : "Saved.");
      setConfirmReject(false);
    } catch (err) {
      const e = err as ApiError;
      setError(e.message);
      const latest = e.body?.booking as StaffBooking | undefined;
      if (e.code === "conflict" && latest) onChanged({ ...latest, items: b.items });
      else if (e.code === "conflict") void onReload();
    } finally {
      setBusy(null);
    }
  }

  const saveEdits = () => {
    if (releases && !confirm(`Change to ${status}? This frees the cottage on ${fmtDate(b.date)} so it can be booked by someone else.`)) return;
    const change: { status?: string; paymentStatus?: string; notes?: string } = {};
    if (status !== b.status) change.status = status;
    if (payment !== b.paymentStatus) change.paymentStatus = payment;
    if (notes !== b.staffNotes) change.notes = notes;
    void save(change, "save");
  };

  const loadProof = async () => {
    setProofErr("");
    setBusy("proof");
    try { setProof(await fetchProof(b.reference)); } catch (err) { setProofErr((err as Error).message); } finally { setBusy(null); }
  };

  const canReceipt = ["confirmed", "upcoming", "checked in", "completed"].includes(b.status.toLowerCase());
  const getReceipt = async () => {
    setBusy("receipt"); setError("");
    try { await downloadReceipt(b.reference); if (!b.hasReceipt) onChanged({ ...b, hasReceipt: true }); } catch (err) { setError((err as Error).message); } finally { setBusy(null); }
  };
  const fb = safeFacebook(b.facebook);
  const pending = b.status === PENDING;

  return (
    <Drawer open onClose={onClose}
      title={<><div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-xl font-semibold">{b.name}</h2><StatusBadge status={b.status} />{isManual(b) && <SourceTag source={b.source} />}</div>
        <div className="mt-0.5 font-mono text-xs text-muted">{b.reference}</div></>}
      footer={pending ? (
        confirmReject ? (
          <div className="space-y-2">
            <p className="text-sm font-semibold">Reject this payment? The date will be released.</p>
            <div className="flex gap-2">
              <Button kind="danger" className="flex-1" disabled={!!busy} onClick={() => void save({ status: "Rejected" }, "reject")}>{busy === "reject" ? <Spinner /> : <XIcon size={16} />} Yes, reject</Button>
              <Button kind="outline" onClick={() => setConfirmReject(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button kind="dark" className="flex-1" disabled={!!busy} onClick={() => void save({ status: "Confirmed" }, "approve")}>{busy === "approve" ? <Spinner /> : <Check size={16} />} Approve deposit</Button>
            <Button kind="danger" disabled={!!busy} onClick={() => setConfirmReject(true)}>Reject</Button>
          </div>
        )
      ) : undefined}>
      <div className="space-y-5">
        {error && <Alert>{error}</Alert>}
        {saved && !error && <Alert kind="ok">{saved}</Alert>}

        <section className="rounded-2xl bg-white p-4 ring-1 ring-sand-200">
          <div className="font-display text-lg font-semibold">{fmtDate(b.date)}</div>
          <div className="text-sm text-muted">{data.settings.startTime} to {data.settings.endTime} · {b.guests ?? "?"} guests{b.extraGuests ? ` (${b.extraGuests} extra)` : ""}</div>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted">Mobile</dt>
            <dd>{b.mobile ? <a className="inline-flex items-center gap-1 font-semibold text-sea-700 underline" href={telLink(b.mobile)}><Phone size={14} />{b.mobile}</a> : "—"}</dd>
            <dt className="text-muted">Email</dt><dd className="break-all">{b.email ? <a className="underline" href={`mailto:${b.email}`}>{b.email}</a> : "—"}</dd>
            <dt className="text-muted">Facebook</dt><dd>{fb ? <a className="inline-flex items-center gap-1 underline" href={fb} target="_blank" rel="noopener noreferrer">Profile <ExternalLink size={12} /></a> : "—"}</dd>
            <dt className="text-muted">Booked</dt><dd>{fmtDateTime(b.createdAt)} · {isManual(b) ? `${b.source}, added on the staff page${b.reviewedBy ? ` by ${b.reviewedBy}` : ""}` : b.source || "website"}</dd>
          </dl>
        </section>

        <section className="rounded-2xl bg-white p-4 ring-1 ring-sand-200">
          <h3 className="mb-2 font-bold">Charges</h3>
          <dl className="space-y-1 text-sm">
            <Line k="Cottage (day use)" v={peso(b.cottageRate)} />
            {b.extraGuests ? <Line k={`Extra guests × ${b.extraGuests}`} v={peso(b.extraGuestsTotal)} /> : null}
            {b.items.length ? b.items.map((it) => <Line key={it.id + it.name} k={`${it.name} × ${it.qty}`} v={peso(it.amount)} />)
              : b.rentals ? <Line k={b.rentals} v={peso(b.rentalsTotal)} /> : <Line k="Rentals" v="None" />}
            {b.discount ? <Line k={`Coupon ${b.couponCode || ""}`} v={`−${peso(b.discount)}`} /> : null}
            <div className="my-2 border-t border-sand-200" />
            <Line k="Total" v={peso(b.total)} strong />
            <Line k="Deposit due" v={peso(b.depositDue)} />
            <Line k="Amount sent" v={peso(b.amountSent)} />
            <Line k="Balance on the day" v={peso(b.balance)} strong />
          </dl>
        </section>

        <section className="rounded-2xl bg-white p-4 ring-1 ring-sand-200">
          <div className="mb-2 flex items-center justify-between gap-2"><h3 className="font-bold">Payment</h3><PayBadge status={b.paymentStatus} /></div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted">Method</dt><dd>{b.paymentMethod || "—"}</dd>
            <dt className="text-muted">Reference</dt><dd className="font-mono">{b.paymentReference || "—"}</dd>
            <dt className="text-muted">Paid on</dt><dd>{b.paymentDate ? fmtDate(b.paymentDate) : "—"}</dd>
            {b.reviewedBy && <><dt className="text-muted">Reviewed</dt><dd>{b.reviewedBy}{b.reviewedAt ? ` · ${fmtDateTime(b.reviewedAt)}` : ""}</dd></>}
          </dl>
          {canReceipt && (
            <div className="mt-3">
              <Button kind="outline" small onClick={() => void getReceipt()} disabled={busy === "receipt"}>{busy === "receipt" ? <Spinner /> : <Receipt size={16} />} {b.hasReceipt ? "Download receipt (PDF)" : "Make receipt (PDF)"}</Button>
            </div>
          )}
          {b.hasProof && (
            <div className="mt-3">
              {!proof ? (
                <Button kind="outline" small onClick={() => void loadProof()} disabled={busy === "proof"}>{busy === "proof" ? <Spinner /> : <FileImage size={16} />} View payment proof</Button>
              ) : proof.type === "application/pdf" ? (
                <a className="font-bold text-sea-700 underline" href={proof.url} target="_blank" rel="noopener">Open payment proof (PDF)</a>
              ) : (
                <a href={proof.url} target="_blank" rel="noopener" title="Open full size"><img src={proof.url} alt={`Payment proof for ${b.reference}`} className="max-h-[480px] w-full rounded-xl object-contain ring-1 ring-sand-200" /></a>
              )}
              {proofErr && <p className="mt-2 text-sm text-red-700">{proofErr}</p>}
            </div>
          )}
        </section>

        <GuestReceiptCard onReceipt={onReceipt} />

        <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-sand-200">
          <h3 className="font-bold">Update booking</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Status">
              <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value)}>
                {!data.statuses.includes(b.status) && <option value={b.status}>{b.status || "No status"}</option>}
                {data.statuses.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Payment status">
              <select className={inputCls} value={payment} onChange={(e) => setPayment(e.target.value)}>
                {!data.paymentStatuses.includes(b.paymentStatus) && <option value={b.paymentStatus}>{b.paymentStatus || "—"}</option>}
                {data.paymentStatuses.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Staff notes" hint="Only staff see these.">
            <textarea className={`${inputCls} min-h-24`} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          {releases && <Alert kind="info">Saving this frees the cottage on {fmtDate(b.date)}.</Alert>}
          <div className="flex gap-2">
            <Button kind="primary" disabled={!dirty || !!busy} onClick={saveEdits}>{busy === "save" ? <><Spinner /> Saving…</> : "Save changes"}</Button>
            {dirty && <Button kind="ghost" onClick={() => { setStatus(b.status); setPayment(b.paymentStatus); setNotes(b.staffNotes); }}>Undo</Button>}
          </div>
        </section>
      </div>
    </Drawer>
  );
}

function Line({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return <div className={`flex justify-between gap-4 ${strong ? "font-bold" : ""}`}><dt>{k}</dt><dd className="whitespace-nowrap">{v}</dd></div>;
}
