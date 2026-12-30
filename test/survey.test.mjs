// The survey at /survey: three questions, no names, and the "survey" tab in Code.gs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const { WALL_CSS } = await import('../tools/pages.mjs');
const { SURVEY, surveyHTML } = await import('../tools/survey.mjs');
const blog = await import('../tools/blog.mjs');

test('survey/index.html is current (node build.mjs) and on the same wall', () => {
  const p = read('survey/index.html');
  assert.equal(p, surveyHTML());
  assert.ok(p.includes(WALL_CSS));
  assert.doesNotMatch(p, /<header\b|<nav\b/i);
  assert.doesNotMatch(p, /\bhot\b|wood|\byr\b/i, 'house words');
  assert.doesNotMatch(p, /display:\s*grid|flex-wrap|fonts\.googleapis|@font-face/);
});

test("Patrick's four questions, in order; the heading counts them", () => {
  const p = read('survey/index.html');
  assert.deepEqual(SURVEY.questions.map((q) => [q.type, q.q]), [
    ['text', 'What would you change or like to see different about our pizza?'],
    ['many', 'Realistically, no BS: how would you want to enjoy our pizza?'],
    ['one', 'Would you like to be involved in the business, or invest in it?'],
    ['one', 'Do you know anyone who wants to throw a pizza party or event?'],
  ]);
  assert.match(SURVEY.title, /^Four questions/);
  assert.equal((p.match(/class="q"/g) || []).length, 4);
  assert.deepEqual([...p.matchAll(/type="checkbox" name="a2" value="([^"]+)"/g)].map((m) => m[1]), ['A sit-down restaurant', 'At events: weddings, festivals, farmers markets', 'A food truck', 'Delivery', 'Frozen']);
  assert.ok(p.indexOf('class="contact"') > 0 && p.indexOf('class="contact"') < p.indexOf('class="q"'), 'name and contact info come first');
  assert.match(p, /class="contact">[\s\S]*name="name"[\s\S]*name="email"[\s\S]*name="phone"/);
  assert.deepEqual([...p.matchAll(/name="a3" value="([^"]+)"/g)].map((m) => m[1]), ['Yes', 'No']);
  assert.match(p, /data-q="Would you like[^"]*" data-needs="Yes"/);
  assert.doesNotMatch(p, /\$\d|\bequity\b|\bshares\b|\breturns\b/i, 'interest only: no offer, amounts or terms');
  assert.doesNotMatch(p, /\bchecked\b[^+ ]*>/, 'nothing ticked for them');
});

test('a blog post can end on a button', () => {
  const [post] = blog.loadPosts();
  const html = blog.postPageHTML({ ...post, link: { text: 'three questions', href: '/survey/?src=blog' } }, [post]);
  assert.match(html, /<a class="go" href="\/survey\/\?src=blog">three questions<\/a>/);
  assert.doesNotMatch(blog.postPageHTML({ ...post, link: undefined }, [post]), /class="go"/);
});

// ---- Code.gs, run against a fake Spreadsheet ----
function gs() {
  const sheets = [];
  const add = (name) => { const rows = []; const s = { name, rows, getLastRow: () => rows.length, getLastColumn: () => Math.max(0, ...rows.map((r) => r.length)), appendRow: (r) => rows.push([...r]), setFrozenRows() {},
    getRange: (r, c) => ({ setNumberFormat() {}, getDisplayValues: () => [], setValues: ([v]) => { rows[r - 1] = [...v]; } }) }; sheets.push(s); return s; };
  add('Sheet1');
  const ss = { getSheetByName: (n) => sheets.find((s) => s.name === n) || null, getSheets: () => sheets, insertSheet: add };
  const ctx = { SpreadsheetApp: { getActiveSpreadsheet: () => ss }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) } };
  vm.createContext(ctx);
  vm.runInContext(read('backend/Code.gs'), ctx);
  return { sheets, post: (parameter) => ctx.doPost({ parameter }) };
}

test('Code.gs: each person is one row in the "survey" tab, questions beside answers', () => {
  const { sheets, post } = gs();
  assert.deepEqual(post({ form: 'survey', survey: 'x', q1: 'Change?', a1: '=IMPORTXML("x")\n more', q2: 'Party?', a2: 'Yes', q3: 'How?', a3: 'At events; Frozen', source: 'survey:blog' }), { ok: true });
  assert.deepEqual(post({ form: 'survey', survey: 'x', q1: 'Change?', a1: '', q2: 'Party?', a2: 'No' }), { ok: true });
  const tab = sheets[1];
  assert.equal(tab.name, 'survey');
  assert.deepEqual(tab.rows[0], ['timestamp', 'survey', 'question_1', 'answer_1', 'question_2', 'answer_2', 'question_3', 'answer_3', 'source', 'question_4', 'answer_4', 'name', 'email', 'phone']);
  assert.deepEqual(tab.rows[1].slice(1), ['x', 'Change?', `'=IMPORTXML("x") more`, 'Party?', 'Yes', 'How?', 'At events; Frozen', 'survey:blog', '', '', '', '', '']);
  assert.equal(tab.rows.length, 3);
  const all = SURVEY.questions[1].options.join('; ');
  assert.deepEqual(post({ form: 'survey', q2: 'How?', a2: all }), { ok: true });
  assert.equal(tab.rows[3][5], all, 'every choice fits in one answer');
  assert.equal(sheets[0].rows.length, 0, 'the SMS list is untouched');
});

test('Code.gs: someone who wants in leaves a name and a way to reach them; a tab from before gets the new columns', () => {
  const { sheets, post } = gs();
  assert.deepEqual(post({ form: 'survey', a1: 'x' }), { ok: true });
  const tab = sheets[1];
  tab.rows.length = 0;   // as version 5 of the live script leaves it
  tab.rows.push(['timestamp', 'survey', 'question_1', 'answer_1', 'question_2', 'answer_2', 'question_3', 'answer_3', 'source'], ['t', 'x', 'q', 'old answer', '', '', '', '', 'survey:blog']);
  assert.deepEqual(post({ form: 'survey', q4: 'In?', a4: 'Both', name: '=Pat', email: 'pat@example.com', phone: '+12315550100', source: 'survey:blog' }), { ok: true });
  assert.deepEqual(tab.rows[0].slice(8), ['source', 'question_4', 'answer_4', 'name', 'email', 'phone']);
  assert.equal(tab.rows[1][3], 'old answer');
  assert.deepEqual(tab.rows[2].slice(8), ['survey:blog', 'In?', 'Both', "'=Pat", 'pat@example.com', '+12315550100']);
  assert.deepEqual(post({ form: 'survey', a4: 'Invest', name: 'A', email: '=x@example.com' }), { ok: false, error: 'invalid_email' });
  assert.equal(tab.rows.length, 3);
  assert.equal(sheets[0].rows.length, 0, 'the SMS list is untouched');
});

test('Code.gs: an empty survey and a filled honeypot write nothing', () => {
  const { sheets, post } = gs();
  assert.deepEqual(post({ form: 'survey', q1: 'Change?', a1: ' ' }), { ok: false, error: 'answer_required' });
  assert.deepEqual(post({ form: 'survey', a1: 'hi', website: 'spam.biz' }), { ok: true });
  assert.equal(sheets.length, 1);
});
