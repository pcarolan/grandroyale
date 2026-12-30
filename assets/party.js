// The party inquiry at /party (tools/party.mjs). Posts to the same Apps Script as the SMS card, with form=party;
// Code.gs writes one row per inquiry to the Sheet's "parties" tab, status "New".
import { normalizePhone } from './phone.js';

const MSG = {
  name: "We need a name. First name's fine.",
  email: "That email doesn't look right. One more try.",
  phone: "That's not ten digits. Leave it empty if you'd rather.",
  offline: "Our phone isn't plugged in yet. Come back in a day.",
  network: "Didn't go through. Bad signal or bad luck; try once more.",
};

const form = document.getElementById('party');
const error = document.getElementById('party-error');
const success = document.getElementById('party-success');

function showError(text, field) {
  error.textContent = text;
  error.hidden = false;
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
}

if (form) {
  // someone who just left their name on the survey doesn't type it again here
  try {
    const who = JSON.parse(sessionStorage.getItem('gr-contact') || '{}');
    sessionStorage.removeItem('gr-contact');
    for (const k of ['name', 'email', 'phone']) if (who[k] && !form.elements[k].value) form.elements[k].value = who[k];
  } catch (err) { /* an empty form is fine */ }

  form.addEventListener('input', () => { error.hidden = true; error.textContent = ''; });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const el = form.elements;
    const val = (k) => String(el[k].value || '').trim();
    const phone = val('phone') ? normalizePhone(val('phone')) : '';

    if (!val('name')) return showError(MSG.name, el.name);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val('email'))) return showError(MSG.email, el.email);
    if (val('phone') && !phone) return showError(MSG.phone, el.phone);

    const endpoint = (window.GR_CONFIG && window.GR_CONFIG.FORM_ENDPOINT) || '';
    if (!endpoint) return showError(MSG.offline);

    // where the link was: "party-page", or "party:survey" for /party/?src=survey
    const tag = (new URLSearchParams(location.search).get('src') || '').replace(/[^\w.-]/g, '').slice(0, 40);
    const body = new URLSearchParams({ form: 'party', source: tag ? `party:${tag}` : 'party-page', phone: phone || '', ts: new Date().toISOString() });
    for (const k of ['name', 'email', 'when', 'people', 'town', 'details', 'website']) body.set(k, val(k));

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

    document.getElementById('party-email').textContent = val('email');
    form.hidden = true;
    success.hidden = false;
    success.querySelector('h2').focus();
  });
}
