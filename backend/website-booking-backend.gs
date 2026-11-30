/**
 * FLOATOPIA WAVES — WEBSITE BOOKING BACKEND
 * ------------------------------------------------------------------
 * A separate Apps Script for the new website. It does NOT replace or
 * change the existing Floatopia Apps Script, and it never writes to the
 * existing "Floatopia Waves Calendar" spreadsheet.
 *
 * Database: the "Floatopia Waves Website Bookings" spreadsheet this script
 * is attached to (Extensions → Apps Script from that sheet).
 *
 * Double-booking protection: when counting taken cottages for a date it adds
 *   1. bookings in this sheet's "Bookings" tab with a blocking status,
 *   2. rows in this sheet's "Blocked Dates" tab, and
 *   3. a READ-ONLY count of the existing calendar's "Bookings" tab
 *      (column A = date, column O = status, same rules as the current script).
 * If the existing calendar can't be read, availability fails closed
 * (the website shows an error instead of offering a date that may be taken).
 *
 * Script Properties (Project Settings → Script properties):
 *   WEBSITE_API_SECRET   required. Long random string. Same value as the site's APPS_SCRIPT_SECRET.
 *   PAYMENT_FOLDER_ID    optional. Drive folder for payment proofs. Created on first upload if blank.
 *   TELEGRAM_BOT_TOKEN   optional. Only used when Config "telegramEnabled" is TRUE.
 *   TELEGRAM_CHAT_ID     optional. Only used when Config "telegramEnabled" is TRUE.
 *   TELEGRAM_ALLOWED_USER_IDS  optional. Comma-separated Telegram user IDs allowed to tap
 *                        Approve / Reject. Without it the buttons answer "Not authorized".
 *   WEB_APP_URL          optional. This script's /exec URL, used by setupTelegramButtons().
 *   TELEGRAM_WEBHOOK_SECRET  set automatically by setupTelegramButtons().
 *   RECEIPT_FOLDER_ID    optional. Drive folder for PDF receipts. Created on the first approval if blank.
 *   CALENDAR_ID          set by setupCalendarSync(). The shared "Floatopia Bookings" Google Calendar.
 *
 * Receipts: approving a deposit (Telegram button or staff page) creates a PDF receipt, saves it in the
 * receipts folder, writes its link in the Bookings "Receipt" column and sends the PDF to the Telegram group.
 *
 * Google Calendar: run setupCalendarSync() once. Approved website bookings and the existing calendar sheet's
 * bookings then appear on the "Floatopia Bookings" calendar and stay in step (see the google calendar section).
 *
 * Approve / Reject buttons need a bot of their own: a Telegram bot sends button taps to one
 * webhook only, and the existing script owns the existing bot's webhook. Use a second bot
 * in the same group chat and run setupTelegramButtons() once.
 *
 * Actions (POST, body is JSON sent as text/plain): getConfig, getAvailability,
 * submitBooking (supports dryRun), getSubmissionStatus. Every action needs the secret.
 *
 * Staff dashboard (www.floatopia-wave.online/staff): staff sign in with email + password.
 * Passwords live only as salted PBKDF2-SHA256 hashes in the "Staff" tab. Add people or reset a
 * password from the sheet menu "Floatopia Staff" (gives a temporary password that must be changed
 * at first sign-in). 5 wrong passwords lock that email for 15 minutes.
 * staffLogin checks the password and returns a session version; every other staff* action needs
 * staffEmail + staffSession, and this script re-checks the Staff tab on EVERY call, so setting
 * Active to FALSE or resetting the password signs that person out immediately.
 *   staffLogin, staffChangePassword, staffListBookings, staffUpdateBooking, staffCalendar,
 *   staffGetProof, staffBlockDate (owner), staffUnblockDate (owner), staffActivityLog (owner),
 *   staffAddBooking (a phone / Messenger / walk-in booking typed in by staff, see staffAddBooking_),
 *   staffListCoupons (owner), staffSaveCoupon (owner).
 *
 * Coupons: the owner creates them on the staff page (Coupons tab of this sheet, created automatically).
 * Each code is percent off or peso off the whole booking and works only for booking dates inside its
 * date ranges. checkCoupon lets the website show the discount; submitBooking checks the code again and
 * saves it with the discount in the Bookings "Coupon Code" and "Discount" columns.
 */

const WB = {
  TABS: {
    CONFIG: 'Config',
    RENTALS: 'Rentals',
    ACCOUNTS: 'Payment Accounts',
    BOOKINGS: 'Bookings',
    ITEMS: 'Booking Items',
    BLOCKED: 'Blocked Dates',
    LOG: 'Activity Log',
    STAFF: 'Staff',
    COUPONS: 'Coupons',
  },
  BOOKING_HEADERS: [
    'Reference', 'Submission ID', 'Created At', 'Booking Date', 'Status', 'Payment Status',
    'Name', 'Mobile', 'Email', 'Facebook', 'Guests',
    'Cottage Rate', 'Rentals', 'Rentals Total', 'Total', 'Deposit Due', 'Amount Sent', 'Balance',
    'Payment Method', 'Payment Reference', 'Payment Date', 'Proof File', 'Source', 'UTM', 'Staff Notes',
    'Reviewed By', 'Reviewed At', 'Extra Guests', 'Extra Guests Total', 'Receipt', 'Coupon Code', 'Discount',
  ],
  COL: { STATUS: 5, PAYMENT_STATUS: 6, STAFF_NOTES: 25, REVIEWED_BY: 26, REVIEWED_AT: 27, RECEIPT: 30, COUPON: 31, DISCOUNT: 32 },
  // Coupons tab, one row per code: owner edits them on the staff page (or here in the sheet).
  // Valid Dates: booking dates the code works for, e.g. "2026-12-01 to 2026-12-03, 2026-12-08 to 2026-12-10".
  COUPON_HEADERS: ['Code', 'Type', 'Value', 'Valid Dates', 'Active', 'Note', 'Updated At', 'Updated By'],
  COUPON_TYPES: ['percent', 'fixed'],
  COUPON_MAX_RANGES: 30,
  RECEIPT_FOLDER_NAME: 'Floatopia Website Receipts',
  ITEM_HEADERS: ['Reference', 'Booking Date', 'Rental ID', 'Rental Name', 'Qty', 'Unit Price', 'Amount'],
  BLOCKED_HEADERS: ['Date', 'Cottages Blocked', 'Reason'],
  LOG_HEADERS: ['Timestamp', 'Action', 'Submission ID', 'Reference', 'Result', 'Detail'],
  STAFF_HEADERS: ['Email', 'Name', 'Role', 'Active', 'Password Hash', 'Password Salt', 'Must Change Password', 'Password Set At', 'Last Sign-in'],
  PBKDF2_ROUNDS: 2000,
  LOGIN_MAX_FAILS: 5,
  LOGIN_LOCK_SECONDS: 900,
  PAYMENT_STATUSES: ['Pending Verification', 'Verified', 'Fully Paid', 'Rejected', 'Refunded', 'Unpaid'],
  // Where a booking typed in on the staff page came from (Bookings "Source" column).
  MANUAL_SOURCES: ['Phone', 'Messenger', 'Walk-in', 'Other'],
  STATUSES: ['Pending Payment Verification', 'Confirmed', 'Upcoming', 'Checked In', 'Completed', 'Cancelled', 'Rejected'],
  // Same blocking rules as the existing script.
  BLOCKING: ['', 'pending', 'pending payment verification', 'confirmed', 'upcoming', 'checked in'],
  PROOF_TYPES: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
  PROOF_MAX_BYTES: 3 * 1024 * 1024,
  LEGACY_TAB: 'Bookings',
  LEGACY_FIRST_ROW: 3,
};

// ---------------------------------------------------------------- entry points

function doGet() {
  return json_({ success: true, service: 'floatopia-website-backend' });
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ success: false, error: 'Invalid request.' });
  }
  // Telegram button taps arrive here, identified by the secret in the webhook URL.
  const tgSecret = PropertiesService.getScriptProperties().getProperty('TELEGRAM_WEBHOOK_SECRET');
  const tgParam = e && e.parameter && e.parameter.tg;
  if (tgSecret && typeof tgParam === 'string' && safeEqual_(tgParam, tgSecret)) {
    try { if (body.callback_query) handleTelegramCallback_(body.callback_query); }
    catch (err) { console.error('telegram callback: ' + (err && err.stack || err)); }
    return ContentService.createTextOutput('ok');
  }
  const secret = PropertiesService.getScriptProperties().getProperty('WEBSITE_API_SECRET');
  if (!secret || typeof body.secret !== 'string' || !safeEqual_(body.secret, secret)) {
    return json_({ success: false, error: 'Unauthorized.' });
  }
  try {
    switch (body.action) {
      case 'getConfig': return json_({ success: true, config: publicConfig_(readConfig_()) });
      case 'getAvailability': return json_(getAvailability_());
      case 'submitBooking': return json_(submitBooking_(body.booking || {}, body.dryRun === true));
      case 'getSubmissionStatus': return json_(getSubmissionStatus_(String(body.submissionId || '')));
      case 'checkCoupon': return json_(checkCoupon_(body));
      case 'staffLogin': return json_(staffLogin_(body));
      case 'staffChangePassword':
      case 'staffListBookings':
      case 'staffUpdateBooking':
      case 'staffCalendar':
      case 'staffGetProof':
      case 'staffGetReceipt':
      case 'staffBlockDate':
      case 'staffUnblockDate':
      case 'staffActivityLog':
      case 'staffAddBooking':
      case 'staffListCoupons':
      case 'staffSaveCoupon':
        return json_(staffAction_(body));
      default: return json_({ success: false, error: 'Unknown action.' });
    }
  } catch (err) {
    console.error(body.action + ' failed: ' + (err && err.stack || err));
    log_(String(body.action || ''), '', '', 'error', String(err && err.message || err));
    return json_({ success: false, error: 'Something went wrong on our side. Please try again.' });
  }
}

// ---------------------------------------------------------------- config

function readConfig_() {
  const ss = ss_();
  const kv = {};
  sheetRows_(ss.getSheetByName(WB.TABS.CONFIG), 2).forEach(function (r) {
    if (String(r[0]).trim()) kv[String(r[0]).trim()] = r[1];
  });
  const num = function (k, d) { const n = Number(kv[k]); return kv[k] !== '' && kv[k] != null && isFinite(n) ? n : d; };
  const bool = function (k, d) { const v = String(kv[k]).trim().toLowerCase(); return v === 'true' ? true : v === 'false' ? false : d; };
  const str = function (k, d) { const v = kv[k]; return v == null || String(v).trim() === '' ? d : String(v).trim(); };

  const rentals = sheetRows_(ss.getSheetByName(WB.TABS.RENTALS), 2)
    .filter(function (r) { return String(r[0]).trim() && String(r[5]).toUpperCase() !== 'FALSE'; })
    .map(function (r) {
      return { id: String(r[0]).trim(), name: String(r[1]).trim(), price: Number(r[2]) || 0, unit: String(r[3]).trim(), maxQty: Math.max(0, Math.floor(Number(r[4]) || 0)) };
    });
  const accounts = sheetRows_(ss.getSheetByName(WB.TABS.ACCOUNTS), 2)
    .filter(function (r) { return String(r[0]).trim() && String(r[4]).toUpperCase() !== 'FALSE'; })
    .map(function (r) {
      return { method: String(r[0]).trim(), label: String(r[1]).trim(), accountName: String(r[2]).trim(), accountNumber: String(r[3]).trim() };
    });

  return {
    bookingsOpen: bool('bookingsOpen', true),
    cottages: Math.max(1, Math.floor(num('cottages', 2))),
    rate: num('rate', 4500),
    includedGuests: Math.max(1, Math.floor(num('includedGuests', 25))),
    extraGuestFee: Math.max(0, num('extraGuestFee', 100)),
    maxGuests: Math.max(1, Math.floor(num('maxGuests', 45))),
    deposit: num('deposit', 2000),
    depositPolicy: str('depositPolicy', ''),
    startTime: str('startTime', '8:00 AM'),
    endTime: str('endTime', '4:00 PM'),
    timezone: str('timezone', 'Asia/Manila'),
    maxAdvanceDays: Math.max(1, Math.floor(num('maxAdvanceDays', 365))),
    legacyCheckEnabled: bool('legacyCheckEnabled', true),
    legacyCalendarSheetId: str('legacyCalendarSheetId', ''),
    telegramEnabled: bool('telegramEnabled', false),
    paymentFolderName: str('paymentFolderName', 'Floatopia Website Payment Proofs'),
    rentals: rentals,
    paymentAccounts: accounts,
  };
}

/** Only what the public website may see. */
function publicConfig_(c) {
  return {
    bookingsOpen: c.bookingsOpen,
    cottages: c.cottages,
    rate: c.rate,
    includedGuests: c.includedGuests,
    extraGuestFee: c.extraGuestFee,
    maxGuests: c.maxGuests,
    deposit: c.deposit,
    depositPolicy: c.depositPolicy,
    startTime: c.startTime,
    endTime: c.endTime,
    rentals: c.rentals.map(function (r) { return { id: r.id, price: r.price, maxQty: r.maxQty }; }),
    paymentAccounts: c.paymentAccounts,
  };
}

