/**
 * Single source of prices for display and for the booking calculator.
 *
 * When the Apps Script backend offers `getConfig`, the booking flow uses the backend's values
 * and these become the fallback shown on content pages. Change a price here and every page,
 * card and the booking summary update together.
 */
export type Peso = number;

export const cottage = {
  name: "Overnight Floating Cottage",
  rate: 6000 as Peso,
  includedGuests: 15,
  extraGuestFee: 200 as Peso,
  /** Highest total guests the booking form accepts. Current live limit is 45; OWNER TO CONFIRM. */
  maxGuests: 45,
  checkIn: "4:30 PM",
  checkOut: "7:00 AM",
  bookingModel: "Overnight only",
} as const;

/**
 * Deposit currently required by the live booking page (₱2,000, non-refundable, date change allowed).
 * Replaced by the backend's value once `getConfig` exists. OWNER TO CONFIRM for the ₱6,000 rate.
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
    short: "Keep a board for your whole stay and paddle whenever the water calls.",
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
    short: "Because no Filipino island night is complete without a song.",
    qtyLabel: "sets", maxQty: 1, confirmationNote: EQUIPMENT, mediaKey: "rental.videoke",
  },
];

export const rentalById = (id: string) => rentals.find((r) => r.id === id);

export const peso = (n: number) =>
  `₱${n.toLocaleString("en-PH", { maximumFractionDigits: 0 })}`;
