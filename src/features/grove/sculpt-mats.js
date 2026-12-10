/* Materials a Sculta prop may use (scripts/props/*.sculta, `mat("<name>", ...)`).
   Each name is a map material: the palette colour, the flat() options and the shader surface Grove3D's
   materials() gives the same name, so a sculpted prop shares draw calls, grain and night light with the
   hand-built props. Pure data, no three.js: scripts/build-props.mjs reads it in Node to reject unknown names. */
export const SCULPT_MATS = {
  wood: { pal: "wood", tex: "wood" },
  woodMid: { pal: "woodMid", tex: "wood" },
  woodDark: { pal: "woodDark", tex: "wood" },
  woodPale: { pal: "woodPale", tex: "wood" },
  green: { pal: "green" },
  greenDeep: { pal: "greenDeep" },
  zinc: { pal: "zinc", opts: { rough: .6, metal: .15 }, tex: "zinc" },
  metal: { pal: "metal", opts: { rough: .5, metal: .3 }, tex: "metal" },
  dark: { pal: "dark" },
  white: { pal: "white" },
  trim: { pal: "trim", opts: { rough: .8 } },
  stone: { pal: "stone", tex: "stone" },
  pot: { pal: "pot", tex: "clay" },
  potRim: { pal: "potRim", tex: "clay" },
  soil: { pal: "soilDark", opts: { variant: "sculpt" }, tex: "soil" },
  water: { pal: "water", opts: { rough: .14, metal: 0, physical: true, env: 1.4 } },
  // cold-frame panes: the greenhouse glass without its night glow
  glass: { pal: "glass", opts: { transparent: true, opacity: .34, rough: .12, physical: true, env: 1.5, side: "double", depthWrite: false, variant: "sculpt" } },
};
