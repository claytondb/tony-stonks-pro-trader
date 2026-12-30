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

"Sandbox" is this project's test machine, which draws in software: counts and memory are exact there, times are not. Times
are from the owner's card with nothing else using it (`tools/quiet-audit.mjs` waits for that by itself).

| Budget | Limit | Before | After |
|---|---|---|---|
| Worst graphics frame, 1440p High | 12 ms | **FAIL**: 11.1 to 15.5 ms in the pool and server room, 0.4 to 4.2 s in the other three (the freezes below); 95th percentile 5.3 to 13.3 | PASS, narrowly: worst 7.6 to 12.0 ms, 95th percentile 5.6 to 8.6, over two passes. Card awake, running flat out |
| Frame rate | 60 fps | **FAIL**: 57 fps in the office, about 32 over the first seconds of the garage and downtown | PASS: 60 fps in every area at 1440p and on the 4K screen (1600 lines), none missed in 9,341 frames |
| Hitches in play | none over 50 ms | **FAIL**: on the owner's card 4.2 s entering the garage, 3.9 s entering downtown, 0.2 to 0.3 s two or three times in the first seconds of the office | PASS: none in any area on the owner's card. `npm run check` fails if anything reaches the card for the first time in play. The price is behind the loading screen: 4.9 s for the first level of a session, 1.1 to 1.3 s for the garage or downtown after it |
| Video memory, whole process | 6.8 GB | PASS: 1.1 to 1.3 GB | PASS: 0.9 to 1.4 GB |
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

### How the times were taken, and what went wrong first

Final build `50f28d0`, RTX 4060 Ti, nothing else on the card, 2026-12-28. Two measurements, because each hides something:

- **Flat out** (`visual-audit.mjs`): every frame as fast as it will go. Says what a frame costs.
- **Played** (`visual-audit.mjs --paced 15`): the game's own loop at 60 a second. Says what the player gets. The card slows its own
  clock down here to save power, to as little as 0.8 GHz of 3, so single frames read 12 to 18 ms and now and then 40. None reached the screen late.

An earlier version of this table had the new build's slow frames at up to 14 ms (95th percentile) and one at 49. That was the
measurement: the tool paused four seconds between areas, the card went to sleep, and the first dozen frames timed it waking up
(24 to 44 ms for a picture that takes 4 to 7). It wakes the card first now; `--wake-test` shows the difference.

Playing at the screen's pace then found what flat out had not:

| Freeze | Cause | Fix |
|---|---|---|
| 0.13 to 0.33 s at the first smashed whiteboard, paper, plant, cone or box | the pieces' materials did not exist until something broke | made with the level (`Destructibles.readyDebris`) |
| a shadow shader built in play, depending on what was knocked over | one shared material with 18 versions, built in drawing order | all 18 asked for at load (`ShadowSamples.ts`) |
| 0.1 to 0.2 s at the first points banked | the browser building the gradient of the HIGH SCORE bar | the display is put through its states at load (`WarmDisplay.ts`) |

Not measured: the installed app in its own window on the screen. The checks keep that window hidden so as not to take the screen
over, and Windows runs a hidden window at one frame a second. Same engine, same files.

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
| 15 | S3 | 6 | ~~**Street Smart is sparse**: 140 m of ground, sixteen objects, props that read as boxes~~ Fixed 2026-12-29: rebuilt as Exchange Square | before/downtown-1, -2 | n/a |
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
| 18 | S1 | ~~Story levels 3 to 9 are placeholders: a grid of handrails on a flat floor with plain boxes.~~ Fixed 2026-12-29: seven designed places, each with its own plan, lines, gaps, goals, guards' beats and baked light. See "The story's places" below |
| 19 | S2 | ~~The rider is flat-shaded blocks and is in every picture.~~ Fixed 2026-12-28: he, his chair and the guards are sculpted figures (`tools/sculpt`), 46,000 triangles, 25,000 and 31,000, in four, three and three draws. Cloth folds, hands that grip and let go, a face that reacts, tie and shirt tail that swing |
| 20 | S3 | ~~Cars in the garage are plain wedges with painted windows.~~ Fixed 2026-12-29: sculpted cars (`tools/sculpt/fleet.py`), the same fleet as the highway |

## The story's places (2026-12-29)

| Level | Place | What makes it that place | `place-test`: metres in 60 s, share over 9 m/s |
|---|---|---|---|
| 3 | `LobbyLevel.ts` the tower's lobby | grand stair, mirror terrazzo, marble banks, reception island, ticket gates, sun through the glass front | 537 m, 75% |
| 4 | `HighwayLevel.ts` expressway at night | jam of sculpted cars, bridge with traffic over it, roadworks, low-loader, wet road | 469 m, 56% |
| 5 | `HomeLevel.ts` Tony's street | the drained pool, ramp to the garage roof, picket fences, black cars, a helicopter | 528 m, 72% |
| 6 | `ForestLevel.ts` wooded valley | real hills (`Terrain.ts`), a creek bed for a half pipe, logs, boardwalk, cabin, fire tower | 580 m, 69% |
| 7 | `TrainyardLevel.ts` freight yard | seven roads of wagons, dock, gantry crane, puddles, a freight going by | 537 m, 71% |
| 8 | `RooftopLevel.ts` rooftops at dusk | six roofs at five heights, skylights, ducts, roof garden, the helipad | 482 m, 61% |
| 9 | `PierLevel.ts` Pier 42 at sunset | funfair and turning wheel, lifting bridge over a barge, roadblocks, the sea | 498 m, 63% |
| Free skate | `PlazaLevel.ts` Street Smart: Exchange Square at midday | three levels of granite with banks and steps between, a drained fountain round a bronze of the player's own chair, the Exchange and its ticker, a kinked wall down the hill, the metro on its viaduct | 561 m, 69% |

