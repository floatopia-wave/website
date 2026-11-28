# Floatopia Waves website

Marketing site and online booking for **Floatopia Waves Floating Cottage**, Samal Island, Davao del Norte.

- **Stack:** Astro 7 · React 19 · TypeScript · Tailwind CSS 4 · Lucide icons
- **Pages:** Home, Floating Cottage, Activities & Rentals, Booking, Gallery, About, Contact, 404
- **Backend:** a new, separate Google Apps Script (`backend/website-booking-backend.gs`) on the "Floatopia Waves Website Bookings" sheet. The existing Floatopia Apps Script is not changed; the new one only reads the existing calendar to avoid double bookings.
- **Hosting:** Vercel (recommended) or any host with serverless functions. Not tied to Lovable.

Content pages are pre-rendered HTML. Only `/api/*` runs on the server, because those endpoints hold the backend secret.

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
5. Deploy the new backend (`docs/BACKEND_INTEGRATION.md`), set `APPS_SCRIPT_URL` and `APPS_SCRIPT_SECRET`, test with `BOOKING_MODE=dryrun`, then set `BOOKING_MODE=live` on **Production** only.

Netlify works the same way with `@astrojs/netlify` in place of `@astrojs/vercel` in `astro.config.mjs`.

## Docs

- `docs/ENVIRONMENT.md` — every environment variable
- `docs/BACKEND_INTEGRATION.md` — the new backend: sheet tabs, setup steps, actions and checks
- `docs/MEDIA.md` — replacing placeholder photos and videos
- `docs/ANALYTICS.md` — turning on Google Analytics and Meta Pixel
- `docs/TESTING.md` — what was tested and how
- `docs/OUTSTANDING.md` — what's still needed before launch
