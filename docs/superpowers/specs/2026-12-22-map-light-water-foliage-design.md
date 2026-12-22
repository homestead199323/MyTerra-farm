# Map light, water and foliage — design

**Why.** Dervis sent a reel that shows 11 three.js techniques on a jungle cabin and asked for each of them on the farm map. On 22 Dec 2026 he chose "Keep our style": every effect is built inside the rules of `docs/MAP_STYLE.md`.

**Goals.** The pond stops being a flat blue sheet. Lamps and the greenhouse glow into the air at night. Objects sit on the ground. Border trees, rocks and reeds stop looking smooth.
**Not goals.** The reel's photoreal look, the look-C crops and orchard trees (they already have real branches and leaves), the flat map.
**Would make it a failure.** A blurred picture, cut-out cards, a slower phone, a download that grows by more than a few KB.

## Approaches
1. **Keep our style (chosen).** Geometry and shader patches only.
2. Full reel look: image textures, screen-space AO and bloom passes. Rejected: the same passes were tried on 2026-11-07 and blurred the map, broke anti-aliasing and blew out the night glow.

## The 11 effects

| Reel technique | On the farm | Phones |
|---|---|---|
| Planar reflection | Ponds mirror what stands within 7 m of them: one merged mesh, one draw call, drawn to a 512 px target | Sky colour only |
| Flow map | Each pond carries a flow field from inlet to overflow, stored per vertex; ripples and foam travel along it | Same |
| Particles | Water falls from the inlet pipe and throws droplets | Half as many; none with reduced motion |
| Volumetric light | Low mist, computed per pixel from height, in the morning and in fog; a volume of warm light round the greenhouse at night | Same, without the drifting patches |
| Bloom | Lamps, bulbs and windows get a sphere of light whose brightness is the length of the view ray through it. No quads, no full-screen pass | Same |
| Soft shadows | Shadow edge widens with the height of the thing casting it | Unchanged |
| Ambient occlusion | A soft dark skirt where buildings, beds, ponds and fence posts meet the ground | Same |
| Displacement | Rocks are cut and dented in geometry; the pond rim is laid from separate uneven stones | Fewer triangles |
| Procedural textures | New `bark` and `rock` surfaces; moss on rock and old stone | Same |
| Fractal trees | Border trees: trunk, limbs and twigs from one recursive rule, and leaves standing out of the crown | Same budget as before |
| Alpha masking | Fern fronds and reed blades cut as geometry, no transparent cards | Fewer ferns |

## Constraints
- At most 200 draw calls and 800 k triangles on the all-zones harness.
- Crown triangle budget unchanged (1,280 / 500 for a tree, 320 / 180 for a shrub).
- Fine shader detail only inside `if (fine > .02)`.
- "Live sky: off" keeps its light. New daylight changes are the ones listed above and nothing else.
- Everything honours reduced motion.
