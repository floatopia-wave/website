import { track as vercelTrack } from "@vercel/analytics";

// One place to report conversions. Providers are optional; with none configured this only queues.
type EventName = "booking_started" | "booking_step" | "booking_submitted" | "booking_failed" | "inquiry_sent" | "cta_click" | "availability_date_tap" | "coupon_applied";

declare global {
  interface Window { floatopiaEvents?: unknown[]; gtag?: (...a: unknown[]) => void; fbq?: (...a: unknown[]) => void }
}

export function track(name: EventName, params: Record<string, string | number | boolean> = {}) {
  if (typeof window === "undefined") return;
  window.floatopiaEvents?.push({ name, params, at: Date.now() });
  window.gtag?.("event", name, params);
  // Custom events show in Vercel Analytics on Pro plans; on the free plan they are ignored.
  try { vercelTrack(name, params); } catch { /* analytics must never break the page */ }
  if (window.fbq) {
    if (name === "booking_submitted") window.fbq("track", "Purchase", { currency: "PHP", value: params.value ?? 0 });
    else if (name === "booking_started") window.fbq("track", "InitiateCheckout");
    else if (name === "inquiry_sent") window.fbq("track", "Lead");
  }
}

/** UTM parameters from the landing URL, kept for the session so bookings can record their source. */
export function captureUtm(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const KEY = "fw_utm";
  const fromUrl = Object.fromEntries([...new URLSearchParams(location.search)].filter(([k]) => k.startsWith("utm_")));
  if (Object.keys(fromUrl).length) sessionStorage.setItem(KEY, JSON.stringify(fromUrl));
  try { return JSON.parse(sessionStorage.getItem(KEY) || "{}"); } catch { return {}; }
}
