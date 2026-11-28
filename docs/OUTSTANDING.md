# Outstanding before launch

## Blocking

- [ ] **GitHub repo.** Create an empty private repo and send its name; the site is pushed there.
- [ ] **Deploy the new website backend** (steps in `BACKEND_INTEGRATION.md`). The existing script is not touched.
- [ ] **Host.** Vercel (recommended) or Netlify; domain name.
- [ ] **Payment accounts.** GCash and PNB details were copied from the current booking page. Confirm in the sheet's Payment Accounts tab.
- [ ] **Decide how staff see website bookings** (see "Known limitation" in `BACKEND_INTEGRATION.md`).

## Business details to supply (nothing was invented)

- [ ] Phone, email, Facebook page URL, Instagram/TikTok if any (`business.ts`)
- [ ] Messenger username `floatopiawaves` was taken from the old site. Confirm it.
- [ ] Street address or landmark, Google Maps embed and directions link, coordinates
- [ ] Logo (SVG) and favicon
- [ ] Cottage amenities, how guests get there, what to bring, house rules (`content.ts`)
- [ ] The real Floatopia story for the About page (`content.ts`)
- [ ] Maximum guests (site uses 45, the current limit)
- [ ] Is Mini Videoke the same item as "Speaker with Mic"? (mapped to the old `speaker` id)
- [ ] Is a Facebook profile link required? (optional on the new site)

## Media

- [ ] Real photos and videos for every slot in `media.ts` (placeholders say what's needed)
- [ ] Hero video (10–20 s MP4)
- [ ] Review or replace temporary photos taken from the old site, especially those with people in them
- [ ] Set `PUBLIC_MARK_TEMP_MEDIA=false` at launch

## Later

- [ ] Contact form currently hands the message to Messenger. A real inbox could be a `submitInquiry` action in the new backend.
- [ ] Coupons (were in Lovable/Supabase), reviews, SMS/email confirmations. See `ANALYTICS.md`.
- [ ] Retire or redirect the old Lovable `/book` page once the new site is live.