// ---------------------------------------------------------------- availability

/** date (yyyy-MM-dd) → cottages taken. Throws if the legacy calendar is enabled but unreadable. */
function takenMap_(cfg) {
  const parts = takenParts_(cfg);
  if (parts.legacyError) throw new Error(parts.legacyError);
  const taken = {};
  [parts.website, parts.blocked, parts.legacy].forEach(function (m) {
    Object.keys(m).forEach(function (k) { taken[k] = (taken[k] || 0) + m[k]; });
  });
  return taken;
}

/** The three sources of taken cottages, kept apart so the staff calendar can show where each comes from. */
function takenParts_(cfg) {
  const ss = ss_();
  const tz = cfg.timezone;
  const out = { website: {}, blocked: {}, legacy: {}, legacyError: '' };
  const add = function (m, key, n) { if (key) m[key] = (m[key] || 0) + n; };

  // 1. Website bookings.
  sheetRows_(ss.getSheetByName(WB.TABS.BOOKINGS), 2).forEach(function (r) {
    if (!String(r[0]).trim()) return;
    if (isBlocking_(r[4])) add(out.website, dateKey_(r[3], tz), 1);
  });
  // 2. Manually blocked dates. Blank count means the whole day.
  sheetRows_(ss.getSheetByName(WB.TABS.BLOCKED), 2).forEach(function (r) {
    const n = String(r[1]).trim() === '' ? cfg.cottages : Math.max(0, Math.floor(Number(r[1]) || 0));
    add(out.blocked, dateKey_(r[0], tz), n);
  });
  // 3. Existing calendar, read-only.
  if (cfg.legacyCheckEnabled) {
    try {
      if (!cfg.legacyCalendarSheetId) throw new Error('legacyCalendarSheetId is not set in Config.');
      const legacy = SpreadsheetApp.openById(cfg.legacyCalendarSheetId);
      const sheet = legacy.getSheetByName(WB.LEGACY_TAB);
      if (!sheet) throw new Error('Existing calendar has no "' + WB.LEGACY_TAB + '" tab.');
      const last = sheet.getLastRow();
      if (last >= WB.LEGACY_FIRST_ROW) {
        const ltz = legacy.getSpreadsheetTimeZone() || tz;
        sheet.getRange(WB.LEGACY_FIRST_ROW, 1, last - WB.LEGACY_FIRST_ROW + 1, 15).getValues().forEach(function (r) {
          if (!r[0]) return;
          if (isBlocking_(r[14])) add(out.legacy, dateKey_(r[0], ltz), 1);
        });
      }
    } catch (err) {
      out.legacyError = String(err && err.message || err);
    }
  }
  return out;
}

function getAvailability_() {
  const cfg = readConfig_();
  let taken;
  try {
    taken = takenMap_(cfg);
  } catch (err) {
    console.error('availability: ' + err);
    log_('getAvailability', '', '', 'error', String(err.message || err));
    return { success: false, error: 'Availability is unavailable right now.' };
  }
  if (!cfg.bookingsOpen) {
    // Closed: report every date in range as full.
    const all = {};
    const today = todayKey_(cfg.timezone);
    for (let i = 0; i <= cfg.maxAdvanceDays; i++) all[addDays_(today, i)] = cfg.cottages;
    taken = all;
  }
  return { success: true, cottages: cfg.cottages, taken: taken };
}

// ---------------------------------------------------------------- submission

function submitBooking_(b, dryRun) {
  const cfg = readConfig_();
  const submissionId = String(b.submissionId || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(submissionId)) return fail_('Invalid submission.', 'invalid');
  if (!cfg.bookingsOpen) return fail_('Online booking is closed right now. Please message us.', 'closed');

  // ---- details
  const today = todayKey_(cfg.timezone);
  const date = String(b.date || '');
  if (!isValidDate_(date)) return fail_('Please choose a valid date.', 'invalid');
  if (date < today) return fail_('That date has passed. Please choose another date.', 'invalid');
  if (date > addDays_(today, cfg.maxAdvanceDays)) return fail_('That date is too far ahead to book online.', 'invalid');
  const name = clean_(b.name, 80);
  if (name.length < 2) return fail_('Please enter your full name.', 'invalid');
  const mobile = clean_(b.mobile, 20).replace(/[\s-]/g, '');
  if (!/^(09\d{9}|\+639\d{9})$/.test(mobile)) return fail_('Please enter a valid PH mobile number.', 'invalid');
  const email = clean_(b.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail_('Please check your email address.', 'invalid');
  const facebook = clean_(b.facebook, 300);
  if (facebook && !/^(https?:\/\/)?([a-z0-9-]+\.)*(facebook\.com|fb\.com)\/.+/i.test(facebook)) return fail_('Please enter a Facebook profile link.', 'invalid');
  const guests = Math.floor(Number(b.guests));
  if (!(guests >= 1 && guests <= cfg.maxGuests)) return fail_('Guests must be between 1 and ' + cfg.maxGuests + '.', 'invalid');

  // ---- prices (always from this sheet, never from the request)
  const lines = [];
  const requested = Array.isArray(b.rentals) ? b.rentals : [];
  for (let i = 0; i < requested.length; i++) {
    const id = String(requested[i] && requested[i].id || '');
    const qty = Math.floor(Number(requested[i] && requested[i].qty));
    if (!qty) continue;
    const r = cfg.rentals.filter(function (x) { return x.id === id; })[0];
    if (!r) return fail_('A rental you picked is no longer offered. Please refresh the page.', 'price_changed');
    if (!(qty >= 1 && qty <= r.maxQty)) return fail_('Please check your rental quantities.', 'invalid');
    lines.push({ id: r.id, name: r.name, qty: qty, unitPrice: r.price, amount: qty * r.price });
  }
  const rentalsTotal = lines.reduce(function (s, l) { return s + l.amount; }, 0);
  const extraGuests = Math.max(0, guests - cfg.includedGuests);
  const extraGuestsTotal = extraGuests * cfg.extraGuestFee;
  const subtotal = cfg.rate + extraGuestsTotal + rentalsTotal;
  // ---- coupon (checked against this sheet's Coupons tab for the booking date)
  let couponCode = '';
  let discount = 0;
  if (String(b.couponCode || '').trim()) {
    const cp = findCoupon_(b.couponCode, date, cfg.timezone);
    if (!cp.ok) return fail_(cp.error, 'coupon_invalid');
    couponCode = cp.coupon.code;
    discount = couponDiscount_(cp.coupon, subtotal);
  }
  const total = subtotal - discount;
  const depositDue = Math.min(cfg.deposit, total);
  if (Number(b.expectedTotal) !== total) return fail_('Prices were updated. Please refresh and review your summary.', 'price_changed');

  // ---- payment
  const p = b.payment || {};
  const methods = cfg.paymentAccounts.map(function (a) { return a.method; }).concat(['Bank Transfer', 'Other Transfer']);
  const method = clean_(p.method, 40);
  if (methods.indexOf(method) < 0) return fail_('Please choose a payment method.', 'invalid');
  const amount = Number(p.amount);
  if (!(amount >= depositDue && amount <= total)) return fail_('Amount sent must be at least the deposit and no more than the total.', 'invalid');
  const payRef = clean_(p.reference, 60);
  if (payRef.length < 4) return fail_('Please enter the payment reference number.', 'invalid');
  const payDate = String(p.paymentDate || '');
  if (!isValidDate_(payDate) || payDate > today) return fail_('Please check the payment date.', 'invalid');

  // ---- proof file
  const f = b.file || {};
  const mime = String(f.mimeType || '');
  if (WB.PROOF_TYPES.indexOf(mime) < 0) return fail_('Payment proof must be a JPG, PNG, WEBP or PDF.', 'invalid');
  let bytes;
  try { bytes = Utilities.base64Decode(String(f.base64 || '')); } catch (err) { return fail_('Please upload your payment proof again.', 'invalid'); }
  if (!bytes.length || bytes.length > WB.PROOF_MAX_BYTES) return fail_('Payment proof must be under 3 MB.', 'invalid');

  // ---- everything below runs one booking at a time
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return fail_('The booking system is busy. Please try again in a moment.', 'busy');
  let result;
  try {
    const existing = findBySubmission_(submissionId);
    if (existing) {
      log_('submitBooking', submissionId, existing, 'duplicate', '');
      return { success: true, reference: existing, duplicate: true };
    }
    let taken;
    try { taken = takenMap_(cfg); } catch (err) {
      log_('submitBooking', submissionId, '', 'error', 'availability: ' + (err.message || err));
      return fail_('We could not confirm availability. Your booking was not saved. Please try again.', 'busy');
    }
    if ((taken[date] || 0) >= cfg.cottages) {
      log_('submitBooking', submissionId, '', 'date_full', date);
      return fail_('Sorry, this date was just fully booked.', 'date_full');
    }

    if (dryRun) {
      const ref = 'DRYRUN-' + date.slice(2).replace(/-/g, '') + '-' + submissionId.slice(0, 4).toUpperCase();
      log_('submitBooking', submissionId, ref, 'dry_run', date + ' · total ' + total);
      return { success: true, reference: ref, dryRun: true };
    }

    const reference = newReference_(date);
    const safeName = reference + '-' + String(f.name || 'payment').replace(/[^\w.\- ]+/g, '_').slice(0, 60);
    const file = paymentFolder_(cfg).createFile(Utilities.newBlob(bytes, mime, safeName));
    file.setDescription('Website booking ' + reference + ' · ' + date + ' · ' + name);

    const ss = ss_();
    ss.getSheetByName(WB.TABS.BOOKINGS).appendRow([
      reference, submissionId, new Date(), date, 'Pending Payment Verification', 'Pending Verification',
      name, "'" + mobile, email, facebook, guests,
      cfg.rate, lines.map(function (l) { return l.name + ' × ' + l.qty; }).join(', '), rentalsTotal, total, depositDue, amount, Math.max(0, total - amount),
      method, "'" + payRef, payDate, file.getUrl(), clean_(b.source, 20) || 'website', JSON.stringify(cleanUtm_(b.utm)), '',
      '', '', extraGuests, extraGuestsTotal, '', couponCode ? "'" + couponCode : '', couponCode ? discount : '',
    ]);
    if (couponCode) ensureBookingHeaders_();
    if (lines.length) {
      const items = ss.getSheetByName(WB.TABS.ITEMS);
      items.getRange(items.getLastRow() + 1, 1, lines.length, 7).setValues(
        lines.map(function (l) { return [reference, date, l.id, l.name, l.qty, l.unitPrice, l.amount]; }));
    }
    SpreadsheetApp.flush();
    log_('submitBooking', submissionId, reference, 'saved', date + ' · total ' + total + (couponCode ? ' · coupon ' + couponCode + ' -' + discount : ''));
    result = { success: true, reference: reference, notify: { reference: reference, date: date, name: name, mobile: mobile, guests: guests, extraGuests: extraGuests, extraGuestsTotal: extraGuestsTotal, total: total, amount: amount, method: method, lines: lines, fileUrl: file.getUrl(), couponCode: couponCode, discount: discount } };
  } finally {
    lock.releaseLock();
  }

  if (cfg.telegramEnabled) {
    try { notifyTelegram_(result.notify, cfg); } catch (err) { console.error('telegram: ' + err); log_('telegram', submissionId, result.reference, 'error', String(err.message || err)); }
  }
  return { success: true, reference: result.reference };
}

function getSubmissionStatus_(submissionId) {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(submissionId)) return { success: false, error: 'Invalid id.' };
  const ref = findBySubmission_(submissionId);
  return ref ? { success: true, found: true, reference: ref } : { success: true, found: false };
}

// ---------------------------------------------------------------- helpers

function ss_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function sheetRows_(sheet, firstRow) {
  if (!sheet) return [];
  const last = sheet.getLastRow();
  if (last < firstRow) return [];
  return sheet.getRange(firstRow, 1, last - firstRow + 1, Math.max(1, sheet.getLastColumn())).getValues();
}

function findBySubmission_(submissionId) {
  const rows = sheetRows_(ss_().getSheetByName(WB.TABS.BOOKINGS), 2);
  for (let i = rows.length - 1; i >= 0; i--) if (String(rows[i][1]) === submissionId) return String(rows[i][0]);
  return null;
}

