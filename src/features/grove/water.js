/* ═══════════════════════════════════════════
   WATER — the ponds of the 3D map (docs/MAP_STYLE.md §13).
   Water enters at the inlet pipe and leaves at the overflow. That current is worked out once per
   vertex (`flowAt`) and carried in the `g3flow` attribute: xy the current, z foam, w metres from the
   shore. The shader slides two copies of one ripple pattern along it, half a cycle apart, so the
   pattern never stretches; foam rides on the same pattern. The surface mirrors the sky, and on
   computers also what stands round the pond (pond-mirror.js fills MIRROR). No image textures.
   ═══════════════════════════════════════════ */
import * as THREE from "three";
import { HPI, clamp01, smoothstep, ripple } from "./toy";

/** every pond's surface lies at this height, so one mirror picture serves them all */
export const POND_Y = .36;
export const MIRROR = { map: { value: null }, matrix: { value: new THREE.Matrix4() }, on: { value: 0 }, sky: { value: new THREE.Color(0xa9d3ea) } };

/** The current at (x, z) in pond coordinates (0..w, 0..d): [vx, vz, foam 0..1, metres from the shore]. */
export function flowAt(x, z, { w, d, oval, inlet, outlet }) {
  const a = w / 2, b = d / 2, ux = (x - a) / a, uz = (z - b) / b, e = Math.hypot(ux, uz);
  let shore, nx, nz; // the nearest bank and the direction away from it
  if (oval) { shore = (1 - e) * Math.min(a, b); nx = -ux / a; nz = -uz / b; }
  else { const sx = a - Math.abs(x - a), sz = b - Math.abs(z - b); shore = Math.min(sx, sz); nx = sx <= sz ? -Math.sign(ux) : 0; nz = sx <= sz ? 0 : -Math.sign(uz); }
  shore = Math.max(0, shore); { const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; }
  const from = [x - inlet[0], z - inlet[1]], to = [outlet[0] - x, outlet[1] - z], fi = Math.hypot(...from), fo = Math.hypot(...to), size = Math.min(w, d) * .5;
  let vx = (from[0] / (fi * fi + .1) + to[0] / (fo * fo + .1)) * size, vz = (from[1] / (fi * fi + .1) + to[1] / (fo * fo + .1)) * size;
  const into = vx * nx + vz * nz, bank = 1 - smoothstep(0, .6, shore);
  if (into < 0) { vx -= nx * into * bank; vz -= nz * into * bank; } // along the bank, never into it
  const v = Math.hypot(vx, vz), k = v > 1 ? 1 / v : 1;
  return [vx * k, vz * k, clamp01(Math.exp(-((fi / .6) ** 2)) + .45 * Math.exp(-((fo / .4) ** 2)) + .22 * (1 - smoothstep(0, .22, shore))), shore];
}
/** The water surface, lying flat at y = 0, with the current baked in. */
export function pondGeometry(p) {
  const { w, d, oval } = p, n = (v) => Math.min(48, Math.max(6, Math.round(v * 4)));
  const geo = oval ? new THREE.RingGeometry(.001, 1, 44, 12) : new THREE.PlaneGeometry(w, d, n(w), n(d));
  if (oval) geo.scale(w / 2, d / 2, 1);
  geo.rotateX(-HPI); geo.translate(w / 2, 0, d / 2);
  const P = geo.attributes.position, f = new Float32Array(P.count * 4);
  for (let i = 0; i < P.count; i++) f.set(flowAt(P.getX(i), P.getZ(i), p), i * 4);
  geo.setAttribute("g3flow", new THREE.BufferAttribute(f, 4));
  return geo;
}
/** The pond surface as a patch on a flat() water material; chains the wind ripple of toy.js. Idempotent. */
export function pondWater(mat, { time, ripple: amount }) {
  if (mat.userData.pondWater) return mat; mat.userData.pondWater = true;
  ripple(mat, { time, ripple: amount });
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    Object.assign(sh.uniforms, { uFlowT: time, uMirror: MIRROR.map, uMirrorM: MIRROR.matrix, uMirrorOn: MIRROR.on, uWaterSky: MIRROR.sky, uRain: amount });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 g3flow; varying vec4 vFlow; varying vec3 vPond;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvFlow = g3flow; vPond = (modelMatrix * vec4(transformed, 1.)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec4 vFlow; varying vec3 vPond; uniform float uFlowT; uniform float uRain; uniform sampler2D uMirror; uniform mat4 uMirrorM; uniform float uMirrorOn; uniform vec3 uWaterSky;
float pH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 pN(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f), du = 6. * f * (1. - f); // noise and its slope
  float a = pH(i), b = pH(i + vec2(1., 0.)), c = pH(i + vec2(0., 1.)), d = pH(i + vec2(1., 1.));
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx)); }
vec3 pW = vec3(0.); float pFoam = 0., pFine = 0.;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{ for (int i = 0; i < 2; i++) { float ph = fract(uFlowT * .3 + float(i) * .5); vec2 q = vPond.xz - vFlow.xy * (ph - .5) * 1.7 + float(i) * 5.3;
    vec3 n1 = pN(q * 2.6), n2 = pN(q * 6.5 + 2.); pW += vec3(n1.x * .6 + n2.x * .4, n1.yz * .55 + n2.yz * .6) * (1. - abs(2. * ph - 1.)); pFine += pN(q * vec2(15.) + 4.).x * (1. - abs(2. * ph - 1.)); }
  float deep = smoothstep(.0, 1.3, vFlow.w); diffuseColor.rgb *= mix(vec3(1.02, 1.1, .92), vec3(.44, .56, .56), deep);
  float web = pow(1. - abs(clamp((pW.x - .5) * 2.4, -1., 1.)), 7.); diffuseColor.rgb *= 1. + web * mix(.5, .3, deep); // light gathered by the ripples
  pFoam = smoothstep(.56, .8, pFine * .5 + pW.x * .22 + vFlow.z * .4) * smoothstep(.02, .3, vFlow.z); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .87, .88), pFoam * .75); }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
normal = normalize(normal - (viewMatrix * vec4(pW.y, 0., pW.z, 0.)).xyz * .05 * (.6 + .4 * uRain));`)
      // the room map (a lit studio) is swapped for the real sky and surroundings
      .replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\n#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )\nradiance = vec3(0.);\n#endif")
      .replace("#include <opaque_fragment>", `{ float g = 1. - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.); vec3 seen = uWaterSky * (.55 + pW.x * .9);
  if (uMirrorOn > 0.) { vec4 m = uMirrorM * vec4(vPond, 1.); vec4 t = texture2D(uMirror, m.xy / m.w + pW.yz * .006); seen = mix(seen, t.rgb / max(t.a, .001), t.a * uMirrorOn); }
  outgoingLight = mix(outgoingLight, seen, mix(.34, .92, g * g) * (1. - pFoam * .8)); }
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "g3pond-v1";
  return mat;
}
