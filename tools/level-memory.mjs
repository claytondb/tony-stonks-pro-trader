#!/usr/bin/env node
/**
 * LEVEL MEMORY — goes round the levels more than once, the way a player does, and checks nothing is left behind.
 *   node tools/level-memory.mjs [--rounds 3] [--levels ch1_garage,ch1_office]
 * Prints pictures, shapes and shader programs held after each load; fails if a level holds more on a later visit.
 */
import { openGame } from './lib-page.mjs';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const LEVELS = arg('levels', 'ch1_garage,ch1_office,ch2_downtown').split(','), ROUNDS = +arg('rounds', 3);
const { page, errors, close } = await openGame({ level: LEVELS[0] }); const seen = {}; let bad = 0;
for (let r = 1; r <= ROUNDS; r++) for (const id of LEVELS) {
  const m = await page.evaluate(async (id) => { const H = window.__H, g = H.g; g.loadLevel(id); g.isRunning = false; if (g.prepare) await g.prepare(); for (let i = 0; i < 3; i++) { H.step(4); H.renderFrame(); } const i = g.renderer.info; return { textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs.length }; }, id);
  console.log(`round ${r}  ${id.padEnd(14)}`, JSON.stringify(m)); const was = seen[id]; if (was && (m.textures > was.textures + 2 || m.geometries > was.geometries + 6)) { bad++; console.log(`  more than on the visit before (${JSON.stringify(was)})`); } if (r > 1) seen[id] = m;
}
if (errors.length) console.log(errors.slice(0, 3)); await close(); console.log(bad ? 'FAIL: levels leave things behind' : 'PASS'); process.exit(bad ? 1 : 0);
