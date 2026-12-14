// ORCID sign-in: the pure parts, used by signin.html and the tests
// (tests/signin.test.mjs). Nothing here touches the page.
//
// The flow:
//   1. signin.html (no parameters) makes a random one-time "state", keeps it
//      in this tab's sessionStorage, and sends the browser to ORCID asking
//      only for the /authenticate permission.
//   2. ORCID sends the browser back to signin.html with ?code=…&state=….
//      The page checks the state against the saved one and deletes it.
//   3. The page posts the code to the sign-in endpoint (Apps Script), which
//      trades it with ORCID using the client secret (never on this site) and
//      returns the iD, ORCID's name and a one-time sign-in code.
//   4. The page opens the Google Form pre-filled with those three values.

import { validateOrcid } from './orcid.js';

export const STATE_KEY = 'orcid-signin-state';
export const STATE_MAX_AGE_MS = 30 * 60 * 1000; // a sign-in must come back within 30 minutes
const ORCID_AUTHORIZE = 'https://orcid.org/oauth/authorize';

const isHttps = (u) => /^https:\/\/[^\s"'<>]+$/i.test(String(u || '').trim());

/** Sign-in shows on the site only when every setting it needs is filled in and well-formed. */
export function signinReady(settings) {
  const s = settings || {};
  const p = s.FORM_PREFILL || {};
  return /^APP-[A-Z0-9]{16}$/.test(String(s.ORCID_CLIENT_ID || '').trim())
    && /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(String(s.ORCID_SIGNIN_URL || '').trim())
    && isHttps(s.ORCID_REDIRECT_URI)
    && /^https:\/\/docs\.google\.com\/forms\/d\/e\/[A-Za-z0-9_-]+\/viewform$/.test(String(p.url || '').trim())
    && ['name', 'orcid', 'code'].every((k) => /^entry\.\d+$/.test(String(p[k] || '').trim()));
}

/** 32 hex characters from 16 random bytes. `fill` is crypto.getRandomValues. */
export function newState(fill) {
  const bytes = new Uint8Array(16);
  fill(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The ORCID address that starts a sign-in. Only /authenticate is ever requested. */
export function authorizeUrl({ clientId, redirectUri, state }) {
  const q = new URLSearchParams({
    client_id: String(clientId).trim(),
    response_type: 'code',
    scope: '/authenticate',
    redirect_uri: String(redirectUri).trim(),
    state,
  });
  return `${ORCID_AUTHORIZE}?${q}`;
}

/** What ORCID sent back: { code, state, error } (each '' if absent). */
export function readCallback(search) {
  const q = new URLSearchParams(String(search || ''));
  const get = (k) => (q.get(k) || '').trim();
  return { code: get('code'), state: get('state'), error: get('error') };
}

/**
 * The saved state (JSON {state, t} from sessionStorage) against the one ORCID
 * returned. Both must be 32 hex characters, equal, and recent.
 */
export function stateOk(savedJson, returned, now) {
  let saved;
  try { saved = JSON.parse(savedJson); } catch { return false; }
  if (!saved || typeof saved.state !== 'string' || typeof saved.t !== 'number') return false;
  const a = saved.state;
  const b = String(returned || '');
  if (!/^[0-9a-f]{32}$/.test(a) || !/^[0-9a-f]{32}$/.test(b)) return false;
  if (!(now - saved.t >= 0 && now - saved.t < STATE_MAX_AGE_MS)) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i); // same time whatever differs
  return diff === 0;
}

/** The endpoint's reply -> { orcid, name, code } if it is well-formed and ok, else null. */
export function readReply(json) {
  if (!json || json.ok !== true) return null;
  const check = validateOrcid(json.orcid);
  if (!check.valid || check.id !== json.orcid) return null;
  if (typeof json.code !== 'string' || !/^[0-9a-f]{32}$/.test(json.code)) return null;
  const name = typeof json.name === 'string' ? json.name.slice(0, 200) : '';
  return { orcid: check.id, name, code: json.code };
}

/** The Google Form, pre-filled with name, iD and sign-in code. */
export function prefillUrl(prefill, { name, orcid, code }) {
  const q = new URLSearchParams({ usp: 'pp_url' });
  q.set(prefill.name.trim(), name || '');
  q.set(prefill.orcid.trim(), orcid);
  q.set(prefill.code.trim(), code);
  return `${prefill.url.trim()}?${q}`;
}
