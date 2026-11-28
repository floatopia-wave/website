import { business } from "./business";
import { cottage } from "./pricing";

/** Page titles and descriptions. Written for people first; search terms appear where they read naturally. */
export const seo = {
  home: {
    title: "Floatopia Waves | Floating Cottage & Ocean Adventures on Samal Island",
    description: "Stay overnight on a floating cottage off Samal Island, Davao del Norte. Jetski, paddle boarding, snorkeling and island nights on the water. Check dates and book online.",
  },
  cottage: {
    title: "Overnight Floating Cottage on Samal Island | Floatopia Waves",
    description: `Book the Floatopia Waves floating cottage on Samal Island: ₱${cottage.rate.toLocaleString()} overnight for up to ${cottage.includedGuests} guests, check-in ${cottage.checkIn}, check-out ${cottage.checkOut}.`,
  },
  activities: {
    title: "Samal Island Activities: Jetski, Paddle Board & Snorkel Rentals | Floatopia Waves",
    description: "Jetski rides, paddle boards, snorkels, underwater cameras, drone shots and mini videoke at Floatopia Waves on Samal Island. See current prices and add them to your booking.",
  },
  booking: {
    title: "Book Your Stay | Floatopia Waves Floating Cottage, Samal Island",
    description: "Check live availability and book the Floatopia Waves floating cottage on Samal Island. Pick a date, add rentals, pay your deposit and get your booking reference.",
  },
  gallery: {
    title: "Gallery | Floatopia Waves, Samal Island",
    description: "Photos and videos from Floatopia Waves: the floating cottage, jetski adventures, watersports and marine life around Samal Island.",
  },
  about: {
    title: "About Floatopia Waves | A Different Side of Samal Island",
    description: "Floatopia Waves is a floating cottage and ocean adventure destination on Samal Island, Davao del Norte, Philippines.",
  },
  contact: {
    title: "Contact Floatopia Waves | Samal Island, Davao del Norte",
    description: "Questions about the Floatopia Waves floating cottage? Message us, find us on Samal Island, or check availability online.",
  },
} as const;

export const defaultOgImage = "/assets/og/og-default.jpg";

/** LocalBusiness structured data, built only from verified details in business.ts. */
export function businessJsonLd(siteUrl: string) {
  const c = business.contact;
  const sameAs = [c.facebookUrl, c.instagramUrl, c.tiktokUrl].filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": ["LodgingBusiness", "TouristAttraction"],
    name: business.legalName,
    alternateName: business.name,
    url: siteUrl,
    image: new URL(defaultOgImage, siteUrl).toString(),
    description: seo.home.description,
    address: {
      "@type": "PostalAddress",
      ...(business.location.address ? { streetAddress: business.location.address } : {}),
      addressLocality: business.location.area,
      addressRegion: business.location.province,
      addressCountry: "PH",
    },
    ...(business.location.geo ? { geo: { "@type": "GeoCoordinates", latitude: business.location.geo.lat, longitude: business.location.geo.lng } } : {}),
    ...(c.phone ? { telephone: c.phone } : {}),
    ...(c.email ? { email: c.email } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    checkinTime: "16:30",
    checkoutTime: "07:00",
    priceRange: `₱${cottage.rate.toLocaleString()}`,
    currenciesAccepted: "PHP",
  };
}
