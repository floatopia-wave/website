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
 *
 * Approve / Reject buttons need a bot of their own: a Telegram bot sends button taps to one
 * webhook only, and the existing script owns the existing bot's webhook. Use a second bot
 * in the same group chat and run setupTelegramButtons() once.
 *
 * Actions (POST, body is JSON sent as text/plain): getConfig, getAvailability,
 * submitBooking (supports dryRun), getSubmissionStatus. Every action needs the secret.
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
  },
  BOOKING_HEADERS: [
    'Reference', 'Submission ID', 'Created At', 'Booking Date', 'Status', 'Payment Status',
    'Name', 'Mobile', 'Email', 'Facebook', 'Guests',
    'Cottage Rate', 'Rentals', 'Rentals Total', 'Total', 'Deposit Due', 'Amount Sent', 'Balance',
    'Payment Method', 'Payment Reference', 'Payment Date', 'Proof File', 'Source', 'UTM', 'Staff Notes',
    'Reviewed By', 'Reviewed At', 'Extra Guests', 'Extra Guests Total',
  ],
  COL: { STATUS: 5, PAYMENT_STATUS: 6, STAFF_NOTES: 25, REVIEWED_BY: 26, REVIEWED_AT: 27 },
  ITEM_HEADERS: ['Reference', 'Booking Date', 'Rental ID', 'Rental Name', 'Qty', 'Unit Price', 'Amount'],
  BLOCKED_HEADERS: ['Date', 'Cottages Blocked', 'Reason'],
  LOG_HEADERS: ['Timestamp', 'Action', 'Submission ID', 'Reference', 'Result', 'Detail'],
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
  const ss = ss_();
  const tz = cfg.timezone;
  const taken = {};
  const add = function (key, n) { if (key) taken[key] = (taken[key] || 0) + n; };

  // 1. Website bookings.
  sheetRows_(ss.getSheetByName(WB.TABS.BOOKINGS), 2).forEach(function (r) {
    if (!String(r[0]).trim()) return;
    if (isBlocking_(r[4])) add(dateKey_(r[3], tz), 1);
  });
  // 2. Manually blocked dates. Blank count means the whole day.
  sheetRows_(ss.getSheetByName(WB.TABS.BLOCKED), 2).forEach(function (r) {
    const n = String(r[1]).trim() === '' ? cfg.cottages : Math.max(0, Math.floor(Number(r[1]) || 0));
    add(dateKey_(r[0], tz), n);
  });
  // 3. Existing calendar, read-only.
  if (cfg.legacyCheckEnabled) {
    if (!cfg.legacyCalendarSheetId) throw new Error('legacyCalendarSheetId is not set in Config.');
    const legacy = SpreadsheetApp.openById(cfg.legacyCalendarSheetId);
    const sheet = legacy.getSheetByName(WB.LEGACY_TAB);
    if (!sheet) throw new Error('Existing calendar has no "' + WB.LEGACY_TAB + '" tab.');
    const last = sheet.getLastRow();
    if (last >= WB.LEGACY_FIRST_ROW) {
      const ltz = legacy.getSpreadsheetTimeZone() || tz;
      sheet.getRange(WB.LEGACY_FIRST_ROW, 1, last - WB.LEGACY_FIRST_ROW + 1, 15).getValues().forEach(function (r) {
        if (!r[0]) return;
        if (isBlocking_(r[14])) add(dateKey_(r[0], ltz), 1);
      });
    }
  }
  return taken;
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
  const total = cfg.rate + extraGuestsTotal + rentalsTotal;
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
      '', '', extraGuests, extraGuestsTotal,
    ]);
    if (lines.length) {
      const items = ss.getSheetByName(WB.TABS.ITEMS);
      items.getRange(items.getLastRow() + 1, 1, lines.length, 7).setValues(
        lines.map(function (l) { return [reference, date, l.id, l.name, l.qty, l.unitPrice, l.amount]; }));
    }
    SpreadsheetApp.flush();
    log_('submitBooking', submissionId, reference, 'saved', date + ' · total ' + total);
    result = { success: true, reference: reference, notify: { reference: reference, date: date, name: name, mobile: mobile, guests: guests, extraGuests: extraGuests, extraGuestsTotal: extraGuestsTotal, total: total, amount: amount, method: method, lines: lines, fileUrl: file.getUrl() } };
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
    'Total: ' + peso(n.total) + ' · Sent: ' + peso(n.amount) + ' via ' + esc(n.method),
    'Proof: ' + esc(n.fileUrl),
    'Status: Pending Payment Verification',
  ].join('\n');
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
  if (r.success || r.alreadyReviewed) {
    tgSetKeyboard_(chatId, messageId, { inline_keyboard: [] });
    if (r.success) tgSend_(chatId, (action === 'APPROVE' ? '✅ ' : '❌ ') + r.message, messageId);
  }
}

/** Sets Status and records the reviewer. Only moves a booking out of Pending Payment Verification. */
function reviewBooking_(reference, newStatus, who) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { success: false, message: 'Busy, please tap again.' };
  try {
    const sheet = ss_().getSheetByName(WB.TABS.BOOKINGS);
    const rows = sheetRows_(sheet, 2);
    let idx = -1;
    for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === reference) { idx = i; break; }
    if (idx < 0) return { success: false, message: reference + ' not found.' };
    const row = idx + 2;
    const current = String(rows[idx][WB.COL.STATUS - 1]).trim();
    if (current.toLowerCase() !== 'pending payment verification') {
      const by = String(rows[idx][WB.COL.REVIEWED_BY - 1] || '');
      return { success: false, alreadyReviewed: true, message: reference + ' is already ' + current + (by ? ' (by ' + by + ')' : '') + '.' };
    }
    sheet.getRange(row, WB.COL.STATUS).setValue(newStatus);
    sheet.getRange(row, WB.COL.PAYMENT_STATUS).setValue(newStatus === 'Confirmed' ? 'Verified' : 'Rejected');
    sheet.getRange(row, WB.COL.REVIEWED_BY).setValue(who);
    sheet.getRange(row, WB.COL.REVIEWED_AT).setValue(new Date());
    SpreadsheetApp.flush();
    log_('review', String(rows[idx][1]), reference, newStatus.toLowerCase(), 'by ' + who);
    return { success: true, message: reference + ' ' + (newStatus === 'Confirmed' ? 'approved' : 'rejected, date released') + ' by ' + who + '.' };
  } finally {
    lock.releaseLock();
  }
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
