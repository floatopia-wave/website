// Guest receipt made on the staff page after the guest's day: the form's data, the totals,
// drawing it in the same layout as the owner's sample receipt, and saving it as a PDF or image.
// Everything runs in the browser; nothing is sent to the backend.

import type { StaffBooking } from "@/lib/staff-types";

export type ReceiptLineKind = "cottage" | "addon" | "food" | "other";
export type ReceiptLine = { id: string; kind: ReceiptLineKind; label: string; amount: number };

export type ReceiptData = {
  receiptNo: string;
  /** yyyy-MM-dd */
  date: string;
  renter: string;
  staff: string;
  lines: ReceiptLine[];
  /** Coupon discount taken off the total, if any. */
  discount: number;
  discountLabel: string;
  downpayment: number;
  /** Paid by the guest on their day, on top of the downpayment. */
  amountPaid: number;
};

export const EDEN_LABEL = "Eden's Food Package";

let seq = 0;
export const lineId = () => `l${Date.now().toString(36)}${(seq++).toString(36)}`;

const money = (n: number | null | undefined) => (typeof n === "number" && isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0);

/** "FW-20261201-001": receipt date plus the group's number that day. */
export function receiptNumber(date: string, n: number) {
  return `FW-${date.replace(/-/g, "")}-${String(Math.max(1, n)).padStart(3, "0")}`;
}

/** Prefill the receipt from what the booking already knows. Staff can change every line. */
export function receiptFromBooking(b: StaffBooking, opts: { today: string; staff: string; groupNo: number }): ReceiptData {
  const lines: ReceiptLine[] = [];
  lines.push({ id: lineId(), kind: "cottage", label: "Cottage rental", amount: money(b.cottageRate) });
  if (b.extraGuests && money(b.extraGuestsTotal)) {
    lines.push({ id: lineId(), kind: "cottage", label: `Extra guests (${b.extraGuests} pax)`, amount: money(b.extraGuestsTotal) });
  }
  if (b.items?.length) {
    for (const it of b.items) {
      lines.push({ id: lineId(), kind: "addon", label: it.qty > 1 ? `${it.name} (${it.qty} pcs)` : it.name, amount: money(it.amount) });
    }
  } else if (b.rentals && money(b.rentalsTotal)) {
    lines.push({ id: lineId(), kind: "addon", label: b.rentals, amount: money(b.rentalsTotal) });
  }
  return {
    receiptNo: receiptNumber(opts.today, opts.groupNo),
    date: opts.today,
    renter: b.name || "",
    staff: opts.staff,
    lines,
    discount: money(b.discount),
    discountLabel: b.couponCode ? `Less: Coupon ${b.couponCode}` : "Less: Discount",
    downpayment: money(b.amountSent),
    amountPaid: 0,
  };
}

export function blankReceipt(opts: { today: string; staff: string; groupNo: number }): ReceiptData {
  return {
    receiptNo: receiptNumber(opts.today, opts.groupNo), date: opts.today, renter: "", staff: opts.staff,
    lines: [{ id: lineId(), kind: "cottage", label: "Cottage rental", amount: 0 }],
    discount: 0, discountLabel: "Less: Discount", downpayment: 0, amountPaid: 0,
  };
}

/** Lines that go on the paper: no blank descriptions, no zero amounts. */
export const printedLines = (r: ReceiptData) => r.lines.filter((l) => l.label.trim() && money(l.amount) > 0);

export function receiptTotals(r: ReceiptData) {
  const sum = (k: ReceiptLineKind[]) => printedLines(r).filter((l) => k.includes(l.kind)).reduce((s, l) => s + money(l.amount), 0);
  const cottage = sum(["cottage"]);
  const addons = sum(["addon"]);
  const extras = sum(["food", "other"]);
  const gross = cottage + addons + extras;
  const discount = Math.min(money(r.discount), gross);
  const total = gross - discount;
  const downpayment = money(r.downpayment);
  const amountPaid = money(r.amountPaid);
  const balance = Math.round((total - downpayment - amountPaid) * 100) / 100;
  return { cottage, addons, extras, discount, total, downpayment, amountPaid, balance };
}

/** "Balance due", "Fully paid" or "Change / refund", for the last line of the totals. */
export const balanceLabel = (t: { balance: number; downpayment: number; amountPaid: number }) =>
  t.balance < 0 ? "Change / refund" : t.balance === 0 && (t.downpayment || t.amountPaid) ? "Fully paid" : "Balance due";

