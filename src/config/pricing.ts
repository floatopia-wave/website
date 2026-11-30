/**
 * Single source of prices for display and for the booking calculator.
 *
 * When the Apps Script backend offers `getConfig`, the booking flow uses the backend's values
 * and these become the fallback shown on content pages. Change a price here and every page,
 * card and the booking summary update together.
 */
export type Peso = number;

export const cottage = {
  name: "Day-Use Floating Cottage",
  /** How many floating cottages there are. Each booking reserves one; the calendar counts per cottage. */
  count: 2,
  /** Rate per cottage per day, covering up to includedGuests. */
  rate: 4500 as Peso,
  includedGuests: 25,
  /** Per guest above includedGuests. */
  extraGuestFee: 100 as Peso,
  /** Highest group size the booking form accepts (same as the current live booking page). */
  maxGuests: 45,
  startTime: "8:00 AM",
  endTime: "4:00 PM",
  bookingModel: "Day use only (no overnight stays)",
} as const;

/**
 * Deposit currently required by the live booking page (₱2,000, non-refundable, date change allowed).
 * The new website backend's `getConfig` value wins when it is deployed.
 */
export const deposit = {
  amount: 2000 as Peso,
  policy:
    "The deposit confirms your date. It is non-refundable, but you may request a change of date.",
} as const;

export type RentalUnit = "hour" | "day" | "battery" | "session" | "booking";

export type Rental = {
  id: string;
  name: string;
  price: Peso;
  unit: RentalUnit;
  /** Label after the price, e.g. "/hour". */
  priceLabel: string;
  short: string;
  /** Extra usage note shown under the price. */
  note?: string;
  /** What the quantity stepper counts in the booking flow. */
  qtyLabel: string;
  maxQty: number;
  /** Shown when availability depends on weather, equipment or staff. */
  confirmationNote?: string;
  /** Matches an id in the existing Apps Script / Lovable catalog, so bookings stay compatible. */
  legacyId: string;
  mediaKey: string;
};

const WEATHER = "Subject to weather and availability. We confirm with you before your visit.";
const EQUIPMENT = "Subject to availability. We confirm with you before your visit.";

export const rentals: Rental[] = [
  {
    id: "jetski", legacyId: "jetski", name: "Jetski", price: 7000, unit: "hour", priceLabel: "/hour",
    short: "Open water, full throttle. The fastest way to see the coastline.",
    qtyLabel: "hours", maxQty: 4, confirmationNote: WEATHER, mediaKey: "rental.jetski",
  },
  {
    id: "paddle-hour", legacyId: "paddle-hour", name: "Paddle Board", price: 300, unit: "hour", priceLabel: "/hour",
    short: "Stand up, kneel or sit. Calm water around the cottage is ideal for first-timers.",
    qtyLabel: "hours", maxQty: 8, confirmationNote: EQUIPMENT, mediaKey: "rental.paddle",
  },
  {
    id: "paddle-day", legacyId: "paddle-day", name: "Paddle Board, Whole Day", price: 1000, unit: "day", priceLabel: "/day",
    short: "Keep a board for the whole day and paddle whenever the water calls.",
    qtyLabel: "boards", maxQty: 4, confirmationNote: EQUIPMENT, mediaKey: "rental.paddleDay",
  },
  {
    id: "snorkel", legacyId: "snorkel", name: "Snorkel", price: 150, unit: "day", priceLabel: "/day per piece",
    short: "Mask on, face down. See what lives beneath the cottage.",
    qtyLabel: "pieces", maxQty: 30, confirmationNote: EQUIPMENT, mediaKey: "rental.snorkel",
  },
  {
    id: "camera", legacyId: "camera", name: "Underwater Camera", price: 500, unit: "battery", priceLabel: "/battery",
    short: "Take your memories below the surface.",
    note: "One battery lasts about 1 to 2 hours.",
    qtyLabel: "batteries", maxQty: 4, confirmationNote: EQUIPMENT, mediaKey: "rental.camera",
  },
  {
    id: "drone", legacyId: "drone", name: "Drone Rental", price: 500, unit: "session", priceLabel: "/session",
    short: "Your group and the cottage from above.",
    note: "One session is about 10 to 15 minutes of flight.",
    qtyLabel: "sessions", maxQty: 4, confirmationNote: WEATHER, mediaKey: "rental.drone",
  },
  {
    id: "videoke", legacyId: "speaker", name: "Mini Videoke", price: 300, unit: "booking", priceLabel: "",
    short: "Because no Filipino barkada day is complete without a song.",
    qtyLabel: "sets", maxQty: 1, confirmationNote: EQUIPMENT, mediaKey: "rental.videoke",
  },
];

export const rentalById = (id: string) => rentals.find((r) => r.id === id);

export const peso = (n: number) =>
  `₱${n.toLocaleString("en-PH", { maximumFractionDigits: 0 })}`;
