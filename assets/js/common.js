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

/**
 * Every [data-share="proposal"|"response"] becomes a "Share" button that
 * opens a short panel of options: Copy link, then plain links to each
 * network (and, on phones, the device's own share sheet first). The panel
 * closes with its X, Escape, a click outside, or tabbing out of it.
 */
let shareCount = 0;
const openPanels = new Set();

function setUpShare(content) {
  const t = content.share;
  const canonical = document.querySelector('link[rel="canonical"]');
  if (!t || !canonical) return;
  const url = canonical.href;
  document.querySelectorAll('[data-share]').forEach((box) => {
    const text = box.dataset.share === 'response' ? t.responseText : t.proposalText;
    const n = ++shareCount;
    const toggle = el('button', {
      type: 'button', class: 'share-toggle', 'aria-expanded': 'false', 'aria-controls': `share-panel-${n}`,
    }, t.button);
    const status = el('p', { class: 'share-status', role: 'status' });
    const close = el('button', { type: 'button', class: 'share-close', 'aria-label': t.close }, '×');

    const items = [];
    if (offerDeviceShare(navigator, window.matchMedia)) {
      const device = el('button', { type: 'button', class: 'share-item share-device' }, t.device);
      device.addEventListener('click', () => {
        navigator.share({ title: document.title, text, url }).catch(() => {}); // cancelled: nothing to do
      });
      items.push(device);
    }
    const copy = el('button', { type: 'button', class: 'share-item share-copy' }, t.copy);
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = t.copied;
      } catch {
        status.replaceChildren(`${t.copyFailed} `, el('span', { class: 'share-url' }, url));
      }
    });
    items.push(copy);
    for (const l of shareLinks({ url, text, title: document.title, subject: t.emailSubject })) {
      const mail = l.key === 'email';
      const a = el('a', {
        href: l.href, class: `share-item share-${l.key}`, rel: 'noopener noreferrer', target: mail ? null : '_blank',
      }, l.label, mail ? null : el('span', { class: 'visually-hidden' }, ` ${t.newTab}`));
      a.addEventListener('click', () => hide(false));
      items.push(a);
    }

    const panel = el('div', { class: 'share-panel', id: `share-panel-${n}`, role: 'group', 'aria-labelledby': `share-title-${n}`, hidden: true },
      el('div', { class: 'share-head' }, el('p', { class: 'share-title', id: `share-title-${n}` }, t.panelTitle), close),
      el('ul', { class: 'share-list', role: 'list' }, items.map((x) => el('li', {}, x))),
      status);

    function show() {
      openPanels.forEach((other) => other(false)); // one panel at a time
      panel.classList.remove('share-panel-up');
      panel.hidden = false;
      // Near the bottom of the page, open upwards if there is more room above.
      const room = toggle.getBoundingClientRect();
      const below = window.innerHeight - room.bottom;
      if (panel.offsetHeight + 16 > below && room.top > below) panel.classList.add('share-panel-up');
      toggle.setAttribute('aria-expanded', 'true');
      status.textContent = '';
      openPanels.add(hide);
      items[0].focus();
    }
    function hide(returnFocus) {
      if (panel.hidden) return;
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      openPanels.delete(hide);
      if (returnFocus) toggle.focus();
    }
    toggle.addEventListener('click', () => (panel.hidden ? show() : hide(true)));
    close.addEventListener('click', () => hide(true));
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !panel.hidden) { e.preventDefault(); hide(true); return; }
      if (panel.hidden || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      const i = items.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    });
    box.addEventListener('focusout', (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget)) hide(false); });
    document.addEventListener('pointerdown', (e) => { if (!box.contains(e.target)) hide(false); });

    box.replaceChildren(toggle, panel);
    box.hidden = false;
  });
}
