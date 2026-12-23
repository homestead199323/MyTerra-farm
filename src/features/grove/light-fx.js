/* ═══════════════════════════════════════════
   LIGHT FX — shadows that soften with distance, mist, light in the air, and the contact shade under
   walls and posts (docs/MAP_STYLE.md §13). No full-screen pass and no camera-facing quads: every
   effect is worked out inside the normal drawing of the scene, so edges stay sharp.
   ═══════════════════════════════════════════ */
import * as THREE from "three";
import { HPI, NIGHT, DETAIL } from "./toy";

/* MIST — [density at the ground, drift x, drift z, patches 0/1] and its colour. Plain Float32Arrays: three copies
   ordinary uniform values per material but keeps these by reference, so one write reaches the whole scene. */
export const MIST = { value: new Float32Array([0, 0, 0, 1]) }, MIST_COLOR = { value: new Float32Array([1, 1, 1, 0]) };
const MIST_H = .9; // metres: the height over which the mist thins to a third

const swap = (chunk, from, to) => { const s = THREE.ShaderChunk[chunk]; if (!s.includes(from)) throw new Error(`light-fx: three's ${chunk} changed`); THREE.ShaderChunk[chunk] = s.replace(from, to); };
let installed = false;
/** Edits three's shared shader pieces, once, before the first material compiles. */
export function installLightFx() {
  if (installed) return; installed = true;
  /* Soft shadows. A shadow radius under .1 is a message, not a radius: it is "shadow-map depth per metre", and turns on
     the soft path (computers). setupSun keeps the shadow camera exactly three times as deep as it is wide, hence the 3.
     Three heights ask "is something at least this far above me in the way?"; the answers give the width of the edge. */
  swap("shadowmap_pars_fragment", "float getShadow( sampler2DShadow shadowMap,", `#if ( defined( LAMBERT ) || defined( PHONG ) || defined( STANDARD ) ) && NUM_DIR_LIGHTS > 0 // the lit materials; a shadow-only one keeps three's own edge
#define G3SOFT
float g3soft( sampler2DShadow map, vec3 c, float m, float texel ) {
  // how fast this surface falls away from the light, from its real tilt, so a wide edge does not shade the surface itself
  vec3 N = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ), L = directionalLights[ 0 ].direction, X = normalize( cross( ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz, L ) ); N /= max( length( N ), 1e-9 );
  float nl = dot( N, L ); vec2 slope = clamp( vec2( dot( N, X ), dot( N, cross( L, X ) ) ) / ( abs( nl ) < .05 ? .05 : nl ), -4., 4. ) / 3.;
  float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2, wide = m * .2, h = .1;
  for ( int i = 0; i < 3; i ++ ) { float up = i == 0 ? .5 : i == 1 ? 1.5 : 3.5; float hit = 0.;
    for ( int j = 0; j < 2; j ++ ) { vec2 o = vogelDiskSample( j, 2, phi + float( i ) ) * wide * up; hit += 1. - texture( map, vec3( c.xy + o, c.z + dot( slope, o ) - up * m ) ); }
    h = max( h, up * hit * .5 ); }
  float r = max( texel * 1.4, h * wide ), lit = 0.;
  for ( int i = 0; i < 9; i ++ ) { vec2 o = vogelDiskSample( i, 9, phi ) * r; lit += texture( map, vec3( c.xy + o, c.z + dot( slope, o ) - h * m * .02 ) ); }
  return lit / 9.;
}
#endif
float getShadow( sampler2DShadow shadowMap,`);
  swap("shadowmap_pars_fragment", "if ( frustumTest ) {", `
#ifdef G3SOFT
			if ( shadowRadius < .1 ) return frustumTest ? mix( 1.0, g3soft( shadowMap, shadowCoord.xyz, shadowRadius, 1.0 / shadowMapSize.x ), shadowIntensity ) : 1.0;
#endif
			if ( frustumTest ) {`);
  /* Mist: how much of it the view ray crosses before it reaches this point, solved exactly for a layer that thins with
     height. Roofs and treetops stand clear while the ground between them fades. */
  swap("fog_pars_vertex", "varying float vFogDepth;", "varying float vFogDepth; varying vec3 vMistP;");
  swap("fog_vertex", "vFogDepth = - mvPosition.z;", "vFogDepth = - mvPosition.z; vMistP = ( vec4( mvPosition.xyz, 0. ) * viewMatrix ).xyz + cameraPosition;");
  swap("fog_pars_fragment", "varying float vFogDepth;", `varying float vFogDepth; varying vec3 vMistP; uniform vec4 uMist; uniform vec4 uMistColor;
float g3mh( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 45758.5453 ); }
float g3mn( vec2 p ) { vec2 i = floor( p ), f = fract( p ), u = f * f * ( 3. - 2. * f ); return mix( mix( g3mh( i ), g3mh( i + vec2( 1., 0. ) ), u.x ), mix( g3mh( i + vec2( 0., 1. ) ), g3mh( i + vec2( 1., 1. ) ), u.x ), u.y ); }`);
  swap("fog_fragment", "gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );", `if ( uMist.x > .001 ) { vec3 ray = vMistP - cameraPosition; float down = max( - ray.y / max( length( ray ), .001 ), .12 ), d = uMist.x;
    if ( uMist.w > .5 ) d *= .45 + 1.1 * g3mn( vMistP.xz * .11 - uMist.yz * .11 );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, uMistColor.rgb, 1. - exp( - d * ${MIST_H.toFixed(1)} * exp( - max( vMistP.y, 0. ) / ${MIST_H.toFixed(1)} ) / down ) ); }
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );`);
  Object.values(THREE.ShaderLib).forEach((s) => { if (s.uniforms?.fogColor) { s.uniforms.uMist = MIST; s.uniforms.uMistColor = MIST_COLOR; } });
}

