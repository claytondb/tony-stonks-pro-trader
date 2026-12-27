#!/usr/bin/env node
/**
 * VANTAGES — the polish rubric's fixed-vantage screenshots, at player height, same places every
 * time, each through the game's real frame (env rig centred, HUD on, post on).
 *
 *   node tools/vantages.mjs --out shots/before [--only spawn,pool] [--level ch1_office]
 *   TSP_ROOT=../baseline node tools/vantages.mjs --out shots/before
 *
 * Also prints, per shot: draw calls / triangles for the whole frame, % of the 3D view that is
 * blown (>= 250 in all channels) and % crushed (<= 6) — evidence for "blown-out" and "murk".
 */
import { openGame } from './lib-page.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const OUT = arg('out', 'shots/vantages'); const ONLY = arg('only') ? arg('only').split(',') : null;
mkdirSync(OUT, { recursive: true });

/** x, y, z = chair centre at the START; yaw; speed; frames ridden with W held before the shot. */
export const VANTAGES = [
  { n: '01-spawn', spawn: true, f: 30 },
  { n: '02-first-push', spawn: true, f: 90, keys: ['KeyW'] },
  { n: '03-midline-atrium', p: [2, 0.75, -9, -0.5], v: 11, f: 20, keys: ['KeyW'] },
  { n: '04-qp-row', p: [4, 0.75, -6, Math.PI], v: 9, f: 12, keys: ['KeyW'] },
  { n: '05-wellness-entrance', p: [12, 0.75, -3.5, Math.PI / 2], v: 8, f: 15, keys: ['KeyW'] },
  { n: '06-server-entrance', p: [-12, 0.75, -3.5, -Math.PI / 2], v: 8, f: 15, keys: ['KeyW'] },
  { n: '07-pool-from-deck', p: [41, 3.15, 11.8, Math.PI], v: 0, f: 40 },
  { n: '08-pool-in-bowl', p: [41, 0.75, 2, Math.PI], v: 10, f: 14, keys: ['KeyW'] },
  { n: '09-server-aisle', p: [-41, 0.75, 8, Math.PI], v: 8, f: 15, keys: ['KeyW'] },
  { n: '10-server-outer-aisle', p: [-35.5, 0.75, -2, Math.PI], v: 6, f: 10, keys: ['KeyW'] },
  { n: '11-mezzanine', p: [16, 4.95, 12, -Math.PI / 2], v: 8, f: 15, keys: ['KeyW'] },
  { n: '12-mezz-drop-kicker', p: [13.5, 4.95, 17, Math.PI], v: 6, f: 10, keys: ['KeyW'] },
  { n: '13-under-mezzanine', p: [-12, 0.75, 6, 0.3], v: 6, f: 12, keys: ['KeyW'] },
  { n: '14-kicker-approach', p: [-8, 0.75, -16.8, 1.309], v: 7, f: 8, keys: ['KeyW'] },
  { n: '15-vert-air', p: [5.65, 0.75, -14, Math.PI], v: 13, until: 'vertAir', extra: 18, f: 120, keys: ['KeyW'] },
  { n: '16-grind', p: null, custom: 'grind', f: 40 },
  { n: '17-wellness-corridor', p: [24.2, 0.9, -3.5, Math.PI / 2], v: 8, f: 14, keys: ['KeyW'] },
  { n: '18-server-corridor', p: [-24.2, 0.75, -3.5, -Math.PI / 2], v: 8, f: 14, keys: ['KeyW'] },
  { n: '19-character-side', p: [2, 0.75, -9, -0.5], v: 9, f: 24, keys: ['KeyW'], cam: 'side' },
  { n: '20-lounge-corner', p: [10, 0.75, 12, 0.85], v: 4, f: 10, keys: ['KeyW'] },
];

if (import.meta.url === `file://${process.argv[1]}`) {
  const { page, errors, close } = await openGame({ level: arg('level', 'ch1_office'), width: 1280, height: 720 });
  const report = {};
  if (arg('eval')) await page.evaluate((c) => { new Function('g', c)(window.__H.g); }, arg('eval'));   // try a look without a rebuild
  for (const v of VANTAGES) {
    if (ONLY && !ONLY.some((o) => v.n.includes(o))) continue;
    const info = await page.evaluate((v) => {
      const H = window.__H, g = H.g;
      H.clear();
      if (v.spawn) { g.loadLevel(g.currentLevelId); H.step(5); }
      else if (v.custom === 'grind') {
        // The long atrium rail: approach alongside, hold E.
        const r = g.grindSystem.getRails().filter((q) => q.height < 1 && q.height > 0.7 && Math.abs(q.start.x) < 20 && q.length > 10)[0];
        const d = r.direction.clone(); d.y = 0; d.normalize();
        H.place(r.start.x + d.x * 0.5 - d.z * 0.8, 0.75, r.start.z + d.z * 0.5 + d.x * 0.8, Math.atan2(d.x, d.z), 9);
        H.down('KeyW'); H.step(2); H.down('KeyE');
      } else { H.place(v.p[0], v.p[1], v.p[2], v.p[3], v.v); H.step(1); H.place(v.p[0], v.p[1], v.p[2], v.p[3], v.v); g.cameraController.snap?.(); }
      for (const k of v.keys ?? []) H.down(k);
      let extra = v.extra ?? 0, seen = !v.until;
      for (let i = 0; i < v.f; i++) {
        H.step(1);
        if (v.until && !seen && g[v.until] && !g.playerState.isGrounded) seen = true;
        if (v.until && seen && --extra <= 0) break;
      }
      if (v.cam === 'side') {
        const p = g.chair.position, y = H.yaw() + 2.2;
        g.camera.position.set(p.x + Math.sin(y) * 3.2, p.y + 0.9, p.z + Math.cos(y) * 3.2); g.camera.lookAt(p.x, p.y + 0.35, p.z);
      }
      const r = H.renderFrame(); for (let i = 0; i < +(new URLSearchParams(location.hash.slice(1)).get('settle') ?? 12); i++) H.renderFrame();   // the mirror and the grade ease in
      const p = H.pos();
      return { ...r, pos: [p.x, p.y, p.z].map((q) => +q.toFixed(2)), speed: +Math.hypot(H.vel().x, H.vel().z).toFixed(1) };
    }, v);
    await page.waitForTimeout(350);
    const png = await page.screenshot({ path: `${OUT}/${v.n}.png`, timeout: 120000 });
    // Exposure stats on the world only (no HUD): read back the canvas.
    const ex = await page.evaluate(async (b64) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
      const c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 320, 180);
      const d = x.getImageData(0, 0, 320, 180).data; let blown = 0, crushed = 0, n = 0, lum = 0;
      for (let i = 0; i < d.length; i += 4) { n++; const m = Math.min(d[i], d[i + 1], d[i + 2]), M = Math.max(d[i], d[i + 1], d[i + 2]); if (m >= 247) blown++; if (M <= 14) crushed++; lum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; }
      return { blown: +(100 * blown / n).toFixed(1), crushed: +(100 * crushed / n).toFixed(1), lum: Math.round(lum / n) };
    }, png.toString('base64'));
    report[v.n] = { ...info, ...ex };
    console.log(v.n, JSON.stringify(report[v.n]));
  }
  writeFileSync(`${OUT}/report.json`, JSON.stringify({ errors, report }, null, 1));
  if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 5));
  await close();
}
