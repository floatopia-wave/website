# Backend integration (Google Apps Script)

The site keeps the existing Apps Script web app as the only system that writes bookings, saves payment proofs to Drive, generates receipts and sends Telegram alerts. The browser never talks to Apps Script directly.

```
Browser ──► /api/* on this site (holds the secret) ──► Apps Script /exec ──► Sheet · Drive · Telegram
```

All calls are `POST` with `Content-Type: text/plain` and a JSON body `{ action, secret, ... }`. Code: `src/lib/apps-script.server.ts`.

## Actions used today (already exist)

| Site endpoint | Apps Script action | Notes |
| --- | --- | --- |
| `GET /api/availability` | `getAvailability` | Returns `{ success, cottages, taken: { "YYYY-MM-DD": n } }`. Counts only, no names. |
| `POST /api/bookings` | `submitCustomerBooking` | Same payload the Lovable `/book` page sends, plus new optional fields (below). Returns `{ success, reference }`. |

Fields sent in `booking` (existing contract): `submissionId, date, name, mobile, facebook, guests, rentals[{label,qty,unit,amount}], cottageRate, rentalsTotal, total, originalAmount, discountAmount, couponCode, couponName, couponDescription, discountType, discountValue, deposit, balance, paymentMethod, amountTransferred, paymentReference, paymentDate, status, paymentStatus, file{name,mimeType,base64}`.

New optional fields the current script will ignore until updated: `email, includedGuests, extraGuests, extraGuestFee, extraGuestsTotal, source:"website", utm{}`.

## What the site already enforces on its server

- Recomputes every price from `src/config/pricing.ts` (or the backend's `getConfig`). The browser only sends selections; a total that doesn't match returns `409 price_changed`.
- Validates date (today or later, Manila time), name, PH mobile, optional email/Facebook, guest range, payment method, amount ≥ deposit and ≤ total, reference, payment date, file type and size.
- Re-checks availability right before submitting (`409 date_full`).
- Same-origin check, honeypot field, per-IP rate limit (6 submissions / 10 min per instance), 4.4 MB body cap.
- Keeps one `submissionId` per booking attempt in the browser (localStorage) until the backend confirms. Retries and reloads reuse it.
- Shows a confirmation **only** when Apps Script returns `success: true` with a reference.
- On a timeout, it never says "failed": it tells the customer not to pay again and checks `getSubmissionStatus`.

## Proposed Apps Script changes (not deployed, need owner approval)

These are backwards compatible: the Lovable `/book` page and staff form keep working. They can't be written precisely until the current script source is shared.

1. **`getConfig`** — return booking rules from one place:
   ```json
   { "success": true, "config": {
       "cottages": 2, "rate": 6000, "includedGuests": 15, "extraGuestFee": 200, "maxGuests": 45,
       "deposit": 2000, "depositPolicy": "…",
       "rentals": [{ "id": "jetski", "price": 7000 }, …],
       "paymentAccounts": [{ "method": "GCash", "label": "GCash", "accountName": "…", "accountNumber": "…" }] } }
   ```
   The site already calls this and falls back to its own config if the action doesn't exist.
2. **Server-side price check** in `submitCustomerBooking`: recompute `cottageRate + extra guests + rentals` from the script's config and reject a mismatch.
3. **Lock + capacity check inside the script**: wrap "count bookings for date → write row" in `LockService.getScriptLock().waitLock(20000)`. This closes the race where two customers take the last cottage at the same moment, and removes the old Lovable connector dependency.
4. **Idempotency + status lookup**: before writing, look up `submissionId` in "Customer Booking Details"; if found, return the existing reference with `duplicate: true`. Add `getSubmissionStatus({ submissionId })` → `{ success, found, reference }`. The site already calls it.
5. **Guest rule**: accept guests up to `maxGuests`, store `extraGuests`/`extraGuestsTotal`, mark them "subject to confirmation"; add an Email column.
6. **`dryRun: true`** flag: validate and return `{ success: true, reference: "DRYRUN-…" }` without writing rows, saving files or sending Telegram. And a **separate public secret** accepted only for `getAvailability`, `getConfig`, `submitCustomerBooking`, `getSubmissionStatus`, so the staff `submitBooking` action keeps its own secret.

## Going live checklist

1. Owner shares the script source; changes 1–6 are reviewed and deployed as a **new version** of the web app.
2. On a Vercel **Preview** deployment set `BOOKING_MODE=live` with a dry-run-capable test, or point `APPS_SCRIPT_URL` at a test deployment that writes to a copy of the spreadsheet.
3. Make one test booking per payment method; confirm the row, Drive file, receipt and Telegram message in the test copy.
4. Switch Production to `BOOKING_MODE=live` with the real URL and secret.
5. Update the old Lovable `/book` page (still charging ₱4,500) or redirect it to the new `/booking`.
