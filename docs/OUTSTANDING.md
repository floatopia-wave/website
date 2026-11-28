# Outstanding before launch

## Blocking

- [ ] **Apps Script source** (Extensions → Apps Script on the Floatopia Waves Calendar sheet). Needed to review and apply the backend changes in `BACKEND_INTEGRATION.md`.
- [ ] **Deposit at the ₱6,000 rate.** The site shows ₱2,000 (non-refundable, date change allowed), copied from the current booking page. Confirm or change in `src/config/pricing.ts`.
- [ ] **Payment accounts.** GCash and PNB details were copied from the current booking page. Confirm in `src/config/payment.ts`.
- [ ] **GitHub repo + host.** Create an empty private repo for this site; choose Vercel (recommended) or Netlify; domain name.

## Business details to supply (nothing was invented)

- [ ] Phone, email, Facebook page URL, Instagram/TikTok if any (`business.ts`)
- [ ] Messenger username `floatopiawaves` was taken from the old site. Confirm it.
- [ ] Street address or landmark, Google Maps embed and directions link, coordinates
- [ ] Logo (SVG) and favicon
- [ ] Cottage amenities, sleeping arrangements, how guests get there, what to bring, house rules (`content.ts`)
- [ ] The real Floatopia story for the About page (`content.ts`)
- [ ] Maximum guests (site uses 45, the current limit)
- [ ] Is Mini Videoke the same item as "Speaker with Mic"? (mapped to the old `speaker` id)
- [ ] Is a Facebook profile link required? (made optional; the current script may still require it)

## Media

- [ ] Real photos and videos for every slot in `media.ts` (placeholders say what's needed)
- [ ] Hero video (10–20 s MP4)
- [ ] Review or replace temporary photos taken from the old site, especially those with people in them
- [ ] Set `PUBLIC_MARK_TEMP_MEDIA=false` at launch

## Later

- [ ] Contact form currently hands the message to Messenger. A real inbox needs a script action (e.g. `submitInquiry` writing to the Leads tab).
- [ ] Coupons (were in Lovable/Supabase), reviews, SMS/email confirmations. See `ANALYTICS.md`.
- [ ] Retire or redirect the old Lovable `/book` page, which still charges ₱4,500.
