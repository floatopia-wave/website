import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, CalendarDays, Check, CheckCircle2, Copy, FileText, Info, Loader2, MessageCircle, Printer, RefreshCw, TicketPercent, Upload, X } from "lucide-react";
import Calendar from "./Calendar";
import { Field, Row, Spinner, Stepper } from "./ui";
import {
  fallbackConfig, hasErrors, manilaToday, quote as makeQuote, validateDetails, validatePayment, cleanSelection, couponLabel, normalizeCouponCode,
  type BookingConfig, type FieldErrors, type RentalSelection,
} from "@/lib/booking-rules";
import {
  checkCouponCode, clearConfirmation, clearDraft, fetchAvailability, fetchConfig, fetchStatus, formatDate, loadConfirmation, loadDraft,
  newSubmissionId, peso, prepareProof, saveConfirmation, saveDraft, submit,
  type Confirmation, type DatedCoupon, type Draft, type PreparedFile,
} from "@/lib/booking-client";
import { paymentMethods } from "@/config/payment";
import { track, captureUtm } from "@/lib/analytics";

type Props = { messengerUrl: string | null };

const STEPS = ["Date", "Details", "Rentals", "Summary", "Payment"] as const;
type Avail = { status: "loading" } | { status: "ok"; taken: Record<string, number>; cottages: number } | { status: "error"; error: string };
type SubmitState = "idle" | "sending" | "checking" | "uncertain";

const emptyDetails = { name: "", mobile: "", email: "", facebook: "", guests: 0 };

