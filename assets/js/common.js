// Shared by both pages: loads content/site.json, fills in the Sign button,
// the article link and the privacy note. All text is inserted as text, never
// as HTML, so nothing typed into the form or the content file can run code.

import { isOpen } from './tally.js';
import { signinReady } from './signin.js';
import { shareLinks, offerDeviceShare } from './share.js';
import { parseCsv } from './csv.js';

export async function loadContent() {
  const res = await fetch('content/site.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`content/site.json: HTTP ${res.status}`);
  return res.json();
}

/** Fetches a published CSV tab (no cookies, no referrer) and parses it. */
export async function fetchCsv(url) {
  const res = await fetch(String(url).trim(), { credentials: 'omit', cache: 'no-cache', referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return parseCsv(await res.text());
}

/** el('p', { class: 'x' }, 'text', otherNode) */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === '') continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

const isHttps = (u) => /^https:\/\/\S+$/i.test(String(u || '').trim());

/** Show the Sign buttons or "Signatures open soon", and the article link. */
export function setUpChrome(content) {
  const { settings = {}, site = {} } = content;
  const open = isOpen(settings) && isHttps(settings.FORM_URL);
  // With ORCID sign-in set up, the button signs in first and the note offers typing the iD instead.
  const signin = open && signinReady(settings);

  document.querySelectorAll('[data-sign]').forEach((a) => {
    a.textContent = signin ? site.signinButton : site.signButton;
    if (open) { a.href = signin ? 'signin.html' : settings.FORM_URL.trim(); a.hidden = false; } else { a.hidden = true; }
  });
  document.querySelectorAll('[data-sign-note]').forEach((p) => {
    if (signin) {
      p.replaceChildren(`${site.signinNote} `, el('a', { href: settings.FORM_URL.trim(), class: 'type-instead' }, site.typeInstead));
    } else {
      p.textContent = open ? site.signNote : site.closedMessage;
    }
    p.classList.toggle('closed', !open);
    p.hidden = false;
  });
  document.querySelectorAll('[data-article]').forEach((a) => {
    a.textContent = site.articleLink;
    if (isHttps(settings.ARTICLE_URL)) { a.href = settings.ARTICLE_URL.trim(); a.hidden = false; } else { a.hidden = true; }
  });

  setUpShare(content);

  const privacy = document.getElementById('privacy');
  if (privacy && content.privacy) {
    privacy.replaceChildren(
      el('h2', { text: content.privacy.heading }),
      // The sign-in paragraph goes third, and only while sign-in is offered.
      ...withSignin(content.privacy, signin).map((t) => withEmail(t, settings.REMOVAL_EMAIL)),
    );
  }
  return open;
}

export function withSignin(privacy, signin) {
  const out = [...privacy.paragraphs];
  if (signin && privacy.signinParagraph) out.splice(2, 0, privacy.signinParagraph);
  return out;
}

/** A paragraph in which {{REMOVAL_EMAIL}} becomes a mailto link. */
function withEmail(text, email) {
  const parts = String(text).split('{{REMOVAL_EMAIL}}');
  const p = el('p');
  parts.forEach((part, i) => {
    p.append(part);
    if (i < parts.length - 1) {
      const addr = String(email || '').trim();
      p.append(addr ? el('a', { href: `mailto:${addr}` }, addr) : 'the site owner');
    }
  });
  return p;
}

export function showFatal(message) {
  const main = document.getElementById('main');
  if (main) main.append(el('p', { class: 'status error', role: 'alert' }, message));
}

/** Fills every [data-share="proposal"|"response"] row. The address shared is the page's canonical one. */
function setUpShare(content) {
  const t = content.share;
  const canonical = document.querySelector('link[rel="canonical"]');
  if (!t || !canonical) return;
  const url = canonical.href;
  document.querySelectorAll('[data-share]').forEach((box) => {
    const text = box.dataset.share === 'response' ? t.responseText : t.proposalText;
    const status = el('span', { class: 'share-status', role: 'status' });
    const items = shareLinks({ url, text, subject: t.emailSubject }).map((l) => el('li', {},
      el('a', {
        href: l.href, class: `share-link share-${l.key}`, rel: 'noopener noreferrer',
        target: l.key === 'email' ? null : '_blank',
      }, l.label, l.key === 'email' ? null : el('span', { class: 'visually-hidden' }, ` ${t.newTab}`))));
    const copy = el('button', { type: 'button', class: 'share-link share-copy' }, t.copy);
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = t.copied;
      } catch {
        status.replaceChildren(`${t.copyFailed} `, el('span', { class: 'share-url' }, url));
      }
    });
    items.push(el('li', {}, copy));
    if (offerDeviceShare(navigator, window.matchMedia)) {
      const device = el('button', { type: 'button', class: 'share-link share-device' }, t.device);
      device.addEventListener('click', () => {
        navigator.share({ title: document.title, text, url }).catch(() => {}); // cancelled: nothing to do
      });
      items.unshift(el('li', {}, device));
    }
    // The label sits in the same row as the links; screen readers get it once, as the list's name.
    items.unshift(el('li', { class: 'share-label', 'aria-hidden': 'true' }, t.label));
    box.replaceChildren(el('ul', { class: 'share-list', role: 'list', 'aria-label': t.label.replace(/:$/, '') }, items), status);
    box.hidden = false;
  });
}
