// The bubble board's geometry: circle sizes, where they sit, and what label
// fits inside each. Pure functions, used by the browser and by the tests
// (tests/bubbles.test.mjs). No library: a small, deterministic relaxation.

/** Every circle is at least 44px across, a comfortable tap target. */
export const MIN_RADIUS = 22;
/** Share of the board covered by circles. Leaves room to settle without overlap. */
export const FILL = 0.5;
const GAP = 4;

/**
 * Relative circle areas. Area grows in proportion to the count, on top of a
 * small base so problems at zero stay visible and tappable. The most-backed
 * circle has (1 + spread) times the area of one at zero.
 */
export function bubbleWeights(counts, spread = 8) {
  const max = Math.max(0, ...counts);
  return counts.map((c) => 1 + (max > 0 ? (spread * Math.max(0, c)) / max : 0));
}

/**
 * Board height and circle radii (px) for a board `width` px wide.
 * The height is chosen to fit the screen (`maxHeight`): it grows towards
 * that when circles would be too small to read. If tap-sized circles still
 * would not fit, the size range narrows; only then does the board grow
 * taller than the screen, in which case the page scrolls but the board itself
 * never needs panning or zooming.
 */
export function sizeBoard(counts, width, { minHeight = 320, maxHeight = 640, fill = FILL, minRadius = MIN_RADIUS, comfortRadius = 30 } = {}) {
  const sum = (w) => w.reduce((a, b) => a + b, 0) || 1;
  const areaFor = (r) => Math.PI * r * r;
  // Wide screens get a landscape board; narrow (portrait phone) ones a taller one.
  let height = Math.max(minHeight, Math.min(maxHeight, width * (width < 520 ? 1.35 : 0.8)));
  let weights = bubbleWeights(counts);
  let unit = (fill * width * height) / sum(weights); // px² of circle area per unit of weight
  // 1. Small circles too small to read: use more of the screen's height.
  if (unit < areaFor(comfortRadius)) {
    height = Math.min(maxHeight, Math.max(height, (sum(weights) * areaFor(comfortRadius)) / (fill * width)));
    unit = (fill * width * height) / sum(weights);
  }
  // 2. Still not tap-sized: narrow the size range (largest/smallest area).
  for (const spread of [6, 4, 3, 2]) {
    if (unit >= areaFor(minRadius)) break;
    weights = bubbleWeights(counts, spread);
    unit = (fill * width * height) / sum(weights);
  }
  // 3. Last resort: a board taller than the screen (the page scrolls).
  if (unit < areaFor(minRadius)) {
    unit = areaFor(minRadius);
    height = (sum(weights) * unit) / (fill * width);
  }
  const cap = (Math.min(width, height) / 2) - GAP;
  const radii = weights.map((w) => Math.min(cap, Math.sqrt((w * unit) / Math.PI)));
  return { width, height: Math.ceil(height), radii };
}

/**
 * Where each circle starts (a spiral, largest in the middle) and where it
 * settles. Returns { start: [{x,y}], end: [{x,y}] }, centres in px.
 * Deterministic: the same input always gives the same picture.
 */
export function layoutBubbles(radii, width, height, iterations = 500) {
  const n = radii.length;
  const cx = width / 2;
  const cy = height / 2;
  const order = radii.map((_, i) => i).sort((a, b) => radii[b] - radii[a] || a - b);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const pos = new Array(n);
  order.forEach((idx, k) => {
    const rr = 0.42 * Math.sqrt((k + 0.5) / Math.max(1, n));
    pos[idx] = { x: cx + rr * width * Math.cos(k * golden), y: cy + rr * height * Math.sin(k * golden) };
  });
  const start = pos.map((p) => ({ ...p }));

  const clamp = (p, r) => {
    p.x = Math.min(width - r - GAP / 2, Math.max(r + GAP / 2, p.x));
    p.y = Math.min(height - r - GAP / 2, Math.max(r + GAP / 2, p.y));
  };
  // Gravity pulls towards the centre (weaker along the longer side, so the
  // circles spread to the board's shape) and fades out; collisions push
  // overlapping circles apart, the smaller one moving more.
  const settle = iterations + 200;
  for (let it = 0; it < settle; it++) {
    const g = it < iterations ? 0.03 * (1 - it / iterations) : 0;
    const gx = g * Math.min(1, height / width);
    const gy = g * Math.min(1, width / height);
    for (let i = 0; i < n; i++) {
      pos[i].x += (cx - pos[i].x) * gx;
      pos[i].y += (cy - pos[i].y) * gy;
    }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = pos[j].x - pos[i].x;
        let dy = pos[j].y - pos[i].y;
        let d = Math.hypot(dx, dy);
        const min = radii[i] + radii[j] + GAP;
        if (d >= min) continue;
        if (d < 1e-6) { dx = Math.cos(i + j); dy = Math.sin(i + j); d = 1; }
        const push = (min - d) / d;
        const wi = radii[j] / (radii[i] + radii[j]);
        const wj = 1 - wi;
        pos[i].x -= dx * push * wi; pos[i].y -= dy * push * wi;
        pos[j].x += dx * push * wj; pos[j].y += dy * push * wj;
      }
    }
    for (let i = 0; i < n; i++) clamp(pos[i], radii[i]);
  }
  return { start, end: pos };
}

