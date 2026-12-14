// Page 2: the response. Reads the two published CSV tabs, then draws the
// count, the bubble board, the ranked list and the signatory list.

import { loadContent, setUpChrome, el, showFatal, fetchCsv } from './common.js';
import {
  isOpen, parseSignatures, parseSuggestions, buildMap, topEntries, toggleVote, hasVoted, BOARD_LIMIT,
  backersOf, fieldBreakdown, formatBreakdown, suggestionsFor,
  sortSignatories, filterSignatories, fieldsOf, activityOf, problemHash, keyFromHash,
} from './tally.js';
import { sizeBoard, layoutBubbles, fitLabel } from './bubbles.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('en');

async function loadData(content) {
  const { settings, problems } = content;
  if (!isOpen(settings)) return { open: false, signatories: [], nonSigners: [], suggestions: [] };
  const [sigRows, sugRows] = await Promise.all([
    fetchCsv(settings.SIGNATURES_CSV_URL), fetchCsv(settings.SUGGESTIONS_CSV_URL),
  ]);
  const { signatories, nonSigners, rejected } = parseSignatures(sigRows, problems);
  if (rejected) console.info(`${rejected} row(s) skipped for a missing or invalid ORCID iD.`);
  return { open: true, signatories, nonSigners, suggestions: parseSuggestions(sugRows) };
}

function countText(n, r) {
  return `${fmt(n)} ${n === 1 ? r.countSingular : r.countPlural}`;
}

/** Circle counts include people who suggested without signing: "3 people". */
function peopleText(n, r) {
  return `${fmt(n)} ${n === 1 ? r.peopleSingular : r.peoplePlural}`;
}

// ----------------------------------------------------------- the board ---

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const fill = (template, values) => String(template).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');

// Text width in px, for deciding what fits inside a circle.
const canvas = document.createElement('canvas').getContext('2d');
let boardFont = 'serif';
const measureText = (text, size) => {
  canvas.font = `600 ${size}px ${boardFont}`;
  return canvas.measureText(text).width;
};

/**
 * Everything the board needs. `session` is the signed-in person
 * ({ orcid }) once ORCID sign-in exists; on the static site it is always
 * null, so "Back this" never appears and sizes come from the form data.
 */
const state = {
  r: null, problems: [], signatories: [], nonSigners: [], suggestions: [],
  votes: [], session: null, showAll: false, selected: null, expanded: null, entries: [],
};

/** Everyone on the public list: signatories and people who only suggested. */
const everyone = () => [...state.signatories, ...state.nonSigners];

const kindText = (e) => (e.kind === 'proposed' ? state.r.legendProposed : state.r.legendSuggested);

function recount() {
  state.entries = buildMap(state.problems, state.signatories, state.suggestions, state.votes, state.nonSigners);
  renderBoard();
  renderRanked();
  const sel = state.entries.find((e) => e.key === state.selected);
  if (sel) showDetail(sel);
}

const NAMES_SHOWN = 10;
const orcidLink = (name, orcid) => el('a', { href: `https://orcid.org/${orcid}`, rel: 'noopener' }, name);

/** "Who backed or suggested it": field breakdown, then names (first ten, then all). */
function backersSection(e) {
  const r = state.r;
  const people = backersOf(e, everyone());
  const section = el('section', { class: 'detail-section', 'aria-label': r.backersHeading });
  section.append(el('h4', { text: r.backersHeading }));
  if (people.length === 0) {
    section.append(el('p', { class: 'muted' }, r.noBackers));
    return section;
  }
  section.append(el('p', { class: 'breakdown' }, formatBreakdown(fieldBreakdown(people))));
  const list = el('ul', { class: 'backers', id: `backers-${e.key.replace(/\W+/g, '-')}` });
  const expanded = state.expanded === e.key;
  const shown = expanded ? people : people.slice(0, NAMES_SHOWN);
  list.append(...shown.map((p) => el('li', {}, orcidLink(p.name, p.orcid))));
  section.append(list);
  if (people.length > NAMES_SHOWN) {
    const more = el('button', { type: 'button', class: 'link-button', 'aria-expanded': String(expanded), 'aria-controls': list.id },
      expanded ? r.showFewerNames : fill(r.showAllNames, { total: fmt(people.length) }));
    more.addEventListener('click', () => {
      state.expanded = expanded ? null : e.key;
      showDetail(e);
      const target = $('map-detail').querySelector(expanded ? '.link-button' : `.backers li:nth-child(${NAMES_SHOWN + 1}) a`);
      target?.focus();
    });
    section.append(el('p', {}, more));
  }
  section.append(el('p', { class: 'source' }, r.backersNote));
  return section;
}

