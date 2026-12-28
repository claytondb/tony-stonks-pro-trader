# Visual audit backlog

Pass 1, 2026-12-28. Standard: `VISUAL_REALISM_RUBRIC.md`. Scope: the whole game. Build audited ("before"): commit `4eee69e`.

## Inventory

| | |
|---|---|
| Engine | Not Unity: TypeScript, three.js r162 (WebGL 2, Direct3D 11 through ANGLE), Rapier physics, in an Electron window. No editor, no pipeline asset; the "project settings" are `src/rendering/*.ts` |
| Target machine | The owner's PC is the rubric's reference card: RTX 4060 Ti, 8,188 MB, driver 616.56, i7-13700KF, 32 GB. Its screen is 3840x2160 at 60 Hz, so the shipping case is harder than the rubric's 1440p |
| Quality tiers | Low, Medium, High, Ultra, and Auto (default: starts at High, steps down below 52 fps). High draws at most 1,600 lines and scales up |
| Frame rate target | 60 fps, locked by the display (vsync) |
| Resolution scaling | `maxLines` per tier, bilinear, then SMAA. DLSS and FSR do not exist for this engine |
| Direct light | One shadowed directional key (4096 map indoors, follows the rider); indoors a second, one-off 4096 map for the sun through the windows; 6 pooled point lights, no shadows |
| Indirect light | **None that belongs to a place.** One painted environment image per level, plus hemisphere, ambient, and three unshadowed directional lamps ("fill", "bounce", and a "rim" that turns with the camera) |
| Reflections | A planar mirror for polished floors (540 lines), the environment image for everything else. No SSR, no per-room probes |
| Post | Horizon-based AO, light shafts, bloom, motion blur (reprojected, rider masked), ACES + grade, vignette, light grain, SMAA. One chain for every level |
| Textures | Painted in code at load, uncompressed RGBA8 with mipmaps. No texture files are streamed |
| Geometry, LOD | Merged and instanced per level; no LODs, no imposters; a whole level is under 0.35M triangles |
| World loading | One level at a time, all of it, at level start. Nothing streams in play |
| Lighting states | One fixed state per level (late afternoon in the office, night-time garage, day downtown). Audited in that state, from several headings including into the light |

**Golden areas:** atrium (start, densest), pool (tile, glass), server room (dark interior), garage (darkest level), downtown (the only open sky).
Viewpoints: `tools/golden.mjs`. Numbers: `tools/visual-audit.mjs` on the owner's card. Stability: `tools/stability.mjs`.

## Budget scorecard

"Sandbox" is this project's test machine, which draws in software: counts and memory are exact there, times are not. Anything
marked UNVERIFIED needs the owner's card with nothing else using it (`tools/quiet-audit.mjs` waits for that by itself).

| Budget | Limit | Before | After |
|---|---|---|---|
| Worst graphics frame, 1440p High | 12 ms | FAIL: typical frame 2.5 to 5.5 ms, 95th percentile 4.0 to 10.9, worst 9.8 to 18.7 away from the freezes below | **OPEN**: typical frame is the same (2.8 to 5.7 ms) but the slow ones are slower: 95th percentile 5.6 to 14.0, worst 8.1 to 49. Cause not known yet; being timed again frame by frame |
| Frame rate | 60 fps | FAIL: 95 frames in 100 inside 16.7 ms, but it froze on entering each level (see Hitches) | 95 frames in 100 inside 16.7 ms in every area, 1440p (worst 14.0 ms) and 1600 lines (worst 16.1 ms). Final verdict waits for the row above |
| Hitches in play | none over 50 ms | **FAIL**: first frame held the processor 36 ms (atrium), 152 (pool), 1,280 (garage), 1,096 (downtown), sandbox. Owner's card: 3.8 to 7.0 s on the first frame of the garage and downtown, 0.2 to 0.5 s three times in the office | PASS in the sandbox, OPEN on the owner's card: worst single frame 9.8 ms over the five areas (14.9 ms in the hall after its rebuild), no stalls. The work moved behind the loading screen: 2 to 13 s there in software, on the owner's card 3.6 to 4.5 s for the office and 1.0 to 1.3 s for the garage and downtown. Owner's card, build a37f0ad: one 27 ms frame in the office, and 1.8 s on one cold run, when the landing ring first appeared; warmed since (b80ef36), being timed again |
| Video memory, whole process | 6.8 GB | PASS: 1.1 to 1.5 GB on the owner's card | PASS: 1.0 to 1.5 GB on the owner's card |
| Textures | 2.5 GB | PASS: 154 to 205 MB, growing with each level | PASS: 227 MB office (47 MB more than before: sharper murals, and all of it loaded up front), 69 garage, 49 downtown |
| Pictures left behind per lap of the levels | 0 | **FAIL**: 25 more every time the garage loads | PASS: none over three laps (`tools/level-memory.mjs`) |
| Triangles in view | 6 M | PASS: 0.31 M worst | PASS: 0.31 M worst |
| Draw calls | 1,200 | PASS: 317 worst | PASS: 347 worst |
| Shadowed lights | 1 directional, others named | PASS: the key, plus one window sun drawn once | PASS |
| LODs, streaming | present where needed | Not needed: 5% of the triangle budget | Not needed |