/** Largest overlap between any two circles, in px (0 = none). For tests. */
export function maxOverlap(radii, pos) {
  let worst = 0;
  for (let i = 0; i < radii.length; i++) {
    for (let j = i + 1; j < radii.length; j++) {
      const d = Math.hypot(pos[j].x - pos[i].x, pos[j].y - pos[i].y);
      worst = Math.max(worst, radii[i] + radii[j] - d);
    }
  }
  return worst;
}

/**
 * What to write inside a circle of `diameter` px. `measure(text, fontPx)`
 * returns the text's width in px. Tries the full name on up to three lines,
 * shrinking the font down to 12px if needed; otherwise as many whole words as
 * fit, ending in "…" (cut inside a word only as a last resort; nothing at all
 * for a circle too small for even a few letters).
 * Returns { lines: [..], font, full }.
 */
export function fitLabel(label, diameter, measure, { minFont = 12, maxFont = 22 } = {}) {
  const R = diameter / 2;
  const words = String(label).trim().split(/\s+/).filter(Boolean);
  const base = Math.max(minFont, Math.min(maxFont, Math.floor(diameter * 0.17)));
  const lineWidth = (lines, font) => {
    const half = (lines * font * 1.15) / 2; // half the text block's height
    return half >= R * 0.85 ? 0 : 2 * Math.sqrt(R * R - half * half) * 0.84;
  };
  for (const hyphenate of [false, true]) {
    for (let font = base; font >= minFont; font--) {
      for (let k = 1; k <= 3; k++) {
        const limit = lineWidth(k, font);
        if (limit <= 0) break;
        const lines = wrap(words, limit, font, measure, hyphenate);
        if (lines && lines.length <= k) return { lines, font, full: true };
      }
    }
  }
  // Shortened: as many whole words as fit (on up to two lines) plus "…";
  // only if even the first word is too long, cut inside it.
  const font = Math.max(minFont, base - 2);
  for (let k = words.length - 1; k >= 1; k--) {
    const head = words.slice(0, k);
    head[k - 1] = `${head[k - 1].replace(/[,;:&.-]+$/, '')}…`;
    for (let n = 1; n <= 2; n++) {
      const limit = lineWidth(n, font);
      if (limit <= 0) break;
      const lines = wrap(head, limit, font, measure);
      if (lines && lines.length <= n) return { lines, font, full: false };
    }
  }
  // Last resort, for the smallest circles: the start of the first word, down to 11px.
  for (let f = font; f >= 11; f--) {
    const limit = lineWidth(1, f);
    let s = words[0] || '';
    while (s.length > 0 && measure(`${s}…`, f) > limit) s = s.slice(0, -1);
    if (s.length >= 3) return { lines: [`${s}…`], font: f, full: false };
  }
  return { lines: [], font, full: false };
}

/**
 * Greedy word wrap. A word too long for a line may be split once with a
 * hyphen ("Conscious-" / "ness") when `hyphenate` is set and both parts have
 * at least four letters; otherwise null.
 */
function wrap(words, limit, font, measure, hyphenate = false) {
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (measure(next, font) <= limit) { line = next; continue; }
    if (line && measure(w, font) <= limit) { lines.push(line); line = w; continue; }
    if (!hyphenate || line || w.length < 8) return null;
    let cut = w.length - 4;
    while (cut >= 4 && measure(`${w.slice(0, cut)}-`, font) > limit) cut--;
    if (cut < 4 || measure(w.slice(cut), font) > limit) return null;
    lines.push(`${w.slice(0, cut)}-`);
    line = w.slice(cut);
  }
  if (line) lines.push(line);
  return lines;
}
