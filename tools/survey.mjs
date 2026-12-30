// survey/index.html: four questions for blog readers after the friends-and-family pizza party (Dec 28, 2026).
// Reword, reorder or swap a question here and run `node build.mjs`; nothing else has to change. The page sends each
// question's words along with its answer (form=survey), so the Sheet's "survey" tab always says what was asked.
import { WALL_CSS } from './pages.mjs';

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// type: text (a box), one (tap one), many (tick any). Code.gs has room for four questions.
export const SURVEY = {
  id: 'pizza-party-2026-12',
  title: 'Four questions about our pizza.',
  intro: "Thank you for joining us at Monday's pop-up. We had a great time. Your answers will help us decide the future of this business idea.",
  // Patrick, 2026-12-30: name and contact info come first. Optional, unless an answer below needs them
  contact: { q: 'First, who are you?', hint: 'Optional, but it helps us get back to you.' },
  questions: [
    { type: 'text', q: 'What would you change or like to see different about our pizza?' },
    { type: 'many', q: 'Realistically, no BS: how would you want to enjoy our pizza?', hint: "Check as many as you want, but only what you'd actually do.",
      options: ['A sit-down restaurant', 'At events: weddings, festivals, farmers markets', 'A food truck', 'Delivery', 'Frozen'] },
    // interest only: no offer, amounts, terms or returns on this page. A Yes needs the name and contact details up top
    { type: 'one', q: 'Would you like to be involved in the business, or invest in it?', options: ['Yes', 'No'], needs: ['Yes'],
      hint: 'If yes, leave your name and an email or number up top.' },
    { type: 'one', q: 'Do you know anyone who wants to throw a pizza party or event?', options: ['Yes', 'Maybe', 'No'],
      // once the answers are in, these go straight to the party page; anything else gets the thank-you
      then: { go: ['Yes', 'Maybe'], href: '/party/?src=survey' } },
  ],
  thanks: ['Got it. Thank you.', 'That helps us figure out what to do next.'],
};

// a card on the wall: shared by the survey and anything else that asks a few things on one screen
export const CARD_CSS = `
  [hidden] { display: none !important; }
  main { position: relative; padding: 18px 16px 70px; max-width: 700px; }
  .name { display: block; width: min(360px, 70vw); margin: 0 0 4px -6px; transform: rotate(-5deg); }
  .name img { display: block; width: 100%; height: auto; }
  .name:focus-visible { outline: 3px solid var(--red); outline-offset: 4px; }
  .card { z-index: 10; width: min(580px, 100%); margin: 26px 0 0; padding: 32px 22px 26px; transform: rotate(-.6deg);
    border-top: 3px solid var(--red); box-shadow: -14px 12px 0 rgba(26, 26, 26, .12); }
  .card h1, .card h2 { margin: 0 0 10px; font: 900 34px/1 "Arial Black", Arial, sans-serif; letter-spacing: -.01em; }
  .card h1:focus, .card h2:focus { outline: none; }
  .card .intro { margin: 0 0 26px; font-size: 17px; font-weight: 700; }
  .q { margin: 0 0 30px; padding: 0; border: 0; min-width: 0; }
  .q legend, .q .ask, .contact legend, .contact .ask { display: block; padding: 0; margin: 0 0 10px; font: 900 20px/1.2 "Arial Black", Arial, sans-serif; }
  .q .n { color: var(--red); }
  .hint { margin: 0 0 10px; font-size: 15px; font-weight: 700; }
  .card input[type="text"], .card input[type="email"], .card input[type="tel"], .card textarea { display: block; width: 100%; min-height: 50px; padding: 10px 12px; font: 700 18px/1.3 var(--type); color: var(--ink); background: #fff; border: 2px solid var(--ink); border-radius: 0; }
  .card textarea { min-height: 116px; resize: vertical; }
  .card input:focus, .card textarea:focus, .card button:focus-visible, .card a:focus-visible { outline: 3px solid var(--red); outline-offset: 2px; }
  .card [aria-invalid="true"] { border-color: var(--red); border-width: 3px; }
  .picks { display: flex; gap: 8px; }
  .picks.many { flex-direction: column; }
  .pick { flex: 1 1 0; position: relative; cursor: pointer; font-weight: 700; }
  .pick input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .pick span { display: block; padding: 13px 14px; background: #fff; border: 2px solid var(--ink); font-size: 17px; }
  .one .pick span { text-align: center; }
  .many .pick span { display: flex; align-items: center; }
  .many .pick span::before { content: ""; flex: 0 0 auto; width: 18px; height: 18px; margin-right: 12px; border: 2px solid currentColor; }
  .pick input:checked + span { background: var(--ink); color: var(--paper); }
  .many .pick input:checked + span::before { background: var(--red); }
  .pick input:focus-visible + span { outline: 3px solid var(--red); outline-offset: 2px; }
  .contact { margin: 0 0 30px; padding: 0; border: 0; min-width: 0; }
  .contact .f { margin: 0 0 14px; }
  .contact .ask { font-size: 17px; margin-bottom: 6px; }
  .trap { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
  .card .error { margin: 0 0 14px; padding-left: 10px; border-left: 4px solid var(--red); font-weight: 700; }
  .card button { display: block; width: 100%; min-height: 58px; padding: 10px 14px; font: 900 22px/1.1 "Arial Black", Arial, sans-serif; color: var(--paper); background: var(--red); border: 0; border-radius: 0; cursor: pointer; transform: rotate(.5deg); }
  .card button:disabled { opacity: .7; }
  .success p { font-size: 18px; font-weight: 700; }
  .back { display: inline-block; margin: 40px 0 0 6vw; padding: 8px 12px; background: var(--paper); transform: rotate(1.5deg); font-weight: 700; }
  @media (max-width: 599px) { .card { padding: 28px 16px 22px; transform: none; } .card h1, .card h2 { font-size: 30px; } }
`;

