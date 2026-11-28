/**
 * Editable page copy that depends on details the owner has not supplied yet.
 * Anything set to null or an empty list is hidden on the live site, or shows a
 * marked placeholder while PUBLIC_MARK_TEMP_MEDIA is not "false".
 */
import { cottage, deposit, peso } from "./pricing";

export const cottageContent = {
  /** e.g. ["Covered deck", "Slide into the sea", ...]. OWNER TO SUPPLY. Not invented. */
  amenities: [] as string[],
  /** What guests should bring. OWNER TO SUPPLY. */
  whatToBring: [] as string[],
  /** How guests get to the cottage (meeting point, boat transfer). OWNER TO SUPPLY. */
  gettingThere: null as string | null,
  /** House rules. OWNER TO SUPPLY. */
  houseRules: [] as string[],
};

export type Faq = { q: string; a: string };

export const cottageFaq: Faq[] = [
  { q: "What are the cottage hours?", a: `The cottage is yours from ${cottage.startTime} to ${cottage.endTime} on the date you book.` },
  { q: "How many guests does the rate cover?", a: `One flat rate of ${peso(cottage.rate)} per cottage covers your group of up to ${cottage.maxGuests} guests.` },
  { q: "Can we stay overnight?", a: "No. Floatopia Waves is day use only, so there are no overnight stays." },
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
