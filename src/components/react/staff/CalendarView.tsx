import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { isBlocking, type CalendarResponse, type StaffBooking, type StaffUser } from "@/lib/staff-types";
import { api, fmtDate, manilaToday, monthLabel } from "./lib";
import { Alert, Button, Card, Field, inputCls, Loading, Spinner } from "./ui";
import { BookingRow } from "./Overview";

export default function CalendarView({ user, bookings, onOpen }: { user: StaffUser; bookings: StaffBooking[]; onOpen: (r: string) => void }) {
  const [cal, setCal] = useState<CalendarResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const today = cal?.today ?? manilaToday();
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [day, setDay] = useState<string>(today);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setCal(await api<CalendarResponse>("/api/staff/calendar")); } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const cells = useMemo(() => {
    const first = new Date(Date.UTC(ym.y, ym.m, 1));
    const lead = first.getUTCDay();
    const days = new Date(Date.UTC(ym.y, ym.m + 1, 0)).getUTCDate();
    const out: (string | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= days; d++) out.push(`${ym.y}-${String(ym.m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    return out;
  }, [ym]);

  const move = (n: number) => setYm(({ y, m }) => { const d = new Date(Date.UTC(y, m + n, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });
  const taken = (d: string) => cal ? (cal.website[d] ?? 0) + (cal.blocked[d] ?? 0) + (cal.legacy[d] ?? 0) : 0;
  const dayBookings = bookings.filter((b) => b.date === day).sort((a, b) => Number(isBlocking(b.status)) - Number(isBlocking(a.status)));

  if (!cal) return loading ? <Loading label="Loading calendar…" /> : error ? <Alert>{error}</Alert> : null;
  const n = cal.cottages;

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-semibold">Calendar</h1>
      {cal.legacyError && <Alert>{cal.legacyError} Counts below leave out your existing calendar, and the booking form is paused until it can be read.</Alert>}
      {error && <Alert>{error}</Alert>}
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <button onClick={() => move(-1)} className="grid size-10 place-items-center rounded-full hover:bg-deep-900/5" aria-label="Previous month"><ChevronLeft /></button>
            <div className="font-display text-lg font-semibold">{monthLabel(ym.y, ym.m)}</div>
            <button onClick={() => move(1)} className="grid size-10 place-items-center rounded-full hover:bg-deep-900/5" aria-label="Next month"><ChevronRight /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-muted">{["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <div key={i}>{d}</div>)}</div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <div key={i} />;
              const t = taken(d);
              const full = t >= n, some = t > 0 && !full, past = d < today;
              const bg = full ? "bg-deep-900 text-white" : some ? "bg-sun-300/80" : "bg-foam-100";
              return (
                <button key={d} onClick={() => setDay(d)} aria-pressed={day === d} aria-label={`${fmtDate(d)}: ${t} of ${n} taken`}
                  className={`relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm font-bold transition ${bg} ${past ? "opacity-45" : ""} ${day === d ? "ring-2 ring-sea-500 ring-offset-2" : ""} ${d === today ? "underline decoration-2 underline-offset-4" : ""}`}>
                  {Number(d.slice(8))}
                  <span className="text-[10px] font-semibold opacity-80">{t ? `${Math.min(t, n)}/${n}` : ""}</span>
                  {cal.blocked[d] ? <span className="absolute top-1 right-1 size-1.5 rounded-full bg-red-500" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-foam-100 ring-1 ring-sand-200" /> Free</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-sun-300" /> Partly booked</span>
            <span className="flex items-center gap-1.5"><span className="size-3 rounded bg-deep-900" /> Full</span>
            <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-red-500" /> Blocked by owner</span>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <div className="font-display text-lg font-semibold">{fmtDate(day)}</div>
            <p className="text-sm text-muted">{Math.min(taken(day), n)} of {n} cottages taken</p>
            <ul className="mt-2 space-y-1 text-sm">
              <li>Website bookings: <b>{cal.website[day] ?? 0}</b></li>
              <li>Existing calendar (Messenger, walk-ins): <b>{cal.legacy[day] ?? 0}</b></li>
              <li>Blocked by owner: <b>{cal.blocked[day] ?? 0}</b>{cal.blockedRows.find((r) => r.date === day)?.reason ? ` · ${cal.blockedRows.find((r) => r.date === day)!.reason}` : ""}</li>
            </ul>
          </Card>
          <Card className="overflow-hidden">
            <div className="border-b border-sand-200 px-4 py-3 font-bold">Website bookings this day</div>
            {dayBookings.length ? <div className="divide-y divide-sand-200">{dayBookings.map((b) => <BookingRow key={b.reference} b={b} onOpen={onOpen} showDate={false} />)}</div>
              : <p className="px-4 py-4 text-sm text-muted">None.</p>}
          </Card>
          {user.role === "Owner" && <BlockForm day={day} cal={cal} today={today} onDone={load} />}
        </div>
      </div>
    </div>
  );
}

function BlockForm({ day, cal, today, onDone }: { day: string; cal: CalendarResponse; today: string; onDone: () => Promise<void> }) {
  const existing = cal.blockedRows.find((r) => r.date === day);
  const [count, setCount] = useState<string>("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  useEffect(() => { setMsg(null); setReason(""); setCount(""); }, [day]);

  const run = async (op: "block" | "unblock") => {
    if (op === "unblock" && !confirm(`Unblock ${fmtDate(day)}? Customers will be able to book it online.`)) return;
    setBusy(true); setMsg(null);
    try {
      await api("/api/staff/calendar", { method: "POST", body: op === "block" ? { op, date: day, cottages: count === "" ? null : Number(count), reason } : { op, date: day } });
      await onDone();
      setMsg({ kind: "ok", text: op === "block" ? "Date blocked." : "Block removed." });
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3 p-4">
      <div className="font-bold">Owner: block this date</div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      {existing ? (
        <>
          <p className="text-sm">Blocked: {existing.cottages == null ? "whole day" : `${existing.cottages} cottage(s)`}{existing.reason ? ` · ${existing.reason}` : ""}</p>
          <Button kind="danger" small disabled={busy} onClick={() => void run("unblock")}>{busy ? <Spinner /> : null} Remove block</Button>
        </>
      ) : day < today ? (
        <p className="text-sm text-muted">Past dates can't be blocked.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cottages">
              <select className={inputCls} value={count} onChange={(e) => setCount(e.target.value)}>
                <option value="">Whole day</option>
                {Array.from({ length: cal.cottages }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
              </select>
            </Field>
            <Field label="Reason"><input className={inputCls} maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Maintenance" /></Field>
          </div>
          <Button kind="dark" small disabled={busy} onClick={() => void run("block")}>{busy ? <Spinner /> : null} Block {fmtDate(day, { year: false })}</Button>
        </>
      )}
    </Card>
  );
}
