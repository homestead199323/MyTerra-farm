import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { flowAt, pondGeometry, pondWater, MIRROR } from '../src/features/grove/water.js';
import { mirrorGeometry, createMirror } from '../src/features/grove/pond-mirror.js';

const pond = (w, d, oval) => ({ w, d, oval, inlet: [w - .4, d / 2], outlet: [oval ? w * .1 : .1, d * .8] });

test('water: the current runs from the inlet to the overflow and never through a bank', () => {
  for (const oval of [false, true]) {
    const p = pond(8, 6, oval), mid = flowAt(4, 3, p);
    assert.ok(mid[0] < -.05, 'in the middle the water moves from the pipe on the right to the left');
    for (const [x, z, nx, nz] of [[4, .02, 0, 1], [4, 5.98, 0, -1]]) { const [vx, vz] = flowAt(x, z, p); assert.ok(vx * nx + vz * nz >= -.03, `flows into the bank at ${x},${z}`); }
    assert.ok(flowAt(p.inlet[0], p.inlet[1], p)[2] > .9, 'foam where the water falls in');
    assert.ok(mid[2] < .1, 'none in the middle');
  }
});
test('water: tiny, long and large ponds all give finite values', () => {
  for (const [w, d] of [[.5, .5], [.6, 20], [30, 1], [40, 40]]) for (const oval of [false, true]) {
    const g = pondGeometry(pond(w, d, oval)), f = g.attributes.g3flow;
    for (let i = 0; i < f.count; i++) { assert.ok([f.getX(i), f.getY(i), f.getZ(i), f.getW(i)].every(Number.isFinite), `${w}x${d}`); assert.ok(Math.hypot(f.getX(i), f.getY(i)) <= 1.001); }
    assert.ok(g.index.count / 3 <= 4700, 'triangle limit'); assert.ok(g.attributes.normal.getY(0) > .9, 'faces up');
    g.dispose();
  }
});
test('water: patching the same material twice changes nothing', () => {
  const m = new THREE.MeshPhysicalMaterial(), u = { time: { value: 0 }, ripple: { value: 1 } };
  pondWater(m, u); const once = m.onBeforeCompile; pondWater(m, u); assert.equal(m.onBeforeCompile, once);
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  m.onBeforeCompile(sh);
  for (const s of ['pFoam =', 'uWaterSky *', 'radiance = vec3(0.)']) assert.ok(sh.fragmentShader.includes(s), `missing: ${s}`);
  assert.ok(sh.vertexShader.includes('vFlow = g3flow'));
});
test('water: the mirror holds one coloured mesh, stays under its limit, and cleans up', () => {
  const geo = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), item = (x) => ({ geo, matrix: new THREE.Matrix4().makeTranslation(x, 1, 0), color: new THREE.Color(1, 0, 0), glow: x ? 1 : 0 });
  const g = mirrorGeometry([item(0), item(2)]);
  assert.equal(g.attributes.color.count, g.attributes.position.count); assert.equal(g.attributes.color.getX(0), 1); assert.equal(g.attributes.g3glow.getX(g.attributes.g3glow.count - 1), 1);
  const big = new THREE.SphereGeometry(1, 100, 100); assert.ok(mirrorGeometry(Array.from({ length: 9 }, () => ({ ...item(0), geo: big }))).index.count / 3 <= 60000);
  assert.equal(mirrorGeometry([]), null);
  const m = createMirror({}); m.build({ things: [], trees: [], ponds: [] });
  assert.equal(m.render(new THREE.PerspectiveCamera(), 50), false, 'a farm without a pond draws no mirror'); assert.equal(MIRROR.on.value, 0);
  m.dispose(); assert.equal(MIRROR.map.value, null);
});
