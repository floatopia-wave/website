import { useCallback, useEffect, useState } from "react";

type FormEvent = { preventDefault(): void };
import { CalendarDays, ClipboardList, History, KeyRound, LayoutDashboard, LogOut, Plus, RefreshCw, Ship, TicketPercent } from "lucide-react";
import type { BookingsResponse, ManualBookingResult, StaffBooking, StaffUser } from "@/lib/staff-types";
import { api, ApiError, setSignedOutHandler } from "./lib";
import { Alert, Button, Field, inputCls, Loading, Spinner } from "./ui";
import Overview from "./Overview";
import Bookings from "./Bookings";
import BookingDrawer from "./BookingDrawer";
import CalendarView from "./CalendarView";
import Manifest from "./Manifest";
import ActivityLog from "./ActivityLog";
import Coupons from "./Coupons";
import AddBooking from "./AddBooking";
import InstallApp from "./InstallApp";
import { fmtDate } from "./lib";

type Tab = "overview" | "bookings" | "calendar" | "manifest" | "coupons" | "activity";
const TABS: { id: Tab; label: string; icon: typeof LayoutDashboard; owner?: boolean }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "bookings", label: "Bookings", icon: ClipboardList },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "manifest", label: "Dock manifest", icon: Ship },
  { id: "coupons", label: "Coupons", icon: TicketPercent, owner: true },
  { id: "activity", label: "Activity", icon: History, owner: true },
];

export default function StaffApp({ initialUser, configured, demo }: { initialUser: StaffUser | null; configured: boolean; demo: boolean }) {
  const [user, setUser] = useState<StaffUser | null>(initialUser);
  useEffect(() => setSignedOutHandler(() => setUser(null)), []);

  if (!user) return <Login configured={configured} demo={demo} onSignedIn={setUser} />;
  if (user.mustChange) return <AuthFrame title="Choose a new password" subtitle="You signed in with a temporary password. Pick your own to continue."><ChangePassword forced onDone={setUser} onCancel={() => signOut(setUser)} /></AuthFrame>;
  return <Shell user={user} setUser={setUser} demo={demo} />;
}

async function signOut(setUser: (u: StaffUser | null) => void) {
  try { await fetch("/api/staff/logout", { method: "POST", credentials: "same-origin" }); } catch { /* cookie expires anyway */ }
  setUser(null);
}

function AuthFrame({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-deep-900 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center text-white">
          <div className="font-display text-2xl font-semibold">Floatopia Waves</div>
          <div className="text-sm tracking-wide text-sea-300 uppercase">Staff</div>
        </div>
        <div className="rounded-3xl bg-white p-6 shadow-lift sm:p-8">
          <h1 className="font-display text-2xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
        <div className="mt-6 flex justify-center"><InstallApp className="flex min-h-11 items-center gap-2 rounded-full bg-sun-400 px-5 text-sm font-bold text-deep-900 hover:bg-sun-300" /></div>
        <p className="mt-6 text-center text-xs text-white/60"><a href="/" className="underline">Back to the website</a></p>
      </div>
    </main>
  );
}

