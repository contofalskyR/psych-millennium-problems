// signin.html: starts an ORCID sign-in, or finishes one when ORCID sends the
// browser back. See assets/js/signin.js for the steps.

import { loadContent, setUpChrome, el, showFatal } from './common.js';
import {
  STATE_KEY, signinReady, newState, authorizeUrl, readCallback, stateOk, readReply, prefillUrl,
} from './signin.js';

const $ = (id) => document.getElementById(id);

function say(text, { busy = false, links = [] } = {}) {
  $('signin-status').textContent = text;
  $('signin-status').classList.toggle('busy', busy);
  const actions = $('signin-actions');
  actions.replaceChildren(...links.map(([label, href, primary]) => el('a', { class: primary ? 'button' : 'article-link', href }, label)));
  actions.hidden = links.length === 0;
}

async function main() {
  // Take ORCID's one-time code out of the address bar and history at once.
  const back = readCallback(location.search);
  if (location.search) history.replaceState(null, '', location.pathname);

  let content;
  try {
    content = await loadContent();
  } catch (err) {
    showFatal('The page content could not be loaded. Please refresh the page.');
    return;
  }
  setUpChrome(content);
  const t = content.signin;
  const settings = content.settings || {};
  $('signin-h').textContent = t.title;
  const typed = [t.typeInstead, String(settings.FORM_URL || '').trim()];
  const again = [t.tryAgain, 'signin.html', true];

  if (!signinReady(settings)) { say(t.notReady, { links: [typed] }); return; }

  // Coming back from ORCID: use the saved state once, whatever happens next.
  if (back.code || back.error || back.state) {
    const saved = sessionStorage.getItem(STATE_KEY);
    sessionStorage.removeItem(STATE_KEY);
    if (back.error) { say(t.cancelled, { links: [typed, again.slice(0, 2)] }); return; }
    if (!back.code || !stateOk(saved, back.state, Date.now())) { say(t.expired, { links: [again, typed] }); return; }

    say(t.finishing, { busy: true });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    let reply = null;
    let error = 'failed';
    try {
      // text/plain keeps this a "simple" request, which Apps Script accepts from another site.
      const res = await fetch(settings.ORCID_SIGNIN_URL.trim(), {
        method: 'POST', body: JSON.stringify({ code: back.code }),
        credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: ctrl.signal,
      });
      const json = res.ok ? await res.json() : null;
      reply = readReply(json);
      if (!reply && json && json.error === 'busy') error = 'busy';
    } catch (err) {
      console.info('Sign-in request failed:', err.name);
    } finally {
      clearTimeout(timer);
    }
    if (!reply) { say(error === 'busy' ? t.busy : t.failed, { links: [again, typed] }); return; }
    location.replace(prefillUrl(settings.FORM_PREFILL, reply));
    return;
  }

  // Starting: a fresh one-time state for this tab, then off to ORCID.
  const state = newState((b) => crypto.getRandomValues(b));
  sessionStorage.setItem(STATE_KEY, JSON.stringify({ state, t: Date.now() }));
  say(t.starting, { busy: true });
  location.assign(authorizeUrl({ clientId: settings.ORCID_CLIENT_ID, redirectUri: settings.ORCID_REDIRECT_URI, state }));
}

main().catch((err) => {
  console.error(err);
  showFatal('Something went wrong. Please refresh the page.');
});
