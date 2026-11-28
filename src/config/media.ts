/**
 * Every photo and video slot on the site, in one place.
 *
 * To replace a placeholder:
 *   1. Put the original file in the matching public/assets/<folder>/ (see docs/MEDIA.md).
 *   2. Run `npm run media` to create the web sizes.
 *   3. Set `src` below to "/assets/<folder>/<name>" (no extension) and `temporary: false`.
 * Slots with `src: null` render a branded placeholder that says what photo belongs there.
 *
 * TEMPORARY assets are marked `temporary: true`. They come from the previous floatopia
 * website and must be reviewed (or replaced) by the owner before launch.
 */
export type Aspect = "16/9" | "21/9" | "3/2" | "4/3" | "4/5" | "3/4" | "1/1" | "9/16";

export type ImageSlot = {
  kind: "image";
  /** Path without extension; the site loads `${src}-640.webp`, `-1280`, `-1920`. null = placeholder. */
  src: string | null;
  alt: string;
  /** What the final photo should show. Displayed on placeholders. */
  brief: string;
  aspect: Aspect;
  /** CSS object-position, e.g. "50% 40%". */
  focus?: string;
  temporary: boolean;
};

export type VideoSlot = {
  kind: "video";
  /** MP4 URL, e.g. "/assets/videos/hero.mp4". null = use the poster only. */
  src: string | null;
  /** Poster image slot shown before and instead of the video. */
  poster: ImageSlot;
  alt: string;
  brief: string;
  aspect: Aspect;
  temporary: boolean;
};

export type MediaSlot = ImageSlot | VideoSlot;

const img = (src: string | null, alt: string, brief: string, aspect: Aspect, temporary = src !== null, focus?: string): ImageSlot =>
  ({ kind: "image", src, alt, brief, aspect, temporary, focus });

export const media = {
  logo: { src: null as string | null, alt: "Floatopia Waves logo", brief: "Logo file (SVG preferred) for the header and footer" },

  // Home
  "home.hero": {
    kind: "video",
    src: null, // e.g. "/assets/videos/hero.mp4" (muted, 10–20 s loop, under 8 MB)
    poster: img("/assets/hero/temp-cottage-aerial", "Aerial view of the Floatopia Waves floating cottage on calm turquoise water off Samal Island, with guests paddle boarding nearby", "Wide aerial of the cottage on the water", "16/9", true, "50% 55%"),
    alt: "Floatopia Waves floating cottage on the water",
    brief: "10–20 second cinematic loop: cottage, water, guests having fun",
    aspect: "16/9",
    temporary: true,
  } satisfies VideoSlot,
  "home.intro": img("/assets/cottage/temp-cottage-aerial-2", "The two-level floating cottage with a slide into the sea, seen from above", "Guests relaxing on the cottage deck", "4/5", true, "45% 50%"),
  "home.cta": img("/assets/hero/temp-cottage-aerial", "Floatopia Waves floating cottage surrounded by open sea", "Golden-hour wide shot of the cottage", "21/9", true, "50% 60%"),

  // Experiences
  "exp.cottage": img("/assets/cottage/temp-cottage-aerial-2", "Floating cottage anchored off Samal Island", "The cottage at its best angle", "4/5", true, "45% 50%"),
  "exp.jetski": img(null, "Jetski speeding across the water off Samal Island", "Jetski in action, spray and speed", "4/5"),
  "exp.paddle": img("/assets/watersports/temp-paddle-1", "Guest kneeling on a paddle board in clear turquoise water", "Paddle boarder on clear water", "4/5", true, "50% 40%"),
  "exp.snorkel": img(null, "Snorkeler exploring the water beside the cottage", "Underwater or surface shot of snorkeling", "4/5"),
  "exp.relax": img(null, "Guests relaxing together on the floating cottage", "Friends or family unwinding on the deck", "4/5"),

  // Floating Cottage page
  "cottage.hero": img("/assets/cottage/temp-cottage-aerial-2", "Floatopia Waves floating cottage from above, with its slide and boarding ladder", "Hero shot of the cottage", "21/9", true, "50% 50%"),
  "cottage.detail1": img(null, "Inside the floating cottage", "Interior or deck detail", "4/3"),
  "cottage.detail2": img("/assets/cottage/temp-life-jackets", "Life jackets ready on the cottage deck", "Safety gear on deck", "4/3", true, "50% 50%"),
  "cottage.detail3": img(null, "Evening on the floating cottage", "The cottage in the evening", "4/3"),

  // Rentals
  "rental.jetski": img(null, "Jetski on the water", "Jetski close-up", "4/3"),
  "rental.paddle": img("/assets/watersports/temp-paddle-4", "Two guests sharing a paddle board", "Paddle board in use", "4/3", true, "50% 70%"),
  "rental.paddleDay": img("/assets/watersports/temp-paddle-2", "Paddle boarding on calm water", "Paddle board on calm water", "4/3", true, "50% 55%"),
  "rental.snorkel": img(null, "Snorkel mask and tube", "Snorkel set or snorkeler", "4/3"),
  "rental.camera": img(null, "Underwater camera", "Underwater camera or a photo taken with it", "4/3"),
  "rental.drone": img(null, "Aerial drone shot of the cottage", "Drone or a drone shot", "4/3"),
  "rental.videoke": img(null, "Mini videoke set on the cottage", "Videoke set in use", "4/3"),

  // About / Contact
  "about.hero": img("/assets/hero/temp-cottage-aerial", "Samal Island coastline seen from the Floatopia Waves cottage", "Samal Island scenery", "21/9", true, "50% 30%"),
  "about.story": img(null, "The Floatopia Waves team", "Owners or team on the cottage", "4/5"),
  "contact.hero": img(null, "Boat approaching the floating cottage", "Arrival by boat", "21/9"),
  "booking.side": img("/assets/cottage/temp-cottage-aerial-2", "The floating cottage you are booking", "Cottage shot for the booking page", "3/4", true, "45% 50%"),
} as const;