function newReference_(date) {
  // FWW = Floatopia Waves Website, so staff can tell these apart from the existing FW- references.
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const existing = {};
  sheetRows_(ss_().getSheetByName(WB.TABS.BOOKINGS), 2).forEach(function (r) { existing[String(r[0])] = true; });
  for (let n = 0; n < 20; n++) {
    let s = '';
    for (let i = 0; i < 5; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    const ref = 'FWW-' + date.slice(5, 7) + date.slice(8, 10) + date.slice(2, 4) + '-' + s;
    if (!existing[ref]) return ref;
  }
  throw new Error('Could not create a unique reference.');
}

function paymentFolder_(cfg) {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('PAYMENT_FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  const it = DriveApp.getFoldersByName(cfg.paymentFolderName);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(cfg.paymentFolderName);
  props.setProperty('PAYMENT_FOLDER_ID', folder.getId());
  return folder;
}

function notifyTelegram_(n, cfg) {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('TELEGRAM_BOT_TOKEN');
  const chat = props.getProperty('TELEGRAM_CHAT_ID');
  if (!token || !chat) return;
  const esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  const peso = function (v) { return '₱' + Number(v).toLocaleString('en-US'); };
  const text = [
    '<b>New website booking</b> ' + esc(n.reference),
    'Date: ' + esc(n.date) + ' (' + esc(cfg.startTime) + '–' + esc(cfg.endTime) + ')',
    'Name: ' + esc(n.name) + ' · ' + esc(n.mobile),
    'Guests: ' + n.guests + (n.extraGuests ? ' (' + n.extraGuests + ' extra = ' + peso(n.extraGuestsTotal) + ')' : ''),
    n.lines.length ? 'Rentals: ' + esc(n.lines.map(function (l) { return l.name + ' × ' + l.qty; }).join(', ')) : 'Rentals: none',
    n.couponCode ? 'Coupon: ' + esc(n.couponCode) + ' (−' + peso(n.discount) + ')' : '',
    'Total: ' + peso(n.total) + ' · Sent: ' + peso(n.amount) + ' via ' + esc(n.method),
    'Proof: ' + esc(n.fileUrl),
    'Status: Pending Payment Verification',
  ].filter(function (l) { return l !== ''; }).join('\n');
  UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({
      chat_id: chat, text: text, parse_mode: 'HTML', disable_web_page_preview: true,
      reply_markup: props.getProperty('TELEGRAM_WEBHOOK_SECRET') ? reviewKeyboard_(n.reference) : undefined,
    }),
  });
}

function reviewKeyboard_(reference) {
  return { inline_keyboard: [[
    { text: '✅ Approve deposit', callback_data: 'WB|APPROVE|' + reference },
    { text: '❌ Reject payment', callback_data: 'WB|REJECT|' + reference },
  ]] };
}

// ---------------------------------------------------------------- telegram review buttons

function handleTelegramCallback_(cq) {
  const props = PropertiesService.getScriptProperties();
  const allowed = String(props.getProperty('TELEGRAM_ALLOWED_USER_IDS') || '').split(',').map(function (v) { return v.trim(); }).filter(Boolean);
  const userId = String(cq.from && cq.from.id || '');
  const who = (cq.from && (cq.from.username ? '@' + cq.from.username : cq.from.first_name)) || userId;
  const m = String(cq.data || '').match(/^WB\|(APPROVE|REJECT|CONFIRMREJECT|CANCEL)\|(FWW-[A-Z0-9-]+)$/);
  if (!m) return tgAnswer_(cq.id, 'Unknown button.', true);
  if (allowed.indexOf(userId) < 0) return tgAnswer_(cq.id, 'Not authorized.', true);
  const action = m[1], reference = m[2];
  const chatId = cq.message && cq.message.chat && cq.message.chat.id;
  const messageId = cq.message && cq.message.message_id;

  if (action === 'REJECT') {
    // Ask once more, so a mis-tap can't free a paid date.
    tgSetKeyboard_(chatId, messageId, { inline_keyboard: [[
      { text: 'Yes, reject ' + reference, callback_data: 'WB|CONFIRMREJECT|' + reference },
      { text: 'Cancel', callback_data: 'WB|CANCEL|' + reference },
    ]] });
    return tgAnswer_(cq.id, 'Tap "Yes, reject" to confirm.', false);
  }
  if (action === 'CANCEL') {
    tgSetKeyboard_(chatId, messageId, reviewKeyboard_(reference));
    return tgAnswer_(cq.id, 'Cancelled.', false);
  }
  const r = reviewBooking_(reference, action === 'APPROVE' ? 'Confirmed' : 'Rejected', who);
  tgAnswer_(cq.id, r.message, !r.success);
  if (r.success) syncWebsiteBookingToCalendar_(reference);
  if (r.success || r.alreadyReviewed) {
    tgSetKeyboard_(chatId, messageId, { inline_keyboard: [] });
    if (r.success) tgSend_(chatId, (action === 'APPROVE' ? '✅ ' : '❌ ') + r.message, messageId);
    if (r.success && action === 'APPROVE') {
      const rc = afterApproval_(reference, chatId, messageId);
      if (!rc.success) tgSend_(chatId, '⚠️ ' + reference + ': receipt could not be made. ' + rc.error, messageId);
    }
  }
}

/** Telegram Approve / Reject. Only moves a booking out of Pending Payment Verification. */
function reviewBooking_(reference, newStatus, who) {
  const r = changeBooking_(reference, { expectedStatus: 'Pending Payment Verification', status: newStatus }, who, 'review');
  if (r.success) {
    return { success: true, message: reference + ' ' + (newStatus === 'Confirmed' ? 'approved' : 'rejected, date released') + ' by ' + who + '.' };
  }
  if (r.code === 'conflict') {
    const by = r.booking && r.booking.reviewedBy;
    return { success: false, alreadyReviewed: true, message: reference + ' is already ' + (r.booking && r.booking.status) + (by ? ' (by ' + by + ')' : '') + '.' };
  }
  if (r.code === 'busy') return { success: false, message: 'Busy, please tap again.' };
  return { success: false, message: r.error };
}

/**
 * The one place a booking's status, payment status or notes change (Telegram buttons and the staff
 * dashboard both use it). Runs inside the script lock and only applies if the booking's status is still
 * `expectedStatus`, so two people acting at once can't overwrite each other. Moving a Cancelled or
 * Rejected booking back to a status that holds a cottage re-checks availability first.
 * ch: { expectedStatus, status?, paymentStatus?, notes? }
 */
function changeBooking_(reference, ch, who, logAction) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return fail_('The booking system is busy. Please try again.', 'busy');
  try {
    const sheet = ss_().getSheetByName(WB.TABS.BOOKINGS);
    const rows = sheetRows_(sheet, 2);
    let idx = -1;
    for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === reference) { idx = i; break; }
    if (idx < 0) return fail_(reference + ' not found.', 'not_found');
    const row = idx + 2;
    const cfg = readConfig_();
    const current = String(rows[idx][WB.COL.STATUS - 1]).trim();
    if (current.toLowerCase() !== String(ch.expectedStatus == null ? '' : ch.expectedStatus).trim().toLowerCase()) {
      const r = fail_('Someone else already changed this booking to ' + (current || 'no status') + '. Refresh to see the latest.', 'conflict');
      r.booking = bookingFromRow_(rows[idx], cfg.timezone);
      return r;
    }

    const changes = [];
    let status = current, payment = String(rows[idx][WB.COL.PAYMENT_STATUS - 1]).trim();
    if (ch.status != null && String(ch.status).trim() !== current) {
      const next = WB.STATUSES.filter(function (x) { return x.toLowerCase() === String(ch.status).trim().toLowerCase(); })[0];
      if (!next) return fail_('Unknown status.', 'invalid');
      if (isBlocking_(next) && !isBlocking_(current)) {
        // Re-activating a booking takes a cottage again: make sure one is free.
        const date = dateKey_(rows[idx][3], cfg.timezone);
        let taken;
        try { taken = takenMap_(cfg); } catch (err) { return fail_('Could not check availability, nothing was changed. Please try again.', 'busy'); }
        if ((taken[date] || 0) >= cfg.cottages) return fail_(date + ' is already fully booked, so this booking cannot be re-activated.', 'date_full');
      }
      status = next;
      changes.push('status ' + (current || '(blank)') + ' → ' + next);
      // Same payment status the Telegram buttons set, unless staff picked one.
      if (ch.paymentStatus == null && current.toLowerCase() === 'pending payment verification') {
        if (next === 'Confirmed') payment = 'Verified';
        if (next === 'Rejected') payment = 'Rejected';
      }
    }
    if (ch.paymentStatus != null && String(ch.paymentStatus).trim() !== payment) {
      const p = WB.PAYMENT_STATUSES.filter(function (x) { return x.toLowerCase() === String(ch.paymentStatus).trim().toLowerCase(); })[0];
      if (!p) return fail_('Unknown payment status.', 'invalid');
      payment = p;
    }
    if (payment !== String(rows[idx][WB.COL.PAYMENT_STATUS - 1]).trim()) changes.push('payment → ' + payment);
    const oldNotes = String(rows[idx][WB.COL.STAFF_NOTES - 1] || '');
    let notes = oldNotes;
    if (ch.notes != null) {
      notes = cleanNotes_(ch.notes);
      if (notes !== oldNotes) changes.push('notes updated');
    }
    if (!changes.length) return { success: true, unchanged: true, booking: bookingFromRow_(rows[idx], cfg.timezone) };

    const now = new Date();
    if (status !== current) sheet.getRange(row, WB.COL.STATUS).setValue(status);
    if (payment !== String(rows[idx][WB.COL.PAYMENT_STATUS - 1]).trim()) sheet.getRange(row, WB.COL.PAYMENT_STATUS).setValue(payment);
    if (notes !== oldNotes) sheet.getRange(row, WB.COL.STAFF_NOTES).setValue(notes);
    sheet.getRange(row, WB.COL.REVIEWED_BY).setValue(who);
    sheet.getRange(row, WB.COL.REVIEWED_AT).setValue(now);
    SpreadsheetApp.flush();
    log_(logAction, String(rows[idx][1]), reference, status.toLowerCase(), changes.join('; ') + ' · by ' + who);

    const updated = rows[idx].slice();
    updated[WB.COL.STATUS - 1] = status;
    updated[WB.COL.PAYMENT_STATUS - 1] = payment;
    updated[WB.COL.STAFF_NOTES - 1] = notes;
    updated[WB.COL.REVIEWED_BY - 1] = who;
    updated[WB.COL.REVIEWED_AT - 1] = now;
    return { success: true, booking: bookingFromRow_(updated, cfg.timezone), approved: current.toLowerCase() === 'pending payment verification' && status === 'Confirmed' };
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------- receipts

/**
 * Creates (once) the PDF receipt for a confirmed booking, saves it to Drive and records its link.
 * Returns { success, file, url, created } or a fail_. Safe to call again: an existing receipt is reused.
 */
