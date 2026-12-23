import test from 'node:test';
import assert from 'node:assert/strict';
import { rockGeo, slabGeo, limbsGeo, fernGeo, reedGeo, ROCKS } from '../src/features/grove/rocks.js';
import { setDetail } from '../src/features/grove/toy.js';

const tris = (g) => g.index.count / 3, finite = (g) => g.attributes.position.array.every(Number.isFinite) && g.attributes.normal.array.every(Number.isFinite);
const box = (g) => { g.computeBoundingBox(); return g.boundingBox; };

test('rocks: boulders are uneven, differ from each other and are cached', () => {
  setDetail(1); const seen = new Set();
  for (let v = 0; v < ROCKS; v++) { const g = rockGeo(v), p = g.attributes.position; assert.ok(finite(g)); assert.ok(tris(g) <= 320); assert.equal(rockGeo(v), g); assert.ok(g.userData.shared);
    const r = Array.from({ length: p.count }, (_, i) => Math.hypot(p.getX(i), p.getY(i), p.getZ(i))); assert.ok(Math.max(...r) / Math.min(...r) > 1.2, 'not a ball'); seen.add(r.map((x) => x.toFixed(2)).join()); }
  assert.equal(seen.size, ROCKS);
});
test('rocks: a laid stone fills its box; small and phone versions are lighter', () => {
  setDetail(1); const b = box(slabGeo(0)); for (const k of ['x', 'y', 'z']) { assert.ok(b.max[k] > .42 && b.max[k] < .56, k); }
  const full = tris(rockGeo(0)); assert.ok(tris(rockGeo(0, true)) < full); setDetail(.45); assert.ok(tris(rockGeo(0)) < full); setDetail(1);
});
test('rocks: limbs start at the ground, fork below the crown and stay inside it', () => {
  setDetail(1); for (let v = 0; v < 3; v++) { const g = limbsGeo(v), b = box(g); assert.ok(finite(g)); assert.ok(b.min.y <= 0 && b.min.y > -.1); assert.ok(b.max.y > 1 && b.max.y < 1.7, `height ${b.max.y}`); assert.ok(Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) < .8, 'reach'); assert.ok(tris(g) <= 220, `${tris(g)}`); }
});
test('rocks: ferns and reeds stay within their size and triangle limits', () => {
  setDetail(1); const f = fernGeo(); assert.ok(finite(f)); assert.ok(tris(f) <= 240, `${tris(f)}`); assert.ok(box(f).max.y < .8);
  const r = reedGeo(3, 14, .85); assert.ok(finite(r)); assert.ok(tris(r) <= 14 * 6); assert.ok(box(r).max.y < 1.1);
  setDetail(.45); assert.ok(tris(fernGeo()) < tris(f)); setDetail(1);
});
