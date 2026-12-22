/* ═══════════════════════════════════════════
   FAR DETAIL — with a whole farm on a phone screen a fence post is two pixels wide, yet its rounded corners,
   the pot rims, grass tufts and flower heads were a quarter of every frame's triangles. On the light phone
   tier (toy.js DETAIL < 1) each small repeated shape carries a plain twin of the same size in
   `userData.far`; Grove3D swaps the twins in while the camera is far out and back out when it comes closer.
   The swap changes one pointer per instanced mesh: no rebuild, no new shader, same draw calls.
   MARKER: GROVE_FAR_DETAIL_V1
   ═══════════════════════════════════════════ */
import * as THREE from "three";

/** CSS pixels one metre covers at the camera's target. Far below FAR_PX, close again above NEAR_PX (the gap stops flicker). */
export const FAR_PX = 18, NEAR_PX = 21;
export const pxPerMetre = (viewHeight, fovDeg, dist) => viewHeight / (2 * Math.tan((fovDeg * Math.PI) / 360) * dist);
export const isFar = (px, wasFar) => px < (wasFar ? NEAR_PX : FAR_PX);

const cache = new Map();
function cached(key, make) { let g = cache.get(key); if (!g) { g = make(); g.userData.shared = true; cache.set(key, g); } return g; } // shared: a world rebuild keeps it
/** The plain twin of a small toy-kit shape, or null when the shape is big enough for its roundness to show. `scale`: the largest instance. */
export function farGeometry(geo, scale = 1) {
  const p = geo.parameters, key = p && `${geo.type}|${Object.values(p).join("|")}`;
  if (geo.type === "RoundedBoxGeometry" && p.radius <= .04) return cached(key, () => new THREE.BoxGeometry(p.width, p.height, p.depth));
  if (geo.type === "CapsuleGeometry" && p.radius * scale <= .08) return cached(key, () => new THREE.CylinderGeometry(p.radius, p.radius, p.height + 2 * p.radius, 5));
  if (geo.type === "TorusGeometry" && p.tube * scale <= .03) return cached(key, () => new THREE.TorusGeometry(p.radius, p.tube, 3, 8, p.arc));
  if (geo.type === "SphereGeometry" && p.radius * scale <= .12) return cached(`ball|${p.radius}`, () => new THREE.IcosahedronGeometry(p.radius, 0));
  return null;
}
/** Swap the twins in (far) or the originals back (near). */
export function showFar(meshes, far) {
  meshes.forEach((m) => {
    if (far && !m.userData.near) { m.userData.near = m.geometry; m.geometry = m.userData.far; }
    else if (!far && m.userData.near) { m.geometry = m.userData.near; m.userData.near = null; }
  });
}