function ensureReceipt_(reference) {
  const cfg = readConfig_();
  const sheet = ss_().getSheetByName(WB.TABS.BOOKINGS);
  const rows = sheetRows_(sheet, 2);
  let idx = -1;
  for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === reference) { idx = i; break; }
  if (idx < 0) return fail_(reference + ' not found.', 'not_found');
  const r = rows[idx];
  const status = String(r[WB.COL.STATUS - 1]).trim().toLowerCase();
  if (['confirmed', 'upcoming', 'checked in', 'completed'].indexOf(status) < 0) return fail_('A receipt is made once the deposit is approved.', 'invalid');
  const existing = String(r[WB.COL.RECEIPT - 1] || '').match(/[-\w]{25,}/);
  if (existing) {
    try { const f = DriveApp.getFileById(existing[0]); return { success: true, file: f, url: f.getUrl(), created: false }; }
    catch (err) { console.error('receipt missing, recreating: ' + err); }
  }
  const b = bookingFromRow_(r, cfg.timezone);
  const items = sheetRows_(ss_().getSheetByName(WB.TABS.ITEMS), 2)
    .filter(function (x) { return String(x[0]) === reference; })
    .map(function (x) { return { name: String(x[3]), qty: Number(x[4]) || 0, unitPrice: Number(x[5]) || 0, amount: Number(x[6]) || 0 }; });
  const pdf = Utilities.newBlob(receiptHtml_(b, items, cfg), 'text/html', reference + '.html').getAs('application/pdf');
  pdf.setName('Receipt ' + reference + ' - ' + String(b.name).replace(/[^\w .-]+/g, '').slice(0, 40) + '.pdf');
  const file = receiptFolder_().createFile(pdf);
  file.setDescription('Floatopia Waves receipt ' + reference + ' · ' + b.date + ' · ' + b.name);
  // Write the link under the lock so it can't race a status change on the same row.
  const lock = LockService.getScriptLock();
  if (lock.tryLock(20000)) {
    try { sheet.getRange(idx + 2, WB.COL.RECEIPT).setValue(file.getUrl()); SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
  log_('receipt', String(r[1]), reference, 'created', file.getUrl());
  return { success: true, file: file, url: file.getUrl(), created: true };
}

function receiptFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('RECEIPT_FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  const it = DriveApp.getFoldersByName(WB.RECEIPT_FOLDER_NAME);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(WB.RECEIPT_FOLDER_NAME);
  props.setProperty('RECEIPT_FOLDER_ID', folder.getId());
  return folder;
}

/** Simple inline-styled HTML; Apps Script's PDF converter ignores most modern CSS. */
function receiptHtml_(b, items, cfg) {
  const esc = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  const peso = function (v) { return v == null || v === '' ? '—' : 'PHP ' + Number(v).toLocaleString('en-US'); };
  const long = function (ymd) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return esc(ymd);
    return Utilities.formatDate(new Date(ymd + 'T12:00:00Z'), 'UTC', 'EEEE, MMMM d, yyyy');
  };
  const row = function (k, v, bold) {
    return '<tr><td style="padding:6px 0;color:#4b6278;">' + esc(k) + '</td><td style="padding:6px 0;text-align:right;' + (bold ? 'font-weight:bold;' : '') + '">' + v + '</td></tr>';
  };
  const lines = [row('Floating cottage, day use (up to ' + cfg.includedGuests + ' guests)', peso(b.cottageRate))];
  if (b.extraGuests) lines.push(row('Extra guests × ' + b.extraGuests, peso(b.extraGuestsTotal)));
  items.forEach(function (i) { lines.push(row(i.name + ' × ' + i.qty, peso(i.amount))); });
  if (b.discount) lines.push(row('Coupon ' + b.couponCode, '− ' + peso(b.discount)));
  const issued = Utilities.formatDate(new Date(), cfg.timezone, 'MMMM d, yyyy h:mm a');
  return '<html><body style="font-family:Arial,Helvetica,sans-serif;color:#08233f;font-size:12px;margin:28px;">' +
    '<table style="width:100%;border-collapse:collapse;"><tr>' +
    '<td><div style="font-size:24px;font-weight:bold;">Floatopia Waves</div><div style="color:#0b9198;">Floating cottages · Samal Island</div>' +
    '<div style="color:#4b6278;">www.floatopia-wave.online</div></td>' +
    '<td style="text-align:right;vertical-align:top;"><div style="font-size:18px;font-weight:bold;">BOOKING RECEIPT</div>' +
    '<div style="font-family:Courier,monospace;">' + esc(b.reference) + '</div><div style="color:#4b6278;">Issued ' + esc(issued) + '</div></td>' +
    '</tr></table>' +
    '<div style="margin:18px 0;padding:10px 14px;background:#e6f6f5;border:1px solid #84e1dc;font-weight:bold;">' + (b.amountSent > 0 ? 'Deposit received. Your date is confirmed.' : 'Your date is reserved. No payment received yet.') + '</div>' +
    '<table style="width:100%;border-collapse:collapse;margin-bottom:14px;">' +
    row('Guest', esc(b.name), true) + row('Mobile', esc(b.mobile)) + (b.email ? row('Email', esc(b.email)) : '') +
    row('Date', long(b.date), true) + row('Time', esc(cfg.startTime) + ' to ' + esc(cfg.endTime)) + row('Guests', esc(b.guests)) +
    '</table>' +
    '<div style="font-weight:bold;border-bottom:2px solid #08233f;padding-bottom:4px;">Charges</div>' +
    '<table style="width:100%;border-collapse:collapse;">' + lines.join('') +
    '<tr><td colspan="2" style="border-top:1px solid #ebdcc0;"></td></tr>' +
    row('Total', peso(b.total), true) +
    row('Paid (' + esc(b.paymentMethod) + (b.paymentReference ? ', ref ' + esc(b.paymentReference) : '') + ')', peso(b.amountSent)) +
    row('Balance to pay on the day', peso(b.balance), true) +
    '</table>' +
    (cfg.depositPolicy ? '<p style="margin-top:18px;color:#4b6278;">' + esc(cfg.depositPolicy) + '</p>' : '') +
    '<p style="color:#4b6278;">Please show this receipt at the dock. Verified by ' + esc(b.reviewedBy || 'Floatopia Waves staff') + '.</p>' +
    '<p style="margin-top:24px;color:#4b6278;font-size:10px;">This is an acknowledgement of payment for your booking, not an official BIR receipt.</p>' +
    '</body></html>';
}

/** After an approval: make the receipt and post the PDF to the Telegram group (as a reply when replyTo is given). */
function afterApproval_(reference, chatId, replyTo) {
  try {
    const r = ensureReceipt_(reference);
    if (!r.success) { log_('receipt', '', reference, 'error', r.error); return r; }
    const props = PropertiesService.getScriptProperties();
    const chat = chatId || props.getProperty('TELEGRAM_CHAT_ID');
    if (chat && props.getProperty('TELEGRAM_BOT_TOKEN') && readConfig_().telegramEnabled) {
      tgSendDocument_(chat, r.file.getBlob(), '🧾 Receipt ' + reference, replyTo);
    }
    return { success: true, url: r.url };
  } catch (err) {
    console.error('receipt ' + reference + ': ' + (err && err.stack || err));
    log_('receipt', '', reference, 'error', String(err && err.message || err));
    return fail_('The booking was approved, but the receipt could not be made. Open the booking and tap Receipt to try again.', 'receipt_failed');
  }
}

function tgSendDocument_(chatId, blob, caption, replyTo) {
  const token = PropertiesService.getScriptProperties().getProperty('TELEGRAM_BOT_TOKEN');
  if (!token) return null;
  const payload = { chat_id: String(chatId), caption: caption, document: blob };
  if (replyTo) payload.reply_to_message_id = String(replyTo);
  return UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendDocument', { method: 'post', payload: payload, muteHttpExceptions: true });
}

/** Editor helper: make (or resend) a receipt by reference, e.g. for a booking approved before receipts existed. */
function makeReceiptFor(reference) {
  const ref = String(reference || '').trim();
  if (!ref) throw new Error('Run makeReceiptFor from the staff page instead, or call makeReceiptFor("FWW-...") from another function.');
  console.log(JSON.stringify(afterApproval_(ref, null, null)));
}

// ---------------------------------------------------------------- google calendar

/**
 * Keeps a shared Google Calendar ("Floatopia Bookings") in step with bookings, so staff can see the
 * schedule on their phones. Off until setupCalendarSync() has been run once (it sets CALENDAR_ID).
 *
 * What goes on the calendar (from today onward):
 *   - website bookings once approved (Confirmed, Upcoming, Checked In, Completed);
 *   - bookings in the existing "Floatopia Waves Calendar" sheet that aren't Cancelled / Rejected.
 *     Rows without a date (e.g. "Reschedule sa Summer") are skipped until they get one.
 * Each event carries a hidden tag (CAL.TAG) naming the booking it belongs to, so a booking is only ever on
 * the calendar once: syncs update that event in place, move it when the date changes and delete it when the
 * booking is cancelled or rejected. Events staff add by hand have no tag and are never touched.
 *
 * Approvals and status changes update the calendar straight away; syncCalendar() also runs every
 * 15 minutes (trigger made by setupCalendarSync) to pick up edits made directly in either sheet.
 */
const CAL = {
  NAME: 'Floatopia Bookings',
  TAG: 'floatopiaKey',
  APPROVED: ['confirmed', 'upcoming', 'checked in', 'completed'],
  LEGACY_SKIP: ['cancelled', 'canceled', 'rejected'],
  WINDOW_DAYS: 800,
  MAX_CHANGES_PER_RUN: 120,
  PAUSE_MS: 250,
  LOCATION: 'Floatopia Waves, Samal Island',
  STAFF_URL: 'https://www.floatopia-wave.online/staff',
};

/** The bookings calendar, or null when calendar sync hasn't been set up. */
function bookingsCalendar_() {
  const id = PropertiesService.getScriptProperties().getProperty('CALENDAR_ID');
  if (!id) return null;
  const cal = CalendarApp.getCalendarById(id);
  if (!cal) throw new Error('The bookings calendar (CALENDAR_ID) could not be opened.');
  return cal;
}

/** Start and end Date of a booking day, from Config startTime / endTime (e.g. "8:00 AM"). */
function bookingTimes_(ymd, cfg) {
  const parse = function (t) {
    const m = String(t).trim().toUpperCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/);
    if (!m) return null;
    let h = Number(m[1]) % 12;
    if (m[3] === 'PM') h += 12;
    if (!m[3]) h = Number(m[1]);
    return ('0' + h).slice(-2) + ':' + (m[2] || '00');
  };
  const s = parse(cfg.startTime) || '08:00', e = parse(cfg.endTime) || '16:00';
  return {
    start: Utilities.parseDate(ymd + ' ' + s, cfg.timezone, 'yyyy-MM-dd HH:mm'),
    end: Utilities.parseDate(ymd + ' ' + e, cfg.timezone, 'yyyy-MM-dd HH:mm'),
  };
}

function peso_(v) { return v == null || v === '' ? '' : '₱' + Number(v).toLocaleString('en-US'); }

/** The calendar event a website booking should have, or null if it shouldn't be on the calendar. */
function websiteEvent_(b, cfg) {
  if (!b.date || CAL.APPROVED.indexOf(String(b.status).toLowerCase()) < 0) return null;
  const lines = [
    (isManualSource_(b.source) ? b.source + ' booking (added on the staff page) ' : 'Website booking ') + b.reference,
    'Status: ' + b.status + (b.paymentStatus ? ' · Payment: ' + b.paymentStatus : ''),
    'Mobile: ' + (b.mobile || '—'),
    b.email ? 'Email: ' + b.email : '',
    'Guests: ' + (b.guests == null ? '' : b.guests) + (b.extraGuests ? ' (' + b.extraGuests + ' extra)' : ''),
    'Rentals: ' + (b.rentals || 'none'),
    b.discount ? 'Coupon: ' + b.couponCode + ' (−' + peso_(b.discount) + ')' : '',
    'Total: ' + peso_(b.total) + ' · Paid: ' + peso_(b.amountSent) + (b.paymentMethod ? ' via ' + b.paymentMethod : '') + ' · Balance: ' + peso_(b.balance),
    b.staffNotes ? 'Notes: ' + b.staffNotes : '',
    '',
    'Staff page: ' + CAL.STAFF_URL,
  ];
  return {
    key: 'web:' + b.reference, date: b.date,
    title: b.name + (b.guests ? ' · ' + b.guests + ' pax' : '') + ' (' + (isManualSource_(b.source) ? b.source.toLowerCase() : 'website') + ')',
    description: lines.filter(function (l, i) { return l !== '' || i === lines.length - 2; }).join('\n'),
  };
}

/** The calendar event an existing-calendar booking should have, or null. */
function legacyEvent_(b) {
  const status = String(b.status || '').trim();
  if (!b.date || CAL.LEGACY_SKIP.indexOf(status.toLowerCase()) >= 0) return null;
  const hasId = b.reference && b.reference.indexOf('CAL-ROW-') !== 0;
  const key = 'cal:' + (hasId ? b.reference : hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    [b.date, String(b.name).toLowerCase(), b.mobile].join('|'))).slice(0, 16));
  const lines = [
    'Booking from the Floatopia Waves Calendar sheet' + (hasId ? ' · ' + b.reference : ''),
    'Status: ' + (status || '(blank)'),
    b.mobile ? 'Contact: ' + b.mobile : '',
    b.cottageRate != null ? 'Rate: ' + peso_(b.cottageRate) : '',
    b.amountSent != null ? 'Downpayment: ' + peso_(b.amountSent) + (b.paymentMethod ? ' via ' + b.paymentMethod : '') : '',
    b.balance != null ? 'Balance: ' + peso_(b.balance) : '',
    b.paymentReference ? 'Transaction ref: ' + b.paymentReference : '',
    '',
    'Edit this booking in the calendar sheet, not here. Changes show up here within 15 minutes.',
  ];
  const tentative = status && ['confirmed', 'upcoming', 'checked in', 'completed'].indexOf(status.toLowerCase()) < 0;
  return {
    key: key, date: b.date,
    title: (b.name || 'Booking') + (tentative ? ' (' + status.toLowerCase() + ')' : ''),
    description: lines.filter(function (l, i) { return l !== '' || i === lines.length - 2; }).join('\n'),
  };
}

/** Our tagged events from today onward, grouped by key: { key: [CalendarEvent, ...] }. */
function taggedEvents_(cal, cfg, untilYmd) {
  const from = Utilities.parseDate(todayKey_(cfg.timezone) + ' 00:00', cfg.timezone, 'yyyy-MM-dd HH:mm');
  const to = Utilities.parseDate(untilYmd + ' 23:59', cfg.timezone, 'yyyy-MM-dd HH:mm');
  const out = {};
  cal.getEvents(from, to).forEach(function (ev) {
    const k = ev.getTag(CAL.TAG);
    if (k) (out[k] = out[k] || []).push(ev);
  });
  return out;
}

/** Makes the calendar match `want` for one key. Returns 'created' | 'updated' | 'deleted' | ''. */
function applyEvent_(cal, cfg, key, want, existing) {
  const evs = existing || [];
  // Extras (e.g. two syncs that ran at the same moment) are removed so a booking shows once.
  for (let i = 1; i < evs.length; i++) evs[i].deleteEvent();
  const ev = evs[0];
  if (!want) {
    if (!ev) return evs.length > 1 ? 'deleted' : '';
    ev.deleteEvent();
    return 'deleted';
  }
  const t = bookingTimes_(want.date, cfg);
  if (!ev) {
    const made = cal.createEvent(want.title, t.start, t.end, { description: want.description, location: CAL.LOCATION });
    made.setTag(CAL.TAG, key);
    return 'created';
  }
  let changed = evs.length > 1;
  if (ev.getTitle() !== want.title) { ev.setTitle(want.title); changed = true; }
  if (ev.getDescription() !== want.description) { ev.setDescription(want.description); changed = true; }
  if (ev.getStartTime().getTime() !== t.start.getTime() || ev.getEndTime().getTime() !== t.end.getTime()) {
    ev.setTime(t.start, t.end); changed = true;
  }
  return changed ? 'updated' : '';
}

