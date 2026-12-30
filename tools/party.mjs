// party/index.html: ask us about a pizza party or event. A Yes or Maybe to the survey's party question lands here, and so does the menu
// scrap on the wall. Posts form=party to the same Apps Script, into the Sheet's "parties" tab.
// No prices, dates or contact details here until Pat and Todd settle them.
import { cardPage } from './survey.mjs';

export function partyHTML() {
  const f = (id, label, type = 'text', extra = '') => `    <p class="q"><label class="ask" for="${id}">${label}</label><input id="${id}" name="${id}" type="${type}"${extra}></p>`;
  const star = ' <span class="n">*</span>';
  const body = `
<div class="scrap card">
  <i class="tape gaffer" aria-hidden="true"></i>
  <form id="party" novalidate>
    <h1>Throw a pizza party.</h1>
    <p class="intro">Or some other event with pizza at it. Tell us what you're thinking and we'll get back to you. This isn't a booking yet.</p>
    <p class="trap" aria-hidden="true"><label for="website">Leave this empty</label><input id="website" name="website" type="text" tabindex="-1" autocomplete="off"></p>
${f('name', `Your name${star}`, 'text', ' autocomplete="name" required aria-required="true" aria-describedby="party-error"')}
${f('email', `Your email${star}`, 'email', ' autocomplete="email" inputmode="email" required aria-required="true" aria-describedby="party-error"')}
${f('phone', 'Your number, if you like', 'tel', ' autocomplete="tel" inputmode="tel" placeholder="231 and the rest" aria-describedby="party-error"')}
${f('when', 'When, roughly?')}
${f('people', 'How many people?')}
${f('town', 'What town?', 'text', ' autocomplete="address-level2"')}
    <p class="q"><label class="ask" for="details">What's the occasion?</label><textarea id="details" name="details" rows="4" maxlength="1000"></textarea></p>
    <p class="error" id="party-error" role="alert" hidden></p>
    <button type="submit">Ask us</button>
  </form>
  <div class="success" id="party-success" hidden>
    <h2 tabindex="-1">Got it.</h2>
    <p>We'll write to <strong id="party-email"></strong>.</p>
  </div>
</div>
`;
  const desc = 'Want Grand Royale Pizza at your party or event? Tell us what you have in mind.';
  const head = `<meta name="description" content="${desc}">
<link rel="canonical" href="https://grandroyalepizza.com/party/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Grand Royale Pizza">
<meta property="og:url" content="https://grandroyalepizza.com/party/">
<meta property="og:title" content="Throw a pizza party">
<meta property="og:description" content="${desc}">
<meta property="og:image" content="https://grandroyalepizza.com/lettering/wordmark-grand-royale.png">
`;
  return cardPage({ title: 'Pizza parties and events', head, body, script: 'party.js' });
}