/** Every approved suggestion filed under this label, with its suggester. */
function suggestionsSection(e) {
  const r = state.r;
  const items = suggestionsFor(e.key, state.suggestions, everyone());
  if (items.length === 0) return null;
  const heading = e.kind === 'proposed' ? r.alsoSuggestedHeading : r.suggestionsHeading;
  return el('section', { class: 'detail-section', 'aria-label': heading },
    el('h4', { text: heading }),
    el('ol', { class: 'suggestions' }, items.map((g) => el('li', { class: 'suggestion' },
      el('p', { class: 'suggestion-by' }, orcidLink(g.name, g.orcid)),
      g.description ? el('p', {}, g.description) : null,
      g.finishLine ? el('p', { class: 'finish-line' }, el('span', { class: 'label' }, r.finishLineLabel), ' ', g.finishLine) : null,
    ))));
}

function showDetail(e) {
  const r = state.r;
  const parts = [
    el('h3', { text: e.label }),
    el('p', { class: 'detail-count' }, `Backed or suggested by ${peopleText(e.count, r)}. `,
      el('span', { class: `kind kind-${e.kind}` }, kindText(e))),
    // The article's own description; a suggestion's texts are listed below.
    e.kind === 'proposed' && e.description ? el('p', {}, e.description) : null,
    e.origin ? el('p', { class: 'source' }, e.origin) : null,
  ];
  if (state.session) {
    // ORCID sign-in only (see UPGRADE.md): one vote per iD per problem, undoable.
    const voted = hasVoted(state.votes, state.session.orcid, e.key);
    const btn = el('button', { type: 'button', class: 'button back-this', 'aria-pressed': String(voted) },
      voted ? r.undoBack : r.backThis);
    btn.addEventListener('click', () => {
      state.votes = toggleVote(state.votes, state.session.orcid, e.key);
      recount(); // the circle grows (or shrinks) straight away
      state.onVote?.(e.key, hasVoted(state.votes, state.session.orcid, e.key));
    });
    parts.push(el('p', {}, btn));
  }
  parts.push(suggestionsSection(e), backersSection(e));
  $('map-detail').replaceChildren(...parts.filter(Boolean));
  $('detail-status').textContent = `${e.label}: ${peopleText(e.count, r)}.`;
}

function select(key) {
  state.selected = key;
  $('board').querySelectorAll('.bubble').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === key)));
  const e = state.entries.find((x) => x.key === key);
  if (!e) return;
  showDetail(e);
  const panel = $('map-detail');
  const rect = panel.getBoundingClientRect();
  if (rect.top > window.innerHeight - 80 || rect.bottom < 0) {
    panel.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  }
}

/**
 * Opens a problem's details from anywhere on the page (the list's problem
 * links use "#problem=key" addresses, so Back returns to the list). Shows
 * every circle first if this one is not in the top 20.
 */
function openProblem(key) {
  if (!state.entries.some((e) => e.key === key)) return;
  if (!state.showAll && !topEntries(state.entries).some((e) => e.key === key)) {
    state.showAll = true;
    renderBoard();
  }
  select(key);
  const panel = $('map-detail');
  panel.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  panel.focus({ preventScroll: true });
}

