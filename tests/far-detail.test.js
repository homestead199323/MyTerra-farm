import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { pxPerMetre, isFar, farGeometry, showFar, FAR_PX, NEAR_PX } from '../src/features/grove/far-detail.js';
import { buildCrops } from '../src/features/grove/crops3d.js';
import { instances, setDetail, rboxGeo, sphereGeo, capsuleGeo, torusGeo, cylGeo } from '../src/features/grove/toy.js';

const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const size = (g) => { g.computeBoundingBox(); return g.boundingBox.getSize(new THREE.Vector3()); };

test('far view is decided by pixels per metre, with a gap so a small zoom never flickers', () => {
  assert.ok(Math.abs(pxPerMetre(844, 28, 144.7) - 11.7) < .1, 'the whole test farm on a phone');
  assert.ok(FAR_PX < NEAR_PX);
  const mid = (FAR_PX + NEAR_PX) / 2;
  assert.equal(isFar(FAR_PX - 1, false), true); assert.equal(isFar(NEAR_PX + 1, true), false);
  assert.equal(isFar(mid, false), false); assert.equal(isFar(mid, true), true);
});

test('small shapes get a lighter twin of the same size; big or unknown shapes keep their own', () => {
  for (const [name, g] of [['box', rboxGeo(1, .11, .09, .04, 1)], ['post', capsuleGeo(.07, .86, 6, 2)], ['rim', torusGeo(.13, .02, 6, 16)]]) {
    const f = farGeometry(g); assert.ok(f, name); assert.ok(tris(f) * 2 < tris(g), `${name}: ${tris(f)} of ${tris(g)}`);
    const a = size(g), b = size(f); for (const k of ['x', 'y', 'z']) assert.ok(Math.abs(a[k] - b[k]) < .02, `${name} ${k} ${a[k]} ${b[k]}`);
    assert.equal(f.userData.shared, true, 'cached, so a rebuild never frees it'); assert.equal(farGeometry(g), f);
  }
  assert.ok(farGeometry(sphereGeo(8, 6), .05)); assert.equal(farGeometry(sphereGeo(8, 6), .6), null, 'a rock stays round');
  assert.equal(farGeometry(rboxGeo(2, 1, 1, .2, 1)), null, 'visible rounding is kept');
  assert.equal(farGeometry(cylGeo(1, 1, 1)), null); assert.equal(farGeometry(new THREE.BufferGeometry()), null);
});

test('only the light phone tier carries far twins, and they swap in and out', () => {
  const build = () => instances(new THREE.Group(), rboxGeo(1, .11, .09, .04, 1), new THREE.MeshBasicMaterial(), [{ p: [0, 0, 0] }]);
  assert.equal(build().userData.far, undefined);
  setDetail(.45); let im; try { im = build(); } finally { setDetail(1); }
  const near = im.geometry;
  showFar([im], true); assert.equal(im.geometry, im.userData.far); showFar([im], true);
  showFar([im], false); assert.equal(im.geometry, near, 'the original comes back, so a rebuild can free it');
});

test('plants and orchard trees on the light phone tier carry their lightest model for the far view', () => {
  const items = () => [{ name: 'Tomato', stage: 5, x: 0, y: 0, z: 0, s: 1, ry: 0 }, { name: 'olive', tree: true, stage: 5, x: 3, y: 0, z: 0, s: 1, ry: 0 }, { name: 'Carrot', stage: 1, x: 5, y: 0, z: 0, s: 1, ry: 0 }];
  const build = () => { const g = new THREE.Group(); buildCrops(g, items(), { value: 0 }); return g.children; };
  assert.ok(build().every((m) => !m.userData.far), 'desktop, balconies and gardens keep one model');
  setDetail(.45); let meshes; try { meshes = build(); } finally { setDetail(1); }
  const swapped = meshes.filter((m) => m.userData.far); assert.equal(swapped.length >= 2, true);
  for (const m of swapped) { assert.ok(tris(m.userData.far) < tris(m.geometry)); assert.equal(m.userData.far.groups.length, m.geometry.groups.length, 'the same [solid, leaf] materials fit both'); assert.equal(m.userData.far.userData.shared, true); }
});
