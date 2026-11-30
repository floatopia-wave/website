import { describe, expect, it } from "vitest";
import { fallbackConfig, quote, cleanSelection, dayStatus, manilaToday, validateDetails, validatePayment, normalizeMobile } from "@/lib/booking-rules";
import { rentals, cottage } from "@/config/pricing";

const cfg = fallbackConfig(2);
const today = "2026-12-01";
const details = { name: "Juan Dela Cruz", mobile: "0917 123 4567", email: "", facebook: "", guests: 10, date: "2026-12-10" };

describe("prices match the owner's brief", () => {
  it("cottage is ₱4,500 day use for 25 guests, ₱100 per extra, max 45, 8 AM to 4 PM, ₱2,000 deposit", () => {
    expect(cottage.rate).toBe(4500);
    expect(cottage.includedGuests).toBe(25);
    expect(cottage.extraGuestFee).toBe(100);
    expect(cottage.startTime).toBe("8:00 AM");
    expect(cottage.endTime).toBe("4:00 PM");
    expect(cottage.maxGuests).toBe(45);
    expect(cfg.deposit).toBe(2000);
  });
  it("has no overnight pricing left", () => {
    const j = JSON.stringify(cfg);
    expect(j).not.toMatch(/6000|checkIn|checkOut/);
  });
  it("rental catalog matches the brief exactly", () => {
    const m = Object.fromEntries(rentals.map((r) => [r.id, r.price]));
    expect(m).toEqual({ jetski: 7000, "paddle-hour": 300, "paddle-day": 1000, camera: 500, drone: 500, snorkel: 150, videoke: 300 });
  });
  it("jetski is ₱7,000 per hour, not ₱700", () => {
    expect(rentals.find((r) => r.id === "jetski")?.price).toBe(7000);
  });
});

describe("quote", () => {
  it("base rate up to 25 guests, no rentals", () => {
    const q = quote(25, {}, cfg);
    expect(q).toMatchObject({ cottageRate: 4500, extraGuests: 0, extraGuestsTotal: 0, rentalsTotal: 0, total: 4500, deposit: 2000, balance: 2500 });
    expect(quote(1, {}, cfg).total).toBe(4500);
  });
  it("adds ₱100 per guest over 25", () => {
    expect(quote(26, {}, cfg).extraGuestsTotal).toBe(100);
    expect(quote(30, {}, cfg).total).toBe(5000);
    expect(quote(45, {}, cfg).total).toBe(6500);
  });
  it("adds only rentals the customer selected", () => {
    const q = quote(30, { jetski: 1, snorkel: 2 }, cfg);
    expect(q.rentalLines.map((l) => [l.id, l.qty, l.amount])).toEqual([["jetski", 1, 7000], ["snorkel", 2, 300]]);
    expect(q.total).toBe(4500 + 500 + 7000 + 300);
  });
  it("ignores unknown rentals, negatives, fractions and quantities over the max", () => {
    const s = cleanSelection({ jetski: 99, snorkel: -3, camera: 1.7, hacker: 5 }, cfg);
    expect(s).toEqual({ jetski: 4, camera: 1 });
  });
});

describe("availability", () => {
  const taken = { "2026-12-10": 2, "2026-12-11": 1 };
  it("classifies days", () => {
    expect(dayStatus("2026-12-10", taken, 2, today)).toBe("full");
    expect(dayStatus("2026-12-11", taken, 2, today)).toBe("partial");
    expect(dayStatus("2026-12-12", taken, 2, today)).toBe("available");
    expect(dayStatus("2026-11-30", taken, 2, today)).toBe("past");
  });
  it("uses the backend's cottage count, not a hardcoded 2", () => {
    expect(dayStatus("2026-12-10", taken, 3, today)).toBe("partial");
  });
  it("computes today's date in Manila (UTC+8)", () => {
    expect(manilaToday(Date.parse("2026-12-01T16:30:00Z"))).toBe("2026-12-02");
    expect(manilaToday(Date.parse("2026-12-01T15:59:00Z"))).toBe("2026-12-01");
  });
});

describe("validation", () => {
  it("accepts a valid customer", () => expect(validateDetails(details, cfg, today)).toEqual({}));
  it("rejects bad mobile, past date, too many guests", () => {
    const e = validateDetails({ ...details, mobile: "12345", date: "2026-11-01", guests: 46 }, cfg, today);
    expect(Object.keys(e).sort()).toEqual(["date", "guests", "mobile"]);
  });
  it("normalizes +63 numbers", () => expect(normalizeMobile("+63 917-123-4567")).toBe("09171234567"));
  it("requires at least the deposit and a proof file", () => {
    const q = quote(10, {}, cfg);
    const e = validatePayment({ method: "GCash", amount: 1500, reference: "", paymentDate: today }, null, q, today);
    expect(Object.keys(e).sort()).toEqual(["amount", "file", "reference"]);
  });
  it("rejects oversized or wrong-type files", () => {
    const q = quote(10, {}, cfg);
    const ok = { method: "GCash", amount: 2000, reference: "ABC12345", paymentDate: today };
    expect(validatePayment(ok, { type: "image/gif", size: 1000 }, q, today).file).toBeTruthy();
    expect(validatePayment(ok, { type: "image/jpeg", size: 4_000_000 }, q, today).file).toBeTruthy();
    expect(validatePayment(ok, { type: "image/jpeg", size: 400_000 }, q, today)).toEqual({});
  });
});

describe("coupons", () => {
  it("takes percent off the whole booking, rounded to whole pesos", async () => {
    const { couponDiscount } = await import("@/lib/booking-rules");
    const q = quote(30, { jetski: 1 }, cfg, { code: "DEC10", type: "percent", value: 10 });
    expect(q.subtotal).toBe(4500 + 500 + 7000);
    expect(q.discount).toBe(1200);
    expect(q.total).toBe(10800);
    expect(q.couponCode).toBe("DEC10");
    expect(q.deposit).toBe(2000);
    expect(couponDiscount(4550, { type: "percent", value: 15 })).toBe(683);
  });
  it("peso off never goes below zero, and the deposit follows the total", () => {
    const q = quote(10, {}, cfg, { code: "FREE", type: "fixed", value: 9000 });
    expect(q.discount).toBe(4500);
    expect(q.total).toBe(0);
    expect(q.deposit).toBe(0);
  });
  it("no coupon means no discount", () => {
    const q = quote(10, {}, cfg);
    expect(q.discount).toBe(0);
    expect(q.couponCode).toBe("");
    expect(q.total).toBe(q.subtotal);
  });
  it("normalizes codes and checks date ranges inclusively", async () => {
    const { normalizeCouponCode, isCouponCode, inRanges } = await import("@/lib/booking-rules");
    expect(normalizeCouponCode(" dec 10 ")).toBe("DEC10");
    expect(isCouponCode("DEC10")).toBe(true);
    expect(isCouponCode("<x>")).toBe(false);
    const ranges = [{ from: "2026-12-01", to: "2026-12-03" }, { from: "2026-12-08", to: "2026-12-10" }];
    expect(["2026-12-01", "2026-12-03", "2026-12-08", "2026-12-10"].every((d) => inRanges(d, ranges))).toBe(true);
    expect(["2026-11-30", "2026-12-04", "2026-12-07", "2026-12-11"].some((d) => inRanges(d, ranges))).toBe(false);
  });
});