function showTip(b) {
  const tip = $('board-tip');
  if (!b.dataset.full) { tip.hidden = true; return; }
  tip.textContent = b.dataset.full;
  tip.hidden = false;
  const board = $('board');
  const bx = parseFloat(b.dataset.x);
  const by = parseFloat(b.dataset.y);
  const d = b.offsetWidth;
  const w = tip.offsetWidth;
  const left = Math.max(4, Math.min(board.clientWidth - w - 4, bx + d / 2 - w / 2));
  const top = by - tip.offsetHeight - 6 >= 0 ? by - tip.offsetHeight - 6 : by + d + 6;
  tip.style.transform = `translate(${left}px, ${top}px)`;
}
const hideTip = () => { $('board-tip').hidden = true; };

function makeBubble(key) {
  const b = el('button', { type: 'button', 'data-key': key, 'aria-controls': 'map-detail', 'aria-pressed': 'false' });
  b.addEventListener('click', () => select(key));
  b.addEventListener('mouseenter', () => showTip(b));
  b.addEventListener('focus', () => showTip(b));
  b.addEventListener('mouseleave', hideTip);
  b.addEventListener('blur', hideTip);
  b.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') hideTip(); });
  return b;
}

function renderBoard() {
  const r = state.r;
  const board = $('board');
  const total = state.entries.length;
  const visible = state.showAll ? state.entries : topEntries(state.entries);

  const sw = $('show-all');
  sw.hidden = total <= BOARD_LIMIT;
  sw.setAttribute('aria-checked', String(state.showAll));
  $('show-all-label').textContent = fill(r.showAll, { total: fmt(total) });
  $('board-note').textContent = total <= BOARD_LIMIT ? ''
    : fill(state.showAll ? r.boardNoteAll : r.boardNoteTop, { shown: BOARD_LIMIT, total: fmt(total) });

  const width = board.clientWidth;
  if (!width) return;
  const maxHeight = Math.max(300, Math.round(window.innerHeight * 0.72));
  const { height, radii } = sizeBoard(visible.map((e) => e.count), width,
    { maxHeight, minHeight: Math.min(320, maxHeight) });
  const { start, end } = layoutBubbles(radii, width, height);
  board.style.height = `${height}px`;

  const old = new Map([...board.querySelectorAll('.bubble')].map((b) => [b.dataset.key, b]));
  const ordered = [];
  visible.forEach((e, i) => {
    const isNew = !old.has(e.key);
    const b = old.get(e.key) || makeBubble(e.key);
    old.delete(e.key);
    const rad = radii[i];
    const fit = fitLabel(e.label, rad * 2, measureText);
    b.className = `bubble bubble-${e.kind}`;
    b.replaceChildren(...fit.lines.map((line) => el('span', { class: 'bubble-line' }, line)));
    b.setAttribute('aria-label', `${e.label}: ${peopleText(e.count, r)}, ${kindText(e).toLowerCase()}`);
    b.setAttribute('aria-pressed', String(state.selected === e.key));
    b.dataset.full = fit.full ? '' : e.label;
    b.dataset.y = String(end[i].y - rad);
    b.style.width = `${rad * 2}px`;
    b.style.height = `${rad * 2}px`;
    b.style.fontSize = `${fit.font}px`;
    const to = `translate(${end[i].x - rad}px, ${end[i].y - rad}px)`;
    b.dataset.x = String(end[i].x - rad);
    if (isNew && !reducedMotion.matches) {
      // Placed like a note on a whiteboard: from its starting spot, slightly
      // small and tilted, it settles into place.
      b.style.transition = 'none';
      b.style.transform = `translate(${start[i].x - rad}px, ${start[i].y - rad}px) scale(0.55) rotate(${i % 2 ? -5 : 5}deg)`;
      b.style.opacity = '0';
      requestAnimationFrame(() => requestAnimationFrame(() => {
        b.style.transition = '';
        b.style.transitionDelay = `${Math.min(i, 40) * 22}ms`;
        b.style.transform = to;
        b.style.opacity = '1';
      }));
    } else {
      b.style.transitionDelay = '0ms';
      b.style.transform = to;
      b.style.opacity = '1';
    }
    ordered.push(b);
  });
  old.forEach((b) => b.remove());
  // Keyboard order follows the ranking. Only reorder when it changed, so
  // circles that merely move keep their smooth transition.
  const current = [...board.querySelectorAll('.bubble')];
  if (current.length !== ordered.length || current.some((b, i) => b !== ordered[i])) board.append(...ordered);
  hideTip();
}

