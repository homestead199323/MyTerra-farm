/* ═══════════════════════════════════════════
   ROCKS AND WILD GROWTH — boulders, laid stones, branches, ferns and reeds, all cut as geometry
   (docs/MAP_STYLE.md §13). Shapes are built once, cached and shared between worlds.
   ═══════════════════════════════════════════ */
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { DETAIL } from "./toy";
import { srand } from "./sceneMath";

const cache = new Map();
const cached = (key, make) => { let g = cache.get(key); if (!g) { g = make(); g.userData.shared = true; cache.set(key, g); } return g; };
/* a ball of `detail` whose every point is moved to the distance `reach(direction)` gives */
function moulded(detail, reach) {
  const ico = new THREE.IcosahedronGeometry(1, detail), bare = new THREE.BufferGeometry(); bare.setAttribute("position", ico.attributes.position.clone()); ico.dispose();
  const geo = mergeVertices(bare, 1e-4), P = geo.attributes.position; bare.dispose();
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), r = reach(x, y, z); P.setXYZ(i, x * r, y * r, z * r); }
  const uv = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i) * .5 + .5; uv[i * 2 + 1] = P.getY(i) * .5 + .5; }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.computeVertexNormals(); return geo;
}
const lump = (x, y, z, s) => Math.sin(x * 3.1 + s) * Math.cos(y * 2.7 + s * 1.7) + .5 * Math.sin(z * 5.3 + s * 2.3 + x * 2.);
export const ROCKS = 3;
/** A boulder about 1 m in radius: a ball with flat faces struck off it, then dented. */
export function rockGeo(variant = 0, small = false) {
  const detail = small ? 1 : DETAIL.value >= 1 ? 3 : 2, seed = variant * 17 + 3;
  return cached(`rock|${variant}|${detail}`, () => {
    const cuts = Array.from({ length: 9 }, (_, k) => { const y = 1 - 1.7 * ((k + .5) / 9), a = k * 2.39996 + srand(seed + k) * 1.4, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r, .66 + srand(seed + k * 3 + 1) * .26]; });
    return moulded(detail, (x, y, z) => { let r = 1.06; for (const [cx, cy, cz, h] of cuts) { const f = x * cx + y * cy + z * cz; if (f > .05) r = Math.min(r, h / f); } return r * (1 + .035 * lump(x, y, z, seed)); });
  });
}
/** A laid stone filling a 1 × 1 × 1 box: rounded corners, uneven faces. Scale it to size. */
export function slabGeo(variant = 0) {
  const detail = DETAIL.value >= 1 ? 3 : 2, seed = variant * 23 + 9;
  return cached(`slab|${variant}|${detail}`, () => moulded(detail, (x, y, z) => .5 / Math.pow(Math.abs(x) ** 6 + Math.abs(y) ** 6 + Math.abs(z) ** 6, 1 / 6) * (1 + .05 * lump(x, y, z, seed))));
}

/* ---------- branches: one rule applied to itself ---------- */
/** Trunk and limbs of a backdrop tree, 1 unit = the crown radius, trunk foot at 0. Each limb splits into thinner ones. */
export function limbsGeo(variant = 0) {
  const full = DETAIL.value >= 1;
  return cached(`limbs|${variant}|${full ? 1 : 0}`, () => {
    const pos = [], uv = [], nor = [], idx = [], up = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), v = new THREE.Vector3(), n = new THREE.Vector3(); let k = variant * 101 + 1; const rnd = () => srand(k++);
    const limb = (from, dir, len, r0, r1, seg) => { const base = pos.length / 3; Q.setFromUnitVectors(up, dir);
      for (let e = 0; e < 2; e++) for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; n.set(Math.cos(a), 0, Math.sin(a)); v.copy(n).multiplyScalar(e ? r1 : r0).setY(e * len).applyQuaternion(Q).add(from); n.applyQuaternion(Q); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push(i / seg, e); }
      for (let i = 0; i < seg; i++) { const a = base + i, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } };
    const grow = (from, dir, len, r, level) => {
      const end = from.clone().addScaledVector(dir, len); limb(from, dir, len, r, r * .68, level === 0 ? 9 : level === 1 ? 6 : 4);
      if (level >= (full ? 2 : 1)) return;
      const kids = level === 0 ? 4 : 3, spin = rnd() * 6.28;
      for (let i = 0; i < kids; i++) { const a = spin + (i / kids) * Math.PI * 2 + (rnd() - .5) * .7, open = (level ? .45 : .5) + rnd() * .2, side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); side.addScaledVector(dir, -side.dot(dir)).normalize();
        grow(end.clone().addScaledVector(dir, -r * .4), dir.clone().multiplyScalar(Math.cos(open)).addScaledVector(side, Math.sin(open)).normalize(), len * (level ? .55 : .62) * (.85 + rnd() * .3), r * .56, level + 1); }
    };
    // a flared foot, then the trunk
    limb(new THREE.Vector3(0, -.05, 0), up, .16, .21, .135, 9);
    grow(new THREE.Vector3(0, .08, 0), new THREE.Vector3((rnd() - .5) * .12, 1, (rnd() - .5) * .12).normalize(), .72, .135, 0);
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); return geo;
  });
}

