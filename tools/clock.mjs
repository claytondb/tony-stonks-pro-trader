#!/usr/bin/env node
/**
 * CLOCK — what the player's display actually receives from the fixed-step simulation.
 *
 *   node tools/clock.mjs
 *
 * 1. JUDDER. Drives the real Game.loop with synthetic display timestamps at 60, 75, 120, 144 and
 *    165 Hz while the chair rolls in a straight line, and records where the chair and the camera are
 *    at every render. On a perfect display path every frame moves the same distance; the number is
 *    the frame-to-frame variation of that distance (std / mean) and the share of frames on which
 *    nothing moved at all.
 * 2. TAB-AWAY. Hides the tab for 10 s mid-run and counts how much simulated time the game then
 *    crams into the next second of play. 1.0 is honest; more is a fast-forward.
 */
import { openGame } from './lib-page.mjs';
const { page, errors, close } = await openGame();
const r = await page.evaluate(() => {
  const H = window.__H, g = H.g; g.police?.reset(); g.police = null;
  const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0;
  const rec = []; const render = g.render; g.render = function () { rec.push([g.chair.position.x, g.chair.position.z, g.camera.position.x, g.camera.position.z]); };
  let t = performance.now(); const out = { judder: {} };
  const start = () => { H.clear(); H.place(-14, 0.72, -18.6, Math.PI / 2, 10); H.step(20); H.place(-14, 0.72, -18.6, Math.PI / 2, 10); g.isRunning = true; g.isPaused = false; g.accumulator = 0; g.lastTime = t; };
  for (const hz of [60, 75, 120, 144, 165]) {
    start(); for (let i = 0; i < hz * 0.3; i++) { t += 1000 / hz; g.loop(t); } rec.length = 0;
    for (let i = 0; i < hz * 0.9; i++) { t += 1000 / hz; g.loop(t); }
    const stat = (a, b) => { const d = []; for (let i = 1; i < rec.length; i++) d.push(Math.hypot(rec[i][a] - rec[i - 1][a], rec[i][b] - rec[i - 1][b])); const m = d.reduce((x, y) => x + y, 0) / d.length; const s = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / d.length); return { variation: +(s / m).toFixed(3), frozenFrames: +(d.filter((q) => q < m * 0.05).length / d.length).toFixed(2) }; };
    out.judder[hz + 'Hz'] = { chair: stat(0, 1), camera: stat(2, 3) };
  }
  start(); let steps = 0; const fu = g.fixedUpdate; g.fixedUpdate = function (dt) { steps++; return fu.call(g, dt); };
  for (let i = 0; i < 30; i++) { t += 1000 / 60; g.loop(t); } steps = 0; t += 10000; g.loop(t); if (g.isPaused) { out.autoPaused = true; g.resume?.(); g.lastTime = t; }
  for (let i = 0; i < 60; i++) { t += 1000 / 60; g.loop(t); } out.tabAwaySimSecondsInNextSecond = +(steps / 60).toFixed(2);
  g.fixedUpdate = fu; g.render = render; window.requestAnimationFrame = raf; g.isRunning = false; return out;
});
for (const [k, v] of Object.entries(r.judder)) console.log(`${k.padEnd(6)} chair variation ${String(v.chair.variation).padEnd(6)} frozen ${String(v.chair.frozenFrames).padEnd(5)} | camera variation ${String(v.camera.variation).padEnd(6)} frozen ${v.camera.frozenFrames}`);
console.log('after 10 s in another tab, simulated seconds crammed into the next second:', r.tabAwaySimSecondsInNextSecond);
if (errors.length) console.log('PAGE ERRORS', errors);
await close();
