// Tests for the bubble board's geometry. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bubbleWeights, sizeBoard, layoutBubbles, maxOverlap, fitLabel, MIN_RADIUS } from '../assets/js/bubbles.js';

// A spread of counts like a real response: a few popular problems, a long tail.
const counts = (n) => Array.from({ length: n }, (_, i) => Math.max(0, Math.round(40 / (1 + i * 0.35)) - (i % 3)));

// A stand-in for the browser's text measurement: every character 0.55 em wide.
const measure = (text, font) => text.length * font * 0.55;

test('circle area grows in proportion to the count, above a small base', () => {
  assert.deepEqual(bubbleWeights([0, 5, 10]), [1, 5, 9]);
  assert.deepEqual(bubbleWeights([0, 5, 10], 4), [1, 3, 5]);
  assert.deepEqual(bubbleWeights([0, 0]), [1, 1], 'all zero: equal circles');
  const { radii } = sizeBoard([0, 5, 10], 600);
  const area = radii.map((r) => Math.PI * r * r);
  assert.ok(Math.abs((area[2] - area[0]) / (area[1] - area[0]) - 2) < 1e-9, 'twice the count adds twice the area');
  // Still proportional on a crowded phone board, where the range is narrower.
  const phone = sizeBoard(counts(20), 343, { maxHeight: 600 }).radii.map((r) => Math.PI * r * r);
  const c = counts(20);
  const k = (phone[0] - phone[19]) / (c[0] - c[19]);
  c.forEach((n, i) => assert.ok(Math.abs(phone[i] - phone[19] - k * (n - c[19])) < 1e-6, `circle ${i}`));
});

for (const [label, width, maxHeight] of [['laptop', 672, 640], ['phone', 343, 600]]) {
  for (const n of [11, 20, 60]) {
    test(`${label}, ${n} circles: tap-sized, inside the board, no overlaps`, () => {
      const { radii, height } = sizeBoard(counts(n), width, { maxHeight });
      assert.ok(radii.every((r) => r >= MIN_RADIUS - 1e-9), 'every circle at least 44px across');
      const { end } = layoutBubbles(radii, width, height);
      end.forEach((p, i) => {
        assert.ok(p.x - radii[i] >= 0 && p.x + radii[i] <= width, `circle ${i} inside horizontally`);
        assert.ok(p.y - radii[i] >= 0 && p.y + radii[i] <= height, `circle ${i} inside vertically`);
      });
      assert.ok(maxOverlap(radii, end) <= 0.5, `overlap ${maxOverlap(radii, end).toFixed(2)}px`);
      if (n <= 20) assert.ok(height <= maxHeight, `the default board fits the screen (${height}px)`);
    });
  }
}

test('the layout is deterministic', () => {
  const { radii, height } = sizeBoard(counts(20), 672);
  assert.deepEqual(layoutBubbles(radii, 672, height), layoutBubbles(radii, 672, height));
});

test('labels: the full name when it fits, on up to three lines', () => {
  const r = fitLabel('Consciousness', 160, measure);
  assert.equal(r.full, true);
  assert.deepEqual(r.lines, ['Consciousness']);
  const two = fitLabel('Conceptual Origins & Modification', 150, measure);
  assert.equal(two.full, true);
  assert.ok(two.lines.length >= 2 && two.lines.length <= 3);
  assert.equal(two.lines.join(' '), 'Conceptual Origins & Modification');
});

test('labels: a shortened name when the circle is too small, none when tiny', () => {
  const short = fitLabel('Neuropsychological Disorders', 50, measure);
  assert.equal(short.full, false);
  assert.equal(short.lines.length, 1);
  assert.ok(short.lines[0].endsWith('…'));
  assert.ok('Neuropsychological Disorders'.startsWith(short.lines[0].slice(0, -1)));
  assert.deepEqual(fitLabel('Neuropsychological Disorders', 20, measure).lines, []);
  const tiny = fitLabel('Hemispheric Specialization', 44, measure);
  assert.ok(tiny.lines.length === 1 && tiny.lines[0].length >= 4, 'a 44px circle still shows a few letters');
});

test('labels: a long single word may break once with a hyphen rather than be cut', () => {
  const r = fitLabel('Consciousness', 82, measure);
  assert.equal(r.full, true);
  assert.equal(r.lines.length, 2);
  assert.ok(r.lines[0].endsWith('-'));
  assert.equal(r.lines.join('').replace('-', ''), 'Consciousness');
  assert.ok(r.lines.every((l) => l.replace('-', '').length >= 4), 'at least four letters each side');
});

test('labels: shortened at a word boundary when a whole word fits', () => {
  const r = fitLabel('Theory of Mind Development in Infancy', 90, measure);
  assert.equal(r.full, false);
  const text = r.lines.join(' ');
  assert.ok(text.endsWith('…'));
  const kept = text.slice(0, -1).split(' ');
  assert.deepEqual(kept, 'Theory of Mind Development in Infancy'.split(' ').slice(0, kept.length), `"${text}" keeps whole words`);
});

test('labels never exceed the circle', () => {
  for (const d of [44, 60, 90, 140, 220]) {
    for (const name of ['Morality', 'Person vs. Situation', 'Theory of Mind Development in Infancy']) {
      const { lines, font } = fitLabel(name, d, measure);
      assert.ok(lines.length * font * 1.15 < d, `${name} @ ${d}px: height`);
      lines.forEach((l) => assert.ok(measure(l, font) < d, `${name} @ ${d}px: "${l}" width`));
    }
  }
});
