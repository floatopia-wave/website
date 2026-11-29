import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Loader2, RefreshCw } from "lucide-react";
import Calendar from "./booking/Calendar";
import { manilaToday } from "@/lib/booking-rules";
import { fetchAvailability, formatDate } from "@/lib/booking-client";
import { track } from "@/lib/analytics";

type State = { status: "loading" } | { status: "ok"; taken: Record<string, number>; cottages: number } | { status: "error" };

/**
 * Public, read-only availability for the home and cottage pages. Uses the same /api/availability
 * endpoint as the booking page, which only returns "date → cottages taken" (website bookings,
 * staff-added bookings, blocked dates and the existing calendar, all counted by the backend).
 * No names or booking details ever reach the browser. Tapping an open date opens the booking
 * page with that date already picked.
 */
export default function AvailabilityCalendar({ source = "home" }: { source?: string }) {
  const today = useMemo(() => manilaToday(), []);
  const [state, setState] = useState<State>({ status: "loading" });
  const [going, setGoing] = useState("");

  const load = useCallback(async () => {
    setState({ status: "loading" });
    try {
      const r = await fetchAvailability();
      setState(r.ok ? { status: "ok", taken: r.taken, cottages: r.cottages } : { status: "error" });
    } catch {
      setState({ status: "error" });
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const pick = (ymd: string) => {
    setGoing(ymd);
    track("availability_date_tap", { date: ymd, source });
    location.href = `/booking?date=${ymd}`;
  };

  return (
    <div className="rounded-[1.75rem] bg-white p-5 shadow-card ring-1 ring-deep-900/5 sm:p-8">
      {state.status === "loading" && (
        <div className="grid min-h-[22rem] place-items-center text-muted" role="status">
          <span className="flex items-center gap-2 text-sm font-semibold"><Loader2 className="animate-spin" size={18} />Checking open dates…</span>
        </div>
      )}
      {state.status === "error" && (
        <div className="grid min-h-[22rem] place-items-center text-center" role="alert">
          <div>
            <p className="font-semibold text-deep-900">We couldn't load the calendar just now.</p>
            <p className="mt-1 text-sm text-muted">You can still pick a date on the booking page.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => void load()} className="btn btn-outline"><RefreshCw size={16} />Try again</button>
              <a href="/booking" className="btn btn-dark">Go to booking <ArrowRight size={16} /></a>
            </div>
          </div>
        </div>
      )}
      {state.status === "ok" && (
        <>
          <Calendar today={today} taken={state.taken} cottages={state.cottages} selected={going} onSelect={pick} variant="public" />
          <p className="mt-5 border-t border-deep-900/10 pt-4 text-sm text-muted" aria-live="polite">
            {going
              ? <span className="flex items-center gap-2 font-semibold text-deep-900"><Loader2 className="animate-spin" size={16} />Opening booking for {formatDate(going, { weekday: "short", month: "long", day: "numeric" })}…</span>
              : "Tap an open date to start your booking with that date picked."}
          </p>
        </>
      )}
    </div>
  );
}
