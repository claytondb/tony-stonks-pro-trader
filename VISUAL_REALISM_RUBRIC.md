# Unity Visual Realism Audit — Rubric and Pass Prompt
## Game-Agnostic · Target: RTX 4060 Ti 8GB

Two parts. Part 1 (the rubric) goes into each Claude project permanently — save it as `VISUAL_REALISM_RUBRIC.md` in the project root so every session can read it. Part 2 (the prompt) is what you paste each time you want an audit pass; change the scope line to aim it at one area, one system, or the whole game.

This document is game-agnostic on purpose. It does not assume a genre, a setting, an art style, a camera (first-person, third-person, or VR), or a time-of-day system. It assumes only this: a Unity game that wants to look as believable as its art direction allows, running well on an RTX 4060 Ti with 8GB of VRAM. Stylized games are audited against the same rules — "believable" means internally consistent lighting, materials, and motion *within the game's own art direction*, not photorealism for its own sake. Never use this rubric to push a stylized game toward photorealism, or to change a locked art direction.

The lesson this rubric is built on, taken from how GTA VI achieves its look: realism is not polygon count, texture resolution, or any single effect. It is **consistency** — every asset obeying one lighting model and one material model, in every lighting state the game has. Rockstar spends its frame budget on light bounce and material response, and accepts lower internal resolution to pay for it. We copy that discipline at our scale, with the hybrid approximations in Section 2, because full real-time ray-traced global illumination for a whole world is out of budget on this GPU.

---

# PART 1 — THE RUBRIC

## Ground rules (apply to every check below)

- **The target hardware is the contract.** Reference machine: RTX 4060 Ti **8GB**, 1440p output. Every budget in this rubric is measured on that card (or a stricter one), never on a developer's higher-end GPU. A result measured on a 4090 / 4080 / 4070 Ti is not evidence.
- **Consistency outranks spectacle.** One hero effect that only works in one place, under one lighting state, is worth less than a modest system that works everywhere. If a fix introduces a per-area or per-asset exception, it is not a fix.
- **Budgets are gates, not goals to negotiate later.** A visual improvement that breaks a budget in Section 1 is a trade to flag in the report, never a change to make silently.
- **Measured beats eyeballed, and eyeballed beats assumed.** Use profiler numbers for performance and memory, screenshots for visual claims. If you cannot run the build, cannot capture, or do not have access to the target hardware in your environment, say so explicitly and mark the affected checks UNVERIFIED — never present an unmeasured claim as a result.
- **Preserve the game.** This rubric governs *how well* the game renders what it is. It never changes what the game is: not its genre, tone, art direction, mechanics, level design, or content. Flag conflicts; do not resolve them by redesigning the game.
- **Pop-in is always a defect.** Anything that visibly appears, disappears, swaps models, changes texture resolution, or changes lighting state inside the player's normal view is a defect at the severity of the thing it interrupts — in any game, in any genre. Transitions happen out of sight, behind occlusion, or far enough away to be imperceptible.

## 1. Budgets (enforce these; report against them every pass)

| Resource | Budget | How to measure |
|---|---|---|
| Frame time (GPU) | ≤ 12 ms at output resolution, in the worst area, not the average area | Unity Profiler (GPU module) + Frame Timing Manager; report worst-area and 95th-percentile, not just mean |
| Frame rate | The project's locked target (state it in the audit header) holds in the densest area with all systems active | Played session in the worst area, not an empty test scene |
| VRAM in-game | **≤ 6.8 GB total** (8GB card minus OS/desktop/fragmentation reserve) | Memory Profiler + GPU vendor tooling; Textures + Meshes + Render Targets broken out separately |
| Texture memory | ≤ 2.5 GB resident, texture streaming ON for world textures | Memory Profiler texture list, sorted by size, top 20 reported |
| Triangles in view | ≤ 6M typical, 8M hard cap in the worst view | Statistics window / Profiler rendering module, worst view in scope |
| Draw calls in view | ≤ 1,200, SRP Batcher-compatible materials wherever the pipeline allows | Frame Debugger on a representative capture |
| Shadow-casting real-time lights | 1 directional + named hero locals only | Scene/HDRP-or-URP settings audit; list every shadow caster found |
| Real-time lights per object | Within the pipeline's clustered/forward+ limit set in project settings — and that limit must be *set*, not left at an unbounded default | Project quality / render pipeline asset settings |