function Login({ configured, demo, onSignedIn }: { configured: boolean; demo: boolean; onSignedIn: (u: StaffUser) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const r = await api<{ user: StaffUser }>("/api/staff/login", { method: "POST", body: { email, password } });
      setPassword("");
      onSignedIn(r.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthFrame title="Sign in" subtitle="For Floatopia Waves staff only.">
      {!configured && <div className="mb-4"><Alert>Staff sign-in isn't set up on this site yet.</Alert></div>}
      {demo && <div className="mb-4"><Alert kind="info">Demo mode with sample data. Sign in as <b>owner@demo.test</b> or <b>staff@demo.test</b>, password <b>floatopia-demo</b>.</Alert></div>}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email"><input className={inputCls} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input className={inputCls} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" kind="dark" className="w-full" disabled={busy || !configured}>{busy ? <><Spinner /> Signing in…</> : "Sign in"}</Button>
        <p className="text-center text-xs text-muted">Forgot your password? Ask the owner to reset it.</p>
      </form>
    </AuthFrame>
  );
}

function ChangePassword({ forced, onDone, onCancel }: { forced?: boolean; onDone: (u: StaffUser) => void; onCancel: () => void }) {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (next !== again) { setError("The new passwords don't match."); return; }
    if (next.length < 10) { setError("Use at least 10 characters."); return; }
    setBusy(true); setError("");
    try {
      const r = await api<{ user: StaffUser }>("/api/staff/password", { method: "POST", body: { currentPassword: cur, newPassword: next } });
      onDone(r.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={forced ? "Temporary password" : "Current password"}><input className={inputCls} type="password" autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
      <Field label="New password" hint="At least 10 characters. A short phrase is easiest to remember."><input className={inputCls} type="password" autoComplete="new-password" required minLength={10} value={next} onChange={(e) => setNext(e.target.value)} /></Field>
      <Field label="New password again"><input className={inputCls} type="password" autoComplete="new-password" required value={again} onChange={(e) => setAgain(e.target.value)} /></Field>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-3">
        <Button type="submit" kind="dark" className="flex-1" disabled={busy}>{busy ? <><Spinner /> Saving…</> : "Save new password"}</Button>
        <Button kind="outline" onClick={onCancel}>{forced ? "Sign out" : "Cancel"}</Button>
      </div>
    </form>
  );
}

function Shell({ user, setUser, demo }: { user: StaffUser; setUser: (u: StaffUser | null) => void; demo: boolean }) {
  const [tab, setTabState] = useState<Tab>(() => {
    const h = (typeof location !== "undefined" ? location.hash.slice(1) : "") as Tab;
    return TABS.some((t) => t.id === h && (!t.owner || user.role === "Owner")) ? h : "overview";
  });
  const setTab = (t: Tab) => { setTabState(t); history.replaceState(null, "", `#${t}`); window.scrollTo(0, 0); };
  const [data, setData] = useState<BookingsResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [openRef, setOpenRef] = useState<string | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [bookingFilter, setBookingFilter] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      setData(await api<BookingsResponse>("/api/staff/bookings"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't load bookings.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  // Refresh when staff come back to the tab, so a phone left open overnight isn't stale.
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [load]);

  const replaceBooking = (b: StaffBooking) => setData((d) => d && { ...d, bookings: d.bookings.map((x) => (x.reference === b.reference ? { ...x, ...b, items: b.items ?? x.items } : x)) });
  const open = data?.bookings.find((b) => b.reference === openRef) ?? null;
  const tabs = TABS.filter((t) => !t.owner || user.role === "Owner");
  const showBookings = (filter: string) => { setBookingFilter(filter); setTab("bookings"); };
  const startAdd = () => { setNotice(""); setAdding(true); };
  const onAdded = (b: StaffBooking | undefined, r: ManualBookingResult) => {
    setAdding(false);
    if (b) setData((d) => d && (d.bookings.some((x) => x.reference === b.reference) ? d : { ...d, bookings: [...d.bookings, b] }));
    setNotice(r.duplicate ? `That booking was already saved (${r.reference}).`
      : `Saved ${b ? `${b.source} booking for ${b.name} on ${fmtDate(b.date)}` : r.reference}.` +
        (r.overbooked ? ` That day now has ${r.takenAfter} groups for ${r.cottages} cottages.` : "") +
        " It now blocks the date on the website and shows on Google Calendar.");
    setOpenRef(r.reference);
    void load();
  };

  return (
    <div className="min-h-dvh pb-24 lg:pb-8">
      <header className="no-print sticky top-0 z-40 bg-deep-900 text-white shadow-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <div className="font-display text-lg leading-tight font-semibold">Floatopia Staff</div>
            <div className="truncate text-xs text-white/70">{user.name || user.email} · {user.role}{demo ? " · demo data" : ""}</div>
          </div>
          <InstallApp className="flex min-h-10 items-center gap-1.5 rounded-full border border-white/30 px-3 text-sm font-bold hover:bg-white/10 [&>span]:hidden sm:[&>span]:inline" />
          <button onClick={startAdd} disabled={!data} className="flex min-h-10 items-center gap-1.5 rounded-full bg-sun-400 px-3.5 text-sm font-bold text-deep-900 hover:bg-sun-300 disabled:opacity-50" aria-label="Add booking" title="Add a phone, Messenger or walk-in booking">
            <Plus size={18} /><span className="hidden sm:inline">Add booking</span>
          </button>
          <button onClick={() => void load()} disabled={loading} className="grid size-10 place-items-center rounded-full hover:bg-white/10" aria-label="Refresh">
            <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
          </button>
          <button onClick={() => setPwOpen(true)} className="grid size-10 place-items-center rounded-full hover:bg-white/10" aria-label="Change password" title="Change password"><KeyRound size={18} /></button>
          <button onClick={() => void signOut(setUser)} className="flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-bold hover:bg-white/10" aria-label="Sign out"><LogOut size={18} /><span className="hidden sm:inline">Sign out</span></button>
        </div>
        <nav className="mx-auto hidden max-w-6xl gap-1 px-4 pb-2 lg:flex" aria-label="Staff sections">
          {tabs.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined}
              className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition ${tab === t.id ? "bg-white text-deep-900" : "text-white/80 hover:bg-white/10"}`}>
              <t.icon size={16} /> {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5">
        {error && <div className="no-print mb-4"><Alert>{error} <button className="ml-2 font-bold underline" onClick={() => void load()}>Try again</button></Alert></div>}
        {notice && <div className="no-print mb-4"><Alert kind="ok">{notice} <button className="ml-2 font-bold underline" onClick={() => setNotice("")}>Dismiss</button></Alert></div>}
        {data?.legacyError && <div className="no-print mb-4"><Alert kind="info">{data.legacyError} Only website bookings are shown right now.</Alert></div>}
        {tab === "calendar" ? <CalendarView user={user} bookings={data?.bookings ?? []} onOpen={setOpenRef} />
          : tab === "activity" ? <ActivityLog />
          : tab === "coupons" ? <Coupons />
          : !data ? (loading ? <Loading label="Loading bookings…" /> : null)
          : tab === "overview" ? <Overview data={data} onOpen={setOpenRef} onShow={showBookings} onAdd={startAdd} />
          : tab === "bookings" ? <Bookings data={data} onOpen={setOpenRef} initialFilter={bookingFilter} onFilterUsed={() => setBookingFilter(null)} onAdd={startAdd} />
          : <Manifest data={data} onOpen={setOpenRef} />}
      </main>

      <nav className="no-print fixed inset-x-0 bottom-0 z-40 flex border-t border-sand-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Staff sections">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined}
            className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${tab === t.id ? "text-sea-700" : "text-deep-900/60"}`}>
            <t.icon size={20} /> {t.label.replace("Dock manifest", "Manifest")}
          </button>
        ))}
      </nav>

      {data && open && (
        <BookingDrawer booking={open} data={data} onClose={() => setOpenRef(null)} onChanged={replaceBooking} onReload={load} />
      )}
      {data && adding && <AddBooking data={data} onClose={() => setAdding(false)} onSaved={onAdded} />}
      {pwOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-deep-950/50 px-4" role="dialog" aria-modal="true" aria-label="Change password">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-lift">
            <h2 className="mb-4 font-display text-xl font-semibold">Change password</h2>
            <ChangePassword onDone={(u) => { setUser(u); setPwOpen(false); }} onCancel={() => setPwOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
