import { ChevronRight, Plus } from "lucide-react";
import { expected, fromCalendar, isManual, PENDING, type BookingsResponse, type StaffBooking } from "@/lib/staff-types";
import { addDays, fmtDate, peso } from "./lib";
import { Button, CalendarTag, Card, SourceTag, Kpi, NotePreview, StatusBadge } from "./ui";

export function BookingRow({ b, onOpen, showDate = true }: { b: StaffBooking; onOpen: (ref: string) => void; showDate?: boolean }) {
  return (
    <button onClick={() => onOpen(b.reference)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-foam-100">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-bold">{b.name}</span>
          <StatusBadge status={b.status} />
          {fromCalendar(b) && <CalendarTag />}
          {isManual(b) && <SourceTag source={b.source} />}
        </div>
        <div className="mt-0.5 text-sm text-muted">
          {showDate && <>{fmtDate(b.date)} · </>}{b.guests != null ? `${b.guests} guests · ` : ""}{peso(b.total)}{b.balance ? ` · ${peso(b.balance)} due` : ""}
        </div>
        <NotePreview note={b.staffNotes} />
      </div>
      <ChevronRight size={18} className="shrink-0 text-muted" />
    </button>
  );
}

export function List({ title, items, empty, onOpen, showDate, action }: { title: string; items: StaffBooking[]; empty: string; onOpen: (r: string) => void; showDate?: boolean; action?: React.ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-sand-200 px-4 py-3">
        <h2 className="font-display text-lg font-semibold">{title}</h2>{action}
      </div>
      {items.length ? <div className="divide-y divide-sand-200">{items.map((b) => <BookingRow key={b.reference} b={b} onOpen={onOpen} showDate={showDate} />)}</div>
        : <p className="px-4 py-6 text-sm text-muted">{empty}</p>}
    </Card>
  );
}

export default function Overview({ data, onOpen, onShow, onAdd }: { data: BookingsResponse; onOpen: (r: string) => void; onShow: (filter: string) => void; onAdd: () => void }) {
  const today = data.settings.today;
  const week = addDays(today, 7);
  const active = data.bookings.filter(expected);
  const pending = data.bookings.filter((b) => b.status === PENDING).sort((a, b) => a.date.localeCompare(b.date));
  const todays = active.filter((b) => b.date === today);
  const next7 = active.filter((b) => b.date > today && b.date <= week).sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = active.filter((b) => b.date >= today && b.status !== PENDING && !/pending/i.test(b.status));
  const toCollect = upcoming.reduce((s, b) => s + (b.balance ?? 0), 0);
  const guestsToday = todays.reduce((s, b) => s + (b.guests ?? 0), 0);
  const month = today.slice(0, 7);
  const deposits = data.bookings.filter((b) => !fromCalendar(b) && b.createdAt.slice(0, 7) === month && ["confirmed", "upcoming", "checked in", "completed"].includes(b.status.toLowerCase())).reduce((s, b) => s + (b.amountSent ?? 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
       <div>
        <h1 className="font-display text-2xl font-semibold">Good day{data.user.name ? `, ${data.user.name.split(" ")[0]}` : ""}</h1>
        <p className="text-sm text-muted">{fmtDate(today)} · {data.settings.startTime} to {data.settings.endTime} · {data.settings.cottages} cottages</p>
       </div>
        <Button kind="primary" small onClick={onAdd}><Plus size={16} /> Add phone / Messenger booking</Button>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi tone={pending.length ? "sun" : "plain"} label="Payment checks" value={pending.length} hint={pending.length ? "Waiting for you" : "All caught up"} onClick={() => onShow("pending")} />
        <Kpi tone="sea" label="Today" value={`${todays.length}/${data.settings.cottages}`} hint={guestsToday ? `${guestsToday} guests (website)` : `${todays.length} group${todays.length === 1 ? "" : "s"}`} />
        <Kpi label="Next 7 days" value={next7.length}  hint="Website + existing calendar" onClick={() => onShow("upcoming")} />
        <Kpi label="Balance to collect" value={peso(toCollect)} hint={`Received this month: ${peso(deposits)}`} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <List title="Needs payment check" items={pending} empty="No bookings waiting for a payment check." onOpen={onOpen} />
        <div className="space-y-5">
          <List title="Today" items={todays} empty="No groups today." onOpen={onOpen} showDate={false} />
          <List title="Next 7 days" items={next7} empty="Nothing booked in the next 7 days." onOpen={onOpen} />
        </div>
      </div>
    </div>
  );
}
