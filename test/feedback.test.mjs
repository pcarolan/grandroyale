// The friends-and-family dinner (Dec 28, 2026): /feedback, its table QR code, and the "feedback" tab in Code.gs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const pages = await import('../tools/pages.mjs');
const qr = await import('../tools/qr.mjs');

test('feedback/index.html is current (node build.mjs), on the same wall, and kept out of search', () => {
  assert.ok(existsSync(new URL('feedback/index.html', root)));
  const p = read('feedback/index.html');
  assert.equal(p, pages.feedbackHTML());
  assert.ok(p.includes(pages.WALL_CSS));
  assert.doesNotMatch(p, /<header\b|<nav\b/i);
  assert.doesNotMatch(p, /\bhot\b|wood|\byr\b/i, 'house words');
  assert.doesNotMatch(p, /display:\s*grid|flex-wrap|fonts\.googleapis|@font-face/);
  assert.match(p, /<meta name="robots" content="noindex">/);
  assert.match(p, /<meta name="viewport"/);
  assert.match(p, /src="\.\.\/assets\/config\.js"/);
  assert.match(p, /src="\.\.\/assets\/feedback\.js"/);
});

test('seven questions, one per step, in order; only name and phone are required', () => {
  const p = read('feedback/index.html');
  const steps = [...p.matchAll(/<fieldset class="step" data-step="(\d)">([\s\S]*?)<\/fieldset>/g)];
  assert.deepEqual(steps.map((m) => m[1]), ['1', '2', '3', '4', '5', '6', '7']);
  const order = ['name="name"', 'name="phone"', 'name="favorite"', 'name="rating"', 'name="change"', 'name="again"', 'name="text_ok"'];
  steps.forEach((m, i) => assert.ok(m[2].includes(order[i]), `step ${i + 1} asks ${order[i]}`));
  assert.equal((p.match(/name="rating" value="[1-5]"/g) || []).length, 5);
  assert.deepEqual([...p.matchAll(/name="again" value="([^"]+)"/g)].map((m) => m[1]), ['Yes', 'Maybe', 'No']);
  const required = [...p.matchAll(/<(?:input|textarea)[^>]*\brequired\b[^>]*>/g)].map((m) => m[0].match(/name="([^"]+)"/)[1]);
  assert.deepEqual(required.sort(), ['name', 'phone']);
  assert.match(p, /<input type="hidden" id="source" name="source" value="feedback-page">/);
});

test('the texting checkbox is its own last question: unticked, not required, with its words sent along', () => {
  const p = read('feedback/index.html');
  const box = p.match(/<input type="checkbox"[^>]*>/)[0];
  assert.match(box, /name="text_ok"/);
  assert.doesNotMatch(box, /\bchecked\b|\brequired\b/);
  assert.ok(p.includes(pages.FEEDBACK.consent));
  assert.match(pages.FEEDBACK.consent, /Reply STOP/);
  const js = read('assets/feedback.js');
  assert.match(js, /text_ok: textOk \? 'yes' : 'no'/);
  assert.match(js, /consent_text: textOk \?/);
  assert.doesNotMatch(js, /consent: 'yes'/, 'nothing here signs anyone up for texts');
});

test('feedback.js posts form=feedback to the same endpoint, with every answer', () => {
  const js = read('assets/feedback.js');
  assert.match(js, /form: 'feedback'/);
  assert.match(js, /GR_CONFIG\.FORM_ENDPOINT/);
  assert.match(js, /mode: 'no-cors'/);
  for (const k of ['name', 'phone', 'favorite', 'rating', 'change', 'again', 'source', 'website']) assert.match(js, new RegExp(`\\b${k}: `), k);
});

// ---- the QR code ----
test('qr.mjs: Reed-Solomon and format bits match the published worked examples', () => {
  // "HELLO WORLD", version 1-Q: data codewords and their 13 error correction codewords
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236];
  assert.deepEqual(qr.rsRemainder(data, 13), [168, 72, 22, 82, 217, 54, 156, 0, 46, 15, 180, 122, 16]);
  assert.equal(qr.formatBits('M', 0).toString(2), '101010000010010');
  assert.equal(qr.formatBits('L', 4).toString(2), '110011000101111');
});

test('qr.mjs: codes read back to their text at every level', () => {
  for (const [t, e] of [['hi', 'L'], ['x'.repeat(60), 'M'], [qr.FEEDBACK_URL, 'Q'], ['https://example.com/a-longer-url-to-make-two-blocks', 'H']]) {
    assert.equal(qr.readBack(qr.encode(t, e)).text, t);
  }
});

