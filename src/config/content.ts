/**
 * Editable page copy that depends on details the owner has not supplied yet.
 * Anything set to null or an empty list is hidden on the live site, or shows a
 * marked placeholder while PUBLIC_MARK_TEMP_MEDIA is not "false".
 */
import { cottage, deposit, peso } from "./pricing";

export const cottageContent = {
  /** e.g. ["Covered deck", "Slide into the sea", ...]. OWNER TO SUPPLY. Not invented. */
  amenities: [] as string[],
  /** Sleeping arrangements. OWNER TO SUPPLY. */
  sleeping: null as string | null,
  /** What guests should bring. OWNER TO SUPPLY. */
  whatToBring: [] as string[],
  /** How guests get to the cottage (meeting point, boat transfer). OWNER TO SUPPLY. */
  gettingThere: null as string | null,
  /** House rules. OWNER TO SUPPLY. */
  houseRules: [] as string[],
};

export type Faq = { q: string; a: string };

export const cottageFaq: Faq[] = [
  { q: "What time is check-in and check-out?", a: `Check-in is at ${cottage.checkIn} and check-out is at ${cottage.checkOut} the next morning.` },
  { q: "How many guests does the rate cover?", a: `The ${peso(cottage.rate)} overnight rate includes up to ${cottage.includedGuests} guests. Each additional guest is ${peso(cottage.extraGuestFee)}, and larger groups are subject to our confirmation.` },
  { q: "Can we book for the daytime only?", a: "Not at the moment. All bookings are currently overnight stays." },
  { q: "How do I reserve a date?", a: `Pick an available date on the booking page, add any rentals, then send the ${peso(deposit.amount)} deposit and upload your proof of payment. You'll get a booking reference right away, and we confirm once your payment is verified.` },
  { q: "Is the deposit refundable?", a: deposit.policy },
  { q: "Are activities and rentals included?", a: "Rentals like the jetski, paddle boards and snorkels are optional add-ons, priced separately. Some depend on weather and availability, so we confirm them with you before your visit." },
];

export const aboutContent = {
  /** The real founding story. OWNER TO SUPPLY. Not invented. */
  story: null as string | null,
  /** People behind Floatopia. OWNER TO SUPPLY. */
  team: null as string | null,
};
