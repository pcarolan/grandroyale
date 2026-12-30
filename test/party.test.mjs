// The party inquiry at /party, the survey's way into it, and the "parties" tab in Code.gs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const { WALL_CSS } = await import('../tools/pages.mjs');
const { partyHTML } = await import('../tools/party.mjs');

test('party/index.html is current (node build.mjs) and on the same wall', () => {
  const p = read('party/index.html');
  assert.equal(p, partyHTML());
  assert.ok(p.includes(WALL_CSS));
  assert.doesNotMatch(p, /<header\b|<nav\b/i);
  assert.doesNotMatch(p, /\bhot\b|wood|\byr\b/i, 'house words');
  assert.doesNotMatch(p, /display:\s*grid|flex-wrap|fonts\.googleapis|@font-face/);
  assert.doesNotMatch(p, /\$\d/, 'no prices until Pat and Todd set them');
  const required = [...p.matchAll(/<input[^>]*\brequired\b[^>]*>/g)].map((m) => m[0].match(/name="([^"]+)"/)[1]);
  assert.deepEqual(required, ['name', 'email']);
});

test('the way in: the survey (Yes and Maybe go straight there), and the menu scrap on the wall', () => {
  const s = read('survey/index.html');
  assert.match(s, /data-go="Yes\|Maybe" data-href="\/party\/\?src=survey"/);
  const js = read('assets/survey.js');
  assert.ok(js.indexOf('location.assign(go)') > js.indexOf('await fetch(endpoint'), 'answers are sent before the page changes');
  assert.match(read('index.html'), /<a href="party\/">your party \.+ ask us<\/a>/);
});

test('Code.gs: an inquiry is one row in "parties"; bad ones and bots write nothing', () => {
  const sheets = [];
  const add = (name) => { const rows = []; const s = { name, rows, getLastRow: () => rows.length, getLastColumn: () => Math.max(0, ...rows.map((r) => r.length)), appendRow: (r) => rows.push([...r]), setFrozenRows() {},
    getRange: (r) => ({ setNumberFormat() {}, setValues: ([v]) => { rows[r - 1] = [...v]; } }) }; sheets.push(s); return s; };
  add('Sheet1');
  const ss = { getSheetByName: (n) => sheets.find((s) => s.name === n) || null, getSheets: () => sheets, insertSheet: add };
  const ctx = { SpreadsheetApp: { getActiveSpreadsheet: () => ss }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) } };
  vm.createContext(ctx);
  vm.runInContext(read('backend/Code.gs'), ctx);
  const post = (parameter) => ctx.doPost({ parameter });
  assert.deepEqual(post({ form: 'party', name: 'A' }), { ok: false, error: 'email_or_phone_required' });
  assert.deepEqual(post({ form: 'party', name: 'A', email: '=x@example.com' }), { ok: false, error: 'invalid_email' });
  assert.deepEqual(post({ form: 'party', name: 'A', email: 'a@example.com', phone: '555' }), { ok: false, error: 'invalid_phone' });
  assert.deepEqual(post({ form: 'party', name: 'A', email: 'a@example.com', website: 'x' }), { ok: true });
  assert.equal(sheets.length, 1);
  assert.deepEqual(post({ form: 'party', name: 'A', email: 'a@example.com', phone: '+12315550100', when: 'June', people: '40', town: 'Petoskey', details: '=1+1', source: 'party:survey' }), { ok: true });
  assert.equal(sheets[1].name, 'parties');
  assert.deepEqual(sheets[1].rows[1].slice(1), ['New', 'A', 'a@example.com', '+12315550100', 'June', '40', 'Petoskey', "'=1+1", 'party:survey']);
  assert.deepEqual(post({ form: 'party', phone: '+12315550101', source: 'homepage' }), { ok: true }, 'the homepage card sends only a number');
  assert.deepEqual(sheets[1].rows[2].slice(1), ['New', '', '', '+12315550101', '', '', '', '', 'homepage']);
  assert.equal(sheets[0].rows.length, 0, 'the SMS list is untouched');
  assert.deepEqual(post({ phone: '+12315550102', consent: 'yes', source: 'landing' }), { ok: true }, 'the old sign-up still works');
  assert.equal(sheets[0].rows[1][1], '+12315550102');
});
