// Page 1: the proposal. Text comes from content/site.json.

import { loadContent, setUpChrome, el, showFatal } from './common.js';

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
      r.example ? el('p', { class: 'example' }, el('span', { class: 'label' }, 'Example. '), r.example) : null,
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

loadContent().then(render).catch((err) => {
  console.error(err);
  showFatal('The page content could not be loaded. Please refresh the page.');
});