For scale, on the same test the garage does 459 m with 58% over 9 m/s and the stairwell 554 m with 79%.
No level has a spot where the chair can be dropped and not get out (6,500 tried), an edge with something standing on it, or a pickup nobody can reach.

### Bugs the new levels brought to light (all older than they are, all fixed)

| What a player would have met | Why |
|---|---|
| Invisible walls partway down the bigger levels, if the office or garage was played first | A level's boundary was never removed with it |
| Starting inside the floor of a level with a raised start | The spawn height was measured on the level before |
| Last level's loose chairs, cones and bins standing in this one | They were put back in place instead of taken away |
| "Skate again" on a finished story level ended at once | The last checkpoint is the exit, and runs resumed from it. Runs now start at the start |

None shows when a level is tested alone, so `smoke-levels.mjs` and `exits.mjs` now play them in a row, and twice.

### How long a frame takes (owner's RTX 4060 Ti, 2026-12-29, High, played at the screen's pace)

| Level | GPU ms at 1440p: middle, 95th, worst | At 4K |
|---|---|---|
| Garage, with sculpted cars | 6.1 / 7.3 / 22.0 (the card waking) | much the same: the picture is capped at 1600 lines and scaled up |
| Lobby | 9.7 / 11.4 / 24.8 (the card waking) | " |
| Highway | 7.8 / 11.1 / 39.6 (one frame, once, with no work of ours in it) | " |
| Tony's street | 9.1 / 10.7 / 12.0 | " |
| Forest | 6.8 / 8.2 / 13.1 | " |
| Train yard | 8.1 / 11.0 / 12.1 | " |
| Rooftops | 6.9 / 7.5 / 15.2 | " |
| Pier 42 | 9.9 / 11.1 / 12.1 | " |
| Street Smart (`f05fd28`) | 6.8 / 7.8 / 22.4 (the first eleven frames, the card waking; under 12 after them) | 6.6 / 8.0 / 34.2 (waking) |
| Tony's street again, after moving a car | 8.7 / 10.9 / 12.2 | 9.5 / 11.2 / 59.4 (waking); one frame late in 867, with 9 ms of our work in it |

A frame has 16.7 ms. Every level is inside that with a third to spare. The test browser itself ticks at 55.5 a second here whatever it draws.

## What playing the whole game in order turned up (2026-12-29)

None of these is a picture problem; they are here because the pass that found them started from pictures.

| What a player met | Why | Now |
|---|---|---|
| Handrails: the chair started 0.6 m inside the rail and came off the bottom end 0.9 m above it | a grind held him at the rail's average height | on the rail all the way, a little faster down, a little slower up; `place-test.mjs` rides them |
| Grinds ended at every kink and every few metres of a curved edge | each straight piece was its own rail | a rail hands on to the next one that starts where it ends and goes much the same way |
| The finale's chase caught an ordinary rider in eight seconds | losing ground and gaining it cost the same | about forty seconds with no tricks at all; standing still still ends it in five (`tests/story.test.ts`) |
| Caught, and the screen said LEVEL COMPLETE, with "escaped" ticked | being caught ran the same code as finishing | CAUGHT, nothing ticked, Try again |
| Caught once after a checkpoint, never chased again | the chase was switched off after it had been restarted | it starts again |
| Story lines typed over each other, over the results and over the menus | two timers, and nothing that said when to stop | one voice, only over the level, by the clock and not by the frame |
| The counter began a run at everything ever earned, beside score goals at 0 | it showed the savings | a run starts at $0; what is left at the end, after bails, is the pay |
| Stonks bought nothing | the shop was written and never opened | Upgrades, on the main menu and after a run |
| Four named gaps in the story levels could not be cleared at all | placed by eye | moved, and `gaps.mjs` rides at every one of them |

## Flicker, found by arithmetic (2026-12-29)

Two surfaces in exactly the same place flicker through each other as the camera moves, and a screenshot does not show it. `tools/zfight.mjs`
goes through every triangle of a level for pairs on one plane, facing one way, that overlap and can be seen.

| Where | What it was | Now |
|---|---|---|
| Stairwell, up to 14 m² at every flight | the sides of any sloping slab that ran one way were built inside out, so its hidden face was drawn on the wall's | sides face outwards whichever way it runs (`LevelKit.slab`); this also closes slabs that could be seen through |
| Lobby, both travelators | rubber and marble at the same x | 12 mm apart |
| Tony's street, the wood behind the fence | two lawns, one on the other, 900 m² | one lawn |
| Rooftops, three ramps | plywood level with the roof felt | the plywood laps over it |
| Garage kerb, highway low-loader, flat wagons, bridge ends | tops or ends in one plane | a few millimetres apart |
| Whiteboard ramp | the boxes under it came through the board in dashes | the stack stops below it |
| Shirt, out of doors | the shadow map's texels were 35 mm, and speckled the cloth | 18 mm (4096, scaled down with the graphics setting) |
| Lamp halos | all white: the line that gave them the lamp's colour had been swallowed by a comment | the lamp's colour |

What it still lists cannot be seen: the tops of ceilings, the underside of the house, the inside of a terrace.
