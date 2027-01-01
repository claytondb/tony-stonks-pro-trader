#!/usr/bin/env node
/** SURVEY — every floor under every half metre of a level, as the physics has it, with nothing free-standing in it.   node tools/flow/survey.mjs OUTDIR [--dressed] [LEVEL…] */
import { openGame } from '../lib-page.mjs'; import fs from 'node:fs';
const A = process.argv.slice(2), dressed = A.includes('--dressed'), [dir, ...only] = A.filter((a) => !a.startsWith('--')); fs.mkdirSync(dir, { recursive: true });
const L = only.length ? only : ['ch1_office', 'ch1_garage', 'ch2_downtown', 'story_3_lobby', 'story_4_highway', 'story_5_home', 'story_6_forest', 'story_7_trainyard', 'story_8_rooftops', 'story_9_finale'];
const { page, close } = await openGame(); await page.evaluate((b) => { window.__flowBare = b; }, !dressed);
for (const id of L) {
  const r = await page.evaluate((id) => { const H = window.__H, g = H.g; g.loadLevel(id); g.isRunning = false; g.isPaused = false; g.police.clear(); H.step(3); const i = g.officeInterior, c = g.goals.exitZone?.center; let b = { ...(g.currentStoryLevel?.bounds ?? { minX: -i.size.width / 2, maxX: i.size.width / 2, minZ: -i.size.depth / 2, maxZ: i.size.depth / 2 }) }; if (id === 'ch1_office') b = { minX: -23, maxX: 23, minZ: -23, maxZ: 23 };
    const S = 0.5, nx = Math.round((b.maxX - b.minX) / S) + 1, nz = Math.round((b.maxZ - b.minZ) / S) + 1, top = (i.size.height ?? 12) - 0.3, layers = [], ray = (x, y, z, dy, l) => g.physics.castRayNormal({ x, y, z }, { x: 0, y: dy, z: 0 }, l, g.chairBody, true);
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const X = b.minX + x * S, Z = b.minZ + z * S, out = []; let y = top; for (let k = 0; k < 7; k++) { const q = ray(X, y, Z, -1, 60); if (!q) break; const Y = y - q.toi; if (!ray(X, Y + 0.3, Z, 1, 1.3)) out.push(+Y.toFixed(2)); y = Y - 0.25; if (Y < -0.3) break; } layers.push(out); }
    const p = g.chair.position; return { id, b, S, nx, nz, layers, rails: g.grindSystem.rails.map((q) => [q.start.x, q.start.y, q.start.z, q.end.x, q.end.y, q.end.z].map((v) => +v.toFixed(2))), ramps: i.ramps ?? [], start: [p.x, p.y - 0.7, p.z, H.yaw()], exit: c ?? null, items: g.collectibles.map((q) => [q.id, q.position.x, q.position.y - 1.1, q.position.z]), smash: g.goals.smashTargets.map((s) => [s.id, ...s.position]) }; }, id);
  fs.writeFileSync(`${dir}/${id}.json`, JSON.stringify(r)); console.log(id, r.nx, r.nz, r.rails.length);
}
await close();
