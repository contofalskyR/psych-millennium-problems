// Nominations page: approved problems proposed by signatories.
import { loadSignatures } from '../data/source.js';
import { el, plural, paragraphs, showError } from './ui.js';

const status = document.getElementById('status');
const list = document.getElementById('nomination-list');

function item(s) {
  const n = s.nomination;
  const by = [s.name, s.affiliation].filter(Boolean).join(', ');
  return el('li', { class: 'nomination' },
    el('h2', {}, n.title),
    paragraphs(n.description),
    n.solvedWhen && el('h3', {}, 'What would count as solving it'),
    n.solvedWhen && paragraphs(n.solvedWhen),
    el('p', { class: 'nominated-by' }, `Nominated by ${by}`));
}

loadSignatures().then(({ status: state, nominations }) => {
  if (state === 'not-configured' || nominations.length === 0) {
    status.textContent = 'No nominations have been published yet.';
    return;
  }
  status.textContent = `${plural(nominations.length, 'nomination', 'nominations')}.`;
  list.replaceChildren(...nominations.map(item));
}).catch((err) => showError(status, err, 'nominations'));
