import { normalizePhone } from './phone.js';

// The survey at /survey (tools/survey.mjs). Posts to the same Apps Script as the SMS card, with form=survey;
// Code.gs writes one row per answer to the Sheet's "survey" tab. Each question's words go along with its answer.
const MSG = {
  empty: 'Answer at least one. Any one.',
  name: "We need a name. First name's fine.",
  reach: 'We need an email or a number, so we can get back to you.',
  email: "That email doesn't look right. One more try.",
  phone: "That's not ten digits. Try again, we'll wait.",
  offline: "Our phone isn't plugged in yet. Come back in a day.",
  network: "Didn't go through. Bad signal or bad luck; try once more.",
};

const form = document.getElementById('survey');
const error = document.getElementById('survey-error');
const success = document.getElementById('survey-success');

// the name, email and number sit at the top, so what's wrong with them is said there, not down by the button
const contactError = document.getElementById('contact-error');

function clearError() {
  for (const el of [error, contactError]) { el.hidden = true; el.textContent = ''; }
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
}
function showError(text, field) {
  clearError();
  const at = field ? contactError : error;
  at.textContent = text;
  at.hidden = false;
  if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
}

if (form) {
  form.addEventListener('input', clearError);

  // did someone pick an answer that needs their name and a way to reach them?
  const needed = () => [...form.querySelectorAll('.q[data-needs]')].some((q) => {
    const picked = q.querySelector('input:checked');
    return !!picked && q.dataset.needs.split('|').includes(picked.value);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    // where the link was: "survey-page", or "survey:blog" for /survey/?src=blog
    const tag = (new URLSearchParams(location.search).get('src') || '').replace(/[^\w.-]/g, '').slice(0, 40);
    const body = new URLSearchParams({
      form: 'survey', survey: form.dataset.survey, source: tag ? `survey:${tag}` : 'survey-page',
      website: form.elements.website.value, ts: new Date().toISOString(),
    });
    let answered = 0;
    form.querySelectorAll('.q').forEach((q, i) => {
      const box = q.querySelector('textarea');
      const answer = box ? box.value.trim() : [...q.querySelectorAll('input:checked')].map((el) => el.value).join('; ');
      if (answer) answered += 1;
      body.set(`q${i + 1}`, q.dataset.q);
      body.set(`a${i + 1}`, answer);
    });
    if (!answered) return showError(MSG.empty);

    const el = form.elements;
    const typed = el.phone.value.trim();
    const who = { name: el.name.value.trim(), email: el.email.value.trim(), phone: typed ? normalizePhone(typed) || '' : '' };
    if (needed() && !who.name) return showError(MSG.name, el.name);
    if (needed() && !who.email && !typed) return showError(MSG.reach, el.email);
    if (who.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(who.email)) return showError(MSG.email, el.email);
    if (typed && !who.phone) return showError(MSG.phone, el.phone);
    for (const k of Object.keys(who)) body.set(k, who[k]);

    const endpoint = (window.GR_CONFIG && window.GR_CONFIG.FORM_ENDPOINT) || '';
    if (!endpoint) return showError(MSG.offline);

    const button = form.querySelector('button[type="submit"]');
    const label = button.textContent;
    button.disabled = true;
    button.textContent = 'Sending…';
    try {
      // Apps Script web apps send no CORS headers: an opaque, resolved response counts as success.
      await fetch(endpoint, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
    } catch (err) {
      button.disabled = false;
      button.textContent = label;
      return showError(MSG.network);
    }

    // The answers are in. Yes or Maybe to "know anyone who wants a pizza party?" goes straight to the party page
    // (where the browser keeps this page, Back shows the thank-you, not a stuck button).
    let go = '';
    form.querySelectorAll('.q[data-go]').forEach((q) => {
      const picked = q.querySelector('input:checked');
      if (picked && q.dataset.go.split('|').includes(picked.value)) go = q.dataset.href;
    });
    const thank = () => { form.hidden = true; success.hidden = false; };
    if (go) {
      // the party page fills these in, so nobody types them twice
      try { if (who.name || who.email || who.phone) sessionStorage.setItem('gr-contact', JSON.stringify(who)); } catch (err) { /* then they type them */ }
      addEventListener('pagehide', thank, { once: true });
      location.assign(go);
      return;
    }
    thank();
    success.querySelector('h2').focus();
  });
}
