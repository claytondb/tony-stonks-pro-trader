#!/usr/bin/env node
/**
 * STUCK SWEEP, FLOOR-AWARE — tools/stucktest.mjs for every room and every storey.
 *
 *   node tools/stuck-regions.mjs [--step 1.0] [--region mezzanine] [--out file.json]
 *
 * stucktest.mjs drops the chair at y = 1.2 everywhere, so it has never tested the mezzanine
 * (y 4.2) or the pool deck (y 2.4). This finds the real floor under each grid point on each
 * storey, skips points that are inside a solid or on top of furniture nobody can be placed in,
 * and asks the question a trapped player asks: with W held and any steering, can I get AWAY?
 * A point passes when some heading takes the chair 4 m from where it started inside 3 s.
 */
import { openGame } from './lib-page.mjs';
import { writeFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const STEP = +arg('step', 1.0), ONLY = arg('region', null), OUT = arg('out', null);
const R = { atrium: [-22.5, 22.5, -22.5, 22.5, 3.5, 0], mezzanine: [-22.5, 22.5, 5.5, 22.5, 6.9, 3.6], corridorE: [23.5, 32.5, -6.5, -0.5, 3.5, 0], pool: [33.5, 48.5, -19.5, 13.5, 5.5, 0], corridorW: [-32.5, -23.5, -6.5, -0.5, 3.5, 0], server: [-48.5, -33.5, -19.5, 13.5, 3.5, 0] };
const { page, errors, close } = await openGame();
const all = {};
for (const [name, r] of Object.entries(R)) {
  if (ONLY && ONLY !== name) continue;
  const res = await page.evaluate(({ r, STEP }) => {
    const H = window.__H, g = H.g; if (g.police) { g.police.reset(); g.police = null; } H.step(5);
    const traps = []; let tested = 0; const [x0, x1, z0, z1, top, minY] = r;
    for (let x = x0; x <= x1 + 1e-6; x += STEP) for (let z = z0; z <= z1 + 1e-6; z += STEP) {
      const d = g.physics.castRay({ x, y: top, z }, { x: 0, y: -1, z: 0 }, top + 1, g.chairBody); if (d === null || d < 0.05) continue;
      const y = top - d; if (y < minY - 0.1) continue;
      // Room for the chair? A point inside a prop or against a wall is not a place you can be.
      let tight = false; for (let a = 0; a < 8 && !tight; a++) for (const h of [0.5, 1.0]) { const t = g.physics.castRay({ x, y: y + h, z }, { x: Math.sin(a * Math.PI / 4), y: 0, z: Math.cos(a * Math.PI / 4) }, 0.42, g.chairBody); if (t !== null) tight = true; }
      if (tight || y + 1.4 > top + 1.4) continue;
      tested++; let best = 0;
      for (let k = 0; k < 8 && best < 4; k++) {
        const yaw = k * Math.PI / 4; H.clear(); H.place(x, y + 0.72, z, yaw, 0); H.step(6); const s = H.pos(), sx = s.x, sz = s.z; H.down('KeyW');
        for (let i = 0; i < 180 && best < 4; i++) { if (i === 60) H.down(k % 2 ? 'KeyA' : 'KeyD'); if (i === 110) { H.up('KeyA'); H.up('KeyD'); } H.step(); const p = H.pos(); best = Math.max(best, Math.hypot(p.x - sx, p.z - sz)); }
        H.releaseAll();
      }
      if (best < 4) traps.push([+x.toFixed(1), +y.toFixed(2), +z.toFixed(1), +best.toFixed(1)]);
    }
    return { tested, traps };
  }, { r, STEP });
  all[name] = res; console.log(`${name.padEnd(10)} ${res.traps.length} / ${res.tested} trapped  ${JSON.stringify(res.traps.slice(0, 24))}`);
}
if (errors.length) console.log('PAGE ERRORS', errors);
if (OUT) writeFileSync(OUT, JSON.stringify(all, null, 1));
await close();
