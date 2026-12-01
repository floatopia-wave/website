import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, FileText, Printer } from "lucide-react";
import { expected, fromCalendar, PENDING, type BookingsResponse, type StaffBooking } from "@/lib/staff-types";
import { addDays, csvDownload, fmtDate, peso } from "./lib";
import ReceiptMaker from "./ReceiptMaker";
import { Button, CalendarTag, Card, inlineInputCls, StatusBadge } from "./ui";

/** Daily dock sheet: who arrives, how many, what they rented, what to collect. */
export default function Manifest({ data, onOpen }: { data: BookingsResponse; onOpen: (r: string) => void }) {
  const [day, setDay] = useState(data.settings.today);
  const [receipt, setReceipt] = useState<{ booking: StaffBooking | null } | null>(null);
  const groups = data.bookings.filter((b) => b.date === day && expected(b)).sort((a, b) => Number(fromCalendar(b)) - Number(fromCalendar(a)) || a.createdAt.localeCompare(b.createdAt));
  const guests = groups.reduce((s, b) => s + (b.guests ?? 0), 0);
  const collect = groups.reduce((s, b) => s + (b.balance ?? 0), 0);
  const rentals = (b: (typeof groups)[number]) => (b.items.length ? b.items.map((i) => `${i.name} × ${i.qty}`).join(", ") : b.rentals || "None");

  const exportCsv = () => csvDownload(`manifest-${day}.csv`, [
    ["Group", "Source", "Name", "Mobile", "Guests", "Status", "Total", "Paid", "Balance to collect", "Rentals", "Staff notes", "Reference"],
    ...groups.map((b, i) => [i + 1, fromCalendar(b) ? "Existing calendar" : "Website", b.name, b.mobile, b.guests ?? "", b.status, b.total ?? "", b.amountSent ?? "", b.balance ?? "", rentals(b), b.staffNotes, b.reference]),
  ]);

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center gap-2">
        <h1 className="mr-auto font-display text-2xl font-semibold">Dock manifest</h1>
        <button onClick={() => setDay(addDays(day, -1))} className="grid size-11 place-items-center rounded-full bg-white ring-1 ring-deep-900/15" aria-label="Previous day"><ChevronLeft size={18} /></button>
        <input type="date" className={inlineInputCls} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Manifest date" />
        <button onClick={() => setDay(addDays(day, 1))} className="grid size-11 place-items-center rounded-full bg-white ring-1 ring-deep-900/15" aria-label="Next day"><ChevronRight size={18} /></button>
        <Button kind="outline" small onClick={() => setDay(data.settings.today)}>Today</Button>
      </div>

      <Card className="print-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <div className="font-display text-xl font-semibold">{fmtDate(day)}</div>
          <div className="text-sm text-muted">{groups.length} group{groups.length === 1 ? "" : "s"} · {data.settings.cottages} cottages · {guests ? `${guests} guests (website) · ` : ""}{peso(collect)} to collect · {data.settings.startTime} to {data.settings.endTime}</div>
          <div className="text-xs text-muted">Website bookings and your existing calendar together.</div>
        </div>
        <div className="no-print flex gap-2">
          <Button kind="outline" small onClick={() => setReceipt({ booking: null })}><FileText size={16} /> Blank receipt</Button>
          <Button kind="outline" small onClick={exportCsv} disabled={!groups.length}><Download size={16} /> CSV</Button>
          <Button kind="dark" small onClick={() => window.print()} disabled={!groups.length}><Printer size={16} /> Print</Button>
        </div>
      </Card>

      {!groups.length ? <Card className="p-10 text-center text-muted">No bookings for this day.</Card> : (
        <div className="grid gap-4 md:grid-cols-2 print:grid-cols-2">
          {groups.map((b, i) => (
            <Card key={b.reference} className="print-card p-5">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold tracking-wide text-muted uppercase">Group {i + 1}</div>
                  <button onClick={() => onOpen(b.reference)} className="text-left text-lg font-bold hover:underline">{b.name}</button>
                  <div className="text-sm text-muted">{b.mobile}</div>
                </div>
                <div className="flex flex-col items-end gap-1"><StatusBadge status={b.status} />{fromCalendar(b) && <CalendarTag />}</div>
              </div>
              {b.status === PENDING && <p className="mb-2 rounded-lg bg-sun-300/50 px-2 py-1 text-xs font-bold">Payment not yet verified</p>}
              <dl className="grid grid-cols-2 gap-y-1 text-sm">
                {b.guests != null && <><dt className="text-muted">Guests</dt><dd className="font-semibold">{b.guests}{b.extraGuests ? ` (${b.extraGuests} extra)` : ""}</dd></>}
                <dt className="text-muted">Total</dt><dd>{peso(b.total)}</dd>
                <dt className="text-muted">Paid</dt><dd>{peso(b.amountSent)}</dd>
                <dt className="text-muted">Collect</dt><dd className="font-bold">{peso(b.balance)}</dd>
                {!fromCalendar(b) && <><dt className="text-muted">Rentals</dt><dd>{rentals(b)}</dd></>}
                {fromCalendar(b) && b.paymentMethod && <><dt className="text-muted">Paid via</dt><dd>{b.paymentMethod}</dd></>}
              </dl>
              {b.staffNotes && <p className="mt-3 rounded-lg bg-foam-100 p-2 text-sm whitespace-pre-line"><span className="font-bold">Note:</span> {b.staffNotes}</p>}
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="font-mono text-[11px] text-muted">{fromCalendar(b) ? `Calendar sheet row ${b.legacyRow}` : b.reference}</div>
                <Button kind="outline" small className="no-print" onClick={() => setReceipt({ booking: b })}><FileText size={16} /> Receipt</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {receipt && <ReceiptMaker booking={receipt.booking} data={data} onClose={() => setReceipt(null)} />}
    </div>
  );
}
