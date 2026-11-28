/**
 * Business facts shown across the site. Edit this file to update them everywhere.
 *
 * Rule: only verified details go here. Anything not yet supplied by the owner is `null`,
 * and the UI shows a clearly marked placeholder (or hides the item) instead of inventing it.
 */
export const business = {
  name: "Floatopia Waves",
  legalName: "Floatopia Waves Floating Cottage",
  tagline: "Floating cottage and ocean adventures on Samal Island",
  location: {
    area: "Samal Island",
    province: "Davao del Norte",
    country: "Philippines",
    /** Street address or landmark. Not supplied yet. */
    address: null as string | null,
    /** Google Maps embed URL (Share → Embed a map → copy the src). Not supplied yet. */
    mapEmbedUrl: null as string | null,
    /** Google Maps link for directions. Not supplied yet. */
    mapLink: null as string | null,
    /** Coordinates for local SEO. Not supplied yet. */
    geo: null as { lat: number; lng: number } | null,
  },
  contact: {
    /** Primary phone, e.g. "0917 000 0000". Not supplied yet. */
    phone: null as string | null,
    email: null as string | null,
    /**
     * Messenger username, from the previous floatopia site (m.me/floatopiawaves).
     * OWNER TO CONFIRM before launch.
     */
    messengerUsername: "floatopiawaves" as string | null,
    /** Full Facebook page URL. Not supplied yet. */
    facebookUrl: null as string | null,
    instagramUrl: null as string | null,
    tiktokUrl: null as string | null,
  },
} as const;

export const messengerLink = (text?: string) =>
  business.contact.messengerUsername
    ? `https://m.me/${business.contact.messengerUsername}${text ? `?text=${encodeURIComponent(text)}` : ""}`
    : null;

export const locationLine = `${business.location.area}, ${business.location.province}, ${business.location.country}`;
