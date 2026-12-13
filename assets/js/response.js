// Page 2: the response. Reads the two published CSV tabs, then draws the
// count, the word map, the ranked list and the signatory list.

import { loadContent, setUpChrome, el, showFatal } from './common.js';
import { parseCsv } from './csv.js';
import {
  isOpen, parseSignatures, parseSuggestions, buildMap, entrySize, centreOut,
  sortSignatories, filterSignatories, fieldsOf,
} from './tally.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('en');

async function fetchCsv(url) {
  const res = await fetch(url.trim(), { credentials: 'omit', cache: 'no-cache', referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return parseCsv(await res.text());
}

async function loadData(content) {
  const { settings, problems } = content;
  if (!isOpen(settings)) return { open: false, signatories: [], suggestions: [] };
  const [sigRows, sugRows] = await Promise.all([
    fetchCsv(settings.SIGNATURES_CSV_URL), fetchCsv(settings.SUGGESTIONS_CSV_URL),
  ]);
  const { signatories, rejected } = parseSignatures(sigRows, problems);
  if (rejected) console.info(`${rejected} row(s) skipped for a missing or invalid ORCID iD.`);
  return { open: true, signatories, suggestions: parseSuggestions(sugRows) };
}

function countText(n, r) {
  return `${fmt(n)} ${n === 1 ? r.countSingular : r.countPlural}`;
}

// ------------------------------------------------------------------- map ---

function renderMap(entries, r) {
  const max = Math.max(0, ...entries.map((e) => e.count));
  const map = $('map');
  const detail = $('map-detail');
  const kindText = (e) => (e.kind === 'proposed' ? r.legendProposed : r.legendSuggested);

  const showDetail = (e) => {
    detail.replaceChildren(...[
      el('h3', { text: e.label }),
      el('p', { class: 'detail-count' }, `Backed or suggested by ${countText(e.count, r)}. `,
        el('span', { class: `kind kind-${e.kind}` }, kindText(e))),
      e.description ? el('p', {}, e.description) : null,
      e.origin ? el('p', { class: 'source' }, e.origin) : null,
      e.finishLine ? el('p', { class: 'finish-line' }, el('span', { class: 'label' }, r.finishLineLabel), ' ', e.finishLine) : null,
    ].filter(Boolean));
  };

  const buttons = centreOut(entries).map((e) => {
    const b = el('button', {
      type: 'button',
      class: `map-entry map-${e.kind}`,
      'aria-pressed': 'false',
      'aria-controls': 'map-detail',
      'aria-label': `${e.label}: ${countText(e.count, r)}, ${kindText(e).toLowerCase()}`,
    }, e.label);
    b.style.setProperty('--size', `${entrySize(e.count, max)}rem`);
    b.addEventListener('click', () => {
      map.querySelectorAll('.map-entry').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      showDetail(e);
    });
    return b;
  });
  map.replaceChildren(...buttons);
  detail.replaceChildren(el('p', { class: 'muted' }, r.detailPrompt));

  $('ranked').replaceChildren(...entries.map((e) => el('li', { class: 'ranked-item' },
    el('p', { class: 'ranked-head' },
      el('span', { class: 'ranked-name' }, e.label), ' ',
      el('span', { class: 'ranked-count' }, `— ${countText(e.count, r)}`), ' ',
      el('span', { class: `kind kind-${e.kind}` }, kindText(e))),
    e.description ? el('p', {}, e.description) : null,
    e.finishLine ? el('p', { class: 'finish-line' }, el('span', { class: 'label' }, r.finishLineLabel), ' ', e.finishLine) : null,
  )));
}

// ------------------------------------------------------- signatory list ---

function renderList(signatories, r) {
  const all = sortSignatories(signatories);
  const q = $('q');
  const field = $('field');
  const list = $('signatory-list');
  const status = $('list-status');

  field.replaceChildren(el('option', { value: '' }, r.allFields),
    ...fieldsOf(all).map((f) => el('option', { value: f }, f)));

  const item = (s) => el('li', { class: 'signatory' },
    el('p', { class: 'sig-name' }, s.name),
    (s.affiliation || s.field) ? el('p', { class: 'sig-meta' }, [s.affiliation, s.field].filter(Boolean).join(' · ')) : null,
    el('p', { class: 'sig-orcid' }, `${r.orcidLabel}: `,
      el('a', { href: `https://orcid.org/${s.orcid}`, rel: 'noopener' }, s.orcid)),
  );

  const update = () => {
    const shown = filterSignatories(all, q.value, field.value);
    list.replaceChildren(...shown.map(item));
    status.textContent = shown.length === 0
      ? r.noMatches
      : shown.length === all.length ? `Showing all ${countText(all.length, r)}.` : `Showing ${fmt(shown.length)} of ${countText(all.length, r)}.`;
  };
  q.addEventListener('input', update);
  field.addEventListener('change', update);
  $('list-tools').hidden = false;
  update();
}

// ---------------------------------------------------------------- page ---

async function main() {
  let content;
  try {
    content = await loadContent();
  } catch (err) {
    console.error(err);
    showFatal('The page content could not be loaded. Please refresh the page.');
    return;
  }
  const r = content.response;
  setUpChrome(content);
  for (const [id, key] of [['lede', 'intro'], ['map-h', 'mapHeading'], ['map-intro', 'mapIntro'], ['legend-proposed', 'legendProposed'],
    ['legend-suggested', 'legendSuggested'], ['ranked-h', 'rankedHeading'], ['ranked-intro', 'rankedIntro'],
    ['list-h', 'listHeading'], ['list-intro', 'listIntro'], ['q-label', 'searchLabel'], ['field-label', 'fieldLabel']]) {
    $(id).textContent = r[key];
  }
  const count = $('count');
  count.textContent = r.loading;

  let data;
  try {
    data = await loadData(content);
  } catch (err) {
    console.error(err);
    data = { open: true, failed: true, signatories: [], suggestions: [] };
  }

  renderMap(buildMap(content.problems, data.signatories, data.suggestions), r);
  $('response-body').setAttribute('aria-busy', 'false');

  if (!data.open) {
    count.textContent = content.site.closedMessage;
    $('signatories').hidden = true;
  } else if (data.failed) {
    count.textContent = r.loadError;
    count.classList.add('error');
    $('signatories').hidden = true;
  } else if (data.signatories.length === 0) {
    count.textContent = r.noSignatures;
    $('signatories').hidden = true;
  } else {
    count.replaceChildren(el('strong', { class: 'count-number' }, fmt(data.signatories.length)), ' ',
      data.signatories.length === 1 ? r.countSingular : r.countPlural);
    renderList(data.signatories, r);
  }
}

main();
