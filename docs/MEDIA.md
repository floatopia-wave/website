# Media replacement guide

All photos and videos are listed in **`src/config/media.ts`**. Pages never hard-code an image path.

## Folders

```
public/assets/
  logo/         logo.svg (or .png)
  hero/         home page hero photo
  cottage/      cottage photos
  activities/   general activity photos
  jetski/       jetski photos
  watersports/  paddle board, snorkeling
  marine-life/  underwater shots
  gallery/      extra gallery photos
  videos/       MP4 files
  og/           og-default.jpg (1200×630 social preview)
```

## Replace a photo

1. Copy the original (JPG/PNG, any size, ideally 2400 px wide or more) into the right folder, e.g. `public/assets/jetski/jetski-turn.jpg`.
2. Run `npm run media`. It writes `jetski-turn-640.webp`, `-1280.webp`, `-1920.webp`.
3. In `media.ts`, set the slot's `src` to `"/assets/jetski/jetski-turn"` (no extension) and `temporary: false`. Update `alt` to describe the actual photo.

Slots with `src: null` show a branded placeholder that says what belongs there (`brief`).

## Recommended shapes

| Slot | Aspect | Notes |
| --- | --- | --- |
| Hero | 16:9 landscape | Subject in the right two-thirds; the headline sits on the left |
| Experience cards | 4:5 portrait | |
| Rental cards | 4:3 | |
| Page banners | 21:9 | Wide, simple scenes work best |
| Gallery | any | Masonry layout keeps each photo's own shape |

## Videos

- Hero video: set `media["home.hero"].src` to `"/assets/videos/hero.mp4"`. Keep it muted-friendly, 10–20 seconds, 1080p, under 8 MB (H.264). The poster image shows until it loads and for visitors who prefer reduced motion.
- Gallery videos: set `src` on a gallery item with `kind: "video"`. They play in the lightbox with controls.
- Large videos are better hosted on YouTube/Vimeo or a CDN; ask a developer to switch the gallery item to an embed.

## Temporary photos

Items marked `temporary: true` come from the previous floatopia website (cottage aerials, paddle boarding, life jackets). They show a small "Temporary photo" badge until `PUBLIC_MARK_TEMP_MEDIA=false`. Review that the people in them are happy to appear on the site, or replace them.

## Logo

Put `logo.svg` in `public/assets/logo/` and set `media.logo.src = "/assets/logo/logo.svg"`. Replace `public/favicon.svg` too.
