import { useEffect, useMemo, useState } from "react";
import { Download, Plus, Search } from "lucide-react";
import { fromCalendar, isBlocking, isManual, PENDING, type BookingsResponse, type StaffBooking } from "@/lib/staff-types";
import { csvDownload, fmtDate, fmtDateTime, peso } from "./lib";
import { Button, CalendarTag, Card, SourceTag, inputCls, inlineInputCls, NotePreview, PayBadge, StatusBadge } from "./ui";
import { BookingRow } from "./Overview";

type When = "upcoming" | "past" | "all";
type Sort = "date-asc" | "date-desc" | "added-desc" | "added-asc";

export default function Bookings({ data, onOpen, initialFilter, onFilterUsed, onAdd }: { data: BookingsResponse; onOpen: (r: string) => void; initialFilter: string | null; onFilterUsed: () => void; onAdd: () => void }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [when, setWhen] = useState<When>("upcoming");
  const [sort, setSort] = useState<Sort>("date-asc");
  const [origin, setOrigin] = useState<"all" | "website" | "manual" | "calendar">("all");
  useEffect(() => {
    if (!initialFilter) return;
    if (initialFilter === "pending") { setStatus(PENDING); setWhen("all"); }
    if (initialFilter === "upcoming") { setStatus("active"); setWhen("upcoming"); }
    onFilterUsed();
  }, [initialFilter, onFilterUsed]);

  const today = data.settings.today;
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const digits = needle.replace(/\D/g, "");
    const list = data.bookings.filter((b) => {
      if (origin === "website" && (fromCalendar(b) || isManual(b))) return false;
      if (origin === "manual" && !isManual(b)) return false;
      if (origin === "calendar" && !fromCalendar(b)) return false;
      if (when === "upcoming" && b.date < today) return false;
      if (when === "past" && b.date >= today) return false;
      if (status === "active" && !isBlocking(b.status)) return false;
      if (status !== "all" && status !== "active" && b.status !== status) return false;
      if (!needle) return true;
      return b.name.toLowerCase().includes(needle) || b.reference.toLowerCase().includes(needle) || b.email.toLowerCase().includes(needle)
        || (digits.length >= 3 && (b.mobile.replace(/\D/g, "").includes(digits) || b.paymentReference.includes(digits)));
    });
    const by: Record<Sort, (a: StaffBooking, b: StaffBooking) => number> = {
      "date-asc": (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt),
      "date-desc": (a, b) => b.date.localeCompare(a.date),
      "added-desc": (a, b) => b.createdAt.localeCompare(a.createdAt),
      "added-asc": (a, b) => a.createdAt.localeCompare(b.createdAt),
    };
    return list.sort(by[sort]);
  }, [data.bookings, q, status, when, sort, today, origin]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const b of data.bookings) c[b.status] = (c[b.status] ?? 0) + 1;
    return c;
  }, [data.bookings]);

  const exportCsv = () => csvDownload(`floatopia-bookings-${today}.csv`, [
    ["Source", "Reference", "Booking date", "Status", "Payment status", "Name", "Mobile", "Email", "Guests", "Rentals", "Total", "Amount sent", "Balance", "Payment method", "Payment ref", "Created", "Staff notes", "Reviewed by"],
    ...rows.map((b) => [fromCalendar(b) ? "Existing calendar" : isManual(b) ? b.source : "Website", b.reference, b.date, b.status, b.paymentStatus, b.name, b.mobile, b.email, b.guests ?? "", b.rentals, b.total ?? "", b.amountSent ?? "", b.balance ?? "", b.paymentMethod, b.paymentReference, fmtDateTime(b.createdAt), b.staffNotes, b.reviewedBy]),
  ]);

  const chip = (value: string, label: string, n?: number) => (
    <button key={value} onClick={() => setStatus(value)} aria-pressed={status === value}
      className={`min-h-9 shrink-0 rounded-full px-3.5 text-sm font-bold whitespace-nowrap ring-1 transition ${status === value ? "bg-deep-900 text-white ring-deep-900" : "bg-white text-deep-900 ring-deep-900/15 hover:ring-deep-900/40"}`}>
      {label}{n != null ? <span className="ml-1 opacity-60">{n}</span> : null}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Bookings</h1>
        <div className="flex gap-2">
          <Button kind="primary" small onClick={onAdd}><Plus size={16} /> Add booking</Button>
          <Button kind="outline" small onClick={exportCsv} disabled={!rows.length}><Download size={16} /> CSV</Button>
        </div>
      </div>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
        <input className={`${inputCls} pl-10`} type="search" placeholder="Search name, mobile, reference or payment ref" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search bookings" />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {chip("all", "All")}
        {chip(PENDING, "Payment check", counts[PENDING] ?? 0)}
        {chip("active", "Holding a cottage")}
        {data.statuses.filter((s) => s !== PENDING).map((s) => chip(s, s, counts[s] ?? 0))}
      </div>
      <div className="flex flex-wrap gap-3">
        <select className={inlineInputCls} value={when} onChange={(e) => setWhen(e.target.value as When)} aria-label="Date range">
          <option value="upcoming">Today and later</option>
          <option value="past">Past dates</option>
          <option value="all">All dates</option>
        </select>
        <select className={inlineInputCls} value={origin} onChange={(e) => setOrigin(e.target.value as typeof origin)} aria-label="Source">
          <option value="all">All sources</option>
          <option value="website">Booked on the website only</option>
          <option value="manual">Phone / Messenger / walk-in only</option>
          <option value="calendar">Existing calendar only</option>
        </select>
        <select className={inlineInputCls} value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
          <option value="date-asc">Booking date, soonest first</option>
          <option value="date-desc">Booking date, latest first</option>
          <option value="added-desc">Newest added first</option>
          <option value="added-asc">Oldest added first</option>
        </select>
      </div>
      <p className="text-sm text-muted">{rows.length} booking{rows.length === 1 ? "" : "s"}</p>

      {/* Phones: cards. Desktop: table. */}
      <Card className="overflow-hidden md:hidden">
        {rows.length ? <div className="divide-y divide-sand-200">{rows.map((b) => <BookingRow key={b.reference} b={b} onOpen={onOpen} />)}</div>
          : <p className="px-4 py-6 text-sm text-muted">No bookings match.</p>}
      </Card>
      <Card className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-sand-200 text-xs tracking-wide text-muted uppercase">
            <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Guest</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Payment</th><th className="px-4 py-3 text-right">Guests</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-right">Balance</th><th className="px-4 py-3">Reference</th></tr>
          </thead>
          <tbody className="divide-y divide-sand-200">
            {rows.map((b) => (
              <tr key={b.reference} onClick={() => onOpen(b.reference)} className="cursor-pointer hover:bg-foam-100">
                <td className="px-4 py-3 whitespace-nowrap">{fmtDate(b.date)}</td>
                <td className="px-4 py-3"><button className="text-left font-bold hover:underline" onClick={(e) => { e.stopPropagation(); onOpen(b.reference); }}>{b.name}</button><div className="text-xs text-muted">{b.mobile}</div><NotePreview note={b.staffNotes} /></td>
                <td className="px-4 py-3"><div className="flex flex-col items-start gap-1"><StatusBadge status={b.status} />{fromCalendar(b) && <CalendarTag />}{isManual(b) && <SourceTag source={b.source} />}</div></td>
                <td className="px-4 py-3"><PayBadge status={b.paymentStatus} /><div className="text-xs text-muted">{b.paymentMethod}</div></td>
                <td className="px-4 py-3 text-right">{b.guests ?? "—"}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">{peso(b.total)}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">{b.balance ? peso(b.balance) : "—"}</td>
                <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">{fromCalendar(b) ? (b.reference.startsWith("CAL-ROW-") ? `Sheet row ${b.legacyRow}` : b.reference) : b.reference}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8} className="px-4 py-6 text-muted">No bookings match.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
