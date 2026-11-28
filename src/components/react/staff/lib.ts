// Browser helpers for the staff dashboard. Every call goes to this site's own /api/staff/* routes;
// the browser never sees the backend URL or secret.

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string, public body?: Record<string, unknown>) {
    super(message);
  }
}

let onSignedOut: (() => void) | null = null;
export const setSignedOutHandler = (fn: () => void) => { onSignedOut = fn; };

export async function api<T>(path: string, init: { method?: "GET" | "POST"; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? "GET",
      headers: { "X-Staff": "1", ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiError("No connection. Check your internet and try again.", 0);
  }
  let j: Record<string, unknown> = {};
  try { j = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok || j.ok !== true) {
    const code = typeof j.code === "string" ? j.code : undefined;
    if (res.status === 401 && code === "unauthorized" && path !== "/api/staff/login") onSignedOut?.();
    throw new ApiError(typeof j.error === "string" ? j.error : `Request failed (${res.status}).`, res.status, code, j);
  }
  return j as T;
}

export async function fetchProof(reference: string): Promise<{ url: string; type: string }> {
  const res = await fetch(`/api/staff/proof?ref=${encodeURIComponent(reference)}`, { headers: { "X-Staff": "1" }, credentials: "same-origin", cache: "no-store" });
  if (!res.ok) {
    let msg = "Couldn't load the payment proof.";
    try { const j = await res.json(); if (typeof j.error === "string") msg = j.error; } catch { /* ignore */ }
    throw new ApiError(msg, res.status);
  }
  const blob = await res.blob();
  return { url: URL.createObjectURL(blob), type: blob.type };
}

export async function downloadReceipt(reference: string) {
  const res = await fetch(`/api/staff/receipt?ref=${encodeURIComponent(reference)}`, { headers: { "X-Staff": "1" }, credentials: "same-origin", cache: "no-store" });
  if (!res.ok) {
    let msg = "Couldn't get the receipt.";
    try { const j = await res.json(); if (typeof j.error === "string") msg = j.error; } catch { /* ignore */ }
    throw new ApiError(msg, res.status);
  }
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: `Receipt-${reference}.pdf` });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const peso = (n: number | null | undefined) => (n == null ? "—" : "₱" + Math.round(n).toLocaleString("en-PH"));

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const dow = (ymd: string) => new Date(ymd + "T00:00:00Z").getUTCDay();
/** "Sat, Dec 6, 2026" from a yyyy-MM-dd string, with no timezone surprises. */
export function fmtDate(ymd: string, opts: { year?: boolean; weekday?: boolean } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || "—";
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return `${opts.weekday === false ? "" : DAYS[dow(ymd)] + ", "}${MONTHS[m - 1]} ${d}${opts.year === false ? "" : ", " + y}`;
}
export function fmtDateTime(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso || "—";
  return d.toLocaleString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
export const addDays = (ymd: string, n: number) => new Date(Date.parse(ymd + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const manilaToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
export const monthLabel = (y: number, m: number) => `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m]} ${y}`;

export function csvDownload(filename: string, rows: (string | number)[][]) {
  const text = rows.map((r) => r.map((c) => {
    let s = String(c ?? "");
    if (/^[=+\-@]/.test(s)) s = "'" + s; // keep spreadsheet apps from running cell text as a formula
    return `"${s.replace(/"/g, '""')}"`;
  }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const telLink = (m: string) => (m ? `tel:${m.replace(/[^\d+]/g, "")}` : undefined);
export const safeFacebook = (u: string) => (/^(https?:\/\/)?([a-z0-9-]+\.)*(facebook\.com|fb\.com)\//i.test(u) ? (u.startsWith("http") ? u : "https://" + u) : undefined);