/* ---------- light in the air: lamps, bulbs, lit windows, the greenhouse ----------
   Each is a ball of light. Its brightness at a pixel is the length of the view ray inside the ball, so it is
   strongest through the middle and fades to nothing at the rim, from every side. One instanced mesh. */
let haloMat = null, haloGeo = null;
const HALO_R = .93; // the light's radius inside the 80-sided ball that carries it
/** items: { x, y, z, r | s: [sx, sy, sz], k } — k is the strength at full night */
export function buildHalos(items) {
  if (!items.length) return null;
  haloGeo ??= Object.assign(new THREE.IcosahedronGeometry(1, 2), { userData: { shared: true } });
  haloMat ??= new THREE.ShaderMaterial({
    uniforms: { uNight: NIGHT }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `uniform float uNight; varying vec3 vP; varying vec3 vC; varying float vK;
void main() { if (uNight < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  mat4 m = modelMatrix * instanceMatrix; vP = position; vC = (inverse(m) * vec4(cameraPosition, 1.)).xyz; vK = instanceColor.r; gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.); }`,
    fragmentShader: `uniform float uNight; varying vec3 vP; varying vec3 vC; varying float vK;
void main() { vec3 d = normalize(vP - vC); float b = dot(vC, d), q = b * b - dot(vC, vC) + ${(HALO_R * HALO_R).toFixed(4)}; if (q <= 0.) discard;
  float through = sqrt(q) / ${HALO_R.toFixed(2)}; gl_FragColor = vec4(1., .66, .28, pow(through, 3.5) * vK * uNight); }`,
  });
  const im = new THREE.InstancedMesh(haloGeo, haloMat, items.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), c = new THREE.Color();
  items.forEach((it, i) => { P.set(it.x, it.y, it.z); if (it.s) S.set(...it.s); else S.setScalar(it.r); im.setMatrixAt(i, M.compose(P, Q, S)); im.setColorAt(i, c.setRGB(it.k, it.k, it.k)); });
  im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; im.renderOrder = 21; im.name = "g3halos";
  return im;
}

/* ---------- contact shade: a soft dark edge on the ground where something stands on it ---------- */
let contactMat = null;
export function contactMaterial() {
  return (contactMat ??= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8,
    vertexShader: "varying float vD; void main() { vD = uv.x; vec4 p = vec4(position, 1.);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\ngl_Position = projectionMatrix * modelViewMatrix * p; }",
    fragmentShader: "varying float vD; void main() { float k = 1. - clamp(vD, 0., 1.); gl_FragColor = vec4(.13, .16, .05, k * k * .4); }",
  }));
}
/** A flat frame round a w × d footprint (centred, facing up): uv.x runs 0 at the wall to 1 at `spread` metres out. */
export function skirtGeo(w, d, spread = .5, oval = false) {
  const inner = [], outer = [], tuck = .06, steps = DETAIL.value >= 1 ? 5 : 3;
  if (oval) for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); inner.push([c * (w / 2 - tuck), s * (d / 2 - tuck)]); outer.push([c * (w / 2 + spread), s * (d / 2 + spread)]); }
  else [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sz, q]) => { for (let i = 0; i <= steps; i++) { const a = (q + i / steps) * HPI; inner.push([sx * (w / 2 - tuck), sz * (d / 2 - tuck)]); outer.push([sx * w / 2 + Math.cos(a) * spread, sz * d / 2 + Math.sin(a) * spread]); } });
  const n = inner.length, pos = [], uv = [], idx = [];
  for (let i = 0; i < n; i++) { pos.push(inner[i][0], 0, inner[i][1], outer[i][0], 0, outer[i][1]); uv.push(0, 0, 1, 0); const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
/** The same shade for a post: a small disc, uv.x 0 in the middle and 1 at the rim. */
let spot = null;
export function spotGeo(seg = 8) {
  if (spot) return spot;
  const geo = new THREE.CircleGeometry(1, seg); geo.rotateX(-HPI);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, i ? 1 : 0, 0);
  geo.userData.shared = true;
  return (spot = geo);
}
