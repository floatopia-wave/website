import { useEffect, useState } from "react";
import type { LogEntry } from "@/lib/staff-types";
import { api, fmtDateTime } from "./lib";
import { Alert, Card, inputCls, Loading } from "./ui";

const LABELS: Record<string, string> = {
  submitBooking: "Booking", review: "Telegram review", staffUpdate: "Staff change", staffLogin: "Sign-in", staffChangePassword: "Password change",
  staffPasswordSet: "Temporary password", staffRemoved: "Staff removed", staffBlockDate: "Date blocked", staffUnblockDate: "Date unblocked",
  getAvailability: "Availability", telegram: "Telegram", staffSaveCoupon: "Coupon saved", staffAddBooking: "Booking added",
};

export default function ActivityLog() {
  const [entries, setEntries] = useState<LogEntry[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    api<{ entries: LogEntry[] }>("/api/staff/log").then((r) => setEntries(r.entries)).catch((e) => setError((e as Error).message));
  }, []);
  if (error) return <Alert>{error}</Alert>;
  if (!entries) return <Loading label="Loading activity…" />;
  const needle = q.trim().toLowerCase();
  const rows = needle ? entries.filter((e) => `${e.action} ${e.reference} ${e.result} ${e.detail}`.toLowerCase().includes(needle)) : entries;
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-semibold">Activity</h1>
      <p className="text-sm text-muted">The latest 300 entries from the sheet's Activity Log: bookings, approvals, staff changes and sign-ins.</p>
      <input className={inputCls} type="search" placeholder="Filter by name, reference or action" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter activity" />
      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-sand-200 text-xs tracking-wide text-muted uppercase"><tr><th className="px-4 py-3">When</th><th className="px-4 py-3">What</th><th className="px-4 py-3">Result</th><th className="px-4 py-3">Details</th></tr></thead>
          <tbody className="divide-y divide-sand-200">
            {rows.map((e, i) => (
              <tr key={i}>
                <td className="px-4 py-2.5 whitespace-nowrap">{fmtDateTime(e.at)}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">{LABELS[e.action] ?? e.action}{e.reference ? <div className="font-mono text-xs text-muted">{e.reference}</div> : null}</td>
                <td className="px-4 py-2.5">{e.result.replace(/_/g, " ")}</td>
                <td className="px-4 py-2.5 text-muted">{e.detail}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={4} className="px-4 py-6 text-muted">Nothing found.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