export const pesoCents = (n: number) => `₱ ${n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function longDate(ymd: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : ymd;
}

export const receiptFileName = (r: ReceiptData) =>
  `Floatopia_Waves_Receipt_${(r.renter.trim() || r.receiptNo).replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "")}`;

// ---------- Drawing ----------
// Same page as the sample: A5 portrait (419.5 × 595.3 pt). Drawn at SCALE px per point.

export const PAGE_W = 419.528;
export const PAGE_H = 595.276;
const SCALE = 3;
const TEAL = "#0e6e7e";
const TEAL_SOFT = "#e8f3f5";
const INK = "#16222b";
const MUTED = "#6b7680";
const RULE = "#d7dde2";
const FONT = `"Helvetica Neue", Helvetica, Arial, "DejaVu Sans", sans-serif`;
const L = 36; // left margin
const R = PAGE_W - 36; // right edge
const ROW = 22.5;

/** Page height in points: the sample's A5 height, taller only if there are many lines. */
export function pageHeight(r: ReceiptData) {
  const rows = printedLines(r).length || 1;
  const t = receiptTotals(r);
  const totalRows = 3 + (t.extras ? 1 : 0) + (t.discount ? 1 : 0) + (t.downpayment ? 1 : 0) + (t.amountPaid ? 1 : 0);
  const needed = 222 + rows * ROW + 14 + totalRows * 18 + 34 + 150;
  return Math.max(PAGE_H, Math.ceil(needed));
}

export function drawReceipt(canvas: HTMLCanvasElement, r: ReceiptData) {
  const H = pageHeight(r);
  canvas.width = Math.round(PAGE_W * SCALE);
  canvas.height = Math.round(H * SCALE);
  const c = canvas.getContext("2d");
  if (!c) return;
  c.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  c.textBaseline = "alphabetic";
  const font = (size: number, bold = false) => { c.font = `${bold ? "700 " : ""}${size}px ${FONT}`; };
  const text = (s: string, x: number, y: number, o: { size?: number; bold?: boolean; color?: string; align?: CanvasTextAlign; spacing?: number; maxWidth?: number } = {}) => {
    font(o.size ?? 9, o.bold);
    c.fillStyle = o.color ?? INK;
    c.textAlign = o.align ?? "left";
    if ("letterSpacing" in c) (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${o.spacing ?? 0}px`;
    c.fillText(s, x, y, o.maxWidth);
  };
  const fit = (s: string, max: number, size: number, bold = false) => {
    font(size, bold);
    if (c.measureText(s).width <= max) return s;
    let t = s;
    while (t.length > 1 && c.measureText(t + "…").width > max) t = t.slice(0, -1);
    return t + "…";
  };
  const rule = (x1: number, x2: number, y: number, color = RULE, w = 0.6) => {
    c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y); c.lineTo(x2, y); c.stroke();
  };

  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, PAGE_W, H);

  // Header band
  c.fillStyle = TEAL;
  c.fillRect(0, 0, PAGE_W, 90);
  text("OFFICIAL RECEIPT", R, 28, { size: 9.5, bold: true, color: "#ffffff", align: "right", spacing: 0.6 });
  text("FLOATOPIA WAVES", L, 52, { size: 22, bold: true, color: "#ffffff", spacing: 0.4 });
  text("Resort  ·  Philippines", L, 69, { size: 8, color: "#d9eef1" });
  text("Cottage & Equipment Rental", R, 78, { size: 8, color: "#ffffff", align: "right" });

  // Receipt no. / date / renter
  const midX = 220;
  text("RECEIPT NO.", L, 118, { size: 6.8, color: MUTED, spacing: 0.4 });
  text("DATE", midX, 118, { size: 6.8, color: MUTED, spacing: 0.4 });
  text(fit(r.receiptNo, midX - L - 10, 10.5, true), L, 133, { size: 10.5, bold: true });
  text(fit(longDate(r.date), R - midX, 10.5, true), midX, 133, { size: 10.5, bold: true });
  text("RECEIVED FROM / RENTER", L, 156, { size: 6.8, color: MUTED, spacing: 0.4 });
  text(fit(r.renter || " ", R - L, 12, true), L, 173, { size: 12, bold: true });

  // Table
  let y = 187;
  c.fillStyle = TEAL_SOFT;
  c.fillRect(L, y, R - L, 21);
  text("DESCRIPTION", L + 6, y + 13.5, { size: 7, bold: true, color: TEAL, spacing: 0.5 });
  text("AMOUNT", R - 6, y + 13.5, { size: 7, bold: true, color: TEAL, align: "right", spacing: 0.5 });
  y += 21;
  const lines = printedLines(r);
  for (const l of lines) {
    const base = y + 14.5;
    const amt = pesoCents(money(l.amount));
    font(9); const amtW = c.measureText(amt).width;
    const tag = l.kind === "addon" ? "Add-on" : "";
    font(6.5); const tagW = tag ? c.measureText(tag).width + 5 : 0;
    const label = fit(l.label.trim(), R - L - 12 - amtW - 16 - tagW, 9);
    text(label, L + 6, base, { size: 9 });
    if (tag) { font(9); text(tag, L + 6 + c.measureText(label).width + 5, base, { size: 6.5, color: MUTED }); }
    text(amt, R - 6, base, { size: 9, align: "right" });
    y += ROW;
    rule(L, R, y);
  }
  if (!lines.length) { text("No charges yet", L + 6, y + 14.5, { size: 9, color: MUTED }); y += ROW; rule(L, R, y); }

  // Totals
  const t = receiptTotals(r);
  const tx = 160;
  y += 6;
  const totalRow = (k: string, v: string, o: { bold?: boolean; size?: number } = {}) => {
    y += 18;
    text(k, tx, y - 5, { size: o.size ?? 8.5, bold: o.bold });
    text(v, R - 6, y - 5, { size: o.size ?? 8.5, bold: o.bold, align: "right" });
  };
  totalRow("Cottage subtotal", pesoCents(t.cottage));
  totalRow("Add-ons subtotal", pesoCents(t.addons));
  if (t.extras) totalRow("Food & others subtotal", pesoCents(t.extras));
  if (t.discount) totalRow(fit(r.discountLabel || "Less: Discount", 140, 8.5), `– ${pesoCents(t.discount)}`);
  rule(tx - 4, R, y + 1, INK, 0.9);
  totalRow("TOTAL AMOUNT", pesoCents(t.total), { bold: true, size: 9.5 });
  rule(tx - 4, R, y + 1, INK, 0.9);
  if (t.downpayment) totalRow("Less: Downpayment paid", `– ${pesoCents(t.downpayment)}`);
  if (t.amountPaid) totalRow("Less: Amount paid", `– ${pesoCents(t.amountPaid)}`);
  y += 8;
  c.fillStyle = TEAL;
  c.fillRect(tx - 9, y, R - tx + 9, 24);
  text(balanceLabel(t).toUpperCase(), tx - 1, y + 16, { size: 10, bold: true, color: "#ffffff", spacing: 0.4 });
  text(pesoCents(Math.abs(t.balance)), R - 6, y + 16, { size: 10.5, bold: true, color: "#ffffff", align: "right" });
  y += 24;

  // Signatures, kept near the bottom of the page like the sample
  const sigY = Math.max(y + 70, H - 103);
  const sig = (name: string, role: string, x1: number, x2: number) => {
    const mid = (x1 + x2) / 2;
    text(fit(name, x2 - x1, 9, true), mid, sigY - 4, { size: 9, bold: true, align: "center" });
    rule(x1, x2, sigY - 15, INK, 0.9);
    text(role, mid, sigY + 9, { size: 6.5, color: MUTED, align: "center" });
  };
  // Name sits under the line, as on the sample.
  sig(r.renter, "Renter", L, 194);
  sig(r.staff, "Received by (Staff)", 224, R);

  text("Thank you for choosing Floatopia Waves! Please keep this receipt for your records.", PAGE_W / 2, H - 38, { size: 6.8, color: MUTED, align: "center" });
}

