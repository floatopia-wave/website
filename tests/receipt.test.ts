import { describe, expect, it } from "vitest";
import type { StaffBooking } from "@/lib/staff-types";
import { balanceLabel, blankReceipt, EDEN_LABEL, jpegToPdf, longDate, receiptFileName, receiptFromBooking, receiptNumber, receiptTotals } from "@/components/react/staff/receipt";

const booking = (o: Partial<StaffBooking> = {}): StaffBooking => ({
  reference: "FW-1", createdAt: "", date: "2026-12-01", status: "Confirmed", paymentStatus: "Verified", name: "Willie Rivera",
  mobile: "", email: "", facebook: "", guests: 10, cottageRate: 4000, rentals: "", rentalsTotal: 1250, total: 5250, depositDue: 500,
  amountSent: 500, balance: 4750, paymentMethod: "GCash", paymentReference: "", paymentDate: "", hasProof: false, source: "website",
  staffNotes: "", reviewedBy: "", reviewedAt: "", extraGuests: 0, extraGuestsTotal: 0,
  items: [
    { id: "tables", name: "Table and chairs", qty: 1, unitPrice: 150, amount: 150 },
    { id: "stove", name: "Gas stove", qty: 1, unitPrice: 500, amount: 500 },
    { id: "speaker", name: "Speaker", qty: 1, unitPrice: 300, amount: 300 },
    { id: "coke", name: "Coke Kasalo", qty: 5, unitPrice: 50, amount: 250 },
    { id: "ice", name: "Ice", qty: 10, unitPrice: 5, amount: 50 },
  ],
  ...o,
});
const opts = { today: "2026-12-01", staff: "Joselito Cabunilas", groupNo: 1 };

describe("guest receipt", () => {
  it("matches the sample receipt's numbers", () => {
    const r = receiptFromBooking(booking(), opts);
    expect(r.receiptNo).toBe("FW-20261201-001");
    expect(r.lines.map((l) => l.label)).toContain("Coke Kasalo (5 pcs)");
    expect(receiptTotals(r)).toMatchObject({ cottage: 4000, addons: 1250, extras: 0, total: 5250, downpayment: 500, balance: 4750 });
  });

  it("adds Eden's Food Package and others to the total", () => {
    const r = receiptFromBooking(booking(), opts);
    r.lines.push({ id: "e", kind: "food", label: EDEN_LABEL, amount: 1800 }, { id: "o", kind: "other", label: "Corkage", amount: 200 }, { id: "x", kind: "other", label: "", amount: 99 });
    expect(receiptTotals(r)).toMatchObject({ extras: 2000, total: 7250, balance: 6750 });
  });

  it("takes the amount paid today off the balance", () => {
    const r = { ...receiptFromBooking(booking(), opts), amountPaid: 3000 };
    const t = receiptTotals(r);
    expect(t).toMatchObject({ total: 5250, downpayment: 500, amountPaid: 3000, balance: 1750 });
    expect(balanceLabel(t)).toBe("Balance due");
    expect(balanceLabel(receiptTotals({ ...r, amountPaid: 4750 }))).toBe("Fully paid");
    const over = receiptTotals({ ...r, amountPaid: 5000 });
    expect(over.balance).toBe(-250);
    expect(balanceLabel(over)).toBe("Change / refund");
  });

  it("takes off the coupon and counts extra guests with the cottage", () => {
    const r = receiptFromBooking(booking({ discount: 400, couponCode: "SUMMER", extraGuests: 2, extraGuestsTotal: 300 }), opts);
    expect(r.discountLabel).toBe("Less: Coupon SUMMER");
    expect(receiptTotals(r)).toMatchObject({ cottage: 4300, discount: 400, total: 5150 });
  });

  it("works for a blank receipt and odd names", () => {
    expect(receiptTotals(blankReceipt(opts)).total).toBe(0);
    expect(receiptNumber("2026-12-01", 12)).toBe("FW-20261201-012");
    expect(longDate("2026-12-01")).toBe("December 1, 2026");
    expect(receiptFileName({ ...blankReceipt(opts), renter: "José dela Cruz / Group" })).toBe("Floatopia_Waves_Receipt_José_dela_Cruz_Group");
  });

  it("writes a valid one-page PDF with correct xref offsets", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
    const pdf = jpegToPdf(jpeg, 10, 14, 419.528, 595.276);
    const text = new TextDecoder("latin1").decode(pdf);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    const startxref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(startxref, startxref + 4)).toBe("xref");
    const offsets = [...text.matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(text.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
    expect(text).toContain("/MediaBox [0 0 419.528 595.276]");
  });
});
