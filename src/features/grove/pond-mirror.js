/* ═══════════════════════════════════════════
   POND MIRROR — what a pond reflects on a computer. Phones never build it: their ponds show the sky.
   Everything within reach of a pond is merged into ONE mesh of plain colours (no surface detail: it is
   seen through ripples) and drawn from below the water into a small picture that water.js samples.
   It is redrawn only when the camera, the light or the world changes; idle frames cost nothing.
   ═══════════════════════════════════════════ */
import * as THREE from "three";
import { bakeSource, mergeBaked, NIGHT } from "./toy";
import { crownGeo } from "./crowns";
import { MIRROR, POND_Y } from "./water";

const BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
const MAX_TRIS = 60000;
/** One coloured mesh from { geo, matrix, color, glow } entries. */
export function mirrorGeometry(items) {
  const src = []; let tris = 0;
  for (const it of items) { const geo = bakeSource(it.geo), n = geo.index.count / 3; if (tris + n > MAX_TRIS) continue; tris += n; src.push({ ...it, geo }); }
  if (!src.length) return null;
  const g = mergeBaked(src), n = g.attributes.position.count, col = new Float32Array(n * 3), glow = new Float32Array(n); let o = 0;
  src.forEach((it) => { const c = it.geo.attributes.position.count; for (let i = o; i < o + c; i++) { col[i * 3] = it.color.r; col[i * 3 + 1] = it.color.g; col[i * 3 + 2] = it.color.b; glow[i] = it.glow || 0; } o += c; });
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("g3glow", new THREE.BufferAttribute(glow, 1)); g.deleteAttribute("uv");
  return g;
}
export function createMirror(renderer) {
  const scene = new THREE.Scene(), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), cam = new THREE.PerspectiveCamera();
  scene.add(hemi, sun, sun.target);
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = NIGHT;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float g3glow; varying vec2 vMir;").replace("#include <project_vertex>", "#include <project_vertex>\nvMir = vec2(transformed.y, g3glow);");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uNight; varying vec2 vMir;")
      .replace("#include <color_fragment>", `if (vMir.x < ${POND_Y.toFixed(2)}) discard;\n#include <color_fragment>`) // nothing under the water is mirrored
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vec3(1., .62, .22) * uNight * vMir.y;");
  };
  let mesh = null, ponds = [], stale = true; const last = new THREE.Matrix4(), size = new THREE.Vector2(), dir = new THREE.Vector3(), ball = new THREE.Sphere(), frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), clear = new THREE.Color();
  return {
    /** things: { geo, matrix, color, glow }; trees: { x, y, z, s, color }; ponds: { x, z, r } in world metres */
    build({ things, trees, ponds: list }) {
      if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh = null; }
      ponds = list; stale = true;
      const crowns = trees.map((t) => ({ geo: crownGeo("round", 0), matrix: new THREE.Matrix4().makeScale(t.s * 1.05, t.s, t.s * 1.05).setPosition(t.x, t.y + t.s * 1.5, t.z), color: t.color }));
      const geo = ponds.length ? mirrorGeometry([...crowns, ...things]) : null;
      if (geo) { mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh); }
    },
    light(mainHemi, mainSun) { hemi.copy(mainHemi); sun.color.copy(mainSun.color); sun.intensity = mainSun.intensity * .8; sun.position.copy(mainSun.position); sun.target.position.copy(mainSun.target.position); sun.castShadow = false; stale = true; },
    /** Redraw if needed. `pxPerMetre`: how big the scene is on screen; the mirror fades out when a pond is only a few pixels. */
    render(camera, pxPerMetre) {
      camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const big = mesh ? ponds.reduce((m, p) => (frustum.intersectsSphere(ball.set(dir.set(p.x, POND_Y, p.z), p.r)) ? Math.max(m, p.r * pxPerMetre) : m), 0) : 0;
      MIRROR.on.value = Math.min(1, Math.max(0, (big - 40) / 60)); MIRROR.map.value = target.texture;
      if (!MIRROR.on.value) return false;
      renderer.getDrawingBufferSize(size); const W = Math.min(1024, Math.round(size.x / 2)), H = Math.max(1, Math.round(W * size.y / size.x));
      if (target.width !== W || target.height !== H) { target.setSize(W, H); stale = true; }
      if (!stale && last.equals(pv)) return false;
      last.copy(pv); stale = false;
      // the camera, mirrored in the water
      cam.projectionMatrix.copy(camera.projectionMatrix); cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      cam.position.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(dir);
      cam.up.set(0, 1, 0).transformDirection(camera.matrixWorld); cam.up.y *= -1;
      cam.position.y = 2 * POND_Y - cam.position.y; dir.y *= -1; dir.add(cam.position); cam.lookAt(dir); cam.updateMatrixWorld();
      MIRROR.matrix.value.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      const shadows = renderer.shadowMap.needsUpdate, before = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(); renderer.getClearColor(clear);
      renderer.shadowMap.needsUpdate = false; renderer.setClearColor(0, 0); renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam);
      renderer.setRenderTarget(before); renderer.setClearColor(clear, alpha); renderer.shadowMap.needsUpdate = shadows;
      return true;
    },
    dispose() { if (mesh) mesh.geometry.dispose(); mat.dispose(); target.dispose(); if (MIRROR.map.value === target.texture) { MIRROR.map.value = null; MIRROR.on.value = 0; } },
  };
}
