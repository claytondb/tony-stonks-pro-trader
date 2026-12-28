# The audit pass prompt (Part 2 of the rubric document, unchanged)

# PART 2 — THE AUDIT PASS PROMPT

Paste this into the project. The scope line currently covers the whole game; narrow it ("the lighting and materials of [area]," "character rendering," "streaming and LOD on the main traversal routes," "VRAM — textures only") for smaller, deeper passes. Run one scoped pass at a time; do not try to fix the whole game in one pass.

---

Do a visual realism audit pass on this game, scoped to: **the whole game — lighting, materials, reflections, characters/hero subjects, world density/streaming, and image quality, against the RTX 4060 Ti 8GB budgets.**

Work against `VISUAL_REALISM_RUBRIC.md` in this project. That rubric is the standard — not your general sense of what a Unity game usually looks like, and not what the current build already does.

**Process:**

1. **Inventory first, audit second.** Before judging anything, establish and write down the facts of this project: Unity version, render pipeline and version, current quality tiers, the locked target frame rate, whether texture streaming is on, the GI/reflection/shadow systems actually in use, and how the world streams. Read the project settings and pipeline assets — do not assume HDRP or URP, and do not assume the system named in a menu is the system actually running. This inventory goes at the top of the backlog file.
2. **Baseline.** Name the golden areas (rubric Section 9). Capture the full before set: fixed-vantage screenshots in every applicable lighting state, a played traversal at maximum normal travel speed, a played session in the worst area — and the full numbers set (GPU frame time worst + 95th percentile, VRAM with breakout, top-20 textures by memory, worst-view triangles/draw calls, shadow-caster list). All of it on the target GPU at shipping settings. If you cannot run the build or do not have the target hardware, state exactly which parts of the baseline are missing and mark every dependent check UNVERIFIED — do not proceed as if you had measured.
3. **Audit** everything in scope against every applicable rubric section, using the code/project files, the settings, the screenshots, and the numbers together. A defect that only shows in a screenshot or only shows in a profiler capture still counts. Specifically hunt the known failure classes: GI flicker or boiling, light leaks and baked seams, missing contact grounding, tiling and clone-rows, black/missing reflections, interior/exterior brightness contradictions, pop-in and LOD swaps in view, texture-streaming arriving late at travel speed, shimmer on thin geometry, and any single texture, mesh, or effect quietly eating an outsized share of the budget.
4. **Write the full ranked issue list to `VISUAL_AUDIT_BACKLOG.md`** in the project: every issue found, not just the ones you plan to fix, ranked by the rubric's severity rules, each with the rubric section it violates, the evidence (screenshot, profiler number, file/setting), and its measured cost if it has one (ms, MB, triangles, draw calls). Also include a budget scorecard: every Section 1 budget, the measured value, and PASS / FAIL / UNVERIFIED.
5. **Fix the top 10 issues, in severity order.** Fully — no partial passes, placeholders, or silent substitutions. Prefer fixing the *system* (the material library, the probe setup, the LOD/streaming configuration, the variation system) over fixing individual instances; a systemic fix that closes a whole defect class outranks ten instance fixes, and the report should say when that choice was made. Stay inside the budgets: a fix that pushes any Section 1 number over budget is not done until the trade is resolved or reverted.
6. **Verify every fix.** Re-capture the identical vantages/states and re-measure the identical numbers, and present before/after pairs. Re-run the traversal and the worst-area session. If a fix did not work, regressed another number, or introduced a new defect, fix that too and re-verify — or revert it and say so.
7. **Report back with:** the project inventory, the budget scorecard (before and after), the before/after screenshot and number pairs for each fix, a short summary of each of the 10 fixes and the rubric items it addressed, and the top 5 issues still remaining in `VISUAL_AUDIT_BACKLOG.md` for next time.

**Decision rules:**

- Do not ask me about individual fixes. Use your judgment and keep moving.
- Flag a decision to me only if it would majorly impact gameplay, performance, the game's art direction or tone, or its content — or if the correct fix requires changing a locked project decision (pipeline, art direction, target frame rate, a shipped system). Everything else, decide yourself.
- Never fix a visual defect by deleting the feature, shrinking the world, removing a subject, or flattening the art direction. Fix the defect; preserve the thing.
- Never chase a banned technique (rubric Section 8) as a fix, however good it would look in a screenshot. The budget is the game we are shipping.
- If fixing an issue properly requires an asset, a tool, a bake, hardware access, or a decision you do not have, mark the issue BLOCKED in the backlog with the reason — do not substitute a lesser fix silently.
- Do not report a performance or memory number you did not measure in this pass, on this build. Estimated numbers are labeled ESTIMATED wherever they appear; unmeasured checks are UNVERIFIED. A smaller honest report beats a complete-sounding invented one.
