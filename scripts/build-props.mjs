/* Builds the sculpted map props: every scripts/props/<kind>.sculta becomes geometry in
   src/features/grove/props-sculpted.data.js (drawn by props-sculpted.js).

   Sculta (github.com/wrong-nebula/sculta, GPL-3.0) is a build tool here, like a modelling program: the app ships
   only the shapes it produced, never Sculta itself. Only its sandboxed WebAssembly core runs (it has no imports:
   no files, no network); none of the npm package's JavaScript is executed. The core is downloaded from the npm
   registry once, checked against a pinned SHA-256 and cached in node_modules/.cache/sculta.

   usage: node scripts/build-props.mjs [--png <dir>]      (--png also writes an iso and a front render per prop)
          SCULTA_WASM=/path/to/sculta.wasm node scripts/build-props.mjs                                        */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import * as THREE from "three";
import { SCULPT_MATS } from "../src/features/grove/sculpt-mats.js";

const VERSION = "0.4.6", SHA256 = "ecc2059dc9b40a2a5a0be4de0147a12227dbd45405714ecfccac6bb23f4513d3";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), ".."), SRC = path.join(ROOT, "scripts/props"), OUT = path.join(ROOT, "src/features/grove/props-sculpted.data.js");
const png = process.argv.includes("--png") ? process.argv[process.argv.indexOf("--png") + 1] : null;
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

async function core() {
  const check = (b, from) => { if (sha(b) !== SHA256) throw new Error(`sculta.wasm from ${from} does not match the pinned SHA-256 for ${VERSION}`); return b; };
  if (process.env.SCULTA_WASM) return check(fs.readFileSync(process.env.SCULTA_WASM), process.env.SCULTA_WASM);
  const cache = path.join(ROOT, `node_modules/.cache/sculta/sculta-${VERSION}.wasm`);
  if (fs.existsSync(cache)) return check(fs.readFileSync(cache), cache);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sculta-")), tgz = path.join(tmp, "p.tgz");
  try {
    const res = await fetch(`https://registry.npmjs.org/sculta-3d/-/sculta-3d-${VERSION}.tgz`);
    if (!res.ok) throw new Error(`npm registry: ${res.status}`);
    fs.writeFileSync(tgz, Buffer.from(await res.arrayBuffer()));
    execFileSync("tar", ["-xzf", tgz, "-C", tmp, "package/wasm/sculta.wasm"]);
    const b = check(fs.readFileSync(path.join(tmp, "package/wasm/sculta.wasm")), "the npm registry");
    fs.mkdirSync(path.dirname(cache), { recursive: true }); fs.writeFileSync(cache, b);
    return b;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

const { instance } = await WebAssembly.instantiate(await core(), {});
const X = instance.exports, enc = new TextEncoder(), dec = new TextDecoder();
const result = () => { const b = new Uint8Array(X.memory.buffer, X.sculta_result_ptr(), X.sculta_result_len()).slice(); if (X.sculta_result_is_err()) throw new Error(dec.decode(b)); return b; };
const withStr = (s, fn) => { const b = enc.encode(s); const p = X.sculta_alloc(b.length); new Uint8Array(X.memory.buffer, p, b.length).set(b); try { return fn(p, b.length); } finally { X.sculta_dealloc(p, b.length); } };

/* the GLB Sculta exports (Y-up, front toward +z) -> one merged part per material, transforms applied */
function parts(glb) {
  const dv = new DataView(glb.buffer, glb.byteOffset), jl = dv.getUint32(12, true), J = JSON.parse(dec.decode(glb.subarray(20, 20 + jl))), bin = glb.subarray(28 + jl);
  const acc = (i) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], n = { VEC3: 3, SCALAR: 1 }[a.type], o = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0);
    return a.componentType === 5126 ? new Float32Array(bin.buffer, o, a.count * n) : a.componentType === 5123 ? new Uint16Array(bin.buffer.slice(o, o + a.count * 2)) : new Uint32Array(bin.buffer.slice(o, o + a.count * 4)); };
  const by = new Map(), m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const node of J.nodes) {
    if (node.mesh == null) continue;
    if (node.matrix) m.fromArray(node.matrix); else m.compose(new THREE.Vector3(...(node.translation || [0, 0, 0])), new THREE.Quaternion(...(node.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(node.scale || [1, 1, 1])));
    nm.getNormalMatrix(m);
    for (const pr of J.meshes[node.mesh].primitives) {
      const name = J.materials[pr.material].name;
      if (!SCULPT_MATS[name]) throw new Error(`material "${name}" is not in src/features/grove/sculpt-mats.js`);
      const P = acc(pr.attributes.POSITION), N = acc(pr.attributes.NORMAL), I = acc(pr.indices);
      if (!by.has(name)) by.set(name, { pos: [], nor: [], idx: [] });
      const t = by.get(name), base = t.pos.length / 3;
      for (let i = 0; i < P.length; i += 3) { v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(m); t.pos.push(v.x, v.y, v.z); v.set(N[i], N[i + 1], N[i + 2]).applyMatrix3(nm).normalize(); t.nor.push(v.x, v.y, v.z); }
      for (const i of I) t.idx.push(base + i);
    }
  }
  return [...by].map(([mat, t]) => {
    if (t.pos.length / 3 > 65535) throw new Error(`${mat}: more than 65535 vertices in one part`);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    t.pos.forEach((p, i) => { min[i % 3] = Math.min(min[i % 3], p); max[i % 3] = Math.max(max[i % 3], p); });
    const pos = new Uint16Array(t.pos.length), nor = new Int8Array(t.nor.length);
    t.pos.forEach((p, i) => { const k = i % 3, span = max[k] - min[k] || 1; pos[i] = Math.round((p - min[k]) / span * 65535); });
    t.nor.forEach((n, i) => { nor[i] = Math.round(n * 127); });
    const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64"), r = (a) => a.map((x) => +x.toFixed(4));
    return { mat, min: r(min), max: r(max), tris: t.idx.length / 3, pos: b64(pos), nor: b64(nor), idx: b64(new Uint16Array(t.idx)) };
  });
}

