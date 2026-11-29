# Analytics and future features

## Website visits (Vercel Web Analytics)

`@vercel/analytics` is loaded on every public page (not `/staff`). It counts page views, visitors, top pages, referrers, countries and devices without cookies, so no cookie banner is needed. It sends nothing until Analytics is enabled in the Vercel project: Vercel dashboard → the project → **Analytics** tab → **Enable**. Numbers appear in that same tab a few minutes after visits start.

Every event below is also sent to Vercel as a custom event. Vercel shows custom events only on Pro plans; on the free Hobby plan they are dropped and page views still work.

Clicks on any link to `/booking` (from any page other than the booking page) are sent as `cta_click` with `from` (the page) and `label` (the button text).

## Turning on Google Analytics / Meta Pixel

Set `PUBLIC_GA_MEASUREMENT_ID` and/or `PUBLIC_META_PIXEL_ID` and redeploy. With neither set, no third-party script loads.

Events are sent from one place, `src/lib/analytics.ts`:

| Event | When | Meta Pixel mapping |
| --- | --- | --- |
| `booking_started` | Customer leaves step 1 with a date | InitiateCheckout |
| `booking_step` | Each later step | — |
| `booking_submitted` | Backend confirmed the booking (value = total) | Purchase |
| `booking_failed` | Submission rejected or uncertain | — |
| `inquiry_sent` | Contact form handed to Messenger | Lead |
| `cta_click` | A link to the booking page was clicked | — |

Booking source: UTM parameters on the landing URL (`?utm_source=facebook&utm_campaign=december`) are kept for the visit and sent with the booking as `utm`. The Apps Script needs a column to store them (see backend doc).

## Ready for later

- **Discount codes:** the old Lovable portal had Supabase coupons. To bring them back without Lovable, add a `validateCoupon` action to Apps Script and a `discount` line in `quote()`.
- **Reviews:** add a `reviews` list in `src/config/content.ts` with real, attributed reviews only, and a section component. Don't add review structured data until reviews are real.
- **Automated notifications:** Telegram alerts stay in Apps Script. Customer SMS/email confirmations belong there too, after a booking is saved.
