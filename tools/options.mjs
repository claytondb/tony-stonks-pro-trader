#!/usr/bin/env node
/**
 * OPTIONS — each gameplay option does what its label says, tested by playing, and the screen itself
 * works from the main menu and from pause.   node tools/options.mjs [--shots DIR]
 */
import { openGame } from './lib-page.mjs';
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? null : process.argv[i + 1]; };
const { page, errors, close } = await openGame(arg('shots') ? { width: 1280, height: 720 } : {});
let bad = 0; const row = (name, ok, note = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${note}`); };
const r = await page.evaluate(() => {
  const H = window.__H, g = H.g, out = {}; g.police?.clear?.();
  const base = { ...g.gameplay }, set = (p) => g.setGameplay({ ...base, ...p });
  const reset = () => { H.clear(); g.controls.resetTransientState(); g.score.resetCombo?.(); g.bailRecovery = 0; g.lastBailTime = -9; H.place(2, 0.75, 2, 0, 0); H.step(60); g.bailRecovery = 0; };
  // Lean one way on the longest low rail and do nothing about it.
  const rail = [...g.grindSystem.getRails()].filter((q) => q.height < 1.6).sort((a, b) => b.length - a.length)[0], v = rail.direction.clone(); v.y = 0; v.normalize();
  const lean = () => { reset(); const b0 = g.score.getRunSummary().bails; H.place(rail.start.x + v.x, rail.start.y + 0.5, rail.start.z + v.z, Math.atan2(v.x, v.z), 5); g.playerState.isGrounded = false; g.playerState.isAirborne = true; H.step(1); H.down('KeyE'); H.step(2); H.up('KeyE'); H.down('KeyA'); let n = 0; while (g.playerState.isGrinding && n < 600) { H.step(1); n++; } H.releaseAll(); H.step(10); return { s: +(n / 60).toFixed(2), bails: g.score.getRunSummary().bails - b0 }; };
  // Land with the grab still held.
  const heldGrab = () => { reset(); const b0 = g.score.getRunSummary().bails; H.place(2, 2.6, 2, 0, 6); g.playerState.isGrounded = false; g.playerState.isAirborne = true; H.step(2); H.down('KeyR'); H.step(70); H.releaseAll(); H.step(40); return { bails: g.score.getRunSummary().bails - b0, open: g.score.isOpen, down: g.bailRecovery > 0 }; };
  set({}); out.lean = lean(); out.grab = heldGrab(); out.meter0 = g.specialMeter;
  set({ perfectBalance: true }); out.leanPerfect = lean();
  set({ noBails: true }); out.leanNoBail = lean(); out.grabNoBail = heldGrab();
  set({ alwaysSpecial: true }); H.step(3); out.special = g.playerState.hasSpecial;
  g.specialMeter = 0; H.step(3); out.specialAgain = g.playerState.hasSpecial; out.assisted = g.getRunDetails().assisted;
  // Camera distance, rolling straight.
  for (const c of ['near', 'medium', 'far']) { set({ camera: c }); reset(); H.place(2, 0.75, 2, 0, 9); H.down('KeyW'); H.step(70); const p = H.pos(), q = g.camera.position; out[c] = +Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z).toFixed(2); H.releaseAll(); }
  set({});
  // Break out: up a quarter pipe, with and without the button.
  const vert = (press) => { reset(); H.place(6, 0.72, -14, Math.PI, 13); H.step(1); H.down('KeyW'); let up = null, i = 0; const tr = []; for (; i < 240; i++) { H.step(1); if (g.vertAir && up === null) { up = i; H.up('KeyW'); if (press) { H.step(6); H.down('KeyX'); H.step(2); H.up('KeyX'); } } if (up !== null && !g.playerState.isGrounded && i % 6 === 0) { const p = H.pos(), w = H.vel(); let e = H.yaw() - Math.atan2(w.x, w.z); e = Math.atan2(Math.sin(e), Math.cos(e)); tr.push([p.y.toFixed(1), p.z.toFixed(1), Math.round(e * 57.3)].join('/')); } if (up !== null && g.playerState.isGrounded) break; } const p = H.pos(), w = H.vel(); const res = { took: up, z: +p.z.toFixed(1), y: +p.y.toFixed(2), slope: Math.round(g.surfaceAngle), speed: +Math.hypot(w.x, w.z).toFixed(1), tr }; H.step(40); res.after = +Math.hypot(H.vel().x, H.vel().z).toFixed(1); res.bailed = g.bailRecovery > 0; H.releaseAll(); return res; };
  out.vert = vert(false); out.breakOut = vert(true);
  return out;
});
row('leaning without correcting tips you off a rail', r.lean.bails === 1, JSON.stringify(r.lean));
row('perfect balance: the same lean stays on', r.leanPerfect.bails === 0 && r.leanPerfect.s > r.lean.s, JSON.stringify(r.leanPerfect));
row('no bails: the same lean costs nothing', r.leanNoBail.bails === 0, JSON.stringify(r.leanNoBail));
row('a grab held into the floor is a bail', r.grab.bails === 1, JSON.stringify(r.grab));
row('no bails: it is a landing', r.grabNoBail.bails === 0 && !r.grabNoBail.down, JSON.stringify(r.grabNoBail));
row('special always ready, and again after it is spent', r.special && r.specialAgain);
row('the run is marked as assisted', r.assisted === true);
row('camera near < medium < far', r.near < r.medium && r.medium < r.far, `${r.near} / ${r.medium} / ${r.far} m`);
row('a plain vert air comes back into the ramp', r.vert.slope > 20, JSON.stringify(r.vert));
row('break out lands on the floor, rolling, upright', r.breakOut.slope < 10 && r.breakOut.after > 4 && !r.breakOut.bailed && Math.abs(+r.breakOut.tr.at(-1).split('/')[2]) < 15, JSON.stringify(r.breakOut));
// The screen, from pause and back.
const S = arg('shots');
const ui = await page.evaluate(async () => {
  const s = window.gameState, wait = (ms) => new Promise((q) => setTimeout(q, ms)), q = (x) => document.querySelector(x), o = {};
  s.setState('playing'); s.pauseGame(); await wait(50); q('[data-action="options"]').click(); await wait(100);
  o.open = s.getState(); q('[data-tab="controls"]').click(); q('[data-play="keys"][data-v="arrows"]').click();
  o.keys = window.game.gameplay.keys; o.saved = JSON.parse(localStorage.getItem('tony-stonks-settings')).gameplay.keys; o.bg = q('#persistent-bg').style.display;
  q('[data-play="keys"][data-v="letters"]').click(); return o;
});
row('Options opens from pause and applies at once', ui.open === 'options' && ui.keys === 'arrows' && ui.saved === 'arrows' && ui.bg === 'none', JSON.stringify(ui));
// Seen and clickable, not merely present: a style elsewhere once hid every row while the clicks above still worked.
const blind = await page.evaluate(async () => { const bad = []; for (const t of ['player', 'controls', 'keys', 'assists', 'graphics']) { document.querySelector(`[data-tab="${t}"]`).click(); await new Promise((q) => setTimeout(q, 350)); const all = [...document.querySelectorAll(`[data-panel="${t}"] button, [data-panel="${t}"] input`)]; if (!all.length) bad.push(`${t}: nothing`); for (const e of all) { const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); let o = 1; for (let n = e; n; n = n.parentElement) o *= +getComputedStyle(n).opacity; if (o < 0.9 || !(hit === e || e.contains(hit))) bad.push(`${t}: ${e.textContent || e.id}`); } } return bad; });
row('every option can be seen and clicked', !blind.length, blind.slice(0, 6).join(' | '));
// Moving a key moves it in play, swaps with whatever had it, and survives a reload of the settings.
const moved = await page.evaluate(async () => { const q = (x) => document.querySelector(x), wait = () => new Promise((r) => setTimeout(r, 60)), press = (code) => document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true })), kb = () => window.game.controls.getBindings().keyboard;
  q('[data-tab="keys"]').click(); q('[data-key="flip"]').click(); press('KeyG'); await wait(); const a = kb().flip.join(); q('[data-key="flip"]').click(); press('KeyE'); await wait(); const b = [kb().flip.join(), kb().grind.join()], saved = JSON.parse(localStorage.getItem('tony-stonks-settings')).gameplay.custom, still = window.gameState.getState();
  q('[data-key="flip"]').click(); press('Escape'); await wait(); const esc = window.gameState.getState(); q('#keys-reset').click(); return { a, b, saved, still, esc, back: [kb().flip.join(), kb().grind.join()] }; });
row('a key can be moved, swapped and put back', moved.a === 'KeyG' && moved.b.join() === 'KeyE,KeyG' && moved.saved.grind === 'KeyG' && moved.esc === 'options' && moved.back.join() === 'KeyQ,KeyE', JSON.stringify(moved));
if (S) for (const t of ['player', 'controls', 'keys', 'assists', 'graphics']) { await page.evaluate((t) => document.querySelector(`[data-tab="${t}"]`).click(), t); await page.waitForTimeout(400); await page.screenshot({ path: `${S}/opt-${t}.png` }); }
await page.keyboard.press('Escape'); row('Escape goes back to the paused game', (await page.evaluate(() => window.gameState.getState())) === 'paused');
if (S) await page.screenshot({ path: `${S}/pause.png` });
if (errors.length) { bad++; console.log(errors); }
await close(); process.exit(bad ? 1 : 0);