test('the table QR code opens /feedback/?src=qr, and the committed images are current (node tools/qr.mjs)', () => {
  assert.equal(qr.FEEDBACK_URL, 'https://grandroyalepizza.com/feedback/?src=qr');
  const code = qr.feedbackQR();
  assert.equal(qr.readBack(code).text, qr.FEEDBACK_URL);
  assert.equal(read('feedback/qr.svg'), qr.toSVG(code));
  assert.ok(readFileSync(new URL('feedback/qr.png', root)).equals(qr.toPNG(code)));
});

// ---- Code.gs, run against a fake Spreadsheet ----
function fakeSheet(name) {
  const rows = [];
  return { name, rows, frozen: 0,
    getLastRow: () => rows.length,
    appendRow(r) { rows.push([...r]); },
    setFrozenRows(n) { this.frozen = n; },
    getRange(r, c, nr = 1, nc = 1) {
      return {
        setNumberFormat() { return this; },
        getDisplayValues: () => rows.slice(r - 1, r - 1 + nr).map((row) => row.slice(c - 1, c - 1 + nc).map(String)),
        setValues(vals) { vals.forEach((v, i) => { rows[r - 1 + i] = rows[r - 1 + i] || []; [...v].forEach((x, j) => { rows[r - 1 + i][c - 1 + j] = x; }); }); },
      };
    },
  };
}
function gs(sheets) {
  const ss = { getSheetByName: (n) => sheets.find((s) => s.name === n) || null, getSheets: () => sheets,
    insertSheet(n, i) { const s = fakeSheet(n); sheets.splice(i, 0, s); return s; } };
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) },
  };
  vm.createContext(ctx);
  vm.runInContext(read('backend/Code.gs'), ctx);
  return (parameter) => ctx.doPost({ parameter });
}

test('Code.gs: feedback goes to its own "feedback" tab, one row per answer; the SMS list is untouched', () => {
  const sms = fakeSheet('Sheet1'), sheets = [sms];
  const post = gs(sheets);
  assert.deepEqual(post({ form: 'feedback', name: 'Todd', phone: '+12315550100', favorite: 'Royale with Cheese', rating: '5', change: '=more honey', again: 'Yes',
    text_ok: 'yes', consent_text: pages.FEEDBACK.consent, source: 'feedback:qr' }), { ok: true });
  assert.deepEqual(post({ form: 'feedback', name: 'Pat', phone: '+12315550101', text_ok: 'no', consent_text: 'ignored' }), { ok: true });
  assert.deepEqual(post({ form: 'feedback', name: 'Pat', phone: '+12315550101' }), { ok: true }, 'a second answer is a second row');

  assert.equal(sheets.length, 2);
  const fb = sheets[1];
  assert.equal(fb.name, 'feedback');
  assert.deepEqual(fb.rows[0], ['timestamp', 'name', 'phone', 'favorite', 'rating', 'change', 'again', 'text_ok', 'consent_text', 'source']);
  assert.equal(fb.rows.length, 4);
  const h = fb.rows[0], row = (i, k) => fb.rows[i][h.indexOf(k)];
  assert.equal(row(1, 'phone'), '+12315550100');
  assert.equal(row(1, 'rating'), '5');
  assert.equal(row(1, 'change'), "'=more honey", 'never a formula');
  assert.equal(row(1, 'text_ok'), 'yes');
  assert.equal(row(1, 'consent_text'), pages.FEEDBACK.consent);
  assert.equal(row(1, 'source'), 'feedback:qr');
  assert.equal(row(2, 'text_ok'), 'no');
  assert.equal(row(2, 'consent_text'), '', 'no words kept for a box nobody ticked');
  assert.equal(row(3, 'text_ok'), 'no', 'unticked unless they tick it');
  assert.equal(row(3, 'source'), 'feedback-page');
  assert.equal(sms.rows.length, 0, 'feedback never joins the SMS list');
});

test('Code.gs: feedback needs a name and a real phone; bad picks and the honeypot write nothing', () => {
  const sheets = [fakeSheet('Sheet1')];
  const post = gs(sheets);
  assert.deepEqual(post({ form: 'feedback', phone: '+12315550100' }), { ok: false, error: 'name_required' });
  assert.deepEqual(post({ form: 'feedback', name: 'X', phone: '555' }), { ok: false, error: 'invalid_phone' });
  assert.deepEqual(post({ form: 'feedback', name: 'X', phone: '+12315550100', rating: '9' }), { ok: false, error: 'invalid_rating' });
  assert.deepEqual(post({ form: 'feedback', name: 'X', phone: '+12315550100', again: 'Sure' }), { ok: false, error: 'invalid_again' });
  assert.deepEqual(post({ form: 'feedback', name: 'X', phone: '+12315550100', website: 'spam.biz' }), { ok: true });
  assert.equal(sheets.length, 1, 'no feedback tab, no row');
});
