// The survey at /survey (tools/survey.mjs). Posts to the same Apps Script as the SMS card, with form=survey;
// Code.gs writes one row per answer to the Sheet's "survey" tab. Each question's words go along with its answer.
const MSG = {
  empty: 'Answer at least one. Any one.',
  offline: "Our phone isn't plugged in yet. Come back in a day.",
  network: "Didn't go through. Bad signal or bad luck; try once more.",
};

const form = document.getElementById('survey');
const error = document.getElementById('survey-error');
const success = document.getElementById('survey-success');

const showError = (text) => { error.textContent = text; error.hidden = false; };

if (form) {
  form.addEventListener('input', () => { error.hidden = true; error.textContent = ''; });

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

    const name = form.elements.name.value.trim(); // optional
    body.set('name', name);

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
      // the party page fills this in, so nobody types it twice
      try { if (name) sessionStorage.setItem('gr-contact', JSON.stringify({ name })); } catch (err) { /* then they type it */ }
      addEventListener('pagehide', thank, { once: true });
      location.assign(go);
      return;
    }
    thank();
    success.querySelector('h2').focus();
  });
}
