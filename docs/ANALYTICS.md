# Analytics and future features

## Turning on tracking

Set `PUBLIC_GA_MEASUREMENT_ID` and/or `PUBLIC_META_PIXEL_ID` and redeploy. With neither set, no third-party script loads.

Events are sent from one place, `src/lib/analytics.ts`:

| Event | When | Meta Pixel mapping |
| --- | --- | --- |
| `booking_started` | Customer leaves step 1 with a date | InitiateCheckout |
| `booking_step` | Each later step | — |
| `booking_submitted` | Backend confirmed the booking (value = total) | Purchase |
| `booking_failed` | Submission rejected or uncertain | — |
| `inquiry_sent` | Contact form handed to Messenger | Lead |

Booking source: UTM parameters on the landing URL (`?utm_source=facebook&utm_campaign=december`) are kept for the visit and sent with the booking as `utm`. The Apps Script needs a column to store them (see backend doc).

## Ready for later

- **Discount codes:** the old Lovable portal had Supabase coupons. To bring them back without Lovable, add a `validateCoupon` action to Apps Script and a `discount` line in `quote()`.
- **Reviews:** add a `reviews` list in `src/config/content.ts` with real, attributed reviews only, and a section component. Don't add review structured data until reviews are real.
- **Automated notifications:** Telegram alerts stay in Apps Script. Customer SMS/email confirmations belong there too, after a booking is saved.