/* ---------- leaves cut as shapes (drawn from both sides) ---------- */
class Leaves {
  constructor() { this.pos = []; this.idx = []; }
  /* a tapering strip through `pts` ([x, y, z, half width]), widened along `side` */
  strip(pts, side) { const b = this.pos.length / 3; pts.forEach(([x, y, z, w]) => this.pos.push(x - side[0] * w, y - side[1] * w, z - side[2] * w, x + side[0] * w, y + side[1] * w, z + side[2] * w)); for (let i = 0; i < pts.length - 1; i++) { const a = b + i * 2; this.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  tri(a, b, c) { const n = this.pos.length / 3; this.pos.push(...a, ...b, ...c); this.idx.push(n, n + 1, n + 2); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setIndex(this.idx); g.computeVertexNormals(); const u = new Float32Array(this.pos.length / 3 * 2).fill(.5); g.setAttribute("uv", new THREE.BufferAttribute(u, 2)); return g; }
}
/** A fern about 1 m across: arching fronds with a row of leaflets down each side, shorter towards the tip. */
export function fernGeo() {
  const full = DETAIL.value >= 1, fronds = full ? 9 : 6, pairs = full ? 9 : 5;
  return cached(`fern|${fronds}`, () => {
    const L = new Leaves();
    for (let f = 0; f < fronds; f++) {
      const a = (f / fronds) * 6.283 + srand(f + 3) * .4, c = Math.cos(a), s = Math.sin(a), len = .42 + srand(f + 7) * .16, rise = .42 + srand(f + 11) * .16;
      const at = (t) => [c * len * t, .02 + rise * (1.9 * t - 1.55 * t * t), s * len * t];
      L.strip([0, .35, .7, 1].map((t) => [...at(t), .008 * (1.1 - t)]), [-s, 0, c]);
      for (let i = 1; i <= pairs; i++) { const t = .1 + .88 * (i / (pairs + 1)), p = at(t), q = at(Math.min(1, t + .9 / (pairs + 1))), l = .17 * Math.sin(Math.PI * Math.min(1, t * .85 + .16)) ** .8;
        [-1, 1].forEach((k) => L.tri(p, q, [p[0] - s * l * k + c * l * .45, p[1] - l * .3, p[2] + c * l * k + s * l * .45])); }
    }
    return L.build();
  });
}
/** The leaves of a reed clump `h` metres high: long blades that lean out and bend over at the tip. */
export function reedGeo(seed = 1, n = 12, h = .9) {
  const L = new Leaves(), r = (k) => srand(seed * 13 + k);
  for (let i = 0; i < n; i++) {
    const a = r(i) * 6.283, d = Math.sqrt(r(i + 40)) * .17, hh = h * (.6 + r(i + 80) * .55), out = hh * (.12 + r(i + 120) * .28), b = a + (r(i + 160) - .5) * 1.4, c = Math.cos(b), s = Math.sin(b), x = Math.cos(a) * d, z = Math.sin(a) * d, w = .017 + r(i + 200) * .01;
    L.strip([[0, 0, .8], [.45, .16, 1], [.8, .55, .7], [1, 1, .06]].map(([t, o, k]) => [x + c * out * o, hh * (t - .1 * o * o), z + s * out * o, w * k]), [-s, 0, c]);
  }
  return L.build();
}
