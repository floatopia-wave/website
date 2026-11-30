// Shapes shared by the staff dashboard (browser) and its /api/staff/* endpoints (server).

export type StaffRole = "Owner" | "Staff";
export type StaffUser = { email: string; name: string; role: StaffRole; mustChange: boolean };

export type BookingItem = { id: string; name: string; qty: number; unitPrice: number; amount: number };

export type StaffBooking = {
  reference: string;
  createdAt: string;
  date: string;
  status: string;
  paymentStatus: string;
  name: string;
  mobile: string;
  email: string;
  facebook: string;
  guests: number | null;
  cottageRate: number | null;
  rentals: string;
  rentalsTotal: number | null;
  total: number | null;
  depositDue: number | null;
  amountSent: number | null;
  balance: number | null;
  paymentMethod: string;
  paymentReference: string;
  paymentDate: string;
  hasProof: boolean;
  source: string;
  staffNotes: string;
  reviewedBy: string;
  reviewedAt: string;
  extraGuests: number | null;
  extraGuestsTotal: number | null;
  items: BookingItem[];
  /** "calendar" = read-only row from the existing Floatopia Waves Calendar sheet. */
  origin?: "website" | "calendar";
  legacyRow?: number;
  hasReceipt?: boolean;
  /** Coupon the guest used, and the pesos it took off the total. */
  couponCode?: string;
  discount?: number | null;
};

export type CouponRange = { from: string; to: string };
/** A coupon code as the owner manages it on the staff page (Coupons tab of the sheet). */
export type StaffCoupon = {
  code: string;
  type: "percent" | "fixed";
  value: number;
  ranges: CouponRange[];
  active: boolean;
  note: string;
  updatedAt: string;
  updatedBy: string;
  /** Bookings that used it, not counting cancelled or rejected ones. */
  uses: number;
};
export type CouponInput = Omit<StaffCoupon, "updatedAt" | "updatedBy" | "uses"> & { isNew: boolean };

export type RentalOption = { id: string; name: string; price: number; unit: string; maxQty: number };

export type StaffSettings = {
  cottages: number; startTime: string; endTime: string; timezone: string; today: string;
  /** Prices and choices for the "Add booking" form. Missing on a backend older than that form. */
  rate?: number; includedGuests?: number; extraGuestFee?: number; maxGuests?: number; deposit?: number;
  rentals?: RentalOption[]; paymentMethods?: string[]; sources?: string[];
};

/** A booking staff took by phone, Messenger or at the dock. Prices are always worked out by the backend. */
export type ManualBooking = {
  submissionId: string;
  date: string;
  name: string;
  mobile: string;
  facebook: string;
  guests: number;
  rentals: { id: string; qty: number }[];
  source: string;
  amountPaid: number;
  paymentMethod: string;
  paymentReference: string;
  notes: string;
  allowOverbook: boolean;
};

export type ManualBookingResult = { reference: string; booking?: StaffBooking; overbooked?: boolean; takenAfter?: number; cottages?: number; duplicate?: boolean };

export type BookingsResponse = {
  user: StaffUser;
  bookings: StaffBooking[];
  statuses: string[];
  paymentStatuses: string[];
  settings: StaffSettings;
  legacyError?: string;
  legacySkipped?: number;
};

export type CalendarResponse = {
  cottages: number;
  today: string;
  website: Record<string, number>;
  blocked: Record<string, number>;
  legacy: Record<string, number>;
  legacyError: string;
  blockedRows: { date: string; cottages: number | null; reason: string }[];
};

export type LogEntry = { at: string; action: string; reference: string; result: string; detail: string };

export type BookingUpdate = {
  reference: string;
  expectedStatus: string;
  status?: string;
  paymentStatus?: string;
  notes?: string;
};

/** Statuses that hold a cottage. Same list as the backend. */
export const BLOCKING_STATUSES = ["", "pending", "pending payment verification", "confirmed", "upcoming", "checked in"];
export const isBlocking = (s: string) => BLOCKING_STATUSES.includes(s.trim().toLowerCase());
export const PENDING = "Pending Payment Verification";
export const fromCalendar = (b: { origin?: string }) => b.origin === "calendar";
/** Typed in on the staff page (phone, Messenger, walk-in) rather than booked on the website. */
export const MANUAL_SOURCES = ["Phone", "Messenger", "Walk-in", "Other"];
export const isManual = (b: { origin?: string; source?: string }) => b.origin !== "calendar" && MANUAL_SOURCES.includes(b.source ?? "");
/** Expected on the day: website bookings holding a cottage, or existing-calendar rows not cancelled / no-show. */
export const expected = (b: StaffBooking) =>
  fromCalendar(b) ? !/cancel|reject|no.?show|resched/i.test(b.status) : isBlocking(b.status);
