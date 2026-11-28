# Floatopia Waves website

Marketing site and online booking for **Floatopia Waves Floating Cottage**, Samal Island, Davao del Norte.

- **Stack:** Astro 7 · React 19 · TypeScript · Tailwind CSS 4 · Lucide icons
- **Pages:** Home, Floating Cottage, Activities & Rentals, Booking, Gallery, About, Contact, 404
- **Backend:** the existing Google Apps Script web app (unchanged). This site never writes to Google Sheets itself.
- **Hosting:** Vercel (recommended) or any host with serverless functions. Not tied to Lovable.

Content pages are pre-rendered HTML. Only `/api/*` runs on the server, because those endpoints hold the Apps Script secret.

## Quick start

```sh
npm install
cp .env.example .env      # BOOKING_MODE=mock by default: fake data, nothing sent anywhere
npm run dev               # http://localhost:4321
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev server |
| `npm run build` | Type check + production build |
| `npm test` | Unit tests for prices, availability and validation |
| `npm run media` | Make web-sized WebP copies of photos in `public/assets` |

## Where to change things

| What | File |
| --- | --- |
| Prices, guest rules, check-in/out, deposit, rentals | `src/config/pricing.ts` |
| Business name, location, phone, email, socials, map | `src/config/business.ts` |
| GCash / bank accounts, upload limits | `src/config/payment.ts` |
| Every photo and video slot | `src/config/media.ts` (guide: `docs/MEDIA.md`) |
| Amenities, house rules, About story, FAQ | `src/config/content.ts` |
| Page titles and descriptions (SEO) | `src/config/seo.ts` |
| Colors, fonts, buttons | `src/styles/global.css` |

Change a price once in `pricing.ts` and it updates the cards, the cottage page, the calculator, the booking summary and the server-side total check.

## Deploy (Vercel)

1. Push this folder to a GitHub repo.
2. In Vercel: **Add New → Project**, import the repo. Framework is detected as Astro.
3. Add environment variables (see `docs/ENVIRONMENT.md`). Start with `BOOKING_MODE=mock` on a preview deployment.
4. Deploy. Point your domain at Vercel under **Settings → Domains**, then set `PUBLIC_SITE_URL` to it.
5. When the backend checks in `docs/BACKEND_INTEGRATION.md` pass, set `BOOKING_MODE=live`, `APPS_SCRIPT_URL` and `APPS_SCRIPT_SECRET` on **Production** only.

Netlify works the same way with `@astrojs/netlify` in place of `@astrojs/vercel` in `astro.config.mjs`.

## Docs

- `docs/ENVIRONMENT.md` — every environment variable
- `docs/BACKEND_INTEGRATION.md` — how the site talks to Apps Script, and the proposed script changes
- `docs/MEDIA.md` — replacing placeholder photos and videos
- `docs/ANALYTICS.md` — turning on Google Analytics and Meta Pixel
- `docs/TESTING.md` — what was tested and how
- `docs/OUTSTANDING.md` — what's still needed before launch