Exposure, golden views (share of the picture burned out / crushed to black):

| View | Before | After |
|---|---|---|
| atrium-1-ramps | 0.04% / 0.05% | 0.05% / 0.02% |
| atrium-2-to-sun | 0.07% / 0.03% | 0.12% / 0% |
| atrium-3-table | 0.12% / 0.11% | 0.11% / 0.04% |
| atrium-4-under-deck | 0.15% / 0.01% | 0.08% / 0.01% |
| pool-1-deck | 0.95% / 0% | 0.47% / 0% |
| pool-2-to-glass | 0.25% / 0.02% | 0.12% / 0.02% |
| pool-3-corridor | 0.09% / 0.03% | 0.07% / 0.04% |
| server-1-aisle | 0.2% / 0% | 0.1% / 0% |
| server-2-outer | 0.05% / 0% | 0% / 0% |
| server-3-door | 0.18% / 0% | 0.02% / 0% |
| garage-1-spawn | 0.33% / 0.7% | 0.22% / 0.05% |
| garage-2-back | 0.03% / 0.47% | 0.04% / 0% |
| downtown-1-spawn | 1.36% / 0% | 1.01% / 0.01% |
| downtown-2-back | 0.01% / 0% | 0% / 0% |

Stability (pixels that swing by 24 of 255 while the lens drifts one pixel):

| View | Before | After |
|---|---|---|
| atrium-1 | 10.78% | 11.11% |
| atrium-2 | 11.92% | 9.05% |
| pool-1 | 9.78% | 9.37% |
| server-1 | 5.96% | 5.15% |
| garage-1 | 7.05% | 2.2% |
| downtown-1 | 7.26% | 4.99% |

## Issues, ranked

Severity includes the rubric's step up for main routes, starting areas and hero subjects.

