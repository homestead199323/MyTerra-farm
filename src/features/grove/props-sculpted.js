/* ═══════════════════════════════════════════
   SCULPTED PROPS — small hard props modelled in Sculta (scripts/props/*.sculta, built by
   scripts/build-props.mjs into props-sculpted.data.js): water tank, trough, potting bench, cold frame,
   picnic table. Dervis's rule (2026-12-10): Sculta is for small hard props only; plants, animals and
   buildings stay hand-built. Each part is drawn in the map material of the same name (sculpt-mats.js), so
   grain, night light and draw-call merging match the hand-built props. Plants on a prop are the map's own
   crop models (addPlant), never sculpted.
   The geometry (~90 kB gzipped) is a separate chunk, fetched the first time a map has one of these props;
   until it arrives the prop is simply not drawn and the map rebuilds once it is (Grove3D `sculptTick`).
   MARKER: GROVE_PROPS_SCULPTED_V1
   ═══════════════════════════════════════════ */
import * as THREE from "three";
import { PAL, flat, texture } from "./toy";
import { SCULPT_MATS } from "./sculpt-mats";

export const SCULPTED_KINDS = ["watertank", "trough", "pottingbench", "coldframe", "picnictable"];
const KIND = new Set(SCULPTED_KINDS);
export const isSculpted = (type) => KIND.has(type);

/* crops the map grows on a prop: [crop, stage, x, y, z, size], prop-local metres, front toward +z */
const PLANTS = {
  pottingbench: [["Basil", 4, -.36, 1.005, .06, .3], ["Lettuce", 3, 0, 1.005, 0, .3]],
  coldframe: [-.35, 0, .35].flatMap((x) => [-.15, .15].map((z) => ["Lettuce", 2, x, .07, z, .24])),
};

let DATA = null, loading = null;
export const sculptedReady = () => DATA !== null;
/* the geometry chunk; resolves once it can be drawn */
export function loadSculpted() {
  if (!loading) loading = import("./props-sculpted.data.js").then((m) => { DATA = m.SCULPTED; }, (e) => { loading = null; throw e; }); // a failed fetch can be retried
  return loading;
}
/* for tests and the icon renderer, which import the data themselves */
export function setSculptedData(data) { DATA = data; }

const bytes = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
const geos = new Map();
function partGeo(kind, i) {
  const key = kind + "|" + i;
  let g = geos.get(key);
  if (!g) {
    const p = DATA[kind].parts[i], q = new Uint16Array(bytes(p.pos)), n = new Int8Array(bytes(p.nor)), pos = new Float32Array(q.length), nor = new Float32Array(n.length);
    for (let j = 0; j < q.length; j++) { const k = j % 3; pos[j] = p.min[k] + q[j] / 65535 * (p.max[k] - p.min[k]); nor[j] = n[j] / 127; }
    g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(p.idx)), 1));
    g.computeBoundingSphere(); g.userData.shared = true; // survives world rebuilds, like toy.js's cached shapes
    geos.set(key, g);
  }
  return g;
}
export function sculptMaterial(name) {
  const s = SCULPT_MATS[name], o = { ...(s.opts || {}) };
  if (o.side === "double") o.side = THREE.DoubleSide;
  const m = flat(PAL[s.pal], o);
  return s.tex ? texture(m, s.tex) : m;
}

/* draws one prop at world (x, z), turned by ry; returns false while the geometry is still loading */
export function sculpted(g, kind, x, z, { ry = 0, addPlant = null } = {}) {
  if (!DATA || !DATA[kind]) return false;
  const h = new THREE.Group(); h.position.set(x, 0, z); h.rotation.y = ry; g.add(h);
  DATA[kind].parts.forEach((p, i) => {
    const m = new THREE.Mesh(partGeo(kind, i), sculptMaterial(p.mat)), clear = p.mat === "glass" || p.mat === "water";
    m.castShadow = !clear; m.receiveShadow = true; h.add(m);
  });
  const c = Math.cos(ry), s = Math.sin(ry);
  if (addPlant) (PLANTS[kind] || []).forEach(([crop, stage, px, py, pz, size]) => addPlant(crop, stage, x + px * c + pz * s, z - px * s + pz * c, py, size));
  return true;
}
