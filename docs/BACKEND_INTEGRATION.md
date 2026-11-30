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

Receipts: approving a deposit (the Telegram button or the staff page) creates a **PDF receipt**, saves it in the
Drive folder "Floatopia Website Receipts" (`RECEIPT_FOLDER_ID`, created on first use), writes the link in the
Bookings **Receipt** column and sends the PDF to the Telegram group (as a reply to the booking alert). Staff can
download it, or make one for a booking approved earlier, from the booking on the staff page. A receipt is made
once per booking and reused after that.

Taps: **✅ Approve deposit** sets Status = Confirmed, Payment Status = Verified, and fills Reviewed By / At.
**❌ Reject payment** asks "Yes, reject?" first, then sets Rejected, which frees the date. Only people in
`TELEGRAM_ALLOWED_USER_IDS` can tap; a booking that's already reviewed can't be changed from Telegram.

## Google Calendar

Bookings also appear on a shared Google Calendar, **Floatopia Bookings**, so staff can see the schedule on
their phones. Nothing is written back to either sheet; the sheets stay the source of truth.

- **What's on it (today onward):** website bookings once approved (Confirmed, Upcoming, Checked In,
  Completed), and every booking in the existing **Floatopia Waves Calendar** sheet that isn't Cancelled or
  Rejected. Pending/other statuses from the old sheet show their status in the title, e.g. "Ana (pending)".
  Rows with no date (e.g. "Reschedule sa Summer") are skipped until they get one.
- **Each event:** 8:00 AM to 4:00 PM (Config `startTime` / `endTime`), title = name and guests, description =
  reference, status, mobile, rentals, total / paid / balance and notes.
- **Staying in step:** approving, rejecting or changing a status (Telegram buttons or the staff page) updates the
  calendar straight away. `syncCalendar` also runs every 15 minutes to pick up edits made directly in either
  sheet: a new date moves the event, Cancelled/Rejected removes it.
- **No duplicates:** each event carries a hidden tag naming its booking, so a sync updates that event instead of
  adding another, and cleans up any accidental copy. Events staff add by hand have no tag and are never touched.
  If the old sheet can't be read, its events are left as they are rather than deleted.

Setup (once): paste the script, save, run **`setupCalendarSync`** in the editor and approve the new Calendar
permission, then **Deploy → Manage deployments → Edit → Version: New version → Deploy**. It creates the calendar
(stored as `CALENDAR_ID`), adds every booking from today onward and turns on the 15-minute trigger. Running it
again is safe. Share the calendar from Google Calendar → **Settings and sharing → Share with specific people**
(staff Google accounts, "See all event details"). Events include guests' mobile numbers, so share it with staff
only and don't make it public. `stopCalendarSync` turns the sync off and leaves the calendar as it is.

## Staff dashboard (/staff)

Staff manage website bookings at **www.floatopia-wave.online/staff**: approve or reject deposits, change status
and payment status, add notes, view the payment proof, see the calendar (website + existing calendar + blocked
dates) and print the daily dock manifest. Owners can also block/unblock dates and read the Activity Log.

How it stays safe:

- Sign-in is email + password. Passwords are stored only as salted PBKDF2-SHA256 hashes in the **Staff** tab.
  5 wrong tries lock that email for 15 minutes.
- The site's server checks the password with the script (`staffLogin`) and sets a signed, HttpOnly,
  SameSite=Strict cookie for 12 hours (`STAFF_SESSION_SECRET`). The browser never sees `APPS_SCRIPT_SECRET`.
- Every staff request is re-checked by the script against the Staff tab, including a session version that changes
  with the password. Setting Active to FALSE, removing the person, or resetting their password signs them out at once.
- Status changes run inside `LockService` and only apply if the booking's status is still what the staff member saw
  (`expectedStatus`), so the dashboard and the Telegram buttons can't overwrite each other. Re-activating a
  Cancelled/Rejected booking re-checks availability. Every change is written to the Activity Log with the name.