/** Right after a website booking's status changes: put it on, update it, or take it off the calendar. */
function syncWebsiteBookingToCalendar_(reference) {
  try {
    const cal = bookingsCalendar_();
    if (!cal) return;
    const cfg = readConfig_();
    const row = sheetRows_(ss_().getSheetByName(WB.TABS.BOOKINGS), 2).filter(function (r) { return String(r[0]) === reference; })[0];
    if (!row) return;
    const b = bookingFromRow_(row, cfg.timezone);
    const key = 'web:' + reference;
    const existing = taggedEvents_(cal, cfg, addDays_(todayKey_(cfg.timezone), CAL.WINDOW_DAYS))[key];
    const res = applyEvent_(cal, cfg, key, websiteEvent_(b, cfg), existing);
    if (res) log_('calendar', String(row[1]), reference, res, b.date + ' · ' + b.status);
  } catch (err) {
    console.error('calendar ' + reference + ': ' + (err && err.stack || err));
    log_('calendar', '', reference, 'error', String(err && err.message || err));
  }
}

/**
 * Full sync: every booking from today onward, both sheets. Runs every 15 minutes once set up, and can be
 * run by hand from the editor. Safe to run any number of times: it never makes a second event for a booking.
 */
function syncCalendar() {
  const cal = bookingsCalendar_();
  if (!cal) { console.log('Calendar sync is not set up yet. Run setupCalendarSync first.'); return null; }
  const cfg = readConfig_();
  const today = todayKey_(cfg.timezone);
  const want = {};
  const addWant = function (e) {
    if (!e || e.date < today) return;
    let k = e.key, n = 2;
    while (want[k]) k = e.key + '#' + (n++);
    e.key = k;
    want[k] = e;
  };

  sheetRows_(ss_().getSheetByName(WB.TABS.BOOKINGS), 2).forEach(function (r) {
    if (String(r[0]).trim()) addWant(websiteEvent_(bookingFromRow_(r, cfg.timezone), cfg));
  });
  const legacy = cfg.legacyCalendarSheetId ? legacyBookings_(cfg) : { bookings: [], error: '' };
  legacy.bookings.slice().sort(function (a, b) { return a.legacyRow - b.legacyRow; }).forEach(function (b) { addWant(legacyEvent_(b)); });

  let until = addDays_(today, CAL.WINDOW_DAYS);
  Object.keys(want).forEach(function (k) { if (want[k].date > until) until = want[k].date; });
  const have = taggedEvents_(cal, cfg, until);

  const counts = { created: 0, updated: 0, deleted: 0, errors: 0, left: 0 };
  let done = 0;
  const keys = Object.keys(want).concat(Object.keys(have).filter(function (k) { return !want[k]; }));
  keys.forEach(function (k) {
    // If the old sheet couldn't be read, don't take its bookings off the calendar.
    if (!want[k] && legacy.error && k.indexOf('cal:') === 0) return;
    if (done >= CAL.MAX_CHANGES_PER_RUN) { counts.left++; return; }
    try {
      const res = applyEvent_(cal, cfg, k, want[k] || null, have[k]);
      if (res) { counts[res]++; done++; Utilities.sleep(CAL.PAUSE_MS); }
    } catch (err) {
      counts.errors++;
      console.error('calendar ' + k + ': ' + (err && err.message || err));
    }
  });
  const summary = counts.created + ' added, ' + counts.updated + ' updated, ' + counts.deleted + ' removed' +
    (counts.errors ? ', ' + counts.errors + ' failed' : '') + (counts.left ? ', ' + counts.left + ' left for the next run' : '') +
    (legacy.error ? ' · old calendar sheet could not be read' : '');
  if (counts.created || counts.updated || counts.deleted || counts.errors || legacy.error) log_('calendarSync', '', '', counts.errors || legacy.error ? 'partial' : 'ok', summary);
  console.log('Calendar sync: ' + summary + ' · ' + Object.keys(want).length + ' bookings on the calendar from ' + today);
  return counts;
}

/**
 * Run ONCE from the editor. Creates the "Floatopia Bookings" calendar (or reuses it), adds every booking
 * from today onward, and turns on the 15-minute sync. Safe to run again: no duplicates, one trigger.
 */
function setupCalendarSync() {
  const props = PropertiesService.getScriptProperties();
  const cfg = readConfig_();
  let cal = props.getProperty('CALENDAR_ID') ? CalendarApp.getCalendarById(props.getProperty('CALENDAR_ID')) : null;
  if (!cal) {
    const found = CalendarApp.getCalendarsByName(CAL.NAME);
    cal = found.length ? found[0] : CalendarApp.createCalendar(CAL.NAME, { timeZone: cfg.timezone, summary: 'Floatopia Waves bookings, kept up to date by the website booking script.' });
    props.setProperty('CALENDAR_ID', cal.getId());
  }
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'syncCalendar') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('syncCalendar').timeBased().everyMinutes(15).create();
  const counts = syncCalendar();
  console.log('Done. Calendar "' + cal.getName() + '" is ready and syncs every 15 minutes.' +
    (counts && counts.left ? ' Some bookings are still being added; the rest will appear within the next runs.' : ''));
}

/** Turns the automatic sync off. The calendar and its events stay as they are. */
function stopCalendarSync() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'syncCalendar') ScriptApp.deleteTrigger(t); });
  PropertiesService.getScriptProperties().deleteProperty('CALENDAR_ID');
  console.log('Calendar sync is off. Run setupCalendarSync to turn it back on.');
}

// ---------------------------------------------------------------- staff dashboard

/** Every staff* action after sign-in: secret already checked by doPost; here the session is checked against the Staff tab. */
function staffAction_(body) {
  const user = staffUser_(body.staffEmail);
  if (!user || typeof body.staffSession !== 'string' || !user.sessionVersion || !safeEqual_(body.staffSession, user.sessionVersion)) {
    return fail_('Your session has ended. Please sign in again.', 'unauthorized');
  }
  const pub = publicStaff_(user);
  if (body.action === 'staffChangePassword') return staffChangePassword_(user, body);
  if (user.mustChange) return fail_('Please set a new password first.', 'must_change');
  const owner = user.role === 'Owner';
  const ownerOnly = function () { return fail_('Owner access required.', 'forbidden'); };
  const who = user.name || user.email;
  switch (body.action) {
    case 'staffListBookings': return staffListBookings_(pub);
    case 'staffUpdateBooking': {
      const reference = String(body.reference || '');
      if (!/^FWW-[A-Z0-9-]{4,30}$/.test(reference)) return fail_('Invalid reference.', 'invalid');
      const r = changeBooking_(reference, {
        expectedStatus: body.expectedStatus == null ? '' : String(body.expectedStatus),
        status: body.status == null ? null : String(body.status),
        paymentStatus: body.paymentStatus == null ? null : String(body.paymentStatus),
        notes: body.notes == null ? null : String(body.notes),
      }, who, 'staffUpdate');
      if (r.success && !r.unchanged) syncWebsiteBookingToCalendar_(reference);
      if (r.success && r.approved) {
        const rc = afterApproval_(reference, null, null);
        r.receipt = rc.success ? 'created' : 'failed';
        if (rc.success) r.booking.hasReceipt = true;
        else r.receiptError = rc.error;
      }
      delete r.approved;
      return r;
    }
    case 'staffGetReceipt': {
      const reference = String(body.reference || '');
      if (!/^FWW-[A-Z0-9-]{4,30}$/.test(reference)) return fail_('Invalid reference.', 'invalid');
      const rc = ensureReceipt_(reference);
      if (!rc.success) return rc;
      return { success: true, mimeType: 'application/pdf', name: rc.file.getName(), base64: Utilities.base64Encode(rc.file.getBlob().getBytes()) };
    }
    case 'staffCalendar': return staffCalendar_();
    case 'staffGetProof': return staffGetProof_(String(body.reference || ''), who);
    case 'staffBlockDate': return owner ? staffBlockDate_(body, who) : ownerOnly();
    case 'staffUnblockDate': return owner ? staffUnblockDate_(body, who) : ownerOnly();
    case 'staffActivityLog': return owner ? staffActivityLog_(Number(body.limit) || 200) : ownerOnly();
    case 'staffListCoupons': return owner ? staffListCoupons_() : ownerOnly();
    case 'staffSaveCoupon': return owner ? staffSaveCoupon_(body.coupon || {}, who) : ownerOnly();
    case 'staffAddBooking': {
      const r = staffAddBooking_(body.booking || {}, who);
      if (r.success && !r.duplicate) {
        syncWebsiteBookingToCalendar_(r.reference);
        if (readConfig_().telegramEnabled) {
          try { notifyManualBooking_(r.booking); } catch (err) { console.error('telegram manual: ' + err); }
        }
      }
      return r;
    }
  }
  return fail_('Unknown action.', 'invalid');
}

function publicStaff_(u) { return { email: u.email, name: u.name, role: u.role, mustChange: u.mustChange }; }

/** Active row in the Staff tab for this email, or null. Blank Active counts as active; FALSE does not. */
function staffUser_(email) {
  const e = normEmail_(email);
  if (!e) return null;
  const rows = sheetRows_(ss_().getSheetByName(WB.TABS.STAFF), 2);
  for (let i = 0; i < rows.length; i++) {
    if (normEmail_(rows[i][0]) !== e) continue;
    const active = String(rows[i][3]).trim().toUpperCase();
    if (active === 'FALSE' || active === 'NO') return null;
    const hash = String(rows[i][4] || ''), salt = String(rows[i][5] || '');
    return {
      row: i + 2, email: e, name: String(rows[i][1] || '').trim(),
      role: String(rows[i][2]).trim().toLowerCase() === 'owner' ? 'Owner' : 'Staff',
      hash: hash, salt: salt,
      mustChange: String(rows[i][6]).trim().toUpperCase() === 'TRUE',
      // Changes whenever the password changes, which ends every older session.
      sessionVersion: hash && salt ? hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'session|' + salt + '|' + hash)).slice(0, 32) : '',
    };
  }
  return null;
}

function normEmail_(v) {
  const e = String(v == null ? '' : v).trim().toLowerCase();
  return e && e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '';
}

function staffLogin_(body) {
  const email = normEmail_(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  const generic = fail_('Wrong email or password.', 'bad_login');
  if (!email || !password || password.length > 200) return generic;
  const cache = CacheService.getScriptCache();
  const key = 'stafffail:' + email;
  const fails = Number(cache.get(key)) || 0;
  if (fails >= WB.LOGIN_MAX_FAILS) {
    return fail_('Too many wrong tries. Please wait 15 minutes, or ask the owner to reset your password.', 'locked');
  }
  const user = staffUser_(email);
  // Hash even when the email is unknown, so response time doesn't reveal who is on the list.
  const check = hashPassword_(password, user && user.salt ? user.salt : 'no-such-user');
  if (!user || !user.hash || !safeEqual_(check, user.hash)) {
    cache.put(key, String(fails + 1), WB.LOGIN_LOCK_SECONDS);
    log_('staffLogin', '', '', fails + 1 >= WB.LOGIN_MAX_FAILS ? 'locked' : 'failed', email);
    return generic;
  }
  cache.remove(key);
  try { ss_().getSheetByName(WB.TABS.STAFF).getRange(user.row, 9).setValue(new Date()); } catch (err) { console.error('last sign-in: ' + err); }
  log_('staffLogin', '', '', 'signed_in', email);
  return { success: true, user: publicStaff_(user), session: user.sessionVersion };
}

function staffChangePassword_(user, body) {
  const current = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const next = typeof body.newPassword === 'string' ? body.newPassword : '';
  if (!safeEqual_(hashPassword_(current, user.salt), user.hash)) return fail_('Your current password is wrong.', 'bad_login');
  const problem = passwordProblem_(next, user.email);
  if (problem) return fail_(problem, 'invalid');
  if (next === current) return fail_('Choose a password different from the current one.', 'invalid');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return fail_('The system is busy. Please try again.', 'busy');
  try {
    setStaffPassword_(user.row, next, false);
  } finally {
    lock.releaseLock();
  }
  log_('staffChangePassword', '', '', 'changed', user.email);
  const fresh = staffUser_(user.email);
  return { success: true, user: publicStaff_(fresh), session: fresh.sessionVersion };
}

function passwordProblem_(pw, email) {
  if (pw.length < 10) return 'Use at least 10 characters.';
  if (pw.length > 200) return 'That password is too long.';
  if (pw.toLowerCase().indexOf(String(email).split('@')[0].toLowerCase()) >= 0) return 'Don\'t use your email in the password.';
  if (/^(.)\1+$/.test(pw) || /^(password|floatopia|1234567890|qwertyuiop)/i.test(pw)) return 'That password is too easy to guess.';
  return '';
}

function setStaffPassword_(row, password, mustChange) {
  const salt = Utilities.getUuid().replace(/-/g, '');
  const sheet = ss_().getSheetByName(WB.TABS.STAFF);
  sheet.getRange(row, 5, 1, 4).setValues([[hashPassword_(password, salt), salt, mustChange ? 'TRUE' : 'FALSE', new Date()]]);
  SpreadsheetApp.flush();
}

/** PBKDF2-HMAC-SHA256, one 32-byte block, hex. */
function hashPassword_(password, salt) {
  const P = Utilities.newBlob(String(password)).getBytes();
  const S = Utilities.newBlob(String(salt)).getBytes().concat([0, 0, 0, 1]);
  let u = Utilities.computeHmacSha256Signature(S, P);
  const out = u.slice();
  for (let i = 1; i < WB.PBKDF2_ROUNDS; i++) {
    u = Utilities.computeHmacSha256Signature(u, P);
    for (let j = 0; j < out.length; j++) out[j] ^= u[j];
  }
  return hex_(out);
}

function hex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function tempPassword_() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const hexs = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  let s = '';
  for (let i = 0; i + 2 <= hexs.length && s.length < 14; i += 2) {
    const b = parseInt(hexs.substr(i, 2), 16);
    if (b < chars.length * 4) s += chars.charAt(b % chars.length);
  }
  return s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8, 12);
}

