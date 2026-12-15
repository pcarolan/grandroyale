// The dinner feedback page at /feedback: one question per screen, then one post to the same Apps Script as the
// SMS card, with form=feedback. Code.gs writes one row per answer to the Sheet's "feedback" tab.
import { normalizePhone } from './phone.js';

const MSG = {
  name: "We need a name. First name's fine.",
  phone: "That's not ten digits. Try again, we'll wait.",
  offline: "Our phone isn't plugged in yet. Find Pat or Todd and tell them instead.",
  network: "Didn't go through. Bad signal or bad luck; try once more.",
};

const form = document.getElementById('feedback');
const error = document.getElementById('fb-error');
const count = document.getElementById('fb-count');
const success = document.getElementById('fb-success');

// source: "feedback-page", or "feedback:<tag>" when the link carried ?src= (the table QR codes say ?src=qr)
const tag = (new URLSearchParams(location.search).get('src') || '').replace(/[^\w.-]/g, '').slice(0, 40);
if (form && tag) form.elements.source.value = `feedback:${tag}`;

function showError(text, field) {
  error.textContent = text;
  error.hidden = false;
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
}
function clearError() {
  error.textContent = '';
  error.hidden = true;
}

if (form) {
  const steps = [...form.querySelectorAll('.step')];
  let at = 0;
  const el = form.elements;
  const val = (k) => String(el[k].value || '').trim();

  // the step's own check: only name and phone are required
  const check = (i) => {
    const n = steps[i].dataset.step;
    if (n === '1' && !val('name')) { showError(MSG.name, el.name); return false; }
    if (n === '2' && !normalizePhone(val('phone'))) { showError(MSG.phone, el.phone); return false; }
    return true;
  };

  const show = (i, focus = true) => {
    at = i;
    steps.forEach((s, k) => { s.hidden = k !== i; });
    count.textContent = `${i + 1} of ${steps.length}`;
    clearError();
    if (!focus) return;
    const input = steps[i].querySelector('input:not([type="radio"]):not([type="checkbox"]), textarea');
    (input || steps[i].querySelector('legend')).focus();
  };

  form.addEventListener('click', (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    if (b.classList.contains('next')) { if (check(at)) show(at + 1); }
    else if (b.classList.contains('back')) show(at - 1);
  });

  // Enter in a one-line box moves on, instead of sending the whole form early
  form.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.target.tagName !== 'INPUT' || ['radio', 'checkbox'].includes(event.target.type)) return;
    if (at < steps.length - 1) { event.preventDefault(); if (check(at)) show(at + 1); }
  });

  form.addEventListener('input', () => { if (!error.hidden) clearError(); });

  show(0, false);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    for (let i = 0; i < steps.length; i++) if (!check(i)) { const msg = error.textContent; show(i); return showError(msg, steps[i].querySelector('input')); }

    const endpoint = (window.GR_CONFIG && window.GR_CONFIG.FORM_ENDPOINT) || '';
    if (!endpoint) return showError(MSG.offline);

    const textOk = el.text_ok.checked; // the guest's own tick; unticked by default
    const body = new URLSearchParams({
      form: 'feedback',
      name: val('name'),
      phone: normalizePhone(val('phone')),
      favorite: val('favorite'),
      rating: (form.querySelector('input[name="rating"]:checked') || {}).value || '',
      change: val('change'),
      again: (form.querySelector('input[name="again"]:checked') || {}).value || '',
      text_ok: textOk ? 'yes' : 'no',
      consent_text: textOk ? document.getElementById('consent-text').textContent.trim() : '',
      source: val('source'),
      website: val('website'),
      ts: new Date().toISOString(),
    });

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

    form.hidden = true;
    success.hidden = false;
    success.querySelector('h2').focus();
  });
}