Existing-calendar bookings: `staffListBookings` also returns today-onward rows from the existing
**Floatopia Waves Calendar** Bookings tab (read-only, `origin: "calendar"`, labelled "Existing calendar"), so
staff see Messenger and walk-in groups next to website bookings in Overview, Bookings, Calendar and the
manifest. They are never copied into this sheet: availability already counts them, so a copy would double-count
the date and go stale. Edit them in the calendar sheet as before.
The note on each guest's name cell (column B, Insert → Note) comes through as `staffNotes`, shown read-only
on the booking, in the bookings list and on the manifest. Threaded comments are not notes and are not read.

Adding staff: in the bookings sheet, **Floatopia Staff → Add staff member or reset password…**. It asks for the
email, a display name and whether they are an Owner, then shows a temporary password once. Send it privately;
they must choose their own password at first sign-in. **Remove staff access…** turns a login off.

Staff actions (all need `secret`, `staffEmail` and `staffSession`, except `staffLogin`): `staffLogin`,
`staffChangePassword`, `staffListBookings`, `staffUpdateBooking`, `staffCalendar`, `staffGetProof`,
`staffBlockDate` (owner), `staffUnblockDate` (owner), `staffActivityLog` (owner).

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

`npm run test:backend` runs the script against fake Sheets/Drive/Lock/Telegram services (89 checks, including Google Calendar sync, Telegram buttons, extra-guest pricing and the staff dashboard actions: secret, config,
legacy merge, blocked dates, price tamper, inactive rental, dry run, save, duplicate, date full, validation,
fail-closed).

## Manual bookings (phone, Messenger, walk-in)

Staff add these on the staff page with **Add booking**. They go into the same **Bookings** tab as website
bookings (reference `FWW-…`, Source = Phone / Messenger / Walk-in / Other), so website availability, the staff
page and the Google Calendar all count them. Prices come from **Config** (₱4,500 up to 25 guests, ₱100 per extra
guest) and **Rentals**. No payment proof is needed. The booking is saved as **Confirmed** with Payment Status
**Verified** (downpayment received), **Fully Paid**, or **Unpaid** (nothing paid yet), and Reviewed By shows who
added it.

If the date already has every cottage taken, the form warns and asks before saving; **Save anyway** keeps the
extra group (for days the owner deliberately takes a 3rd booking) and the Activity Log records it as
`saved_overbooked` with the name of whoever saved it. The existing Floatopia Waves Calendar sheet is never written.

Backend action: `staffAddBooking` (any signed-in staff member). The site route is `POST /api/staff/manual`.

## Coupons

The owner makes coupon codes on the staff page (**Coupons** tab, owners only). Each code is either percent off (1 to 100) or peso off, comes off the whole booking (cottage, extra guests and rentals, never below ₱0), and has one or more **booking-date ranges**, for example Dec 1 to 3 and Dec 8 to 10 under one code. The date that counts is the day the guest comes, not the day they book. Codes can be edited or disabled; they can't be renamed or deleted, so old bookings keep pointing at the right code.

- Codes live in the sheet's **Coupons** tab (created automatically the first time): Code, Type (`percent` or `fixed`), Value, Valid Dates (`2026-12-01 to 2026-12-03, 2026-12-08 to 2026-12-10`), Active, Note, Updated At, Updated By. Editing the tab by hand works too.
- Guests type the code on the **Summary** step of `/booking` and see the subtotal, the coupon line and the new total. The site asks the backend (`checkCoupon`) through `POST /api/coupon` (12 tries per 10 minutes per visitor).
- On submit the site and then the backend check the code again for that date and recompute the total. A code that stopped working sends the guest back to the summary with the reason; nothing is saved.
- Bookings get two new columns, **Coupon Code** and **Discount**, added to the header automatically. Total, deposit and balance are after the discount. The staff page, PDF receipt, Telegram alert and Google Calendar event show the coupon line.
- Backend actions: `checkCoupon` (public, needs the site secret), `staffListCoupons` and `staffSaveCoupon` (owner). Site routes: `POST /api/coupon`, `GET/POST /api/staff/coupons`.