function renderRanked() {
  const r = state.r;
  $('ranked').replaceChildren(...state.entries.map((e) => el('li', { class: 'ranked-item' },
    el('p', { class: 'ranked-head' },
      el('span', { class: 'ranked-name' }, e.label), ' ',
      el('span', { class: 'ranked-count' }, `— ${peopleText(e.count, r)}`), ' ',
      el('span', { class: `kind kind-${e.kind}` }, kindText(e))),
    e.description ? el('p', {}, e.description) : null,
    e.finishLine ? el('p', { class: 'finish-line' }, el('span', { class: 'label' }, r.finishLineLabel), ' ', e.finishLine) : null,
  )));
}

function setUpBoard(content, data) {
  Object.assign(state, {
    r: content.response, problems: content.problems,
    signatories: data.signatories, nonSigners: data.nonSigners || [], suggestions: data.suggestions,
  });
  boardFont = getComputedStyle($('board')).fontFamily || 'serif';
  state.entries = buildMap(state.problems, state.signatories, state.suggestions, state.votes, state.nonSigners);
  $('map-detail').replaceChildren(el('p', { class: 'muted' }, state.r.detailPrompt));
  $('show-all').addEventListener('click', () => {
    state.showAll = !state.showAll;
    renderBoard();
  });
  let lastWidth = 0;
  new ResizeObserver(() => {
    const w = $('board').clientWidth;
    if (w && w !== lastWidth) { lastWidth = w; requestAnimationFrame(() => renderBoard()); }
  }).observe($('board'));
  lastWidth = $('board').clientWidth;
  renderBoard();
  renderRanked();
}

// ------------------------------------------------------- signatory list ---

/** "Backs: A, B" with each problem linking to its details on the board. */
function problemLinks(label, items) {
  if (!items.length) return null;
  const out = [el('span', { class: 'did-label' }, `${label} `)];
  items.forEach((it, i) => {
    if (i) out.push(', ');
    out.push(el('a', { href: problemHash(it.key), class: 'problem-link' }, it.label));
  });
  return el('li', {}, ...out);
}

function personItem(p, r) {
  const did = activityOf(p, state.suggestions, state.entries);
  return el('li', { class: 'signatory' },
    el('p', { class: 'sig-name' }, p.name),
    (p.affiliation || p.field) ? el('p', { class: 'sig-meta' }, [p.affiliation, p.field].filter(Boolean).join(' · ')) : null,
    did.signed && p.answer ? el('details', { class: 'sig-answer' },
      el('summary', {}, r.answerHeading, el('span', { class: 'visually-hidden' }, ' — ', p.name)),
      el('p', {}, p.answer)) : null,
    el('ul', { class: 'sig-did', role: 'list' },
      did.signed ? el('li', {}, el('span', { class: 'did-label' }, r.didSigned)) : null,
      problemLinks(r.didBacks, did.backs),
      problemLinks(r.didSuggested, did.suggested)),
    el('p', { class: p.verified ? 'sig-orcid sig-verified' : 'sig-orcid' },
      p.verified ? el('span', { class: 'verified-mark', 'aria-hidden': 'true' }, '✓ ') : null,
      `${p.verified ? r.orcidVerifiedLabel : r.orcidLabel}: `,
      el('a', { href: `https://orcid.org/${p.orcid}`, rel: 'noopener' }, p.orcid)),
  );
}

