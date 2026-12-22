# Map light, water and foliage — implementation plan

> **For agentic workers:** use superpowers:executing-plans to work through this task by task.

**Goal:** Build the 11 effects of the spec on the 3D farm map.
**Architecture:** Three new modules (`water.js`, `light-fx.js`, `rocks.js`), one module used on computers only (`pond-mirror.js`), and patches to `toy.js` surfaces, `crowns.js`, `props3d.js` and the builders in `Grove3D.jsx`.
**Tech stack:** three 0.186, node:test, Vite.
**Spec:** `docs/superpowers/specs/2026-12-22-map-light-water-foliage-design.md`

## Global constraints
As in the spec, plus `GEMINI.md`: never commit to `main`, stage by name, run lint, tests and build before each commit.

## Review focus
1. A farm with no pond, no lamp or no fence: nothing is built and nothing throws.
2. A tiny pond (1 × 1 m) and a very long one: the flow stays finite.
3. World rebuilt many times (growth preview): no leaked render target, geometry or duplicate shader patch.
4. Reduced motion: no droplets, still water.
5. A phone, which has no mirror: the pond shows the sky colour.

### Task 1: Pond
**Files:** create `src/features/grove/water.js`, `src/features/grove/pond-mirror.js`; modify `Grove3D.jsx`, `sky.js`; test `tests/water.test.js`.
**Produces:** `flowAt(x, z, pond) -> [vx, vz, foam, shore]`; `pondGeometry(w, d, oval, inlet, outlet)` with attribute `g3flow`; `pondWater(mat, { time, ripple })`; `MIRROR` uniforms; `skyState().waterSky`; `createMirror(renderer)`.
- [ ] Tests: flow leaves the inlet, enters the outlet, is finite everywhere including on both points; foam is highest at the inlet; shore is 0 at the edge; a rectangular pond has no corner without water; `waterSky` is a hex colour for every elevation.
- [ ] Implement, then compare the pond by day and by night against the baseline pictures.

### Task 2: Light
**Files:** create `src/features/grove/light-fx.js`; modify `Grove3D.jsx`, `sky.js`; test `tests/light-fx.test.js`.
**Produces:** `installSoftShadows()`, `installMist()`, `MIST`, `buildHalos(items)`, `skirtGeo(w, d, spread)`; `mistAt({ elevation, morning, windStrength, code })`.
- [ ] Tests: the chunk edits are applied once and change three's text (they fail loudly when three changes it); no halo mesh for an empty list; the skirt is dark at the wall and clear outside; mist is 0 at noon, at night and with Live sky off, above 0 on a calm morning, highest in fog.
- [ ] Implement, compare house, greenhouse and dusk pictures.

### Task 3: Rocks, bark, trees, ferns, reeds
**Files:** create `src/features/grove/rocks.js`; modify `crowns.js`, `toy.js`, `props3d.js`, `Grove3D.jsx`; tests `tests/rocks.test.js`, `tests/crowns.test.js`, `tests/surfaces.test.js`.
**Produces:** `rockGeo(variant)`, `slabGeo(variant)`, `limbsGeo(variant)`, `fernGeo()`, `reedGeo(seed)`; surfaces `bark`, `rock`.
- [ ] Tests: indexed, finite, outward normals, triangle budgets, cached and shared.
- [ ] Implement, compare orchard and pond pictures.

### Task 4: Close out
- [ ] `docs/MAP_STYLE.md` §13 with measurements; the rules it changes named in place.
- [ ] Re-render the affected icons if their models changed.
- [ ] Lint, tests, build, bundle size, all harness views on computer and phone tier, reduced motion, rebuild leak check.
