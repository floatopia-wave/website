/**
 * Editable page copy that depends on details the owner has not supplied yet.
 * Anything set to null or an empty list is hidden on the live site, or shows a
 * marked placeholder while PUBLIC_MARK_TEMP_MEDIA is not "false".
 */
import { cottage, deposit, peso } from "./pricing";
import { business } from "./business";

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
  /** What guests should bring. Written for the owner, edit freely. */
  whatToBring: [
    "Swimwear and a change of dry clothes",
    "Towels, one for each guest",
    "Reef-safe sunscreen, hats and sunglasses",
    "Food and drinks for your group (the grill is free to use)",
    "Plates, utensils and a cooler with ice",
    "A dry bag or waterproof pouch for phones and valuables",
    "Any medicine your group needs",
    "A trash bag, so you can take your rubbish home",
  ] as string[],
  /** How guests get to the cottage. From the owner. */
  gettingThere: "Meet us at Bakhawan Resort. Our free boat (unli balikan) takes your group to the floating cottage and back as often as you need." as string | null,
  /** House rules, from the owner's Safety Reminders poster. */
  houseRules: [
    "Always wear your life jacket in the water",
    "Always supervise your children",
    "Do not swim alone",
    "Do not swim far from the cottage",
    "No swimming underneath the floating cottage",
    "Secure loose items so nothing blows or falls into the sea",
    "Practice \"leave no trace\"",
    "Stay hydrated and sun protected",
    `Keep emergency contacts readily available: ${business.contact.phone ?? "0953 377 3225"}`,
  ] as string[],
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
  /** The founding story, in the owner's own words. HTML, one <p> per paragraph. */
  story: [
    `<p>Every great adventure begins with a simple idea — and Floatopia started with a dream of creating something different.</p>`,
    `<p>Surrounded by the beautiful waters of Samal Island, we saw an opportunity to turn an ordinary day by the sea into something extraordinary. We imagined a place where people could escape their busy routines, reconnect with nature, spend quality time with loved ones, and create memories that last a lifetime.</p>`,
    `<p>That simple vision became <strong class="text-deep-900">Floatopia Waves</strong> — a floating cottage built around one idea: bringing people closer to the beauty of the ocean.</p>`,
    `<p>What started as a dream gradually became a destination for family gatherings, celebrations, adventures, and unforgettable moments on the water.</p>`,
    `<p>But Floatopia is more than just a floating cottage. It's about the laughter shared with friends, the sunsets enjoyed with family, the excitement of water adventures, and the little moments that become the best memories.</p>`,
    `<p>Today, we're proud to share that experience with everyone who visits us.</p>`,
    `<p>And this is only the beginning.</p>`,
    `<p><strong class="text-deep-900">Floatopia Waves — Where every wave brings a new memory.</strong> 🌊</p>`,
  ].join("") as string | null,
  /** People behind Floatopia. OWNER TO SUPPLY. */
  team: null as string | null,
};
