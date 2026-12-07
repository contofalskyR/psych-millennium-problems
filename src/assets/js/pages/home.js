// Home page: fills in the running signature count.
import { loadSignatures } from '../data/source.js';
import { plural, showError } from './ui.js';

const out = document.querySelector('[data-signature-count]');

if (out) {
  loadSignatures().then(({ status, count }) => {
    if (status === 'not-configured') out.textContent = 'Signatures will be counted here.';
    else if (count === 0) out.textContent = 'No signatures yet. Be the first.';
    else out.textContent = `${plural(count, 'person has', 'people have')} signed.`;
  }).catch((err) => showError(out, err, 'signature count'));
}