Resolution strategy, unless the project has locked a different one: render internally below output resolution and upscale (DLSS where available, FSR / dynamic resolution scaling as the fallback path), and spend the saved milliseconds on lighting and materials. A native-resolution mode that only holds frame rate in empty areas is not a shipping mode on this GPU.

## 2. Lighting and global illumination

- One lighting model for the whole game. Every area, interior and exterior, is lit by the same system: direct light + bounced/indirect light + ambient/sky contribution that agree with each other. No area lit as if the sun, sky, or time were different from its neighbor's.
- **The hybrid GI stack (the approved approximation of ray-traced GI on this budget), in this order of responsibility:**
  1. *Baked / probe-based GI carries the base* — light probes / adaptive probe volumes (or the pipeline's equivalent) per area, baked per lighting scenario the game actually has (e.g. day / night, or per-area static scenarios). This is ~90% of the bounce light, at near-zero runtime cost.
  2. *Screen-space GI, if used, is an accent* — short radius, low intensity blended over the probe base, there to make dynamic objects and transitions feel live. Tuned for temporal stability first: flicker, crawling, or boiling indirect light is an automatic defect, worse than no SSGI at all.
  3. *Full real-time ray-traced GI for the whole world is banned on this target* (see Section 8). Hardware ray tracing, if used at all, is reflections-only, hero-layer-only (Section 3).
- Shadows: one directional shadow with tuned cascades (distance matched to actual view distance per area type, not a default), soft filtering, and no acne, peter-panning, or cascade-pop visible in normal play. Contact grounding matters more than shadow resolution: feet, tires, furniture, and props must sit *on* the ground — screen-space contact shadows or blob shadows where the main shadow cannot resolve the contact.
- Exposure and color: one tonemapping standard for the whole game (ACES unless the project locked another), physical or consistently-faked camera exposure, and slow, smooth auto-exposure adaptation if exposure varies. No blown-out surfaces reading as flat white, no crushed interiors reading as flat black, unless the art direction explicitly calls for it in that moment.
- Light leaks, baked-lighting seams between modules/cells, and interior/exterior brightness contradictions (interior brighter than noon exterior; pitch-black interior at midday) are defects wherever they occur.
- Emissive is not lighting: a glowing surface that casts no plausible light on its surroundings in a dark space is a defect unless probes/baked light fake that contribution convincingly.

**Lighting-state matrix:** Audit every golden area (Section 9) in every lighting state the game actually has — its times of day, weather states, power/light states, or per-area scenarios. A game with a fixed lighting state is audited in that state, from multiple positions and facings, including facing the main light source. An asset or area that only looks right in one state is not done.

## 3. Reflections

- Tiered, in this priority order, all driven by the same material roughness values:
  1. Screen-space reflections as the default for glossy surfaces.
  2. Baked/streamed reflection probes (correctly box-projected indoors) as the universal fallback — a plausible-but-approximate probe reflection always beats a black or missing reflection.
  3. Hardware ray-traced reflections **only** on a named hero layer (e.g. vehicle paint, storefront glass, a hero wet surface), at reduced resolution, with a roughness cutoff above which surfaces fall back to SSR/probes, and a capped ray distance. RT reflections must have an off/low quality setting that changes cost, not art.
- Roughness must read correctly: polished surfaces reflect sharply, rough surfaces reflect blurred/stretched, and the same material reflects consistently from every angle and in every area.
- Water, glass, mirrors, screens, and eyes are audited individually — each is a place players look *at*, not past.

## 4. Materials and textures

- One PBR workflow for everything (metalness/roughness, energy-conserving) on the pipeline's standard lit shader (or the project's locked equivalent). Per-asset custom shaders require a named justification in the backlog; un-justified shader one-offs are findings.
- PBR values are plausible: albedo within physical ranges (no near-zero or near-1.0 albedo except emissives and clean metals), metals are metal everywhere or nowhere on a given surface, roughness varies across a surface instead of one flat value. Use the pipeline's validation/debug views where available.
- **Texel density is a standard, not a vibe:** pick the project's tiers (suggested: 512 px/m at touch distance, 256 px/m general world, 128 px/m distant) and enforce them with tooling or a density debug view. Adjacent surfaces at visibly different sharpness are a defect.
- Channel packing is mandatory (ORM or the project's equivalent packing), compression is mandatory (BC7/BC5/BC4 or platform equivalent — no uncompressed textures ship), and mipmaps are present and correctly generated on all world textures.
- **Imperfection is a system, layered in-shader or by a shared process, not hand-painted per asset:** base material → wear (edge/curvature-driven) → grime/dust (accumulating in crevices, AO-driven, world-orientation-aware) → state layer if the game has one (wetness, damage, dust storm, snow — whatever the game actually has). A state layer, if present, is one global system: it changes albedo, roughness, and normals together, on every affected material at once. A "wet look" that is just a darker texture swap is a defect.
- **Variation is a system:** macro-variation (low-frequency, world-space) breaking up tiling on large surfaces, plus per-instance tint/roughness/rotation variation on repeated props. Visible texture tiling at normal viewing distance, or a row of visibly identical repeated props, is a defect filed against the system, not just the instance.
- Decals are budgeted and atlased where the pipeline supports it: stains, cracks, posters, markings, and damage are decals, not unique geometry or unique full textures. Report active decal count in the worst view.

## 5. Characters, creatures, and hero props

*(Apply to whatever the game presents up close: people, creatures, vehicles, hero tools/weapons, the player's own visible body/hands. Skip subsections the game genuinely does not have, and say so.)*

- Up-close quality is concentrated, not spread: a small number of hero subjects get the full treatment (subsurface scattering or its fake for skin/organic surfaces, pore/fur/surface detail via tiled detail maps rather than unique huge textures, a dedicated eye/eye-equivalent shader where eyes exist). Everything beyond hero distance steps down by shader LOD — no SSS, no detail maps — at a distance where the step is imperceptible.
- Hair/fur: card-based with a good anisotropic-style highlight is the shipping standard on this budget. Strand/groom simulation is banned for gameplay (Section 8) except in a non-gameplay showcase (menu, character select) if the project has one.
- **Motion outranks model detail.** Weight, foot/hand placement (IK where the pipeline and budget allow), look-at, secondary motion (cloth, hair cards, soft tissue, dangling gear), and blend quality are audited before triangle counts. A lower-detail subject that moves believably is a pass; a high-detail subject that moves like a mannequin is an S2 defect.
- The player's own visible parts (hands, body, held objects) meet the same standard as NPC heroes — the player looks at them more than at anything else in the game.

## 6. World density, streaming, and LOD

- Density sells believability; raw unique geometry is how the VRAM budget dies. Prefer, in order: shared/atlased kit pieces with per-instance variation → decals → shader fakes → unique geometry only with a named location and justification.
- **Interior/window fakes:** spaces the player cannot enter are suggested, not built — interior mapping (parallax box-projected interiors), emissive/probe-lit window cards, or the project's equivalent. Fully modeled interiors behind every window/door are a finding, not an achievement.
- LODs exist for everything that appears at range, with crossfade (or an equivalent imperceptible transition) — never a visible swap at conversational/walking/driving distance. Distant subjects use imposters/billboards where the project supports them.
- Streaming (scenes/cells/addressables, texture streaming) is audited in motion at the game's fastest traversal speed, across area borders, not standing still. A hitch, a late texture, or a late LOD during traversal is a defect at the severity of what the player was doing when it happened.
- Occlusion culling data is present, current, and audited — stale culling data after level changes is a common silent cost; report whether it was re-baked or verified.
- Crowds, traffic, ambient life, and background actors (whatever form the game has) step down aggressively with distance: instanced/vertex-animated/simple at range, full rigs only near the player, no dynamic shadow casting at range.

## 7. Post-processing, camera, and image quality

- Post stack is minimal and purposeful: tonemapping/exposure (Section 2), plus only the effects the art direction actually uses. Every enabled effect is listed in the audit with its GPU cost; an effect nobody can name a reason for is a finding.
- Motion blur, if present, is per-object and low-cost; depth of field is for dialogue/cutscene/showcase cameras, not general gameplay, unless the game's design locked it. Film grain, chromatic aberration, and vignette are subtle or off — they are seasoning, never a cover for lighting or material problems.
- Image stability is audited as its own defect class: specular shimmer, aliasing crawl on thin geometry (railings, wires, fences, grilles), reflection noise, and GI flicker. In VR titles this class is one severity higher (it reads as eye strain, not just ugliness); in all titles it is at least S3.
- Upscaling (DLSS/FSR/dynamic resolution) is configured, tested, and audited in screenshots — upscaler artifacts (ghosting, disocclusion smear, shimmer amplification) are defects, not an acceptable cost to ignore.

## 8. Explicit non-goals / banned on this target

- ❌ Full real-time ray-traced GI or path tracing for the whole world
- ❌ Ray-traced shadows for the whole world (hero-local RT shadows only with a named justification and a cost measurement)
- ❌ Native 4K rendering as the shipping default on this tier
- ❌ Unique 4K (or larger) textures on non-hero props; uncompressed textures anywhere in a build
- ❌ Strand/groom hair or fur simulation in gameplay
- ❌ Fully volumetric cloud/fog raymarching as the default atmosphere (reduced-resolution volumetrics and height fog are the approved substitutes)
- ❌ Fully modeled interiors behind every window/door/opening
- ❌ Unlimited real-time shadow-casting lights; unbounded per-object light counts
- ❌ Per-asset custom shaders or per-area lighting rescues without a named justification recorded in the backlog
- ❌ "Optimize later" — Section 1 budgets are checked this pass, on the target GPU, or the check is reported UNVERIFIED with the reason

## 9. Capture and measurement protocol (for every audit)

- **Golden areas:** before auditing, name 3–5 representative areas that stand in for the whole game (the densest, the most open, the most interior, the most character-heavy, and the worst-performing known area). All measurements and screenshots come from golden areas unless the scope line says otherwise.
- **Before captures, before any fix:** fixed-vantage screenshots (position + facing recorded so they can be re-taken exactly), in every applicable lighting state (Section 2 matrix), at the shipping quality settings on the target GPU. Plus: one played traversal through each golden area at the game's fastest normal travel speed, and one played session in the worst area with all systems active.
- **Numbers, recorded with the captures:** GPU frame time (worst + 95th percentile), total VRAM with the texture/mesh/render-target breakout, top-20 textures by memory, triangles and draw calls in the worst view, shadow-casting light list. Numbers from memory or from a previous build do not count.
- **After captures:** identical vantages, identical settings, identical lighting states, after fixes. Every claimed fix pairs a before and an after — screenshot pair for visual claims, number pair for performance/memory claims. A fix that cannot be re-captured or re-measured is not verified, and the report says so.

## Severity ranking (player bother = severity × how often a player sees it)

- **S1 — Breaks believability or the frame outright:** over a Section 1 budget in a shipping area; frame-rate failure in a golden area; visible pop-in/swap of a major object in normal view; light leak or GI flicker in a main area; a hero subject's face/eyes/hands reading as wrong at conversational distance; streaming hitch during normal traversal.
- **S2 — Breaks immersion at normal play distance:** floating/un-grounded objects (missing contact shadow); tiling or clone-row repetition on a main route; interior/exterior brightness contradiction; a material that reads as the wrong substance (metal as plastic, wet as dry); character/creature motion reading as weightless or mannequin-like; reflection missing/black on a looked-at surface.
- **S3 — Noticeable when the player looks:** texel-density mismatch between neighbors; grime/wear inconsistent with orientation or use; shimmer/crawl on thin geometry; decal budget creep; a probe reflection visibly wrong for its room.
- **S4 — Nitpick:** visible only on close inspection or from unusual angles.
- Anything on a main route, in a starting area, or on a hero subject counts one severity higher than the same defect somewhere remote. Anything in the first ten minutes counts one severity higher still.

---

# NOTES FOR THIS PROJECT (added 2026-12-28; the rubric above is unchanged)

Tony Stonks Pro Trader is not a Unity game. It is TypeScript + three.js r162 in an Electron window (Chromium, Direct3D 11). The rules hold; the
instruments differ. Use these, and say so in the report:

| The rubric says | Here |
|---|---|
| Unity Profiler, GPU module | `tools/gpu-perf.mjs` on the owner's PC: GPU timer queries, per golden area, worst and 95th percentile |
| Memory Profiler | The driver's own per-process figure (`nvidia-smi`) for the total; textures, meshes and render targets counted from the live objects |
| Frame Debugger, Statistics window | `renderer.info`, summed over every pass of the frame |
| Pipeline asset, quality tiers | `src/rendering/Graphics.ts` (Low, Medium, High, Ultra, Auto) |
| Baked probes | A PMREM image of the sky-lit room plus a hemisphere light, one-off sun shadow map, `aoMap`s and baked vertex occlusion |
| DLSS / FSR | Not available in a browser engine. Resolution scaling is ours (`renderScale`) |
| SRP Batcher | Merged and instanced geometry (`mergeGroup`, `InstancedMesh`) |
| BC7 / BC5 | KTX2 / Basis, if textures are ever loaded from files. Today almost all are painted in code at load |
| Occlusion culling data | Per-room visibility (`areaAt`) and frustum culling |
| Reflection probes, SSR | Planar floor mirror (`FloorMirror`), PMREM for the rest |

The art direction is locked: low-poly, faceted, clean materials, warm office against navy. "Believable" means consistent inside that.
