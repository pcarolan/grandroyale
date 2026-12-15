/**
 * Grand Royale Pizza sign-up endpoint (Google Apps Script web app), bound to the "Grand Royale SMS list" Sheet.
 * Three forms post here, and each writes to its own tab by name. See backend/README.md to deploy.
 *
 * SMS card on the homepage (no `form`, or form=sms), into the first tab (or a tab named "sms" if there is one):
 *   phone=<+1XXXXXXXXXX>&consent=yes&source=landing&ts=<ISO>
 *   Appends [timestamp, phone, consent, source] once per phone; repeats return ok without a new row.
 *
 * Bar owner sign-up on /cook (form=lead), into the "leads" tab (made on the first sign-up if it isn't there):
 *   form=lead&last_name=...&email=...&first_name=...&title=...&phone=...&company=...&address=...&suite=...&city=...
 *   &zip=...&country=...&state=...&pizzas_per_day=...&business_type=...&distributor=...&tasted=...&heard=...
 *   &lead_source=...&website=<honeypot, must be empty>
 *   Appends one row per sign-up, Lead Status "New". Only last_name and email are required.
 *
 * Dinner feedback on /feedback (form=feedback), into the "feedback" tab (made on the first answer if it isn't there):
 *   form=feedback&name=...&phone=<+1XXXXXXXXXX>&favorite=...&rating=<1-5>&change=...&again=<Yes|Maybe|No>
 *   &text_ok=<yes|no>&consent_text=<the checkbox's words, when ticked>&source=...&website=<honeypot, must be empty>
 *   Appends one row per answer. Name and phone are required; the rest may be empty. text_ok is the guest's own
 *   checkbox (unticked unless they tick it) and is only recorded here: nothing is copied to the SMS list.
 */

var HEADER = ['timestamp', 'phone', 'consent', 'source'];
var SERVICE = 'grand-royale-signup';
var SMS_TAB = 'sms';      // optional: if no tab has this name, the SMS list stays in the first tab, as before
var LEADS_TAB = 'leads';
var FEEDBACK_TAB = 'feedback';
var FEEDBACK_HEADER = ['timestamp', 'name', 'phone', 'favorite', 'rating', 'change', 'again', 'text_ok', 'consent_text', 'source'];

// [sheet column header, form field]; timestamp and status are filled in here
var LEAD_FIELDS = [
  ['first_name', 'first_name'], ['last_name', 'last_name'], ['title', 'title'], ['phone', 'phone'], ['email', 'email'],
  ['company', 'company'], ['address', 'address'], ['suite', 'suite'], ['city', 'city'], ['zip', 'zip'],
  ['country', 'country'], ['state', 'state'], ['pizzas_per_day', 'pizzas_per_day'], ['business_type', 'business_type'],
  ['current_distributor', 'distributor'], ['tasted_our_pizza', 'tasted'], ['heard_about_us', 'heard'], ['lead_source', 'lead_source']
];
var LEAD_HEADER = ['timestamp', 'lead_status'].concat(LEAD_FIELDS.map(function (f) { return f[0]; }));

function doGet() {
  return json_({ ok: true, service: SERVICE });
}

function doPost(e) {
  var p = (e && e.parameter) || {};
  var form = String(p.form || '').trim();
  if (form === 'lead') return lead_(p);
  if (form === 'feedback') return feedback_(p);
  return sms_(p);
}

function sms_(p) {
  var phone = String(p.phone || '').trim();
  var consent = String(p.consent || '').trim();
  var source = String(p.source || 'landing').trim().slice(0, 64);

  if (!/^\+1\d{10}$/.test(phone)) return json_({ ok: false, error: 'invalid_phone' });
  if (consent !== 'yes') return json_({ ok: false, error: 'consent_required' });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SMS_TAB) || ss.getSheets()[0];
    ensureHeader_(sheet);

    var last = sheet.getLastRow();
    if (last > 1) {
      var phones = sheet.getRange(2, 2, last - 1, 1).getDisplayValues();
      for (var i = 0; i < phones.length; i++) {
        if (String(phones[i][0]).trim() === phone) return json_({ ok: true, duplicate: true });
      }
    }

    var row = last + 1;
    sheet.getRange(row, 2).setNumberFormat('@'); // keep "+1..." as text, not a number or formula
    sheet.getRange(row, 1, 1, 4).setValues([[new Date(), phone, consent, source]]);
    return json_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function lead_(p) {
  if (String(p.website || '').trim()) return json_({ ok: true }); // the honeypot: a bot filled the hidden field

  var v = {};
  for (var i = 0; i < LEAD_FIELDS.length; i++) {
    var k = LEAD_FIELDS[i][1];
    v[k] = String(p[k] || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (k !== 'phone' && /^[=+\-@]/.test(v[k])) v[k] = "'" + v[k]; // never a formula
  }
  if (!v.lead_source) v.lead_source = 'cook-page';
  if (!v.last_name) return json_({ ok: false, error: 'last_name_required' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) return json_({ ok: false, error: 'invalid_email' });
  if (v.phone && !/^\+1\d{10}$/.test(v.phone)) return json_({ ok: false, error: 'invalid_phone' });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(LEADS_TAB) || ss.insertSheet(LEADS_TAB, ss.getSheets().length);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(LEAD_HEADER);
      sheet.setFrozenRows(1);
    }
    var row = sheet.getLastRow() + 1;
    var values = [new Date(), 'New'].concat(LEAD_FIELDS.map(function (f) { return v[f[1]]; }));
    sheet.getRange(row, 2, 1, values.length - 1).setNumberFormat('@'); // stored as typed text: no numbers, dates or formulas
    sheet.getRange(row, 1, 1, values.length).setValues([values]);
    return json_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function feedback_(p) {
  if (String(p.website || '').trim()) return json_({ ok: true }); // the honeypot

  var clean = function (k, max) {
    var s = String(p[k] || '').replace(/\s+/g, ' ').trim().slice(0, max);
    return /^[=+\-@]/.test(s) ? "'" + s : s; // never a formula
  };
  var name = clean('name', 100);
  var phone = String(p.phone || '').trim();
  var rating = String(p.rating || '').trim();
  var again = String(p.again || '').trim();
  var textOk = String(p.text_ok || '').trim() === 'yes' ? 'yes' : 'no';
  var source = String(p.source || 'feedback-page').replace(/[^\w.:-]/g, '').slice(0, 64) || 'feedback-page';

  if (!name) return json_({ ok: false, error: 'name_required' });
  if (!/^\+1\d{10}$/.test(phone)) return json_({ ok: false, error: 'invalid_phone' });
  if (rating && !/^[1-5]$/.test(rating)) return json_({ ok: false, error: 'invalid_rating' });
  if (['', 'Yes', 'Maybe', 'No'].indexOf(again) === -1) return json_({ ok: false, error: 'invalid_again' });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(FEEDBACK_TAB) || ss.insertSheet(FEEDBACK_TAB, ss.getSheets().length);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(FEEDBACK_HEADER);
      sheet.setFrozenRows(1);
    }
    var row = sheet.getLastRow() + 1;
    var values = [new Date(), name, phone, clean('favorite', 200), rating, clean('change', 1000), again, textOk,
      textOk === 'yes' ? clean('consent_text', 300) : '', source];
    sheet.getRange(row, 2, 1, values.length - 1).setNumberFormat('@'); // stored as typed text
    sheet.getRange(row, 1, 1, values.length).setValues([values]);
    return json_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function ensureHeader_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADER);
    sheet.setFrozenRows(1);
    sheet.getRange('B:B').setNumberFormat('@');
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
