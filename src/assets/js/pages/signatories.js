// Signatories page: the list, a search box and a field filter.
import { loadSignatures } from '../data/source.js';
import { filterSignatures, fieldCounts } from '../signatures.js';
import { el, plural, orcidLine, showError } from './ui.js';

const form = document.getElementById('filters');
const search = document.getElementById('search');
const fieldSelect = document.getElementById('field');
const status = document.getElementById('status');
const list = document.getElementById('signatory-list');

function item(s) {
  const meta = [s.affiliation, s.field].filter(Boolean).join(' · ');
  return el('li', { class: 'signatory' },
    el('p', { class: 'sig-name' }, s.name),
    meta && el('p', { class: 'sig-meta' }, meta),
    orcidLine(s));
}

function render(all) {
  const shown = filterSignatures(all, { query: search.value, field: fieldSelect.value });
  list.replaceChildren(...shown.map(item));
  status.textContent = shown.length === all.length
    ? `${plural(all.length, 'signatory', 'signatories')}.`
    : `Showing ${shown.length.toLocaleString('en-US')} of ${plural(all.length, 'signatory', 'signatories')}.`;
}

form.addEventListener('submit', (e) => e.preventDefault());

loadSignatures().then(({ status: state, signatures }) => {
  if (state === 'not-configured') { status.textContent = 'Signing opens soon.'; return; }
  if (signatures.length === 0) { status.textContent = 'No signatures yet.'; return; }

  for (const { field, count } of fieldCounts(signatures)) {
    fieldSelect.append(el('option', { value: field }, `${field} (${count})`));
  }
  form.hidden = false;
  render(signatures);
  search.addEventListener('input', () => render(signatures));
  fieldSelect.addEventListener('change', () => render(signatures));
}).catch((err) => showError(status, err, 'signature list'));