function renderList(data, r) {
  const signers = sortSignatories(data.signatories);
  const others = sortSignatories(data.nonSigners || []);
  const q = $('q');
  const field = $('field');
  const status = $('list-status');

  field.replaceChildren(el('option', { value: '' }, r.allFields),
    ...fieldsOf([...signers, ...others]).map((f) => el('option', { value: f }, f)));

  const update = () => {
    const shown = filterSignatories(signers, q.value, field.value);
    $('signatory-list').replaceChildren(...shown.map((p) => personItem(p, r)));
    status.textContent = signers.length === 0 ? r.noSignatures
      : shown.length === 0 ? r.noMatches
        : shown.length === signers.length ? `Showing all ${countText(signers.length, r)}.` : `Showing ${fmt(shown.length)} of ${countText(signers.length, r)}.`;
    const shownOthers = filterSignatories(others, q.value, field.value);
    $('nonsigner-list').replaceChildren(...shownOthers.map((p) => personItem(p, r)));
    $('nonsigner-status').textContent = shownOthers.length === others.length ? ''
      : shownOthers.length === 0 ? r.noMatchesNonSigners : `Showing ${fmt(shownOthers.length)} of ${fmt(others.length)}.`;
  };
  q.addEventListener('input', update);
  field.addEventListener('change', update);
  $('list-tools').hidden = false;
  $('nonsigners').hidden = others.length === 0;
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
    ['list-h', 'listHeading'], ['list-intro', 'listIntro'], ['q-label', 'searchLabel'], ['field-label', 'fieldLabel'],
    ['nonsigners-h', 'nonSignersHeading'], ['nonsigners-intro', 'nonSignersIntro'], ['jump-label', 'jumpLabel'],
    ['jump-map', 'mapHeading'], ['jump-list', 'listHeading']]) {
    $(id).textContent = r[key];
  }
  const count = $('count');
  count.textContent = r.loading;

  let data;
  try {
    data = await loadData(content);
  } catch (err) {
    console.error(err);
    data = { open: true, failed: true, signatories: [], nonSigners: [], suggestions: [] };
  }

  setUpBoard(content, data);
  $('response-body').setAttribute('aria-busy', 'false');

  if (!data.open) {
    count.textContent = content.site.closedMessage;
    $('signatories').hidden = true;
  } else if (data.failed) {
    count.textContent = r.loadError;
    count.classList.add('error');
    $('signatories').hidden = true;
  } else if (data.signatories.length === 0 && data.nonSigners.length === 0) {
    count.textContent = r.noSignatures;
    $('signatories').hidden = true;
  } else {
    if (data.signatories.length === 0) count.textContent = r.noSignatures;
    else {
      count.replaceChildren(el('strong', { class: 'count-number' }, fmt(data.signatories.length)), ' ',
        data.signatories.length === 1 ? r.countSingular : r.countPlural);
    }
    // Mention sign-in only once someone on the list has actually signed in.
    if ([...data.signatories, ...data.nonSigners].some((p) => p.verified)) $('list-intro').textContent = r.listIntroSignin;
    renderList(data, r);
  }
  $('jump').hidden = !!$('signatories').hidden;

  // Addresses: "#problem=key" opens that circle's details; "#signatories"
  // and the other section links scroll again now that the board above them
  // has its full height.
  const follow = () => {
    const key = keyFromHash(location.hash);
    if (key) { openProblem(key); return; }
    const target = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target && !target.hidden) target.scrollIntoView({ block: 'start' });
  };
  window.addEventListener('hashchange', () => { if (keyFromHash(location.hash)) follow(); });
  // Back from a problem returns to the same place in the list.
  document.addEventListener('click', (ev) => {
    if (ev.target.closest && ev.target.closest('a.problem-link')) history.replaceState({ y: scrollY }, '');
  });
  window.addEventListener('popstate', (ev) => {
    const y = ev.state && ev.state.y;
    if (typeof y === 'number' && !keyFromHash(location.hash)) requestAnimationFrame(() => window.scrollTo(0, y));
  });
  if (location.hash) requestAnimationFrame(follow);
}

main();
