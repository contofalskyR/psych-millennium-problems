// Small helpers shared by the page scripts. Text from the data is only ever
// set with textContent, never as HTML, so a signer cannot inject markup.

import { orcidUrl } from '../orcid.js';

/** el('p', { class: 'x' }, 'text', otherNode) */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false || c === '') continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

export const plural = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** Paragraph elements from text that may contain blank-line paragraph breaks. */
export function paragraphs(text, attrs = {}) {
  return String(text).split(/\n\s*\n|\r\n\s*\r\n/).map((t) => t.trim()).filter(Boolean)
    .map((t) => el('p', attrs, t));
}

/** "Self-reported ORCID iD" or, in Phase 2, "ORCID-authenticated". */
export function verificationLabel(s) {
  if (s.verification === 'orcid-authenticated') {
    return s.verified ? 'ORCID-authenticated, verified' : 'ORCID-authenticated';
  }
  return 'Self-reported ORCID iD';
}

/** The ORCID line for one signature: a link plus its label, or a plain note. */
export function orcidLine(s) {
  const url = s.orcid ? orcidUrl(s.orcid) : null;
  if (!url) return el('p', { class: 'sig-orcid muted' }, 'No valid ORCID iD given');
  return el('p', { class: 'sig-orcid' },
    el('a', { href: url, rel: 'noopener' }, url),
    ' ',
    el('span', { class: `badge badge-${s.verification}` }, verificationLabel(s)));
}

export function showError(node, err, what) {
  console.error(err);
  node.textContent = `The ${what} couldn’t be loaded right now. Please try again later.`;
  node.classList.add('error');
}
