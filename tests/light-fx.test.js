import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installLightFx, buildHalos, skirtGeo, spotGeo, MIST } from '../src/features/grove/light-fx.js';
import { setDetail } from '../src/features/grove/toy.js';

test('light: three still has the shader pieces we edit, and they are edited once', () => {
  installLightFx(); const once = THREE.ShaderChunk.shadowmap_pars_fragment; installLightFx();
  assert.equal(THREE.ShaderChunk.shadowmap_pars_fragment, once);
  assert.equal(once.split('float g3soft(').length, 2); assert.ok(once.includes('if ( shadowRadius < .1 )'));
  assert.ok(THREE.ShaderChunk.fog_fragment.includes('uMist.x'));
});
test('light: one mist value reaches every material', () => {
  installLightFx();
  for (const k of ['lambert', 'phong', 'physical', 'basic']) { const u = THREE.UniformsUtils.clone(THREE.ShaderLib[k].uniforms); assert.equal(u.uMist.value, MIST.value, k); }
});
test('light: halos are one draw call; a farm without lamps has none', () => {
  assert.equal(buildHalos([]), null);
  const h = buildHalos([{ x: 0, y: 1, z: 0, r: 1, k: .5 }, { x: 3, y: 1, z: 0, s: [2, 1, 1], k: .2 }]);
  assert.equal(h.count, 2); assert.ok(h.geometry.userData.shared); assert.equal(h.castShadow, false);
});
test('light: the contact shade faces up and fades outwards', () => {
  for (const detail of [1, .45]) for (const oval of [false, true]) {
    setDetail(detail); const g = skirtGeo(4, 2, .5, oval), p = g.attributes.position, u = g.attributes.uv, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { assert.ok(n.getY(i) > .99, 'faces up'); const x = Math.abs(p.getX(i)), z = Math.abs(p.getZ(i)); if (u.getX(i) === 1) assert.ok(oval ? Math.hypot(x / 2, z) > 1 : x > 1.99 || z > .99, 'the outer edge lies outside the wall'); }
  }
  setDetail(1); assert.equal(spotGeo(), spotGeo());
});