| # | Sev | Rubric | Issue | Evidence | Cost |
|---|---|---|---|---|---|
| 1 | S1 | 2 | **No bounced light, anywhere.** Ceilings of the pool, server room and garage are black over bright floors; under the balcony is one flat tone; the atrium's east wall reads navy and its west wall cream though they are the same paint; the "rim" lamp brightens whichever way you look | before/pool-1, server-1, garage-1, atrium-2, atrium-4; `Environment.ts` fill/bounce/rim/hemi | n/a |
| 2 | S1 | 6, 9 | **Stalls on first sight.** The first frame in a new place compiles its shaders | CPU 152 ms entering the pool, 1,280 + 648 ms garage, 1,096 ms downtown (sandbox CPU) | frames |
| 3 | S1 | 5, 7 | **Grind sparks swallow the rider.** An orange lamp and a flare sprite wash out chair, legs, rail and score for the length of every grind | judges' sheet B_grind 2-12; `GrindParticles.ts` | n/a |
| 4 | S1 | 4 | **Asphalt is the wrong substance.** Scales and river-map cracks a metre across, visibly repeating, on the whole floor of two free-skate levels and several story levels | before/garage-1, downtown-1 | n/a |
| 5 | S1 | 2 | **Outdoor shade is saturated blue.** Steps, benches and shadows downtown read as navy paint | before/downtown-1 | n/a |
| 6 | S2 | 2 | **White surfaces clip** under the window sun and lamps: the coffee table, whiteboards, the garage's plywood ramp | mv/grab 1-2; garage-1 | n/a |
| 7 | S2 | 4, 6 | **Skyline clones.** Every tower, through every window and all round downtown, wears one window pattern at one scale | before/pool-2, downtown-2 | n/a |
| 8 | S2 | 4 | **Texel density.** The new murals are 88 px/m beside ramps at 500+; the lettering is soft from the ramp | `AtriumWalls.ts` | 5 MB |
| 9 | S2 | 4 | **Unlit ceilings have no surface.** Balcony underside, wing ceilings and garage slab are bare planes: no tiles, joints or fittings | before/atrium-4, server-1 | n/a |
| 10 | S3 | 1 | **Memory is never given back.** Textures from the last level stay on the card | 154 MB in the office, 205 MB after two more levels | +50 MB |
| 11 | S3 | 4 | **Door jambs show their facets** as vertical stripes at both atrium doors | before/pool-3, server-3 | n/a |
| 12 | S3 | 7 | **Shimmer** in the asphalt's bump and the stone chips under a slow camera | stability: 7 to 12% of pixels swing by 24/255 over one pixel of drift; flicker when still under 0.3% | n/a |
| 13 | S3 | 3 | **Reflections outside the mirror floors are one painted room** for the whole building: chrome in the pool reflects the office | `createEnvEquirect` | n/a |
| 14 | S3 | 4, 8 | **No texture compression.** Everything is painted at load as RGBA8, which the rubric bans outright. All of it together is 6 to 8% of the texture budget, and it cannot be seen | `ProceduralTextures.ts`; 85 to 108 textures | 154-205 MB |
| 15 | S3 | 6 | **Street Smart is sparse**: 140 m of ground, sixteen objects, props that read as boxes | before/downtown-1, -2 | n/a |
| 16 | S4 | 1 | Two 4096 shadow maps and full-float targets make render targets the largest item on the card | 287 MB at 640x360 | 64 MB each |
| 17 | S4 | 6 | No LODs. Not needed yet (under 6% of the triangle budget, nothing ever swaps) but nothing stops a bigger level from needing them | triangles, below | n/a |

## What was done (pass 1, issues 1 to 10)

| # | Status | Fix |
|---|---|---|
| 1 | Fixed | `LightVolume.ts`: a grid of light samples per level, worked out from its own lamps, windows and paint (`tools/bake-light.mjs`), read by every material. The hemisphere, ambient, fill, bounce and camera-following rim are off wherever a level has one, which is all of them |
| 2 | Fixed | `Game.prepare()`: every shader built and every picture uploaded behind a loading screen, before the clock starts |
| 3 | Fixed | Smaller flare, the lamp behind the chair and a quarter as bright |
| 4 | Fixed | New concrete and paving, with wear over metres so it does not repeat; asphalt only where there is a road |
| 5 | Fixed | Sky light brought down to a believable blue; the open-air levels have their own grade |
| 6 | Fixed | Nothing painted reflects over 70%; ramp decks are bare ply; pool tiles less glossy; the garage's key light halved. Pool 0.95% to 0.47% burned out, coffee table 0.12% to 0.11%. The view into the sun went from 0.07% to 0.12%: that is the sun |
| 7 | Fixed | Towers differ in bay, storey, material and colour |
| 8 | Fixed | Murals at 200 to 240 px/m |
| 9 | Fixed | Plank ceilings in both wings, tiles under the balcony, limewashed garage slab |
| 10 | Fixed | `LevelCleaner.ts` frees what the last level painted once the next is standing |
| 11 | Fixed | Smooth jambs |
| 12 | Partly | Garage and downtown down by a third to two thirds. The hall barely moved (10.8% to 11.1% in one view, 11.9% to 9.1% in the other): carpet pile and stone chips |

## Changed since, while working on the THPS comparison

The hall's carpet (a share price in one-metre squares), a lower and stronger sun through its windows, lights in the ceiling under the
balcony. The numbers above are from the build with all of it.

## Found while fixing, for the next pass

| # | Sev | Issue |
|---|---|---|
| 18 | S1 | **Story levels 3 to 9 are placeholders**: a grid of handrails on a flat floor with plain boxes. Better light does not hide it. Content work, so it waits for the owner's word |
| 19 | S2 | The rider is flat-shaded blocks and is in every picture. Both judges of visuals in round three put him first |
| 20 | S3 | Cars in the garage are plain wedges with painted windows |