export type MediaKey = Exclude<keyof typeof media, "logo">;
export const getMedia = (key: string): MediaSlot | undefined => (media as Record<string, unknown>)[key] as MediaSlot | undefined;

// ---------- Gallery ----------
export const galleryCategories = [
  "Floating Cottage",
  "Jetski Adventures",
  "Watersports",
  "Marine Life",
  "Ocean Experiences",
  "Guests and Memories",
] as const;
export type GalleryCategory = (typeof galleryCategories)[number];

export type GalleryItem = (ImageSlot | VideoSlot) & { id: string; category: GalleryCategory; span?: "wide" | "tall" | "big" };

const g = (id: string, category: GalleryCategory, slot: ImageSlot | VideoSlot, span?: GalleryItem["span"]): GalleryItem => ({ ...slot, id, category, span });

export const gallery: GalleryItem[] = [
  g("cottage-aerial", "Floating Cottage", img("/assets/hero/temp-cottage-aerial", "Aerial view of the floating cottage with paddle boarders alongside", "Wide aerial of the cottage", "16/9", true), "big"),
  g("paddle-1", "Watersports", img("/assets/watersports/temp-paddle-1", "Guest paddling a stand-up board in turquoise water", "Paddle boarding", "3/4", true), "tall"),
  g("jetski-1", "Jetski Adventures", img(null, "Jetski carving a turn", "Jetski turning, water spray", "4/3")),
  g("video-1", "Ocean Experiences", { kind: "video", src: null, poster: img(null, "Video: a day at Floatopia", "Video poster frame", "16/9"), alt: "Video of a day at Floatopia Waves", brief: "30–60 s highlight video", aspect: "16/9", temporary: false }, "wide"),
  g("marine-1", "Marine Life", img(null, "Fish under the cottage", "Underwater marine life", "1/1")),
  g("cottage-2", "Floating Cottage", img("/assets/cottage/temp-cottage-aerial-2", "Cottage from above with its slide into the sea", "Cottage from above", "4/3", true)),
  g("paddle-4", "Watersports", img("/assets/watersports/temp-paddle-4", "Two guests sharing a paddle board", "Paddle boarding with friends", "3/4", true), "tall"),
  g("guests-1", "Guests and Memories", img(null, "Group photo on the cottage deck", "Group photo (with consent)", "4/3")),
  g("ocean-1", "Ocean Experiences", img(null, "Calm sea at sunrise", "Sunrise over the water", "16/9"), "wide"),
  g("paddle-6", "Watersports", img("/assets/watersports/temp-paddle-6", "Paddle boarding near the cottage", "Paddle boarding", "3/4", true)),
  g("jetski-video", "Jetski Adventures", { kind: "video", src: null, poster: img(null, "Video: jetski ride", "Jetski video poster", "4/3"), alt: "Jetski ride video", brief: "Short jetski clip", aspect: "4/3", temporary: false }),
  g("marine-2", "Marine Life", img(null, "Coral and fish while snorkeling", "Snorkeling view", "4/3")),
  g("safety", "Floating Cottage", img("/assets/cottage/temp-life-jackets", "Life jackets ready on the cottage", "Safety gear", "4/3", true)),
  g("guests-2", "Guests and Memories", img(null, "Friends jumping into the sea", "Guests jumping off the cottage", "3/4"), "tall"),
  g("paddle-2", "Watersports", img("/assets/watersports/temp-paddle-2", "Paddle board on blue water", "Paddle board", "3/4", true)),
];
