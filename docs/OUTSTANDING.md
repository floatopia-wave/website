# Outstanding before launch

## Blocking

- [x] GitHub repo: floatopia-wave/website
- [x] New website backend deployed and live-tested.
- [ ] **Host.** Vercel (recommended) or Netlify; domain name.
- [ ] **Payment accounts.** GCash and PNB details were copied from the current booking page. Confirm in the sheet's Payment Accounts tab.
- [x] Staff see website bookings via Telegram alerts with Approve/Reject buttons (separate bot).

## Business details to supply (nothing was invented)

- [x] Phone and email (added)
- [x] Facebook page URL
- [ ] Instagram/TikTok if any (`business.ts`)
- [x] Messenger username `floatopiawaves` confirmed
- [ ] Street address or landmark, Google Maps embed and directions link, coordinates
- [ ] Logo (SVG) and favicon
- [x] Cottage inclusions and getting there (from the owner's customer message)
- [ ] What to bring, house rules (`content.ts`)
- [ ] The real Floatopia story for the About page (`content.ts`)
- [x] Pricing: ₱4,500 for 25 guests, ₱100 per extra guest, 45 max
- [ ] Is Mini Videoke the same item as "Speaker with Mic"? (mapped to the old `speaker` id)
- [ ] Is a Facebook profile link required? (optional on the new site)

## Media

- [ ] Real photos and videos for every slot in `media.ts` (placeholders say what's needed)
- [ ] Hero video (10–20 s MP4)
- [ ] Review or replace temporary photos taken from the old site, especially those with people in them
- [ ] Set `PUBLIC_MARK_TEMP_MEDIA=false` at launch

## Later

- [ ] Contact form currently hands the message to Messenger. A real inbox could be a `submitInquiry` action in the new backend.
- [x] Coupons: owner makes them on the staff page (Coupons tab), each with one or more booking-date ranges.
- [ ] Reviews, SMS/email confirmations. See `ANALYTICS.md`.
- [ ] Retire or redirect the old Lovable `/book` page once the new site is live.
