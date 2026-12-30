/**
 * Grand Royale Pizza sign-up endpoint (Google Apps Script web app), bound to the "Grand Royale SMS list" Sheet.
 * Four forms post here, and each writes to its own tab by name. See backend/README.md to deploy.
 *
 * Opening-night text sign-up (no `form`, or form=sms; the homepage card until 2026-12-30), into the first tab (or a tab named "sms" if there is one):
 *   phone=<+1XXXXXXXXXX>&consent=yes&source=landing&ts=<ISO>
 *   Appends [timestamp, phone, consent, source] once per phone; repeats return ok without a new row.
 *
 * Bar owner sign-up on /cook (form=lead), into the "leads" tab (made on the first sign-up if it isn't there):
 *   form=lead&last_name=...&email=...&first_name=...&title=...&phone=...&company=...&address=...&suite=...&city=...
 *   &zip=...&country=...&state=...&pizzas_per_day=...&business_type=...&distributor=...&tasted=...&heard=...
 *   &lead_source=...&website=<honeypot, must be empty>
 *   Appends one row per sign-up, Lead Status "New". Only last_name and email are required.
 *
 * Survey on /survey (form=survey), into the "survey" tab (made on the first answer if it isn't there):
 *   form=survey&survey=<id>&q1=<the question>&a1=<the answer>&q2=...&a2=...&q3=...&a3=...&q4=...&a4=...&source=...
 *   &name=...&email=...&phone=<+1XXXXXXXXXX>   (only from people who want to be involved or invest)
 *   &website=<honeypot, must be empty>
 *   Appends one row per person, each question next to its answer, so rewording a question needs no change here.
 *   At least one answer is required. Nothing is copied to the SMS list.
 *
 * Party or event inquiry on /party, and the homepage card, which sends only a phone (form=party), into the "parties" tab (made on the first inquiry if it isn't there):
 *   form=party&name=...&email=...&phone=<+1XXXXXXXXXX>&when=...&people=...&town=...&details=...&source=...
 *   &website=<honeypot, must be empty>
 *   Appends one row per inquiry, status "New". An email or a phone is required. Nothing is copied to the SMS list.
 */

var HEADER = ['timestamp', 'phone', 'consent', 'source'];
var SERVICE = 'grand-royale-signup';
var SMS_TAB = 'sms';      // optional: if no tab has this name, the SMS list stays in the first tab, as before
var LEADS_TAB = 'leads';
var SURVEY_TAB = 'survey';
var SURVEY_QUESTIONS = 4;
var SURVEY_HEADER = ['timestamp', 'survey', 'question_1', 'answer_1', 'question_2', 'answer_2', 'question_3', 'answer_3', 'source',
  'question_4', 'answer_4', 'name', 'email', 'phone']; // new columns go at the end, so rows already saved keep their places
var EMAIL = /^[^\s@=+\-][^\s@]*@[^\s@]+\.[^\s@]{2,}$/; // and never the start of a formula
var PARTIES_TAB = 'parties';
var PARTIES_HEADER = ['timestamp', 'status', 'name', 'email', 'phone', 'when', 'people', 'town', 'details', 'source'];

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
  if (String(p.form || '').trim() === 'lead') return lead_(p);
  if (String(p.form || '').trim() === 'survey') return survey_(p);
  if (String(p.form || '').trim() === 'party') return party_(p);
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

function survey_(p) {
  if (String(p.website || '').trim()) return json_({ ok: true }); // the honeypot

  var row = [new Date(), text_(p.survey, 64)], fourth = [], answered = false;
  for (var i = 1; i <= SURVEY_QUESTIONS; i++) {
    var answer = text_(p['a' + i], 1000);
    if (answer) answered = true;
    (i <= 3 ? row : fourth).push(text_(p['q' + i], 200), answer);
  }
  if (!answered) return json_({ ok: false, error: 'answer_required' });
  var email = String(p.email || '').trim().slice(0, 200), phone = String(p.phone || '').trim();
  if (email && !EMAIL.test(email)) return json_({ ok: false, error: 'invalid_email' });
  if (phone && !/^\+1\d{10}$/.test(phone)) return json_({ ok: false, error: 'invalid_phone' });
  row = row.concat([text_(p.source || 'survey-page', 64)], fourth, [text_(p.name, 100), email, phone]);
  return addRow_(SURVEY_TAB, SURVEY_HEADER, row);
}

function party_(p) {
  if (String(p.website || '').trim()) return json_({ ok: true }); // the honeypot

  var name = text_(p.name, 100), email = String(p.email || '').trim().slice(0, 200), phone = String(p.phone || '').trim();
  if (!email && !phone) return json_({ ok: false, error: 'email_or_phone_required' });
  if (email && !EMAIL.test(email)) return json_({ ok: false, error: 'invalid_email' });
  if (phone && !/^\+1\d{10}$/.test(phone)) return json_({ ok: false, error: 'invalid_phone' });
  return addRow_(PARTIES_TAB, PARTIES_HEADER, [new Date(), 'New', name, email, phone, text_(p.when, 200), text_(p.people, 100),
    text_(p.town, 100), text_(p.details, 1000), text_(p.source || 'party-page', 64)]);
}

// one line of typed text, never a formula
function text_(value, max) {
  var s = String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

// append to the named tab, making it (with its header) the first time; row[0] is the timestamp, the rest is text
function addRow_(tab, header, row) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(tab) || ss.insertSheet(tab, ss.getSheets().length);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(header);
      sheet.setFrozenRows(1);
    }
    // a tab made by an older version gets the new column names; the ones it has stay where they are
    if (sheet.getLastColumn() < header.length) sheet.getRange(1, 1, 1, header.length).setValues([header]);
    var at = sheet.getLastRow() + 1;
    sheet.getRange(at, 2, 1, row.length - 1).setNumberFormat('@');
    sheet.getRange(at, 1, 1, row.length).setValues([row]);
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
