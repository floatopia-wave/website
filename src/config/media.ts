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
  /** YouTube video id. Shown as a click-to-play poster; the YouTube player loads only after a click. */
  youtubeId?: string;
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
  logo: { src: "/assets/logo/logo-badge.webp" as string | null, alt: "Floatopia Waves logo", brief: "Logo file (SVG preferred) for the header and footer" },

  // Home
  "home.hero": {
    kind: "video",
    src: null, // e.g. "/assets/videos/hero.mp4" (muted, 10–20 s loop, under 8 MB)
    poster: img("/assets/cottage/cottage-paddle-boards", "The Floatopia Waves floating cottage with its slide and green cabin on calm water, guests on the deck and kids in life vests on paddle boards in front", "Wide aerial of the cottage on the water", "16/9", false, "62% 45%"),
    alt: "Floatopia Waves floating cottage on the water",
    brief: "10–20 second cinematic loop: cottage, water, guests having fun",
    aspect: "16/9",
    temporary: false,
  } satisfies VideoSlot,
  "home.intro": img("/assets/gallery/group-deck-sea", "Smiling guests gathered on the cottage deck with turquoise sea and Samal Island behind them", "Guests relaxing on the cottage deck", "4/5", false, "50% 60%"),
  "home.cta": img("/assets/jetski/jetski-turn", "A jetski carving a wide circle of white spray on dark blue water", "Golden-hour wide shot of the cottage", "21/9", false, "60% 50%"),

  // Experiences
  "exp.cottage": img("/assets/gallery/group-under-roof", "A big group on the open deck under the cottage roof, sea on both sides", "The cottage at its best angle", "4/5", false, "45% 60%"),
  "exp.jetski": img("/assets/jetski/jetski-wake", "Two riders in life vests on a jetski, seen from above with a white wake behind them", "Jetski in action, spray and speed", "4/5", false, "50% 55%"),
  "exp.paddle": img("/assets/watersports/kid-paddle-board", "A boy in a life vest standing and paddling a yellow paddle board, with mangroves and palm trees behind", "Paddle boarder on clear water", "4/5", false, "45% 60%"),
  "exp.snorkel": img("/assets/watersports/snorkel-underwater", "Underwater shot of a snorkeler in a mask swimming toward the camera", "Underwater or surface shot of snorkeling", "4/5", false, "50% 50%"),
  "exp.relax": img("/assets/gallery/group-lunch-deck", "A smiling group sharing lunch at a table on the cottage deck, sea and Samal Island behind them", "Friends or family unwinding on the deck", "4/5", false, "50% 60%"),

  // The two cottages (home page and Floating Cottage page)
  "cottages.one": img("/assets/cottage/cottage-1-paddlers", "Cottage 1, the original Floatopia cottage, with its green slide and railings, a boat moored alongside and guests on paddle boards in front", "Cottage 1 (the original, green slide) from the water", "4/3", false, "50% 55%"),
  "cottages.one.more": img("/assets/hero/cottage-aerial-guests", "A big group in life vests waving from both decks of Cottage 1", "Cottage 1 with guests", "4/3", false, "50% 45%"),
  "cottages.two": img("/assets/cottage/cottage-2-side", "Cottage 2, the newest Floatopia cottage in fresh natural wood, with benches, a long table, stairs to the top deck and a slide", "Cottage 2 (the newest, natural wood) from the water", "4/3", false, "55% 55%"),
  "cottages.two.more": img("/assets/cottage/cottage-2-aerial", "Cottage 2 from above, floating on clear turquoise water", "Cottage 2 from above", "4/3", false, "50% 55%"),

  // Floating Cottage page
  "cottage.hero": img("/assets/cottage/cottage-paddle-boards", "The floating cottage on calm water off Samal Island, with its slide, covered deck and comfort room cabin", "Hero shot of the cottage", "21/9", false, "62% 45%"),
  "cottage.detail1": img("/assets/gallery/lechon-party-deck", "A family celebration under the cottage roof, with lechon and a long table of food", "Interior or deck detail", "4/3", false, "50% 60%"),
  "cottage.detail2": img("/assets/cottage/kid-life-vest", "A toddler in an orange life vest and snorkel mask waving on the cottage deck", "Safety gear on deck", "4/3", false, "50% 45%"),
  "cottage.detail3": img("/assets/cottage/cottage-aerial-group", "The floating cottage seen from a drone, guests in life vests lined up on both decks and along the slide", "The cottage from the water", "4/3", false, "50% 50%"),

  // Rentals
  "rental.jetski": img("/assets/jetski/jetski-riders", "Two riders in life vests speeding across turquoise water on a jetski", "Jetski close-up", "4/3", false, "50% 65%"),
  "rental.paddle": img("/assets/watersports/family-paddle-board", "A family of four in life vests sitting together on one paddle board, waving", "Paddle board in use", "4/3", false, "50% 60%"),
  "rental.paddleDay": img("/assets/watersports/paddle-group-staff", "Guests paddling a board together while a staff member paddles alongside on calm blue water", "Paddle board on calm water", "4/3", false, "50% 70%"),
  "rental.snorkel": img("/assets/watersports/snorkel-gear-board", "Snorkel masks and tubes in white, pink and black laid out on a paddle board on the water", "Snorkel set or snorkeler", "4/3", false, "50% 60%"),
  "rental.camera": img("/assets/watersports/snorkel-selfie-underwater", "An underwater selfie of a snorkeler in a white mask and fins, sunlight rippling on his arms", "Underwater camera or a photo taken with it", "4/3", false, "55% 45%"),
  "rental.drone": img("/assets/hero/cottage-aerial-guests", "A drone shot of the cottage with a group waving from the deck", "Drone or a drone shot", "4/3", false, "50% 45%"),
  "rental.videoke": img(null, "Mini videoke set on the cottage", "Videoke set in use", "4/3"),

  // About / Contact
  "about.hero": img("/assets/gallery/big-group-birthday", "A big birthday group gathered on the cottage deck under the Floatopia banner, sea all around", "Samal Island scenery", "21/9", false, "50% 45%"),
  "about.story": img("/assets/gallery/team-on-deck", "The Floatopia Waves team in matching shirts on the cottage deck, under the Floatopia Waves banner", "Owners or team on the cottage", "4/5", false, "50% 60%"),
  "contact.hero": img("/assets/activities/boat-ride-guests", "Smiling guests on the free boat ride out to the floating cottage, one standing at the bow with arms raised", "Arrival by boat", "21/9", false, "50% 35%"),
  "booking.side": img("/assets/cottage/cottage-paddle-boards", "The floating cottage you are booking, with guests on the deck", "Cottage shot for the booking page", "3/4", false, "62% 45%"),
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
  g("cottage-front", "Floating Cottage", img("/assets/cottage/cottage-paddle-boards", "The floating cottage with kids on paddle boards in front", "The cottage", "16/9", false), "big"),
  g("cottage-aerial", "Floating Cottage", img("/assets/hero/cottage-aerial-guests", "Drone view of the floating cottage with a big group waving from the decks", "Wide aerial of the cottage", "16/9", false), "wide"),
  g("paddle-1", "Watersports", img("/assets/watersports/temp-paddle-1", "Guest paddling a stand-up board in turquoise water", "Paddle boarding", "3/4", true), "tall"),
  g("jetski-video", "Jetski Adventures", { kind: "video", src: null, youtubeId: "kROd39uOfs0", poster: img("/assets/jetski/jetski-riders", "Play the Floatopia Waves jetski video", "Jetski video poster", "16/9", false), alt: "Floatopia Waves jetski ride video", brief: "Jetski video", aspect: "16/9", temporary: false }, "wide"),
  g("jetski-1", "Jetski Adventures", img("/assets/jetski/jetski-turn", "A jetski carving a tight circle of white spray", "Jetski turning, water spray", "4/3", false)),
  g("video-1", "Ocean Experiences", { kind: "video", src: null, poster: img(null, "Video: a day at Floatopia", "Video poster frame", "16/9"), alt: "Video of a day at Floatopia Waves", brief: "30–60 s highlight video", aspect: "16/9", temporary: false }, "wide"),
  g("jetski-2", "Jetski Adventures", img("/assets/jetski/jetski-wake", "Riders on a jetski leaving a white wake, seen from above", "Jetski", "4/3", false)),
  g("marine-1", "Marine Life", img("/assets/marine-life/fish-school-1", "A school of small fish in clear turquoise water", "Underwater marine life", "3/4", false)),
  g("paddle-4", "Watersports", img("/assets/watersports/temp-paddle-4", "Two guests sharing a paddle board", "Paddle boarding with friends", "3/4", true), "tall"),
  g("guests-1", "Guests and Memories", img("/assets/gallery/group-birthday", "A birthday group photo on the cottage deck", "Group photo (with consent)", "4/3", false)),
  g("ocean-1", "Ocean Experiences", img(null, "Calm sea at sunrise", "Sunrise over the water", "16/9"), "wide"),
  g("paddle-6", "Watersports", img("/assets/watersports/temp-paddle-6", "Paddle boarding near the cottage", "Paddle boarding", "3/4", true)),
  g("marine-2", "Marine Life", img("/assets/marine-life/fish-school-2", "Fish swimming through clear green-blue water", "Snorkeling view", "3/4", false)),
  g("safety", "Floating Cottage", img("/assets/cottage/life-jackets-deck", "Life jackets laid out on the deck, ready for guests", "Safety gear", "3/4", false)),
  g("guests-2", "Guests and Memories", img("/assets/gallery/group-deck-sea", "Laughing guests on the deck with the sea behind them", "Guests on the cottage", "3/4", false), "tall"),
  g("snorkel-gear", "Watersports", img("/assets/watersports/snorkel-gear-board", "Snorkel masks and tubes on a paddle board", "Snorkel gear", "3/4", false)),
  g("snorkel-uw", "Marine Life", img("/assets/watersports/snorkel-underwater", "Snorkeler under the surface", "Snorkeling", "16/9", false), "wide"),
  g("swim-1", "Ocean Experiences", img("/assets/activities/swimming-by-the-cottage", "Guests floating in the sea beside the cottage", "Swimming by the cottage", "16/9", false), "wide"),
  g("group-boards", "Guests and Memories", img("/assets/gallery/group-boat-boards", "A group on paddle boards beside a boat in shallow water", "Group on the water", "16/9", false), "wide"),
  g("team", "Guests and Memories", img("/assets/gallery/team-on-deck", "The Floatopia Waves team on the cottage deck", "Our team", "3/4", false), "tall"),
  g("group-roof", "Guests and Memories", img("/assets/gallery/group-under-roof", "A large group under the cottage roof", "Group on the deck", "4/3", false)),
  g("cottage-two-side", "Floating Cottage", img("/assets/cottage/cottage-2-side", "Cottage 2, the newest cottage, in natural wood on turquoise water", "Cottage 2", "16/9", false), "wide"),
  g("cottage-one-paddlers", "Floating Cottage", img("/assets/cottage/cottage-1-paddlers", "Cottage 1 with its green slide, guests paddle boarding around it", "Cottage 1", "16/9", false), "wide"),
  g("cottage-two-front", "Floating Cottage", img("/assets/cottage/cottage-2-front", "The open deck of Cottage 2 with its slide and lookout", "Cottage 2 deck", "16/9", false)),
  g("cottage-two-aerial", "Floating Cottage", img("/assets/cottage/cottage-2-aerial", "Cottage 2 from above on clear water", "Cottage 2 from above", "16/9", false)),
  g("cottage-2", "Floating Cottage", img("/assets/cottage/cottage-aerial-group", "The cottage from a drone, guests seated along the edge of the deck", "Cottage from above", "16/9", false)),
  g("paddle-2", "Watersports", img("/assets/watersports/temp-paddle-2", "Paddle board on blue water", "Paddle board", "3/4", true)),

  // Owner's photos, November 2026
  g("big-group-birthday", "Guests and Memories", img("/assets/gallery/big-group-birthday", "A big birthday group on the cottage deck under the Floatopia banner", "Birthday group", "16/9", false), "wide"),
  g("kid-paddle", "Watersports", img("/assets/watersports/kid-paddle-board", "A boy in a life vest stand-up paddling in front of the mangroves", "Kid paddle boarding", "3/4", false), "tall"),
  g("lechon-party", "Guests and Memories", img("/assets/gallery/lechon-party-deck", "A family celebration with lechon and a long table of food on the cottage deck", "Celebration on the deck", "4/3", false)),
  g("floating-circle", "Ocean Experiences", img("/assets/activities/group-floating-circle", "Guests in life vests floating on their backs in a circle, holding hands", "Floating together", "3/4", false), "tall"),
  g("snorkel-selfie", "Marine Life", img("/assets/watersports/snorkel-selfie-underwater", "An underwater selfie of a snorkeler in a white mask and fins", "Snorkeling", "16/9", false), "wide"),
  g("boat-ride", "Ocean Experiences", img("/assets/activities/boat-ride-guests", "Guests on the free boat ride to the cottage, life vests hanging overhead", "The boat ride out", "3/4", false), "tall"),
  g("family-paddle", "Watersports", img("/assets/watersports/family-paddle-board", "A family of four sharing one paddle board, waving", "Family on a paddle board", "4/3", false)),
  g("snorkel-group", "Watersports", img("/assets/watersports/snorkel-group-board", "Friends in snorkel masks and life vests around a paddle board, one with arms wide open", "Snorkel group", "3/4", false), "tall"),
  g("group-lunch", "Guests and Memories", img("/assets/gallery/group-lunch-deck", "A group sharing lunch at a table on the cottage deck", "Lunch on the deck", "3/4", false)),
  g("kid-life-vest", "Floating Cottage", img("/assets/cottage/kid-life-vest", "A toddler in a life vest and snorkel mask waving on the deck", "Little guest, ready to swim", "3/4", false), "tall"),
  g("friends-selfie", "Guests and Memories", img("/assets/gallery/friends-selfie-deck", "Friends taking a selfie on the cottage deck with the mangroves behind", "Friends on the deck", "4/3", false)),
  g("paddle-staff", "Watersports", img("/assets/watersports/paddle-group-staff", "Guests paddling a board together with a staff member alongside", "Paddling with our staff", "3/4", false)),
  g("guests-deck", "Guests and Memories", img("/assets/gallery/guests-deck-banner", "Guests relaxing on the deck of Cottage 2 under the Floatopia Waves banner", "Guests on Cottage 2", "3/4", false), "tall"),
  g("marine-3", "Marine Life", img("/assets/marine-life/fish-school-3", "A large school of small fish in clear turquoise water beside the cottage", "Fish by the cottage", "3/4", false)),
  g("marine-4", "Marine Life", img("/assets/marine-life/fish-school-4", "Silver fish swimming just under the surface of green-blue water", "Fish by the cottage", "3/4", false)),
];

export const jetskiVideoId = "kROd39uOfs0";