export const cardPage = ({ title, head = '', body, script }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}: Grand Royale Pizza</title>
${head}<meta name="theme-color" content="#ffffff">
<style>${WALL_CSS}${CARD_CSS}</style>
</head>
<body>
<main>
<a class="name" href="/"><img src="../lettering/wordmark-grand-royale.png" width="1727" height="606" alt="Grand Royale Pizza, back to the wall"></a>
${body}
<a class="back" href="/">back to the wall</a>
</main>
<script src="../assets/config.js"></script>
<script type="module" src="../assets/${script}"></script>
</body>
</html>
`;

function question({ type, q, hint, options, then, needs }, i) {
  const n = i + 1, num = `<span class="n">${n}.</span> `;
  const small = hint ? `\n      <p class="hint" id="h${n}">${esc(hint)}</p>` : '';
  const by = hint ? ` aria-describedby="h${n}"` : '';
  if (type === 'text') {
    return `    <div class="q" data-q="${esc(q)}">
      <label class="ask" for="a${n}">${num}${esc(q)}</label>${small}
      <textarea id="a${n}" name="a${n}" rows="4" maxlength="1000"${by}></textarea>
    </div>`;
  }
  const go = then ? ` data-go="${esc(then.go.join('|'))}" data-href="${esc(then.href)}"` : '';
  const need = needs ? ` data-needs="${esc(needs.join('|'))}"` : '';
  const kind = type === 'many' ? 'checkbox' : 'radio';
  const picks = options.map((o) => `<label class="pick"><input type="${kind}" name="a${n}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join('');
  return `    <fieldset class="q" data-q="${esc(q)}"${go}${need}${by}>
      <legend>${num}${esc(q)}</legend>${small}
      <div class="picks ${type}">${picks}</div>
    </fieldset>`;
}

const field = (id, label, attrs) => `<p class="f"><label class="ask" for="${id}">${label}</label><input id="${id}" name="${id}" aria-describedby="contact-error" ${attrs}></p>`;
const contactHTML = ({ q, hint }) => `    <fieldset class="contact">
      <legend>${esc(q)}</legend>
      <p class="hint">${esc(hint)}</p>
      ${field('name', 'Your name', 'type="text" autocomplete="name"')}
      ${field('email', 'Your email', 'type="email" autocomplete="email" inputmode="email"')}
      ${field('phone', 'Your number', 'type="tel" autocomplete="tel" inputmode="tel" placeholder="231 and the rest"')}
      <p class="error" id="contact-error" role="alert" hidden></p>
    </fieldset>`;

export function surveyHTML(s = SURVEY) {
  const body = `
<div class="scrap card">
  <i class="tape gaffer" aria-hidden="true"></i>
  <form id="survey" data-survey="${esc(s.id)}" novalidate>
    <h1>${esc(s.title)}</h1>
    <p class="intro">${esc(s.intro)}</p>
    <p class="trap" aria-hidden="true"><label for="website">Leave this empty</label><input id="website" name="website" type="text" tabindex="-1" autocomplete="off"></p>
${contactHTML(s.contact)}
${s.questions.map(question).join('\n')}
    <p class="error" id="survey-error" role="alert" hidden></p>
    <button type="submit">Send it</button>
  </form>
  <div class="success" id="survey-success" hidden>
    <h2 tabindex="-1">${esc(s.thanks[0])}</h2>
    <p>${esc(s.thanks[1])}</p>
  </div>
</div>
`;
  const desc = 'A few quick questions about our pizza.';
  const head = `<meta name="description" content="${desc}">
<link rel="canonical" href="https://grandroyalepizza.com/survey/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Grand Royale Pizza">
<meta property="og:url" content="https://grandroyalepizza.com/survey/">
<meta property="og:title" content="${esc(s.title)}">
<meta property="og:description" content="${desc}">
<meta property="og:image" content="https://grandroyalepizza.com/lettering/wordmark-grand-royale.png">
`;
  return cardPage({ title: 'Survey', head, body, script: 'survey.js' });
}
