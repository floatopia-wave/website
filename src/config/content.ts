/**
 * Editable page copy that depends on details the owner has not supplied yet.
 * Anything set to null or an empty list is hidden on the live site, or shows a
 * marked placeholder while PUBLIC_MARK_TEMP_MEDIA is not "false".
 */
import { cottage, deposit, peso } from "./pricing";

export type Inclusion = { id: string; title: string; text: string };

/** Included with every cottage booking. Wording from the owner's customer message. */
export const cottageInclusions: Inclusion[] = [
  { id: "boat", title: "Free boat ride", text: "Unli balikan from Bakhawan Resort to the floating cottage and back." },
  { id: "water", title: "2 gallons of drinking water", text: "Free drinking water for your group." },
  { id: "grill", title: "Free use of grill", text: "For your food preparation." },
  { id: "pool", title: "Mini pool access", text: "Perfect for kids and relaxing." },
  { id: "slide", title: "Water slide", text: "For extra fun." },
  { id: "jump", title: "Jumping platform", text: "For those who want a little adventure." },
  { id: "lifejacket", title: "Life jackets", text: "Available for your safety." },
  { id: "lifeguard", title: "Lifeguard on duty", text: "For added safety during water activities." },
  { id: "cr", title: "Comfort room", text: "Available inside the cottage." },
  { id: "power", title: "Free electricity", text: "Charge all your devices all day." },
];

export const cottageContent = {
  /** What guests should bring. OWNER TO SUPPLY. */
  whatToBring: [] as string[],
  /** How guests get to the cottage. From the owner. */
  gettingThere: "Meet us at Bakhawan Resort. Our free boat (unli balikan) takes your group to the floating cottage and back as often as you need." as string | null,
  /** House rules. OWNER TO SUPPLY. */
  houseRules: [] as string[],
};

export type Faq = { q: string; a: string };

export const cottageFaq: Faq[] = [
  { q: "What are the cottage hours?", a: `The cottage is yours from ${cottage.startTime} to ${cottage.endTime} on the date you book.` },
  { q: "How many guests does the rate cover?", a: `The ${peso(cottage.rate)} rate covers up to ${cottage.includedGuests} guests. Each additional guest is ${peso(cottage.extraGuestFee)}, up to ${cottage.maxGuests} guests in total.` },
  { q: "How do we get to the cottage?", a: "Meet us at Bakhawan Resort. The boat ride to the floating cottage and back is free, and unli balikan." },
  { q: "What's included?", a: "A free boat ride (unli balikan) from Bakhawan Resort, 2 gallons of drinking water, use of the grill, mini pool, water slide, jumping platform, life jackets, a lifeguard on duty, a comfort room in the cottage and free electricity." },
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
