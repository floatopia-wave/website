# Testing report

Date: 28 Nov 2026. All tests ran in `BOOKING_MODE=mock`. **No real bookings were created, no payment proofs were uploaded to Drive, and no Telegram notifications were sent.** Neither the existing Apps Script nor the new backend was called from the site; the new backend was exercised offline only.

## Automated

| Check | Result |
| --- | --- |
| `npm test` (Vitest, 15 tests): day-use model (₱4,500, 8 AM–4 PM, 45 guests, ₱2,000 deposit, no overnight or extra-guest pricing), rental catalog, jetski ₱7,000 not ₱700, quote math, rental clamping, day status, Manila date, field and payment validation | 15 / 15 pass |
| `npm run test:backend`: new Apps Script against fake Sheets/Drive/Lock (secret, config, legacy calendar merge, blocked dates, price tamper, inactive rental, dry run, save, duplicate, date full, validation, fail-closed) | 19 / 19 pass |
| `astro check` (TypeScript, 48 files) | 0 errors, 0 warnings |
| `astro build` (Vercel adapter) | 8 static pages + server endpoints built |

## End-to-end (headless Chrome, 1280 px)

| Scenario | Result |
| --- | --- |
| Continue without a date | Blocked with message |
| Invalid mobile, 0 guests | Field errors shown |
| `?add=jetski` from Activities preselects jetski | Yes |
| 30 guests + jetski ×1 + snorkel ×2 | Total ₱11,800 (4,500 + 7,000 + 300), deposit ₱2,000 |
| Continue to payment without ticking review box | Blocked |
| Submit without reference or file | Field errors shown |
| PNG proof upload, preview, submit; second rapid click | One submission, confirmation with reference |
| Reload after confirmation | Confirmation still shown |

## Server endpoint checks (`POST /api/bookings`)

| Request | Response |
| --- | --- |
| Valid booking | 200 with reference |
| Tampered `expectedTotal` | 409 `price_changed` |
| Unknown rental id | Ignored, 200 |
| Fully booked date | 409 `date_full` |
| 99 guests | 422 |
| Amount below deposit | 422 |
| GIF file | 422 |
| 4.5 MB body | 413 |
| Honeypot filled | 400 |
| Cross-origin `Origin` header | 403 |
| Same `submissionId` twice | Same reference, `duplicate: true` (mock; live depends on script change #4) |
| 7th submission in 10 minutes from one IP | 429 |

## Visual

Screens checked at 390 px (mobile), 820 px (tablet) and 1440 px (desktop): all pages, mobile menu open/close with Escape, sticky mobile booking bar, gallery filters and lightbox (deep link `#id`, arrows, Escape).

## Not yet tested (needs the live backend)

- Real `getAvailability` data and the backend's cottage count
- Real round trip with the new backend (`BOOKING_MODE=dryrun` first, then one live test booking you approve), Drive upload, Telegram alert
- Script-side duplicate protection and the race on the last cottage
- PDF proof upload on iOS Safari and Android Chrome on mobile data
- Lighthouse performance and accessibility scores on the deployed site
