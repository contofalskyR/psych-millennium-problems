// Page 1: the proposal. Text comes from content/site.json.

import { loadContent, setUpChrome, el, showFatal, fetchCsv } from './common.js';
import { isOpen, parseSignatures, signedStrip } from './tally.js';
import { orcidUrl } from './orcid.js';

const fill = (template, values) => String(template).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');

function render(content) {
  const { proposal: p, problems, site } = content;
  setUpChrome(content);

  document.getElementById('summary').replaceChildren(
    el('h2', { id: 'summary-h', text: p.summaryHeading }),
    ...p.summary.map((t) => el('p', {}, t)),
  );

  document.getElementById('requirements').replaceChildren(
    el('h2', { id: 'requirements-h', text: p.requirementsHeading }),
    el('p', {}, p.requirementsIntro),
    el('ol', { class: 'requirements' }, p.requirements.map((r) => el('li', { class: 'requirement' },
      el('h3', { text: r.name }),
      el('p', {}, r.text),
      r.example ? el('p', { class: 'example' }, el('span', { class: 'label' }, `${r.exampleLabel || 'Example'}. `), r.example) : null,
    ))),
    el('p', { class: 'caveat' }, p.requirementsCaveat),
  );

  document.getElementById('problems').replaceChildren(
    el('h2', { id: 'problems-h', text: p.problemsHeading }),
    el('p', {}, p.problemsIntro),
    el('ol', { class: 'problems' }, problems.map((pr) => el('li', { class: 'problem' },
      el('h3', { text: pr.title }),
      el('p', {}, pr.blurb),
      pr.origin ? el('p', { class: 'source' }, pr.origin) : null,
    ))),
  );

  document.getElementById('sign-h').textContent = p.signHeading;
  document.getElementById('sign-text').textContent = p.signText;
  document.querySelectorAll('[data-response-link]').forEach((a) => { a.textContent = site.responseLink; });
}

/**
 * "Signed by N academics" under the first Sign button: the most recent
 * names, from the same public data and counting rules as the response
 * page. Stays hidden below STRIP_MIN signatures, when signing is closed,
 * and if the data cannot be loaded (no error is shown).
 */
async function showSigned(content) {
  if (!isOpen(content.settings)) return;
  // The response page lists signatories even before the strip appears.
  document.querySelectorAll('[data-see-signatories]').forEach((a) => {
    a.textContent = content.proposal.seeSignatories;
    a.hidden = false;
  });
  const strip = document.getElementById('signed');
  if (!strip) return;
  try {
    const rows = await fetchCsv(content.settings.SIGNATURES_CSV_URL);
    const data = signedStrip(parseSignatures(rows, content.problems).signatories);
    if (!data) return;
    const p = content.proposal;
    const count = data.count.toLocaleString('en');
    strip.replaceChildren(
      el('h2', { id: 'signed-h', class: 'signed-heading', text: fill(p.signedBy, { count }) }),
      el('ul', { class: 'signed-names', role: 'list' }, data.recent.map((s) => el('li', {},
        el('a', { href: orcidUrl(s.orcid), rel: 'noopener' }, s.name),
        s.affiliation ? el('span', { class: 'signed-aff' }, `, ${s.affiliation}`) : null,
      ))),
      el('p', { class: 'signed-all' }, el('a', { href: 'response.html#signatories' },
        fill(p.seeAll, { count }), el('span', { class: 'visually-hidden' }, p.seeAllHidden))),
    );
    strip.hidden = false;
  } catch (err) {
    console.info('Signatures not shown on this page:', err.message);
  }
}

loadContent().then((content) => {
  render(content);
  showSigned(content);
}).catch((err) => {
  console.error(err);
  showFatal('The page content could not be loaded. Please refresh the page.');
});
