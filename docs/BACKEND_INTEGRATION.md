# Booking backend

The website has its **own** Apps Script backend, `backend/website-booking-backend.gs`, attached to a new
spreadsheet, **Floatopia Waves Website Bookings**
(https://docs.google.com/spreadsheets/d/1Zio003JMEdyLtF52e7CYLTZI-0c7JF_F_sdeF8hohbg/edit).

The existing Floatopia Apps Script and the **Floatopia Waves Calendar** spreadsheet are not changed. The new
script only *reads* the calendar's `Bookings` tab (column A date, column O status, from row 3) when it counts
taken cottages, using the same blocking statuses as the existing script.

The browser never talks to Apps Script. It calls the site's own `/api/*` routes, which hold the URL and secret
on the server (`src/lib/apps-script.server.ts`).

## Booking model

Day use only: ₱4,500 per cottage for up to 25 guests, ₱100 per additional guest (45 max), 8:00 AM to
4:00 PM, ₱2,000 deposit (non-refundable, date change allowed), 2 cottages per day. No overnight stays. All of these live in the
sheet's **Config** tab, so you can change them without a deploy. `src/config/pricing.ts` holds the same values
as the fallback shown on content pages.

## Spreadsheet tabs

| Tab | What it holds | Who edits it |
| --- | --- | --- |
| Config | Rate, deposit, hours, max guests, cottages per day, booking on/off, legacy check, Telegram on/off | Owner |
| Rentals | ID, name, price, unit, max qty, active. Set Active to FALSE to stop offering an item. Keep the IDs. | Owner |
| Payment Accounts | GCash / bank details shown to customers | Owner |
| Bookings | One row per website booking. Staff change **Status** (dropdown) after verifying payment. | Script + staff |
| Booking Items | One row per rental line | Script |
| Blocked Dates | Date (YYYY-MM-DD), cottages blocked (blank = whole day), reason | Owner |
| Activity Log | Every submission attempt, duplicate, dry run and error | Script |

Statuses that hold a cottage: blank, Pending, Pending Payment Verification, Confirmed, Upcoming, Checked In.
**Cancelled** and **Rejected** free the date.

## Setup (about 10 minutes, done by the owner)

1. Open the Website Bookings sheet → **Extensions → Apps Script**.
2. Replace the contents of `Code.gs` with `backend/website-booking-backend.gs`. Save.
3. **Project Settings → Script properties → Add**: `WEBSITE_API_SECRET` = a long random string
   (e.g. from a password manager). Do not reuse the existing script's `DASHBOARD_API_SECRET`.
4. In the editor, run `setupWebsiteBookingSheet` once (it only adds missing tabs/headers), then
   `testWebsiteBackend`. Approve the permission prompt. The log should show the config and 14 days of
   availability that match the existing calendar.
5. **Deploy → New deployment → Web app**. Execute as: *Me*. Who has access: *Anyone*. Copy the `/exec` URL.
   ("Anyone" is required for a server-to-server call; every action still needs the secret.)
6. In the host (Vercel): `APPS_SCRIPT_URL` = the `/exec` URL, `APPS_SCRIPT_SECRET` = the same secret,
   `BOOKING_MODE=dryrun`. Test the full flow: nothing is saved, uploaded or sent, and you get a `DRYRUN-…`
   reference.
7. Switch to `BOOKING_MODE=live` only when you are ready to take real bookings.

Optional Telegram alerts: add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` script properties and set
`telegramEnabled` to TRUE in Config. Off by default.

### Approve / Reject buttons

A Telegram bot sends button taps to one script only, and the existing script owns the existing bot. So the
website uses its **own bot** in the same group chat:

1. In Telegram, message **@BotFather** → `/newbot` → name it (e.g. "Floatopia Website Bookings"). Copy the token.
2. Add the new bot to the staff group chat.
3. In the website script's Script properties: set `TELEGRAM_BOT_TOKEN` to the **new** token (keep the same
   `TELEGRAM_CHAT_ID`), add `TELEGRAM_ALLOWED_USER_IDS` (copy it from the existing script) and `WEB_APP_URL`
   (the `/exec` URL).
4. Paste the updated script, save, and **Deploy → Manage deployments → Edit → Version: New version → Deploy**
   (keeps the same URL).
5. Run `setupTelegramButtons` once. It refuses to run if the bot already belongs to another script.

Taps: **✅ Approve deposit** sets Status = Confirmed, Payment Status = Verified, and fills Reviewed By / At.
**❌ Reject payment** asks "Yes, reject?" first, then sets Rejected, which frees the date. Only people in
`TELEGRAM_ALLOWED_USER_IDS` can tap; a booking that's already reviewed can't be changed from Telegram.

## Actions (POST, JSON body as `text/plain`, all need `secret`)

| Site route | Action | Notes |
| --- | --- | --- |
| `GET /api/config` | `getConfig` | Public rules only (no internal keys) |
| `GET /api/availability` | `getAvailability` | `{ cottages, taken: { "YYYY-MM-DD": n } }`. Fails closed if the calendar can't be read. |
| `POST /api/bookings` | `submitBooking` | See below |
| `GET /api/bookings/status` | `getSubmissionStatus` | Recovers after a timeout |

`submitBooking` body: `{ dryRun, booking: { submissionId, date, name, mobile, email, facebook, guests,
rentals: [{ id, qty }], expectedTotal, payment: { method, amount, reference, paymentDate },
file: { name, mimeType, base64 }, source, utm } }`.

What the script checks before saving, regardless of what the site already checked:

- secret; date valid, not past, within `maxAdvanceDays`; booking open
- name, PH mobile, optional email and Facebook link, guests 1..maxGuests
- recomputes the total from the Config and Rentals tabs; any mismatch → `code: "price_changed"`
- payment method, amount between deposit and total, reference, payment date not in the future
- proof is JPG/PNG/WebP/PDF under 3 MB
- then, inside `LockService` (one booking at a time): same `submissionId` already saved → returns the same
  reference (`duplicate: true`); date full across website + blocked dates + existing calendar →
  `code: "date_full"`; otherwise uploads the proof to the Drive folder, writes the rows, returns
  `FWW-MMDDYY-XXXXX`.

## Known limitation: the existing system can't see website bookings

The website sees the existing calendar, but the existing script and staff dashboard do not read the new sheet.
Until that's addressed, staff must check the Website Bookings sheet (or turn on Telegram alerts) before
accepting a booking through the old channels. Options for later, each needs your OK because they touch the
existing setup: (a) the new script also appends a row to the calendar's `Bookings` tab; (b) a small change in
the existing script to also count the new sheet; (c) move all booking channels to the new backend.

## Offline checks

`npm run test:backend` runs the script against fake Sheets/Drive/Lock/Telegram services (30 checks, including Telegram buttons and extra-guest pricing: secret, config,
legacy merge, blocked dates, price tamper, inactive rental, dry run, save, duplicate, date full, validation,
fail-closed).
