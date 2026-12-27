#!/usr/bin/env node
/** One settled frame from the spawn of every level: node tools/level-shots.mjs --out DIR [--only a,b] (TSP_ROOT picks the build). */
import { openGame } from './lib-page.mjs';
import { mkdirSync } from 'node:fs';
const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const out = arg('out', 'shots/levels'); mkdirSync(out, { recursive: true });
const ids = arg('only')?.split(',') ?? ['ch1_garage', 'story_2_stairwell', 'story_3_lobby', 'story_4_highway', 'story_5_home', 'story_6_forest', 'story_7_trainyard', 'story_8_rooftops', 'story_9_finale'];
const { page, errors, close } = await openGame({ width: 960, height: 540 });
for (const id of ids) {
  const r = await page.evaluate((id) => { const H = window.__H, g = H.g; H.releaseAll(); g.loadLevel(id); g.isRunning = false; g.isPaused = false; H.step(10); H.down('KeyW'); H.step(60); H.releaseAll(); let d; for (let i = 0; i < 10; i++) d = H.renderFrame(); return d; }, id);
  await page.screenshot({ path: `${out}/${id}.png`, timeout: 120000 });
  console.log(id, JSON.stringify(r));
}
if (errors.length) console.log('ERRORS', [...new Set(errors)].slice(0, 4)); await close();