function bookingFromRow_(r, tz) {
  const v = function (i) { return r[i] == null ? '' : r[i]; };
  const n = function (i) { const x = Number(v(i)); return v(i) === '' || !isFinite(x) ? null : x; };
  const iso = function (i) { const d = v(i); return Object.prototype.toString.call(d) === '[object Date]' && !isNaN(d) ? d.toISOString() : String(d); };
  return {
    reference: String(v(0)), createdAt: iso(2), date: dateKey_(v(3), tz), status: String(v(4)).trim(), paymentStatus: String(v(5)).trim(),
    name: String(v(6)), mobile: String(v(7)).replace(/^'/, ''), email: String(v(8)), facebook: String(v(9)), guests: n(10),
    cottageRate: n(11), rentals: String(v(12)), rentalsTotal: n(13), total: n(14), depositDue: n(15), amountSent: n(16), balance: n(17),
    paymentMethod: String(v(18)), paymentReference: String(v(19)).replace(/^'/, ''), paymentDate: dateKey_(v(20), tz) || String(v(20)),
    hasProof: /drive\.google\.com|docs\.google\.com/.test(String(v(21))), source: String(v(22)), staffNotes: String(v(24)),
    reviewedBy: String(v(25)), reviewedAt: iso(26), extraGuests: n(27), extraGuestsTotal: n(28),
    hasReceipt: /drive\.google\.com|docs\.google\.com/.test(String(v(29))),
    couponCode: normCouponCode_(v(30)), discount: n(31),
  };
}

function staffListBookings_(user) {
  const ss = ss_();
  const cfg = readConfig_();
  const items = {};
  sheetRows_(ss.getSheetByName(WB.TABS.ITEMS), 2).forEach(function (r) {
    const ref = String(r[0]);
    if (!ref) return;
    (items[ref] = items[ref] || []).push({ id: String(r[2]), name: String(r[3]), qty: Number(r[4]) || 0, unitPrice: Number(r[5]) || 0, amount: Number(r[6]) || 0 });
  });
  const bookings = sheetRows_(ss.getSheetByName(WB.TABS.BOOKINGS), 2)
    .filter(function (r) { return String(r[0]).trim(); })
    .map(function (r) { const b = bookingFromRow_(r, cfg.timezone); b.origin = 'website'; b.items = items[b.reference] || []; return b; });
  const legacy = legacyBookings_(cfg);
  return {
    success: true, user: user, bookings: bookings.concat(legacy.bookings), legacyError: legacy.error, legacySkipped: legacy.skipped,
    statuses: WB.STATUSES, paymentStatuses: WB.PAYMENT_STATUSES,
    settings: {
      cottages: cfg.cottages, startTime: cfg.startTime, endTime: cfg.endTime, timezone: cfg.timezone, today: todayKey_(cfg.timezone),
      // For the "Add booking" form: same prices the website charges.
      rate: cfg.rate, includedGuests: cfg.includedGuests, extraGuestFee: cfg.extraGuestFee, maxGuests: cfg.maxGuests, deposit: cfg.deposit,
      rentals: cfg.rentals.map(function (r) { return { id: r.id, name: r.name, price: r.price, unit: r.unit, maxQty: r.maxQty }; }),
      paymentMethods: manualPaymentMethods_(cfg),
      sources: WB.MANUAL_SOURCES,
    },
  };
}

/**
 * Today-onward bookings from the existing "Floatopia Waves Calendar" (Bookings tab), READ ONLY, so staff see
 * every group in one place. They are never copied into this sheet: availability already counts them through
 * takenParts_, and a copy would count them twice and go stale. Columns: A date, B name, C contact,
 * D transaction ref, K booking rate, L downpayment, M balance, N payment method, O status, R booking ID.
 * Notes attached to the name cell (column B, Insert > Note) are passed through as staffNotes, read only.
 */
function legacyBookings_(cfg) {
  const out = { bookings: [], error: '', skipped: 0 };
  if (!cfg.legacyCalendarSheetId) return out;
  try {
    const legacy = SpreadsheetApp.openById(cfg.legacyCalendarSheetId);
    const sheet = legacy.getSheetByName(WB.LEGACY_TAB);
    if (!sheet) throw new Error('no Bookings tab');
    const last = sheet.getLastRow();
    if (last < WB.LEGACY_FIRST_ROW) return out;
    const ltz = legacy.getSpreadsheetTimeZone() || cfg.timezone;
    const today = todayKey_(cfg.timezone);
    const num = function (v) { const s = String(v == null ? '' : v).replace(/[₱,\s]/g, ''); const n = Number(s); return s === '' || !isFinite(n) ? null : n; };
    const rows = sheet.getRange(WB.LEGACY_FIRST_ROW, 1, last - WB.LEGACY_FIRST_ROW + 1, 18).getValues();
    // Name-cell notes. Reading them never changes the sheet; if it fails the bookings still show, just without notes.
    let notes = [];
    try { notes = sheet.getRange(WB.LEGACY_FIRST_ROW, 2, last - WB.LEGACY_FIRST_ROW + 1, 1).getNotes(); }
    catch (e) { console.error('legacy notes: ' + e); }
    rows.forEach(function (r, i) {
      const name = String(r[1] || '').trim();
      if (!r[0] && !name) return;
      if (String(r[0]).trim().toLowerCase() === 'date') return; // header row
      const date = dateKey_(r[0], ltz);
      if (!date) { if (name) out.skipped++; return; }
      if (date < today) return;
      const rate = num(r[10]), paid = num(r[11]);
      let balance = num(r[12]);
      if (balance === null && rate !== null) balance = Math.max(0, rate - (paid || 0));
      let mobile = String(r[2] || '').trim();
      if (/^9\d{9}$/.test(mobile)) mobile = '0' + mobile;
      const row = WB.LEGACY_FIRST_ROW + i;
      out.bookings.push({
        origin: 'calendar', reference: String(r[17] || '').trim() || ('CAL-ROW-' + row), legacyRow: row,
        createdAt: '', date: date, status: String(r[14] || '').trim(), paymentStatus: '',
        name: name, mobile: mobile, email: '', facebook: '', guests: null,
        cottageRate: rate, rentals: '', rentalsTotal: null, total: rate, depositDue: null, amountSent: paid, balance: balance,
        paymentMethod: String(r[13] || '').trim(), paymentReference: String(r[3] || '').trim(), paymentDate: '',
        hasProof: false, source: 'Existing calendar', reviewedBy: '', reviewedAt: '',
        staffNotes: String((notes[i] && notes[i][0]) || '').replace(/\r\n?/g, '\n').trim().slice(0, 2000),
        extraGuests: null, extraGuestsTotal: null, items: [],
      });
    });
  } catch (err) {
    console.error('legacy bookings: ' + err);
    out.error = 'Bookings from the existing calendar could not be loaded.';
  }
  return out;
}

function manualPaymentMethods_(cfg) {
  const out = [];
  cfg.paymentAccounts.map(function (a) { return a.method; }).concat(['Cash', 'Bank Transfer', 'Other']).forEach(function (m) {
    if (m && out.indexOf(m) < 0) out.push(m);
  });
  return out;
}

/**
 * A booking staff took by phone, Messenger or at the dock, written into the same Bookings tab as website
 * bookings so availability, the staff page and the Google Calendar all count it. Prices come from Config,
 * never from the request. No payment proof. It holds a cottage straight away (status Confirmed).
 *
 * If the date already has every cottage taken, nothing is saved and the reply has code "date_full" with the
 * count; sending it again with allowOverbook: true saves it anyway (the owner sometimes takes a 3rd group),
 * and the Activity Log records who did it.
 * b: { submissionId, date, name, mobile?, facebook?, guests, rentals?: [{id, qty}], source,
 *      amountPaid?, paymentMethod?, paymentReference?, notes?, allowOverbook? }
 */
function staffAddBooking_(b, who) {
  const cfg = readConfig_();
  const submissionId = String(b.submissionId || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(submissionId)) return fail_('Invalid request. Please reload the page.', 'invalid');

  const today = todayKey_(cfg.timezone);
  const date = String(b.date || '');
  if (!isValidDate_(date)) return fail_('Please choose a valid date.', 'invalid');
  if (date < addDays_(today, -60)) return fail_('That date is more than 60 days ago.', 'invalid');
  if (date > addDays_(today, Math.max(cfg.maxAdvanceDays, 730))) return fail_('That date is too far ahead.', 'invalid');
  const name = clean_(b.name, 80);
  if (name.length < 2) return fail_('Please enter the guest\'s name.', 'invalid');
  const mobile = clean_(b.mobile, 20).replace(/[\s()-]/g, '');
  if (mobile && !/^(09\d{9}|\+639\d{9}|\+?\d{7,15})$/.test(mobile)) return fail_('Please check the mobile number.', 'invalid');
  const facebook = clean_(b.facebook, 300);
  const guests = Math.floor(Number(b.guests));
  if (!(guests >= 1 && guests <= cfg.maxGuests)) return fail_('Guests must be between 1 and ' + cfg.maxGuests + '.', 'invalid');
  const source = WB.MANUAL_SOURCES.filter(function (x) { return x.toLowerCase() === String(b.source || '').trim().toLowerCase(); })[0];
  if (!source) return fail_('Please choose where the booking came from.', 'invalid');

  const lines = [];
  const requested = Array.isArray(b.rentals) ? b.rentals : [];
  for (let i = 0; i < requested.length; i++) {
    const id = String(requested[i] && requested[i].id || '');
    const qty = Math.floor(Number(requested[i] && requested[i].qty));
    if (!qty) continue;
    const r = cfg.rentals.filter(function (x) { return x.id === id; })[0];
    if (!r) return fail_('A rental you picked is no longer offered. Please reload the page.', 'invalid');
    if (!(qty >= 1 && qty <= r.maxQty)) return fail_('Please check the rental quantities.', 'invalid');
    lines.push({ id: r.id, name: r.name, qty: qty, unitPrice: r.price, amount: qty * r.price });
  }
  const rentalsTotal = lines.reduce(function (s, l) { return s + l.amount; }, 0);
  const extraGuests = Math.max(0, guests - cfg.includedGuests);
  const extraGuestsTotal = extraGuests * cfg.extraGuestFee;
  const total = cfg.rate + extraGuestsTotal + rentalsTotal;

  const paidRaw = b.amountPaid == null || b.amountPaid === '' ? 0 : Number(b.amountPaid);
  if (!(isFinite(paidRaw) && paidRaw >= 0 && paidRaw <= total)) return fail_('Downpayment must be between ₱0 and the total (' + peso_(total) + ').', 'invalid');
  const paid = Math.round(paidRaw * 100) / 100;
  const methods = manualPaymentMethods_(cfg);
  const method = paid > 0 ? methods.filter(function (m) { return m.toLowerCase() === String(b.paymentMethod || '').trim().toLowerCase(); })[0] : '';
  if (paid > 0 && !method) return fail_('Please choose how the downpayment was paid.', 'invalid');
  const payRef = paid > 0 ? clean_(b.paymentReference, 60) : '';
  const notes = cleanNotes_(b.notes);
  const paymentStatus = paid >= total ? 'Fully Paid' : paid > 0 ? 'Verified' : 'Unpaid';

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return fail_('The booking system is busy. Please try again in a moment.', 'busy');
  try {
    const existing = findBySubmission_(submissionId);
    if (existing) return { success: true, duplicate: true, reference: existing };
    let taken;
    try { taken = takenMap_(cfg); } catch (err) {
      return fail_('Could not check availability, nothing was saved. Please try again.', 'busy');
    }
    const already = taken[date] || 0;
    const overbooked = already >= cfg.cottages;
    if (overbooked && b.allowOverbook !== true) {
      const r = fail_(date + ' already has ' + already + ' of ' + cfg.cottages + ' cottages taken.', 'date_full');
      r.taken = already;
      r.cottages = cfg.cottages;
      return r;
    }

    const reference = newReference_(date);
    const now = new Date();
    const ss = ss_();
    ss.getSheetByName(WB.TABS.BOOKINGS).appendRow([
      reference, submissionId, now, date, 'Confirmed', paymentStatus,
      name, mobile ? "'" + mobile : '', '', facebook, guests,
      cfg.rate, lines.map(function (l) { return l.name + ' × ' + l.qty; }).join(', '), rentalsTotal, total, Math.min(cfg.deposit, total), paid, Math.max(0, total - paid),
      method, payRef ? "'" + payRef : '', paid > 0 ? today : '', '', source, '', notes,
      who, now, extraGuests, extraGuestsTotal, '',
    ]);
    if (lines.length) {
      const items = ss.getSheetByName(WB.TABS.ITEMS);
      items.getRange(items.getLastRow() + 1, 1, lines.length, 7).setValues(
        lines.map(function (l) { return [reference, date, l.id, l.name, l.qty, l.unitPrice, l.amount]; }));
    }
    SpreadsheetApp.flush();
    log_('staffAddBooking', submissionId, reference, overbooked ? 'saved_overbooked' : 'saved',
      date + ' · ' + source + ' · ' + name + ' · total ' + total + ' · paid ' + paid +
      (overbooked ? ' · ' + (already + 1) + ' bookings on a ' + cfg.cottages + '-cottage day' : '') + ' · by ' + who);
    const row = sheetRows_(ss.getSheetByName(WB.TABS.BOOKINGS), 2).filter(function (x) { return String(x[0]) === reference; })[0];
    const booking = bookingFromRow_(row, cfg.timezone);
    booking.origin = 'website';
    booking.items = lines.map(function (l) { return { id: l.id, name: l.name, qty: l.qty, unitPrice: l.unitPrice, amount: l.amount }; });
    return { success: true, reference: reference, booking: booking, overbooked: overbooked, takenAfter: already + 1, cottages: cfg.cottages };
  } finally {
    lock.releaseLock();
  }
}

function notifyManualBooking_(b) {
  const props = PropertiesService.getScriptProperties();
  const chat = props.getProperty('TELEGRAM_CHAT_ID');
  if (!chat || !props.getProperty('TELEGRAM_BOT_TOKEN')) return;
  tgApi_('sendMessage', { chat_id: chat, disable_web_page_preview: true, text: [
    '📝 ' + b.source + ' booking added on the staff page · ' + b.reference,
    'Date: ' + b.date,
    'Name: ' + b.name + (b.mobile ? ' · ' + b.mobile : ''),
    'Guests: ' + b.guests,
    'Total: ' + peso_(b.total) + ' · Paid: ' + peso_(b.amountSent) + (b.paymentMethod ? ' via ' + b.paymentMethod : '') + ' · Balance: ' + peso_(b.balance),
    'Added by ' + b.reviewedBy,
  ].join('\n') });
}

/** Website bookings say "website"; ones typed in on the staff page say where they came from. */
function isManualSource_(source) {
  return WB.MANUAL_SOURCES.indexOf(String(source || '')) >= 0;
}

function staffCalendar_() {
  const cfg = readConfig_();
  const parts = takenParts_(cfg);
  const blockedRows = [];
  sheetRows_(ss_().getSheetByName(WB.TABS.BLOCKED), 2).forEach(function (r) {
    const d = dateKey_(r[0], cfg.timezone);
    if (d) blockedRows.push({ date: d, cottages: String(r[1]).trim() === '' ? null : Number(r[1]) || 0, reason: String(r[2] || '') });
  });
  return {
    success: true, cottages: cfg.cottages, today: todayKey_(cfg.timezone),
    website: parts.website, blocked: parts.blocked, legacy: parts.legacy, legacyError: parts.legacyError ? 'The existing calendar could not be read.' : '',
    blockedRows: blockedRows,
  };
}

/** Payment proof as base64, so staff without access to the owner's Drive can still see it. */
function staffGetProof_(reference, who) {
  if (!/^FWW-[A-Z0-9-]{4,30}$/.test(reference)) return fail_('Invalid reference.', 'invalid');
  const rows = sheetRows_(ss_().getSheetByName(WB.TABS.BOOKINGS), 2);
  const r = rows.filter(function (x) { return String(x[0]) === reference; })[0];
  if (!r) return fail_('Not found.', 'not_found');
  const m = String(r[21] || '').match(/[-\w]{25,}/);
  if (!m) return fail_('No payment proof on file.', 'not_found');
  const file = DriveApp.getFileById(m[0]);
  const blob = file.getBlob();
  const mime = blob.getContentType();
  if (WB.PROOF_TYPES.indexOf(mime) < 0) return fail_('Unsupported file type.', 'invalid');
  return { success: true, mimeType: mime, name: file.getName(), base64: Utilities.base64Encode(blob.getBytes()) };
}

function staffBlockDate_(body, who) {
  const cfg = readConfig_();
  const date = String(body.date || '');
  if (!isValidDate_(date)) return fail_('Please choose a valid date.', 'invalid');
  const blank = body.cottages == null || body.cottages === '';
  const n = blank ? '' : Math.floor(Number(body.cottages));
  if (!blank && !(n >= 1 && n <= cfg.cottages)) return fail_('Cottages must be between 1 and ' + cfg.cottages + '.', 'invalid');
  const reason = clean_(body.reason, 120);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return fail_('The booking system is busy. Please try again.', 'busy');
  try {
    const sheet = ss_().getSheetByName(WB.TABS.BLOCKED);
    const exists = sheetRows_(sheet, 2).some(function (r) { return dateKey_(r[0], cfg.timezone) === date; });
    if (exists) return fail_(date + ' already has a block. Remove it first to change it.', 'invalid');
    sheet.appendRow(["'" + date, n, reason]);
    SpreadsheetApp.flush();
    log_('staffBlockDate', '', '', 'blocked', date + ' · ' + (blank ? 'whole day' : n + ' cottage(s)') + (reason ? ' · ' + reason : '') + ' · by ' + who);
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function staffUnblockDate_(body, who) {
  const cfg = readConfig_();
  const date = String(body.date || '');
  if (!isValidDate_(date)) return fail_('Please choose a valid date.', 'invalid');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return fail_('The booking system is busy. Please try again.', 'busy');
  try {
    const sheet = ss_().getSheetByName(WB.TABS.BLOCKED);
    const rows = sheetRows_(sheet, 2);
    let removed = 0;
    // Bottom-up so row numbers stay valid while deleting.
    for (let i = rows.length - 1; i >= 0; i--) {
      if (dateKey_(rows[i][0], cfg.timezone) === date) { sheet.deleteRow(i + 2); removed++; }
    }
    if (!removed) return fail_(date + ' is not blocked.', 'not_found');
    SpreadsheetApp.flush();
    log_('staffUnblockDate', '', '', 'unblocked', date + ' · by ' + who);
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function staffActivityLog_(limit) {
  const rows = sheetRows_(ss_().getSheetByName(WB.TABS.LOG), 2);
  const n = Math.max(1, Math.min(500, Math.floor(limit)));
  const out = rows.slice(-n).reverse().map(function (r) {
    const t = r[0];
    return {
      at: Object.prototype.toString.call(t) === '[object Date]' && !isNaN(t) ? t.toISOString() : String(t),
      action: String(r[1]), reference: String(r[3]), result: String(r[4]), detail: String(r[5]),
    };
  });
  return { success: true, entries: out };
}

function cleanNotes_(v) {
  return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, 2000);
}

function tgApi_(method, payload) {
  const token = PropertiesService.getScriptProperties().getProperty('TELEGRAM_BOT_TOKEN');
  if (!token) return null;
  return UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify(payload),
  });
}
function tgAnswer_(id, text, alert) { tgApi_('answerCallbackQuery', { callback_query_id: id, text: String(text).slice(0, 190), show_alert: !!alert }); }
function tgSetKeyboard_(chatId, messageId, markup) { if (chatId && messageId) tgApi_('editMessageReplyMarkup', { chat_id: chatId, message_id: messageId, reply_markup: markup }); }
function tgSend_(chatId, text, replyTo) { if (chatId) tgApi_('sendMessage', { chat_id: chatId, text: text, reply_to_message_id: replyTo }); }

function log_(action, submissionId, reference, result, detail) {
  try {
    const sheet = ss_().getSheetByName(WB.TABS.LOG);
    if (sheet) sheet.appendRow([new Date(), action, submissionId, reference, result, String(detail || '').slice(0, 500)]);
  } catch (err) { console.error('log: ' + err); }
}

function isBlocking_(status) { return WB.BLOCKING.indexOf(String(status == null ? '' : status).trim().toLowerCase()) >= 0; }

function dateKey_(v, tz) {
  if (!v) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v) ? '' : Utilities.formatDate(v, tz || 'Asia/Manila', 'yyyy-MM-dd');
  const s = String(v).trim();
  if (isValidDate_(s)) return s;
  const d = new Date(s);
  return isNaN(d) ? '' : Utilities.formatDate(d, tz || 'Asia/Manila', 'yyyy-MM-dd');
}

function isValidDate_(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}

function todayKey_(tz) { return Utilities.formatDate(new Date(), tz || 'Asia/Manila', 'yyyy-MM-dd'); }

function addDays_(ymd, n) { return new Date(Date.parse(ymd + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }

function clean_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max); }

function cleanUtm_(u) {
  const out = {};
  if (u && typeof u === 'object') Object.keys(u).slice(0, 10).forEach(function (k) { if (/^utm_\w{1,20}$/.test(k)) out[k] = clean_(u[k], 100); });
  return out;
}

function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function fail_(error, code) { return { success: false, error: error, code: code }; }

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------------------------------------------------------------- coupons

/** The Coupons tab, created with its headers the first time it's needed. */
function couponSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName(WB.TABS.COUPONS);
  if (!sh) {
    sh = ss.insertSheet(WB.TABS.COUPONS);
    sh.getRange(1, 1, 1, WB.COUPON_HEADERS.length).setValues([WB.COUPON_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A2:A').setNumberFormat('@');
    sh.getRange('D2:D').setNumberFormat('@');
  }
  return sh;
}

/** Adds the Coupon Code / Discount headers to an older Bookings tab. */
function ensureBookingHeaders_() {
  const sheet = ss_().getSheetByName(WB.TABS.BOOKINGS);
  if (!sheet.getRange(1, WB.COL.DISCOUNT).getValue()) {
    sheet.getRange(1, 1, 1, WB.BOOKING_HEADERS.length).setValues([WB.BOOKING_HEADERS]);
  }
}

function normCouponCode_(v) { return String(v == null ? '' : v).replace(/^'/, '').trim().toUpperCase().replace(/\s+/g, ''); }

/** "2026-12-01 to 2026-12-03, 2026-12-08" → [{from, to}, …]. Unreadable parts are skipped. */
function parseCouponRanges_(v, tz) {
  if (Object.prototype.toString.call(v) === '[object Date]') { const d = dateKey_(v, tz); return d ? [{ from: d, to: d }] : []; }
  const out = [];
  String(v == null ? '' : v).replace(/^'/, '').split(/[,;\n]+/).forEach(function (part) {
    const m = part.trim().match(/^(\d{4}-\d{2}-\d{2})(?:\s*(?:to|–|—|-|\.\.)\s*(\d{4}-\d{2}-\d{2}))?$/i);
    if (!m || !isValidDate_(m[1]) || (m[2] && !isValidDate_(m[2]))) return;
    const a = m[1], b = m[2] || m[1];
    out.push(a <= b ? { from: a, to: b } : { from: b, to: a });
  });
  return out.sort(function (x, y) { return x.from < y.from ? -1 : x.from > y.from ? 1 : 0; });
}

function formatCouponRanges_(ranges) {
  return ranges.map(function (r) { return r.from === r.to ? r.from : r.from + ' to ' + r.to; }).join(', ');
}

function readCoupons_(tz) {
  return sheetRows_(ss_().getSheetByName(WB.TABS.COUPONS), 2).map(function (r, i) {
    const t = String(r[1]).trim().toLowerCase();
    const at = r[6];
    return {
      row: i + 2,
      code: normCouponCode_(r[0]),
      type: t === 'fixed' || t === 'peso' || t === 'amount' ? 'fixed' : 'percent',
      value: Number(r[2]) || 0,
      ranges: parseCouponRanges_(r[3], tz),
      active: String(r[4]).trim().toUpperCase() !== 'FALSE',
      note: String(r[5] == null ? '' : r[5]),
      updatedAt: Object.prototype.toString.call(at) === '[object Date]' && !isNaN(at) ? at.toISOString() : String(at == null ? '' : at),
      updatedBy: String(r[7] == null ? '' : r[7]),
    };
  }).filter(function (c) { return c.code; });
}

/** Same rounding as the website's couponDiscount(): whole pesos, never more than the subtotal. */
function couponDiscount_(c, subtotal) {
  const d = c.type === 'fixed' ? Math.round(c.value) : Math.round(subtotal * c.value / 100);
  return Math.max(0, Math.min(subtotal, d));
}

function prettyRanges_(ranges) {
  const md = function (ymd) { return Utilities.formatDate(new Date(ymd + 'T12:00:00Z'), 'UTC', 'MMM d'); };
  return ranges.map(function (r) { return r.from === r.to ? md(r.from) : md(r.from) + '–' + md(r.to); }).join(', ');
}

/** The active coupon for this code, if the booking date falls inside one of its date ranges. */
function findCoupon_(code, date, tz) {
  const c = normCouponCode_(code);
  if (!/^[A-Z0-9-]{3,20}$/.test(c)) return { ok: false, error: 'That coupon code isn\'t valid.' };
  const coupon = readCoupons_(tz).filter(function (x) { return x.code === c; })[0];
  if (!coupon || !coupon.active || !(coupon.value > 0)) return { ok: false, error: 'That coupon code isn\'t valid.' };
  const fits = coupon.ranges.some(function (r) { return date >= r.from && date <= r.to; });
  if (!fits) {
    const upcoming = coupon.ranges.filter(function (r) { return r.to >= todayKey_(tz); });
    return { ok: false, error: upcoming.length ? c + ' only works for bookings on ' + prettyRanges_(upcoming) + '.' : c + ' has expired.' };
  }
  return { ok: true, coupon: coupon };
}

/** Public: { code, date } → the discount to show in the booking summary. Never lists other codes. */
function checkCoupon_(body) {
  const cfg = readConfig_();
  const date = String(body.date || '');
  if (!isValidDate_(date)) return fail_('Please pick your date first.', 'invalid');
  const r = findCoupon_(body.code, date, cfg.timezone);
  if (!r.ok) return { success: true, valid: false, error: r.error };
  return { success: true, valid: true, coupon: { code: r.coupon.code, type: r.coupon.type, value: r.coupon.value } };
}

function publicCoupon_(c, uses) {
  return { code: c.code, type: c.type, value: c.value, ranges: c.ranges, active: c.active, note: c.note, updatedAt: c.updatedAt, updatedBy: c.updatedBy, uses: uses[c.code] || 0 };
}

/** Bookings that used each code (cancelled and rejected ones left out). */
function couponUses_() {
  const uses = {};
  sheetRows_(ss_().getSheetByName(WB.TABS.BOOKINGS), 2).forEach(function (r) {
    const code = normCouponCode_(r[WB.COL.COUPON - 1]);
    if (code && !/cancel|reject/i.test(String(r[4]))) uses[code] = (uses[code] || 0) + 1;
  });
  return uses;
}

function staffListCoupons_() {
  const cfg = readConfig_();
  const uses = couponUses_();
  return { success: true, today: todayKey_(cfg.timezone), coupons: readCoupons_(cfg.timezone).map(function (c) { return publicCoupon_(c, uses); }) };
}

/** Owner: create a coupon, or edit one when isNew is false. The code itself can't be renamed. */
function staffSaveCoupon_(c, who) {
  const cfg = readConfig_();
  const code = normCouponCode_(c.code);
  if (!/^[A-Z0-9-]{3,20}$/.test(code)) return fail_('Use 3 to 20 letters, numbers or dashes for the code.', 'invalid');
  const type = String(c.type || '').toLowerCase();
  if (WB.COUPON_TYPES.indexOf(type) < 0) return fail_('Choose percent off or peso off.', 'invalid');
  const value = Number(c.value);
  if (type === 'percent' && !(value >= 1 && value <= 100 && Math.floor(value) === value)) return fail_('Percent off must be a whole number from 1 to 100.', 'invalid');
  if (type === 'fixed' && !(value >= 1 && value <= 1000000 && Math.floor(value) === value)) return fail_('Peso off must be a whole number of pesos.', 'invalid');
  const raw = Array.isArray(c.ranges) ? c.ranges : [];
  if (!raw.length) return fail_('Add at least one date range.', 'invalid');
  if (raw.length > WB.COUPON_MAX_RANGES) return fail_('Use at most ' + WB.COUPON_MAX_RANGES + ' date ranges.', 'invalid');
  const ranges = [];
  for (let i = 0; i < raw.length; i++) {
    const from = String(raw[i] && raw[i].from || ''), to = String(raw[i] && raw[i].to || raw[i] && raw[i].from || '');
    if (!isValidDate_(from) || !isValidDate_(to)) return fail_('Please check the dates in range ' + (i + 1) + '.', 'invalid');
    if (to < from) return fail_('Range ' + (i + 1) + ' ends before it starts.', 'invalid');
    ranges.push({ from: from, to: to });
  }
  ranges.sort(function (x, y) { return x.from < y.from ? -1 : x.from > y.from ? 1 : 0; });
  const active = c.active !== false;
  const note = clean_(c.note, 120);
  const isNew = c.isNew === true;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return fail_('The booking system is busy. Please try again.', 'busy');
  try {
    const sheet = couponSheet_();
    const existing = readCoupons_(cfg.timezone).filter(function (x) { return x.code === code; })[0];
    if (isNew && existing) return fail_(code + ' already exists. Edit it instead.', 'invalid');
    if (!isNew && !existing) return fail_(code + ' was not found. Reload the page.', 'not_found');
    const now = new Date();
    const values = ["'" + code, type, value, "'" + formatCouponRanges_(ranges), active, note, now, who];
    if (existing) sheet.getRange(existing.row, 1, 1, values.length).setValues([values]);
    else sheet.appendRow(values);
    SpreadsheetApp.flush();
    log_('staffSaveCoupon', '', '', isNew ? 'created' : 'updated',
      code + ' · ' + (type === 'percent' ? value + '% off' : peso_(value) + ' off') + ' · ' + formatCouponRanges_(ranges) + (active ? '' : ' · disabled') + ' · by ' + who);
    const saved = readCoupons_(cfg.timezone).filter(function (x) { return x.code === code; })[0];
    return { success: true, coupon: publicCoupon_(saved, couponUses_()) };
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------- run these from the editor

/** Creates any missing tabs and headers. Safe to run more than once; never deletes data. */
function setupWebsiteBookingSheet() {
  const ss = ss_();
  const ensure = function (name, headers) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
    return sh;
  };
  ensure(WB.TABS.CONFIG, ['Key', 'Value', 'Notes']);
  ensure(WB.TABS.RENTALS, ['ID', 'Name', 'Price', 'Unit', 'Max Qty', 'Active']);
  ensure(WB.TABS.ACCOUNTS, ['Method', 'Label', 'Account Name', 'Account Number', 'Active']);
  const bookings = ensure(WB.TABS.BOOKINGS, WB.BOOKING_HEADERS);
  bookings.getRange('D2:D').setNumberFormat('@');
  bookings.getRange('E2:E').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(WB.STATUSES, true).setAllowInvalid(true).build());
  const hdr = bookings.getRange(1, 1, 1, WB.BOOKING_HEADERS.length);
  if (!String(bookings.getRange(1, WB.BOOKING_HEADERS.length).getValue())) hdr.setValues([WB.BOOKING_HEADERS]).setFontWeight('bold');
  ensure(WB.TABS.ITEMS, WB.ITEM_HEADERS);
  ensure(WB.TABS.BLOCKED, WB.BLOCKED_HEADERS);
  ensure(WB.TABS.LOG, WB.LOG_HEADERS);
  couponSheet_();
  const staff = ensure(WB.TABS.STAFF, WB.STAFF_HEADERS);
  staff.getRange('C2:C').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Owner', 'Staff'], true).setAllowInvalid(false).build());
  staff.getRange('D2:D').setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  if (!String(staff.getRange(1, WB.STAFF_HEADERS.length).getValue())) staff.getRange(1, 1, 1, WB.STAFF_HEADERS.length).setValues([WB.STAFF_HEADERS]).setFontWeight('bold');
  bookings.getRange('F2:F').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(WB.PAYMENT_STATUSES, true).setAllowInvalid(true).build());
}

/** Adds the "Floatopia Staff" menu to the bookings sheet. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Floatopia Staff')
    .addItem('Add staff member or reset password…', 'menuSetStaffPassword')
    .addItem('Remove staff access…', 'menuRemoveStaff')
    .addToUi();
}

/** Menu: creates or resets a staff login and shows a temporary password once. */
function menuSetStaffPassword() {
  const ui = SpreadsheetApp.getUi();
  setupWebsiteBookingSheet();
  const a = ui.prompt('Staff sign-in', 'Staff member\'s email address:', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  const email = normEmail_(a.getResponseText());
  if (!email) { ui.alert('That doesn\'t look like an email address. Nothing was changed.'); return; }
  const sheet = ss_().getSheetByName(WB.TABS.STAFF);
  const rows = sheetRows_(sheet, 2);
  let row = -1;
  for (let i = 0; i < rows.length; i++) if (normEmail_(rows[i][0]) === email) { row = i + 2; break; }
  if (row < 0) {
    const n = ui.prompt('Staff sign-in', 'Name to show for ' + email + ' (e.g. "Ana"):', ui.ButtonSet.OK_CANCEL);
    if (n.getSelectedButton() !== ui.Button.OK) return;
    const firstOne = !rows.some(function (r) { return String(r[0]).trim(); });
    const owner = firstOne || ui.alert('Staff sign-in', 'Make ' + email + ' an Owner?\n\nOwners can also block dates and see the activity log.', ui.ButtonSet.YES_NO) === ui.Button.YES;
    sheet.appendRow([email, clean_(n.getResponseText(), 60), owner ? 'Owner' : 'Staff', true]);
    row = sheet.getLastRow();
  } else if (ui.alert('Staff sign-in', 'Reset the password for ' + email + '? They will be signed out everywhere.', ui.ButtonSet.YES_NO) !== ui.Button.YES) {
    return;
  } else {
    sheet.getRange(row, 4).setValue(true);
  }
  const temp = tempPassword_();
  setStaffPassword_(row, temp, true);
  log_('staffPasswordSet', '', '', 'temporary', email + ' · by sheet owner');
  ui.alert('Temporary password for ' + email,
    temp + '\n\nSend it to them privately. They sign in at www.floatopia-wave.online/staff and must choose a new password. ' +
    'This password is not stored anywhere and won\'t be shown again.', ui.ButtonSet.OK);
}

/** Menu: turns a staff login off and signs them out. */
function menuRemoveStaff() {
  const ui = SpreadsheetApp.getUi();
  const a = ui.prompt('Remove staff access', 'Email address to remove:', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  const email = normEmail_(a.getResponseText());
  const sheet = ss_().getSheetByName(WB.TABS.STAFF);
  const rows = sheetRows_(sheet, 2);
  for (let i = 0; i < rows.length; i++) {
    if (normEmail_(rows[i][0]) === email) {
      sheet.getRange(i + 2, 4).setValue(false);
      sheet.getRange(i + 2, 5, 1, 2).setValues([['', '']]);
      log_('staffRemoved', '', '', 'removed', email);
      ui.alert(email + ' can no longer sign in.');
      return;
    }
  }
  ui.alert('No staff member with that email.');
}

/** Read-only self test: prints config and the next 14 days of availability to the execution log. */
function testWebsiteBackend() {
  const cfg = readConfig_();
  console.log(JSON.stringify(publicConfig_(cfg), null, 2));
  const a = getAvailability_();
  if (!a.success) { console.log('Availability FAILED: ' + a.error); return; }
  const today = todayKey_(cfg.timezone);
  for (let i = 0; i < 14; i++) { const d = addDays_(today, i); console.log(d + ': ' + (a.taken[d] || 0) + ' of ' + a.cottages + ' taken'); }
}

/**
 * Connects the website bot's button taps to this script. Run once from the editor after
 * deploying, with WEB_APP_URL and TELEGRAM_BOT_TOKEN (the NEW bot) set in Script properties.
 * Never run this with the existing bot's token: it would take the existing script's buttons away.
 */
function setupTelegramButtons() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('WEB_APP_URL');
  const token = props.getProperty('TELEGRAM_BOT_TOKEN');
  if (!url || !token) throw new Error('Set WEB_APP_URL and TELEGRAM_BOT_TOKEN first.');
  const info = JSON.parse(UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getWebhookInfo', { muteHttpExceptions: true }).getContentText());
  const existing = info && info.result && info.result.url;
  if (existing && existing.indexOf(url) !== 0) {
    throw new Error('This bot already sends taps to another script (' + existing.split('?')[0] + '). ' +
      'It is probably the existing bot. Use a new bot for the website. Nothing was changed.');
  }
  let secret = props.getProperty('TELEGRAM_WEBHOOK_SECRET');
  if (!secret) { secret = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); props.setProperty('TELEGRAM_WEBHOOK_SECRET', secret); }
  const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/setWebhook', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ url: url + '?tg=' + secret, allowed_updates: ['callback_query'], drop_pending_updates: true }),
  });
  console.log(res.getContentText());
}