// ---------- PDF ----------

/** A one-page PDF holding a single JPEG, page size in points. Small and readable by every viewer. */
export function jpegToPdf(jpeg: Uint8Array, pxW: number, pxH: number, ptW: number, ptH: number): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let len = 0;
  const push = (p: Uint8Array | string) => { const b = typeof p === "string" ? enc.encode(p) : p; parts.push(b); len += b.length; };
  const w = ptW.toFixed(3), h = ptH.toFixed(3);
  const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const obj = (n: number, body: () => void) => { offsets[n] = len; push(`${n} 0 obj\n`); body(); push("\nendobj\n"); };
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => push("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
  obj(3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
  obj(4, () => {
    push(`<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    push(jpeg);
    push("\nendstream");
  });
  obj(5, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  obj(6, () => push("<< /Producer (Floatopia Waves staff page) >>"));
  const xref = len;
  push(`xref\n0 7\n0000000000 65535 f \n${offsets.slice(1).map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}`);
  push(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, q?: number) =>
  new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't make the file."))), type, q));

export async function receiptPdf(canvas: HTMLCanvasElement, r: ReceiptData): Promise<Blob> {
  const jpeg = new Uint8Array(await (await toBlob(canvas, "image/jpeg", 0.92)).arrayBuffer());
  const pdf = jpegToPdf(jpeg, canvas.width, canvas.height, PAGE_W, pageHeight(r));
  return new Blob([pdf as BlobPart], { type: "application/pdf" });
}

export const receiptPng = (canvas: HTMLCanvasElement) => toBlob(canvas, "image/png");

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
