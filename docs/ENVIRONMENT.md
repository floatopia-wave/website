# Environment variables

Set these in `.env` locally and in your host's dashboard (Vercel → Project → Settings → Environment Variables). Names are validated at build time by `astro.config.mjs`.

| Name | Where it's used | Secret? | Example / default |
| --- | --- | --- | --- |
| `PUBLIC_SITE_URL` | Canonical URLs, sitemap, social previews | No | `https://www.floatopia-wave.online` (default) |
| `BOOKING_MODE` | `mock` = sample availability, fake `TEST-…` refs, no backend calls; `dryrun` = real backend and availability, nothing saved/uploaded/sent (`DRYRUN-…` refs); `live` = real bookings | Server only | `mock` (default) |
| `APPS_SCRIPT_URL` | The NEW website backend's web app URL ending in `/exec` (not the existing script) | **Yes, server only** | — |
| `APPS_SCRIPT_SECRET` | Same value as the `WEBSITE_API_SECRET` script property on the new backend | **Yes, server only** | — |
| `STAFF_SESSION_SECRET` | Signs the staff dashboard's sign-in cookie (/staff). 32+ random characters. Without it, staff sign-in is off (except in `mock` mode, which only has demo data). Changing it signs everyone out. | **Yes, server only** | — |
| `PUBLIC_GA_MEASUREMENT_ID` | Google Analytics 4 | No | `G-XXXXXXX` |
| `PUBLIC_META_PIXEL_ID` | Meta Pixel | No | `1234567890` |
| `PUBLIC_MARK_TEMP_MEDIA` | Shows "Temporary photo" badges and content placeholders. Set to `false` for launch. | No | unset = shown |

Rules:

- Never prefix a secret with `PUBLIC_`. Anything starting with `PUBLIC_` is sent to browsers.
- Keep `BOOKING_MODE=mock` or `dryrun` on Preview deployments so test bookings never reach the real sheet.
- `.env` is git-ignored. Commit only `.env.example`.