export default function BookingApp({ messengerUrl }: Props) {
  const today = useMemo(() => manilaToday(), []);
  const [cfg, setCfg] = useState<BookingConfig>(() => fallbackConfig());
  const [cfgLoaded, setCfgLoaded] = useState(false);
  const [testMode, setTestMode] = useState(false);
  const [avail, setAvail] = useState<Avail>({ status: "loading" });

  const [step, setStep] = useState(0);
  const [date, setDate] = useState("");
  const [details, setDetails] = useState(emptyDetails);
  const [rentals, setRentals] = useState<RentalSelection>({});
  const [payment, setPayment] = useState({ method: "GCash", amount: "", reference: "", paymentDate: today });
  const [file, setFile] = useState<PreparedFile | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [notice, setNotice] = useState<string>("");
  const [submissionId, setSubmissionId] = useState("");
  const [submitState, setSubmitState] = useState<SubmitState>("idle");
  const [submitError, setSubmitError] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [jumpTo, setJumpTo] = useState("");
  const [coupon, setCoupon] = useState<DatedCoupon | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState("");
  const lock = useRef(false);
  const topRef = useRef<HTMLDivElement>(null);

  // A coupon only counts for the date it was checked for; picking another date sets it aside.
  const activeCoupon = coupon && coupon.date === date ? coupon : null;
  const q = useMemo(() => makeQuote(details.guests || 1, rentals, cfg, activeCoupon), [details.guests, rentals, cfg, activeCoupon]);

  // ---------- Loading ----------
  const loadAvailability = useCallback(async () => {
    setAvail({ status: "loading" });
    try {
      const r = await fetchAvailability();
      setAvail(r.ok ? { status: "ok", taken: r.taken, cottages: r.cottages } : { status: "error", error: r.error });
      return r.ok ? r : null;
    } catch {
      setAvail({ status: "error", error: "We couldn't connect to the booking system. Check your connection and try again." });
      return null;
    }
  }, []);

  const loadCfg = useCallback(async () => {
    try {
      const r = await fetchConfig();
      if (r.ok) { setCfg(r.config); setTestMode(r.testMode); }
    } catch { /* keep fallback prices; the server re-checks every total */ }
    setCfgLoaded(true);
  }, []);

  useEffect(() => {
    captureUtm();
    loadCfg();
    loadAvailability();
    const conf = loadConfirmation();
    const d = loadDraft();
    // A date tapped on the public availability calendar (/booking?date=YYYY-MM-DD).
    const params = new URLSearchParams(location.search);
    const asked = params.get("date") ?? "";
    const preset = /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked >= today && !d?.submittedAt ? asked : "";
    if (asked) {
      params.delete("date");
      history.replaceState(history.state, "", location.pathname + (params.size ? `?${params}` : "") + location.hash);
    }
    if (preset) {
      if (d) { setSubmissionId(d.submissionId); setDetails(d.details); setRentals(d.rentals); setCoupon(d.coupon ?? null); setPayment({ ...d.payment, paymentDate: d.payment.paymentDate || manilaToday() }); }
      else { clearConfirmation(); setSubmissionId(newSubmissionId()); }
      setDate(preset); setStep(0); setJumpTo(preset);
    }
    else if (conf && !d) { setConfirmation(conf); setStep(5); }
    else if (d) {
      setSubmissionId(d.submissionId);
      setDate(d.date); setDetails(d.details); setRentals(d.rentals); setCoupon(d.coupon ?? null);
      setPayment({ ...d.payment, paymentDate: d.payment.paymentDate || manilaToday() });
      setStep(Math.min(d.step, 4));
      if (d.submittedAt) { setStep(4); void checkStatus(d.submissionId, d); }
    } else setSubmissionId(newSubmissionId());
    const add = new URLSearchParams(location.search).get("add");
    if (add && !d) setRentals({ [add]: 1 });
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Once availability is in, skip past the date step for a date picked on the availability calendar.
  useEffect(() => {
    if (!jumpTo || avail.status === "loading") return;
    setJumpTo("");
    if (avail.status !== "ok") return;
    if ((avail.taken[jumpTo] ?? 0) >= avail.cottages) { setDate(""); setErrors({ date: "Sorry, that date just filled up. Please choose another." }); return; }
    track("booking_started", { date: jumpTo });
    goto(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpTo, avail]);

  // Drop rentals the config doesn't know, once loaded.
  useEffect(() => { if (cfgLoaded) setRentals((r) => cleanSelection(r, cfg)); }, [cfgLoaded, cfg]);

  // Persist progress (never the payment file).
  useEffect(() => {
    if (!hydrated || step === 5 || !submissionId) return;
    const prev = loadDraft();
    saveDraft({ v: 1, submissionId, step, date, details, rentals, payment, coupon, submittedAt: prev?.submittedAt });
  }, [hydrated, step, date, details, rentals, payment, coupon, submissionId]);

  const goto = (s: number) => {
    setErrors({}); setNotice(""); setStep(s);
    if (s > 0) track("booking_step", { step: STEPS[s] ?? "done" });
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  // ---------- Step validation ----------
  const next = () => {
    if (step === 0) {
      if (!date) return setErrors({ date: "Please pick a date to continue." });
      if (avail.status === "ok" && (avail.taken[date] ?? 0) >= avail.cottages) return setErrors({ date: "That date is fully booked. Please choose another." });
      if (step === 0) track("booking_started", { date });
    }
    if (step === 1) {
      const e = validateDetails({ ...details, date }, cfg, today);
      if (hasErrors(e)) { setErrors(e); return; }
    }
    if (step === 3 && !agree) return setErrors({ form: "Please confirm you've read the booking notes." });
    if (step === 3 && !payment.amount) setPayment((p) => ({ ...p, amount: String(q.deposit) }));
    goto(step + 1);
  };

  // ---------- Coupon ----------
  const applyCoupon = async () => {
    const code = normalizeCouponCode(couponInput);
    if (!code || couponBusy) return;
    setCouponBusy(true); setCouponError("");
    const r = await checkCouponCode(code, date);
    setCouponBusy(false);
    if (r.ok) { setCoupon({ ...r.coupon, date }); setCouponInput(""); track("coupon_applied", { code: r.coupon.code }); }
    else setCouponError(r.error);
  };
  const removeCoupon = () => { setCoupon(null); setCouponError(""); };

  // ---------- Payment file ----------
  const onFile = async (f: File | undefined | null) => {
    if (!f) return;
    setFileBusy(true); setErrors((e) => ({ ...e, file: undefined }));
    const r = await prepareProof(f);
    setFileBusy(false);
    if (r.ok) setFile(r.file); else { setFile(null); setErrors((e) => ({ ...e, file: r.error })); }
  };

  // ---------- Submission ----------
  const finish = (reference: string, amountPaid: number, isTest: boolean) => {
    const c: Confirmation = { reference, name: details.name.trim(), date, total: q.total, deposit: q.deposit, amountPaid, guests: details.guests, testMode: isTest, couponCode: q.couponCode || undefined, discount: q.discount || undefined };
    saveConfirmation(c); clearDraft();
    setConfirmation(c); setSubmitState("idle"); setStep(5);
    track("booking_submitted", { value: q.total, reference });
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  async function checkStatus(id: string, d?: Draft) {
    setSubmitState("checking"); setSubmitError("");
    for (const wait of [1500, 4000, 8000]) {
      await new Promise((r) => setTimeout(r, wait));
      try {
        const s = await fetchStatus(id);
        if (s.state === "saved" && s.reference) {
          if (d) { setDetails(d.details); setDate(d.date); }
          const cp = d ? d.coupon : coupon;
          const sq = makeQuote(d?.details.guests ?? details.guests, d?.rentals ?? rentals, cfg, cp && cp.date === (d?.date ?? date) ? cp : null);
          const c: Confirmation = {
            reference: s.reference, name: (d?.details.name ?? details.name).trim(), date: d?.date ?? date,
            total: sq.total, couponCode: sq.couponCode || undefined, discount: sq.discount || undefined,
            deposit: q.deposit, amountPaid: Number(d?.payment.amount ?? payment.amount) || 0, guests: d?.details.guests ?? details.guests, testMode,
          };
          saveConfirmation(c); clearDraft(); setConfirmation(c); setSubmitState("idle"); setStep(5);
          return;
        }
        if (s.state === "not_found") {
          // Safe to send again with the same submission ID.
          const cur = loadDraft(); if (cur) saveDraft({ ...cur, submittedAt: undefined });
          lock.current = false; setSubmitState("idle");
          setSubmitError("Your booking wasn't received. Please re-attach your payment screenshot and submit again. You won't be charged twice.");
          return;
        }
        if (s.state === "unsupported") break;
      } catch { /* keep trying */ }
    }
    lock.current = false;
    setSubmitState("uncertain");
  }

  const onSubmit = async () => {
    if (lock.current || submitState !== "idle") return;
    const amount = Number(payment.amount);
    const e = validatePayment({ ...payment, amount }, file ? { type: file.type, size: file.size } : null, q, today);
    if (hasErrors(e)) { setErrors(e); return; }
    lock.current = true; setSubmitState("sending"); setSubmitError(""); setErrors({});
    const cur = loadDraft();
    if (cur) saveDraft({ ...cur, submittedAt: Date.now() });

    const res = await submit({
      submissionId,
      details: { ...details, date },
      rentals,
      payment: { ...payment, amount },
      file: { name: file!.name, type: file!.type, size: file!.size, base64: file!.base64 },
      couponCode: activeCoupon?.code,
      expectedTotal: q.total,
      website: (document.getElementById("bk-website") as HTMLInputElement | null)?.value ?? "",
      utm: captureUtm(),
    });

    if (res.ok) return finish(res.reference, amount, res.testMode);
    track("booking_failed", { code: res.code ?? "error" });
    if (res.code === "uncertain") return checkStatus(submissionId);

    // Definitely not saved: allow another try with the same submission ID.
    const d = loadDraft(); if (d) saveDraft({ ...d, submittedAt: undefined });
    lock.current = false; setSubmitState("idle");
    if (res.code === "date_full") { await loadAvailability(); setDate(""); goto(0); setNotice(res.error); return; }
    if (res.code === "coupon_invalid") { setCoupon(null); goto(3); setNotice(res.error); return; }
    if (res.code === "price_changed" || res.code === "price_changed_backend") { await loadCfg(); goto(3); setNotice(res.error); return; }
    if (res.fields) setErrors(res.fields);
    setSubmitError(res.error);
  };

  const startOver = () => {
    clearConfirmation(); clearDraft();
    setConfirmation(null); setDate(""); setDetails(emptyDetails); setRentals({}); setFile(null); setAgree(false);
    setCoupon(null); setCouponInput(""); setCouponError("");
    setPayment({ method: "GCash", amount: "", reference: "", paymentDate: manilaToday() });
    setSubmissionId(newSubmissionId()); lock.current = false; setSubmitState("idle"); setSubmitError("");
    loadAvailability(); goto(0);
  };

  // ---------- Render ----------
  if (step === 5 && confirmation) return <ConfirmationView c={confirmation} cfg={cfg} messengerUrl={messengerUrl} onNew={startOver} topRef={topRef} />;

  const busy = submitState === "sending" || submitState === "checking";
  return (
    <div ref={topRef} className="scroll-mt-24">
      {testMode && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl bg-sun-300/40 p-4 text-sm text-deep-900 ring-1 ring-sun-500/40">
          <Info size={18} className="mt-0.5 flex-none" />
          <p><strong>Test mode.</strong> No real booking, upload or notification is made.</p>
        </div>
      )}

      {/* Progress */}
      <ol className="mb-5 grid grid-cols-5 gap-2 sm:mb-8" aria-label="Booking steps">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined}>
            <button type="button" disabled={i >= step || busy} onClick={() => goto(i)} className="group -my-3 w-full py-3 text-left disabled:cursor-default sm:my-0 sm:py-0">
              <span className={`block h-1.5 rounded-full transition-colors ${i < step ? "bg-sea-500" : i === step ? "bg-sun-400" : "bg-deep-900/10"}`} />
              <span className={`mt-2 hidden text-xs font-bold uppercase tracking-[0.14em] sm:block ${i === step ? "text-deep-900" : i < step ? "text-sea-700 group-hover:underline" : "text-deep-900/55"}`}>{i + 1}. {s}</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="mb-4 text-xs font-bold uppercase tracking-[0.14em] text-sea-700 sm:hidden">Step {step + 1} of 5 · {STEPS[step]}</p>

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="card p-5 sm:p-8">
          {notice && <div className="mb-6 flex gap-3 rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-800" role="alert"><AlertTriangle size={18} className="flex-none" />{notice}</div>}

          {/* STEP 1 — DATE */}
          {step === 0 && (
            <section aria-labelledby="s-date">
              <h2 id="s-date" className="text-title font-semibold">Pick your date</h2>
              <p className="mt-2 text-muted">Day use from {cfg.startTime} to {cfg.endTime}. One cottage per booking.</p>
              <div className="mt-8">
                {avail.status === "loading" && (
                  <div className="grid gap-2" aria-busy="true" aria-label="Loading availability">
                    <div className="mx-auto mb-3 h-6 w-40 animate-pulse rounded bg-deep-900/10" />
                    <div className="grid grid-cols-7 gap-2">{Array.from({ length: 35 }).map((_, i) => <div key={i} className="aspect-square animate-pulse rounded-xl bg-deep-900/[0.06]" />)}</div>
                    <p className="mt-3 flex items-center justify-center gap-2 text-sm text-muted"><Loader2 size={16} className="animate-spin" /> Checking live availability…</p>
                  </div>
                )}
                {avail.status === "error" && (
                  <div className="rounded-2xl bg-red-50 p-6 text-center" role="alert">
                    <AlertTriangle className="mx-auto text-red-700" />
                    <p className="mt-3 font-semibold text-red-900">{avail.error}</p>
                    <div className="mt-5 flex flex-wrap justify-center gap-3">
                      <button type="button" onClick={loadAvailability} className="btn btn-dark btn-sm"><RefreshCw size={16} /> Try again</button>
                      {messengerUrl && <a href={messengerUrl} target="_blank" rel="noopener" className="btn btn-outline btn-sm"><MessageCircle size={16} /> Ask us on Messenger</a>}
                    </div>
                  </div>
                )}
                {avail.status === "ok" && (
                  <Calendar today={today} taken={avail.taken} cottages={avail.cottages} selected={date} onSelect={(d) => { setDate(d); setErrors({}); }} />
                )}
              </div>
              {errors.date && <p className="field-error mt-4" role="alert">{errors.date}</p>}
              {date && avail.status === "ok" && (
                <div className="mt-6 flex items-center gap-4 rounded-2xl bg-foam-100 p-4">
                  <CalendarDays className="flex-none text-sea-600" />
                  <div className="text-sm">
                    <p className="font-bold">{formatDate(date)}</p>
                    <p className="text-muted">
                      {avail.cottages - (avail.taken[date] ?? 0)} of {avail.cottages} cottage{avail.cottages === 1 ? "" : "s"} available · {cfg.startTime} to {cfg.endTime}
                    </p>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* STEP 2 — DETAILS */}
          {step === 1 && (
            <section aria-labelledby="s-details" className="space-y-5">
              <div>
                <h2 id="s-details" className="text-title font-semibold">Your details</h2>
                <p className="mt-2 text-muted">We'll use these to confirm your booking.</p>
              </div>
              <Field id="bk-name" label="Full name" error={errors.name}>
                <input id="bk-name" className="input" autoComplete="name" value={details.name} aria-invalid={!!errors.name}
                  onChange={(e) => setDetails({ ...details, name: e.target.value })} />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field id="bk-mobile" label="Mobile number" hint="We'll text or call this number." error={errors.mobile}>
                  <input id="bk-mobile" className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="0917 123 4567" value={details.mobile} aria-invalid={!!errors.mobile}
                    onChange={(e) => setDetails({ ...details, mobile: e.target.value })} />
                </Field>
                <Field id="bk-email" label="Email" optional error={errors.email}>
                  <input id="bk-email" className="input" type="email" autoComplete="email" value={details.email} aria-invalid={!!errors.email}
                    onChange={(e) => setDetails({ ...details, email: e.target.value })} />
                </Field>
              </div>
              <Field id="bk-fb" label="Facebook profile link" optional hint="Helps us reach you on Messenger." error={errors.facebook}>
                <input id="bk-fb" className="input" type="url" inputMode="url" placeholder="https://facebook.com/yourname" value={details.facebook} aria-invalid={!!errors.facebook}
                  onChange={(e) => setDetails({ ...details, facebook: e.target.value })} />
              </Field>
              <Field id="bk-guests" label="Number of guests" error={errors.guests}>
                <div className="flex flex-wrap items-center gap-4">
                  <Stepper id="bk-guests" label="guests" value={details.guests} min={0} max={cfg.maxGuests} onChange={(n) => setDetails({ ...details, guests: n })} />
                  <span className="text-sm text-muted">{cfg.extraGuestFee > 0 ? `${cfg.includedGuests} guests included · up to ${cfg.maxGuests}` : `One flat rate for up to ${cfg.maxGuests} guests`}</span>
                </div>
              </Field>
              {q.extraGuests > 0 && (
                <p className="flex gap-2 rounded-xl bg-foam-100 p-4 text-sm text-deep-900">
                  <Info size={18} className="flex-none text-sea-600" />
                  <span>{q.extraGuests} guest{q.extraGuests === 1 ? "" : "s"} over {q.includedGuests} × {peso(q.extraGuestFee)} = <strong>{peso(q.extraGuestsTotal)}</strong>, added to your total.</span>
                </p>
              )}
              {/* Honeypot: hidden from people, tempting to bots. */}
              <div className="hidden" aria-hidden="true"><label htmlFor="bk-website">Website</label><input id="bk-website" tabIndex={-1} autoComplete="off" /></div>
            </section>
          )}

          {/* STEP 3 — RENTALS */}
          {step === 2 && (
            <section aria-labelledby="s-rentals">
              <h2 id="s-rentals" className="text-title font-semibold">Add rentals <span className="text-muted">(optional)</span></h2>
              <p className="mt-2 text-muted">Nothing is added unless you choose it. We confirm availability with you before your visit.</p>
              <ul className="mt-6 divide-y divide-deep-900/10">
                {cfg.rentals.map((r) => {
                  const qty = rentals[r.id] ?? 0;
                  return (
                    <li key={r.id} className={`flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between ${qty ? "" : ""}`}>
                      <div className="min-w-0">
                        <p className="font-semibold text-deep-900">{r.name} <span className="ml-1 font-display font-bold">{peso(r.price)}</span><span className="text-sm text-muted">{r.priceLabel || " per booking"}</span></p>
                        {r.note && <p className="mt-0.5 text-sm text-sea-700">{r.note}</p>}
                        {r.confirmationNote && <p className="mt-0.5 text-xs text-muted">{r.confirmationNote}</p>}
                      </div>
                      <div className="flex items-center gap-4 sm:flex-none">
                        <Stepper label={`${r.name} ${r.qtyLabel}`} value={qty} max={r.maxQty} onChange={(n) => setRentals((s) => ({ ...s, [r.id]: n }))} />
                        <span className="w-20 text-right text-sm font-bold">{qty ? peso(qty * r.price) : "—"}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-4 flex justify-between border-t border-deep-900/10 pt-4 font-bold"><span>Rentals subtotal</span><span className="font-display text-xl">{peso(q.rentalsTotal)}</span></p>
            </section>
          )}

          {/* STEP 4 — SUMMARY */}
          {step === 3 && (
            <section aria-labelledby="s-summary">
              <h2 id="s-summary" className="text-title font-semibold">Review your booking</h2>
              <p className="mt-2 text-muted">Check everything before paying your deposit.</p>
              <dl className="mt-6 space-y-3 rounded-2xl bg-sand-100 p-5 ring-1 ring-deep-900/5">
                <Row k="Date" v={formatDate(date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })} />
                <Row k="Time" v={`${cfg.startTime} to ${cfg.endTime}`} muted />
                <Row k="Name" v={details.name} />
                <Row k="Guests" v={details.guests} />
              </dl>
              <dl className="mt-4 space-y-3 p-1">
                <Row k={q.extraGuestFee > 0 ? `Floating cottage, day use (up to ${q.includedGuests} guests)` : "Floating cottage, day use"} v={peso(q.cottageRate)} />
                {q.extraGuests > 0 && <Row k={`${q.extraGuests} extra guest${q.extraGuests === 1 ? "" : "s"} × ${peso(q.extraGuestFee)}`} v={peso(q.extraGuestsTotal)} />}
                {q.rentalLines.map((l) => <Row key={l.id} k={`${l.label} × ${l.qty}`} v={peso(l.amount)} />)}
                {q.rentalLines.length === 0 && <Row k="Rentals" v="None" muted />}
                {q.discount > 0 && <>
                  <div className="border-t border-deep-900/10 pt-3"><Row k="Subtotal" v={peso(q.subtotal)} /></div>
                  <Row k={<span className="text-sea-700">Coupon {q.couponCode}{activeCoupon ? ` (${couponLabel(activeCoupon)})` : ""}</span>} v={<span className="text-sea-700">−{peso(q.discount)}</span>} />
                </>}
                <div className="border-t border-deep-900/10 pt-3"><Row strong k="Total" v={peso(q.total)} /></div>
                <Row k="Deposit to pay now" v={peso(q.deposit)} />
                <Row k="Remaining balance" v={peso(q.balance)} muted />
              </dl>
              <div className="mt-6 rounded-2xl p-4 ring-1 ring-deep-900/10">
                {activeCoupon ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                    <p className="flex items-center gap-2"><TicketPercent size={18} className="flex-none text-sea-600" /><span><strong>{activeCoupon.code}</strong> applied · {couponLabel(activeCoupon)} · you save {peso(q.discount)}</span></p>
                    <button type="button" onClick={removeCoupon} className="text-sm font-bold text-deep-900 underline">Remove</button>
                  </div>
                ) : (
                  <Field id="bk-coupon" label="Coupon code" optional error={couponError}>
                    <div className="flex gap-2">
                      <input id="bk-coupon" className="input min-w-0 flex-1 uppercase" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20}
                        value={couponInput} aria-invalid={!!couponError}
                        onChange={(e) => { setCouponInput(e.target.value); setCouponError(""); }}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void applyCoupon(); } }} />
                      <button type="button" onClick={() => void applyCoupon()} disabled={couponBusy || !couponInput.trim()} className="btn btn-outline btn-sm flex-none" aria-busy={couponBusy}>
                        {couponBusy ? <Spinner /> : "Apply"}
                      </button>
                    </div>
                  </Field>
                )}
              </div>
              <div className="mt-6 space-y-2 rounded-2xl bg-foam-100 p-5 text-sm text-deep-900">
                <p className="font-bold">Booking notes</p>
                <p>{cfg.depositPolicy}</p>
                {q.rentalLines.length > 0 && <p>Rentals depend on availability and weather. We'll confirm them with you before your visit.</p>}
                <p>Your booking is confirmed once we verify your payment.</p>
              </div>
              <label className="mt-6 flex cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); setErrors({}); }} className="mt-0.5 size-5 flex-none accent-deep-900" />
                <span>I've reviewed my booking and understand the notes above.</span>
              </label>
              {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
            </section>
          )}

          {/* STEP 5 — PAYMENT */}
          {step === 4 && (
            <section aria-labelledby="s-pay" className="space-y-6">
              <div>
                <h2 id="s-pay" className="text-title font-semibold">Pay your deposit</h2>
                <p className="mt-2 text-muted">Send at least <strong className="text-deep-900">{peso(q.deposit)}</strong> to one of the accounts below, then upload your proof of payment.</p>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2">
                {cfg.paymentAccounts.map((a) => <PaymentAccountCard key={a.method} a={a} />)}
              </ul>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field id="bk-method" label="Paid with" error={errors.method}>
                  <select id="bk-method" className="input" value={payment.method} onChange={(e) => setPayment({ ...payment, method: e.target.value })}>
                    {paymentMethods.map((m) => <option key={m}>{m}</option>)}
                  </select>
                </Field>
                <Field id="bk-amount" label="Amount sent (₱)" error={errors.amount}>
                  <input id="bk-amount" className="input" inputMode="numeric" value={payment.amount} aria-invalid={!!errors.amount}
                    onChange={(e) => setPayment({ ...payment, amount: e.target.value.replace(/[^\d]/g, "") })} />
                </Field>
                <Field id="bk-ref" label="Reference number" hint="From your GCash or bank receipt." error={errors.reference}>
                  <input id="bk-ref" className="input" value={payment.reference} aria-invalid={!!errors.reference} autoComplete="off"
                    onChange={(e) => setPayment({ ...payment, reference: e.target.value })} />
                </Field>
                <Field id="bk-pdate" label="Payment date" error={errors.paymentDate}>
                  <input id="bk-pdate" className="input" type="date" max={today} value={payment.paymentDate} aria-invalid={!!errors.paymentDate}
                    onChange={(e) => setPayment({ ...payment, paymentDate: e.target.value })} />
                </Field>
              </div>

              <div>
                <p className="field-label">Proof of payment</p>
                {file ? (
                  <div className="flex items-center gap-4 rounded-2xl bg-sand-100 p-4 ring-1 ring-deep-900/10">
                    {file.previewUrl ? <img src={file.previewUrl} alt="Payment proof preview" className="size-16 rounded-lg object-cover" /> : <span className="grid size-16 place-items-center rounded-lg bg-white"><FileText /></span>}
                    <div className="min-w-0 flex-1 text-sm"><p className="truncate font-semibold">{file.name}</p><p className="text-muted">{(file.size / 1024).toFixed(0)} KB · ready to send</p></div>
                    <button type="button" onClick={() => setFile(null)} disabled={busy} className="grid size-10 place-items-center rounded-full ring-1 ring-deep-900/15 hover:bg-white" aria-label="Remove file"><X size={18} /></button>
                  </div>
                ) : (
                  <label
                    htmlFor="bk-file"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); void onFile(e.dataTransfer.files[0]); }}
                    className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center transition hover:border-sea-400 hover:bg-sand-100 ${errors.file ? "border-red-400" : "border-deep-900/15"}`}
                  >
                    {fileBusy ? <Loader2 className="animate-spin text-sea-600" /> : <Upload className="text-sea-600" />}
                    <span className="font-semibold">{fileBusy ? "Preparing your file…" : "Upload screenshot or PDF"}</span>
                    <span className="text-xs text-muted">JPG, PNG, WebP or PDF. Large photos are resized automatically.</span>
                  </label>
                )}
                <input id="bk-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
                {errors.file && <p className="field-error" role="alert">{errors.file}</p>}
              </div>

              {submitError && (
                <div className="flex gap-3 rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-800" role="alert"><AlertTriangle size={18} className="flex-none" />{submitError}</div>
              )}
              {submitState === "checking" && (
                <div className="flex gap-3 rounded-xl bg-sun-300/40 p-4 text-sm font-semibold text-deep-900" role="status"><Loader2 size={18} className="flex-none animate-spin" />Checking whether your booking was saved. Please don't close this page or pay again.</div>
              )}
              {submitState === "uncertain" && (
                <div className="space-y-3 rounded-xl bg-sun-300/40 p-4 text-sm text-deep-900" role="alert">
                  <p className="font-bold">We couldn't confirm your booking yet.</p>
                  <p>Please don't pay again. Your booking may have reached us. Message us with your payment reference <strong>{payment.reference}</strong> and we'll check for you.</p>
                  <div className="flex flex-wrap gap-2">
                    {messengerUrl && <a href={messengerUrl} target="_blank" rel="noopener" className="btn btn-dark btn-sm"><MessageCircle size={16} /> Message us</a>}
                    <button type="button" onClick={() => checkStatus(submissionId)} className="btn btn-outline btn-sm"><RefreshCw size={16} /> Check again</button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Nav */}
          <div className="mt-10 flex items-center justify-between gap-3 border-t border-deep-900/10 pt-6">
            {step > 0 ? (
              <button type="button" onClick={() => goto(step - 1)} disabled={busy} className="btn btn-outline btn-sm"><ArrowLeft size={16} /> Back</button>
            ) : <span />}
            {step < 4 ? (
              <button type="button" onClick={next} disabled={step === 0 && avail.status !== "ok"} className="btn btn-primary">
                {step === 3 ? "Continue to payment" : "Continue"} <ArrowRight size={18} />
              </button>
            ) : (
              <button type="button" onClick={onSubmit} disabled={busy || fileBusy || submitState === "uncertain"} className="btn btn-primary" aria-busy={busy}>
                {busy ? <><Spinner /> {submitState === "checking" ? "Checking…" : "Sending…"}</> : <>Submit booking <Check size={18} /></>}
              </button>
            )}
          </div>
        </div>

        {/* Running summary */}
        <aside className="hidden lg:block">
          <div className="card sticky top-28 p-6">
            <p className="eyebrow">Your booking</p>
            <dl className="mt-5 space-y-3">
              <Row k="Date" v={date ? formatDate(date, { month: "short", day: "numeric", year: "numeric" }) : "—"} />
              <Row k="Guests" v={details.guests || "—"} />
              <Row k="Cottage" v={peso(q.cottageRate)} />
              {q.extraGuests > 0 && <Row k={`+${q.extraGuests} guests`} v={peso(q.extraGuestsTotal)} />}
              {q.rentalLines.map((l) => <Row key={l.id} k={`${l.label} × ${l.qty}`} v={peso(l.amount)} />)}
              {q.discount > 0 && <Row k={<span className="text-sea-700">Coupon {q.couponCode}</span>} v={<span className="text-sea-700">−{peso(q.discount)}</span>} />}
              <div className="border-t border-deep-900/10 pt-3"><Row strong k="Total" v={peso(q.total)} /></div>
              <Row k="Deposit" v={peso(q.deposit)} muted />
            </dl>
            {cfg.source === "fallback" && cfgLoaded && <p className="mt-4 text-xs text-muted">Prices are checked again by our booking system when you submit.</p>}
          </div>
        </aside>
      </div>
      {step > 0 && step < 5 && (
        <p className="mt-4 text-center text-sm text-muted lg:hidden">Running total: <strong className="text-deep-900">{peso(q.total)}</strong> · deposit {peso(q.deposit)}</p>
      )}
    </div>
  );
}

function PaymentAccountCard({ a }: { a: BookingConfig["paymentAccounts"][number] }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(a.accountNumber); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {}
  };
  return (
    <li className="rounded-2xl bg-deep-900 p-5 text-white">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-sea-300">{a.label}</p>
      <p className="mt-2 font-display text-xl font-semibold tracking-wide">{a.accountNumber}</p>
      <p className="text-sm text-white/70">{a.accountName}</p>
      <button type="button" onClick={copy} className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-sun-400 hover:text-sun-300">
        {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy number</>}
      </button>
    </li>
  );
}

function ConfirmationView({ c, cfg, messengerUrl, onNew, topRef }: { c: Confirmation; cfg: BookingConfig; messengerUrl: string | null; onNew: () => void; topRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={topRef} className="mx-auto max-w-2xl scroll-mt-24">
      <div className="card overflow-hidden">
        <div className="bg-deep-900 p-8 text-center text-white sm:p-10">
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-sun-400 text-deep-900"><CheckCircle2 size={32} /></span>
          <h2 className="mt-6 text-display font-semibold">Booking received!</h2>
          <p className="mt-3 text-white/75">Thank you, {c.name.split(" ")[0]}. We've received your booking and payment proof.</p>
          {c.testMode && <p className="mt-4 inline-block rounded-full bg-sun-400 px-3 py-1 text-xs font-bold text-deep-900">TEST MODE · not a real booking</p>}
        </div>
        <div className="p-6 sm:p-10">
          <div className="rounded-2xl bg-foam-100 p-5 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-sea-700">Booking reference</p>
            <p className="mt-1 font-display text-3xl font-bold tracking-wide select-all">{c.reference}</p>
            <p className="mt-1 text-xs text-muted">Keep this number. Take a screenshot of this page.</p>
          </div>
          <dl className="mt-6 space-y-3">
            <Row k="Name" v={c.name} />
            <Row k="Date" v={formatDate(c.date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })} />
            <Row k="Time" v={`${cfg.startTime} to ${cfg.endTime}`} muted />
            <Row k="Guests" v={c.guests} />
            {c.discount ? <Row k={`Coupon ${c.couponCode ?? ""}`} v={`−${peso(c.discount)}`} /> : null}
            <Row k="Total amount" v={peso(c.total)} />
            <Row k="Amount sent" v={peso(c.amountPaid)} />
            <Row k="Payment status" v={<span className="rounded-full bg-sun-300/60 px-2.5 py-0.5 text-xs font-bold">Pending verification</span>} />
          </dl>
          <h3 className="mt-8 text-lg font-semibold">What happens next</h3>
          <ol className="mt-3 space-y-3 text-sm text-muted">
            <li className="flex gap-3"><span className="grid size-6 flex-none place-items-center rounded-full bg-deep-900 text-xs font-bold text-white">1</span>We check your payment. Your booking is confirmed once it's verified.</li>
            <li className="flex gap-3"><span className="grid size-6 flex-none place-items-center rounded-full bg-deep-900 text-xs font-bold text-white">2</span>We'll contact you on the mobile number you gave us, and confirm any additional guests or rentals.</li>
            <li className="flex gap-3"><span className="grid size-6 flex-none place-items-center rounded-full bg-deep-900 text-xs font-bold text-white">3</span>Remaining balance: {peso(Math.max(0, c.total - c.amountPaid))}. We'll confirm the details with you.</li>
          </ol>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={() => window.print()} className="btn btn-outline btn-sm"><Printer size={16} /> Print or save</button>
            {messengerUrl && <a href={messengerUrl} target="_blank" rel="noopener" className="btn btn-dark btn-sm"><MessageCircle size={16} /> Message us</a>}
            <button type="button" onClick={onNew} className="btn btn-sm text-deep-900 underline">Make another booking</button>
          </div>
        </div>
      </div>
    </div>
  );
}
