import { business } from "./business";
import { cottage } from "./pricing";

/** Page titles and descriptions. Written for people first; search terms appear where they read naturally. */
export const seo = {
  home: {
    title: "Floatopia Waves | Floating Cottage & Ocean Adventures on Samal Island",
    description: "Spend the day on one of our two floating cottages off Samal Island, Davao del Norte. Jetski, paddle boarding and snorkeling right from the water. Check dates and book online.",
  },
  cottage: {
    title: "Day-Use Floating Cottage on Samal Island | Floatopia Waves",
    description: `Book one of the two Floatopia Waves floating cottages on Samal Island: ₱${cottage.rate.toLocaleString()} for the day, ${cottage.startTime} to ${cottage.endTime}, for up to ${cottage.includedGuests} guests. Free boat ride from Bakhawan Resort.`,
  },
  activities: {
    title: "Samal Island Activities: Jetski, Paddle Board & Snorkel Rentals | Floatopia Waves",
    description: "Jetski rides, paddle boards, snorkels, underwater cameras, drone shots and mini videoke at Floatopia Waves on Samal Island. See current prices and add them to your booking.",
  },
  booking: {
    title: "Book Your Day | Floatopia Waves Floating Cottage, Samal Island",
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

/** Square logo used for Google's logo and site icon (PNG, 512x512). */
export const logoImage = "/assets/icons/logo-512.png";

/**
 * Google Search Console "HTML tag" verification code: only the content="..." value.
 * Leave null until the owner copies it from Search Console.
 */
export const googleSiteVerification: string | null = "i9NG6YwE0fyl_k7zpAJgtlR-j8OinrWxACWsyBl2jSQ";

/** Local phone like "0953 377 3225" → "+63 953 377 3225" (the format Google expects). */
export const intlPhone = (local: string) => local.trim().replace(/^0/, "+63 ");

/** LocalBusiness structured data, built only from verified details in business.ts. */
export function businessJsonLd(siteUrl: string) {
  const c = business.contact;
  const sameAs = [c.facebookUrl, c.instagramUrl, c.tiktokUrl].filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": ["TouristAttraction", "LocalBusiness"],
    name: business.legalName,
    alternateName: business.name,
    url: siteUrl,
    image: new URL(defaultOgImage, siteUrl).toString(),
    logo: new URL(logoImage, siteUrl).toString(),
    description: seo.home.description,
    address: {
      "@type": "PostalAddress",
      ...(business.location.address ? { streetAddress: business.location.address } : {}),
      addressLocality: business.location.area,
      addressRegion: business.location.province,
      addressCountry: "PH",
    },
    ...(business.location.geo ? { geo: { "@type": "GeoCoordinates", latitude: business.location.geo.lat, longitude: business.location.geo.lng } } : {}),
    ...(c.phone ? { telephone: intlPhone(c.phone) } : {}),
    ...(business.location.mapLink ? { hasMap: business.location.mapLink } : {}),
    ...(c.email ? { email: c.email } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    priceRange: `₱${cottage.rate.toLocaleString()}`,
    currenciesAccepted: "PHP",
  };
}

/** WebSite structured data: tells Google the site name to show above results (home page only). */
export function websiteJsonLd(siteUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: business.name,
    alternateName: business.legalName,
    url: siteUrl,
  };
}
