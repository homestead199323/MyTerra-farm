import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SCULPTED_KINDS, isSculpted, sculpted, sculptedReady, setSculptedData, sculptMaterial } from '../src/features/grove/props-sculpted.js';
import { SCULPTED } from '../src/features/grove/props-sculpted.data.js';
import { SCULPT_MATS } from '../src/features/grove/sculpt-mats.js';
import { ORNAMENT_TYPES, ornamentTypesFor } from '../src/features/quiet/ornaments.js';
import { PAL, flat, texture } from '../src/features/grove/toy.js';

test('a sculpted prop is not drawn until its geometry has loaded', () => {
  assert.equal(sculptedReady(), false);
  const g = new THREE.Group();
  assert.equal(sculpted(g, 'watertank', 0, 0), false);
  assert.equal(g.children.length, 0);
  setSculptedData(SCULPTED);
  assert.equal(sculptedReady(), true);
});

test('every sculpted prop is built, offered in the decor tray and kept off balconies', () => {
  assert.deepEqual(Object.keys(SCULPTED).sort(), [...SCULPTED_KINDS].sort(), 'scripts/props/*.sculta and SCULPTED_KINDS list the same props');
  for (const kind of SCULPTED_KINDS) {
    assert.ok(isSculpted(kind));
    const entry = ORNAMENT_TYPES.find((o) => o.id === kind);
    assert.ok(entry, `${kind} is in ORNAMENT_TYPES`);
    assert.ok(!entry.envs.includes('balcony'), `${kind} is too big for a balcony`);
  }
  assert.ok(!isSculpted('bench') && !isSculpted('tree'));
  assert.ok(ornamentTypesFor('farm').some((o) => o.id === 'trough'));
  assert.ok(!ornamentTypesFor('backyard').some((o) => o.id === 'trough'), 'a stock trough is farm only');
});

test('sculpted props decode into clean geometry that stands on the ground at a sensible size', () => {
  for (const kind of SCULPTED_KINDS) {
    const d = SCULPTED[kind];
    assert.ok(d.tris <= 4000, `${kind}: ${d.tris} triangles, budget 4000`);
    const [w, h, depth] = d.size;
    assert.ok(w <= 2 && depth <= 2 && h <= 1.6 && h >= .3, `${kind}: ${d.size.join(' x ')} m`);
    const g = new THREE.Group(); sculpted(g, kind, 0, 0);
    const box = new THREE.Box3().setFromObject(g);
    assert.ok(Math.abs(box.min.y) < .01, `${kind} stands on the ground (lowest point ${box.min.y.toFixed(3)} m)`);
    let tris = 0;
    g.traverse((m) => {
      if (!m.isMesh) return;
      const geo = m.geometry, n = geo.attributes.position.count, idx = geo.index.array, nor = geo.attributes.normal.array;
      tris += idx.length / 3;
      assert.ok(idx.every((i) => i < n), `${kind}: indices stay inside the vertex buffer`);
      for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]); assert.ok(l > .97 && l < 1.03, `${kind}: unit normals`); }
    });
    assert.equal(tris, d.tris);
  }
});

test('sculpted props use the map materials of the same name, so they share grain and draw calls', () => {
  for (const kind of SCULPTED_KINDS) for (const p of SCULPTED[kind].parts) assert.ok(SCULPT_MATS[p.mat], `${kind}: ${p.mat} is a sculpt material`);
  assert.equal(sculptMaterial('wood'), texture(flat(PAL.wood), 'wood'));
  assert.equal(sculptMaterial('zinc'), texture(flat(PAL.zinc, { rough: .6, metal: .15 }), 'zinc'));
  assert.equal(sculptMaterial('glass').side, THREE.DoubleSide);
  const g = new THREE.Group(); sculpted(g, 'trough', 0, 0);
  g.traverse((m) => { if (m.isMesh && m.material === sculptMaterial('water')) assert.equal(m.castShadow, false, 'water casts no shadow'); });
});

test('plants on a sculpted prop are the map crops, placed with the prop and turned with it', () => {
  const grown = [], add = (crop, stage, x, z, y) => grown.push({ crop, stage, x, z, y });
  sculpted(new THREE.Group(), 'coldframe', 10, 5, { addPlant: add });
  assert.equal(grown.length, 6);
  assert.ok(grown.every((p) => p.crop === 'Lettuce' && p.stage === 2 && Math.abs(p.x - 10) < .6 && Math.abs(p.z - 5) < .4));
  grown.length = 0;
  sculpted(new THREE.Group(), 'pottingbench', 0, 0, { addPlant: add, ry: Math.PI / 2 });
  assert.equal(grown.length, 2);
  const basil = grown.find((p) => p.crop === 'Basil');
  assert.ok(Math.abs(basil.x - .06) < 1e-9 && Math.abs(basil.z - .36) < 1e-9, 'a quarter turn moves the pot with the bench');
  assert.ok(basil.y > .9, 'the pots stand on the worktop');
  grown.length = 0;
  sculpted(new THREE.Group(), 'picnictable', 0, 0, { addPlant: add });
  assert.equal(grown.length, 0);
});