const out = {}, kinds = fs.readdirSync(SRC).filter((f) => f.endsWith(".sculta")).sort();
for (const f of kinds) {
  const kind = f.replace(/\.sculta$/, ""), id = X.sculta_session_new();
  withStr(fs.readFileSync(path.join(SRC, f), "utf8"), (p, l) => X.sculta_session_eval(id, p, l, 0, 1)); result();
  X.sculta_session_export_scene(id); const ps = parts(result());
  const min = [0, 1, 2].map((k) => Math.min(...ps.map((p) => p.min[k]))), max = [0, 1, 2].map((k) => Math.max(...ps.map((p) => p.max[k])));
  out[kind] = { size: max.map((x, k) => +(x - min[k]).toFixed(3)), tris: ps.reduce((s, p) => s + p.tris, 0), parts: ps };
  if (png) { fs.mkdirSync(png, { recursive: true }); for (const view of ["iso", "front"]) { withStr(view, (p, l) => X.sculta_session_export_scene_png_view(id, p, l, 768)); fs.writeFileSync(path.join(png, `${kind}_${view}.png`), result()); } }
  console.log(`${kind}: ${out[kind].tris} triangles, ${out[kind].parts.length} materials, ${out[kind].size.join(" x ")} m`);
}
fs.writeFileSync(OUT, `/* GENERATED by scripts/build-props.mjs from scripts/props/*.sculta with Sculta ${VERSION} — do not edit by hand.
   Per prop: its size in metres (x, y, z) and one part per map material (src/features/grove/sculpt-mats.js):
   positions as uint16 across the part's box, normals as int8, triangle indices as uint16, all base64. */
export const SCULPTED = ${JSON.stringify(out)};
`);
console.log("wrote", path.relative(ROOT, OUT), fs.statSync(OUT).size, "bytes");
