#!/usr/bin/env node
/**
 * GETAWAY — the shape of a level, played by the numbers. In every level with a way out: it is shut and throws him back, the jobs can all
 * be done with things that are there, doing them opens it, and the arrow knows the way from the start. Then: the last picture is never
 * twice the same, traffic never touches him, security is after him the whole time and hardly ever gets him, and a wall is not a fall.
 *   node tools/getaway.mjs [LEVEL …]
 */
import { openGame } from './lib-page.mjs';
const LEVELS = process.argv.slice(2).length ? process.argv.slice(2) : ['ch1_garage', 'story_1_office', 'story_2_stairwell', 'story_3_lobby', 'story_4_highway', 'story_5_home', 'story_6_forest', 'story_7_trainyard', 'story_8_rooftops', 'story_9_finale'];
const { page, errors, close } = await openGame(); let bad = 0; const row = (n, ok, note) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${JSON.stringify(note)}`); };
const load = (id) => page.evaluate((id) => { const H = window.__H, g = H.g; H.releaseAll(); g.loadLevel(id); g.isRunning = false; g.isPaused = false; g.dialogueBox?.hide?.(); H.step(3); }, id);
for (const id of LEVELS) {
  await load(id);
  const r = await page.evaluate(() => {
    const H = window.__H, g = H.g, w = g.getaway, e = w.exit, f = g.gate.root.position, o = { jobs: w.jobs.map((j) => `${j.kind}:${j.need}`).join(' ') }, start = g.chair.position.clone(); g.police.clear();
    for (let i = 0; i < 1200 && !g.wayOut.grow(60); i++); o.way = Math.round(g.wayOut.metres(start)); o.spots = g.wayOut.size;
    // Everything a job asks him to collect is on the way-out's map of the floor: he can get from there to the exit, so he can get there.
    H.place(e.center[0], f.y + 0.72, e.center[2], 0, 8); H.step(4); o.shut = !g.goals.finished && g.session === 'running'; H.step(40); const p = H.pos(); o.back = w.oneWay ? Math.hypot(p.x - start.x, p.z - start.z) < 14 : Math.hypot(p.x - e.center[0], p.z - e.center[2]) > e.radius * 0.9;
    for (const s of w.places) { const c = g.collectibles.find((q) => Math.abs(q.position.x - s[0]) < 0.01 && Math.abs(q.position.z - s[2]) < 0.01 && !q.taken); if (c) { H.place(c.position.x, c.position.y, c.position.z, 0, 0); H.step(1); } }
    H.place(start.x, start.y, start.z, 0, 0); H.step(2); for (const s of g.goals.smashTargets) w.smashed(s.id); for (let i = 0; i < 9; i++) w.ground(); w.landed(5000); H.step(2); o.left = w.left; o.open = w.open;
    H.step(40); o.arrow = g.arrow.mesh.scale.x > 0.5; H.place(e.center[0], f.y + 0.72, e.center[2], 0, 1); H.step(3); o.out = g.goals.finished; return o;
  });
  // Dropped anywhere inside the shut ring, he is out of it in five seconds.
  const stuck = await page.evaluate((id) => { const H = window.__H, g = H.g; g.loadLevel(id); g.isRunning = false; g.isPaused = false; g.police.clear(); H.step(2); g.wayOut.grow(99999); if (g.getaway.oneWay) return []; const e = g.getaway.exit, f = g.gate.root.position, out = [];
    for (let i = 0; i < 16; i++) { const a = i * 2.4, q = e.radius * Math.sqrt((i % 8) / 8), x = e.center[0] + Math.sin(a) * q, z = e.center[2] + Math.cos(a) * q, u = g.physics.castRayNormal({ x, y: f.y + 1.6, z }, { x: 0, y: -1, z: 0 }, 4, undefined, true); if (!u || Math.abs(1.6 - u.toi) > 0.5) continue; H.clear(); H.place(x, f.y + 2.32 - u.toi, z, a, 0); H.down('KeyW'); H.step(300); H.up('KeyW'); const p = H.pos(); if (Math.hypot(p.x - e.center[0], p.z - e.center[2]) < e.radius) out.push([x, z]); } return out; }, id); r.stuck = stuck.length;
  row(id, !r.stuck && r.shut && r.back && r.left === 0 && r.open && r.arrow && r.out && r.way > 0, r);
}
if (LEVELS.includes('story_4_highway')) {
  await load('story_4_highway');
  const t = await page.evaluate(() => { const H = window.__H, g = H.g; g.police.clear(); let hits = 0, dodges = 0, falls = 0, worst = 9, slow = 99; const s = g.dodge.step.bind(g.dodge); const cars = g.officeInterior.traffic.cars; const off = g.score.addTrick.bind(g.score); g.score.addTrick = (q) => { if (q.id === 'near_miss') dodges++; return off(q); };
    for (let i = 0; i < 90; i++) { const a = (i * 2.399) % 6.283, x = i % 3 === 0 ? 5.5 + Math.sin(i) * 3 : i % 2 ? -0.5 + 12 * (i % 4 > 1) : 12; H.clear(); H.place(i % 2 ? 12.6 : 1.7, 0.75, -60 + (i * 13.7) % 110, i % 2 ? -1.57 + Math.sin(a) : i % 4 ? 1.57 + Math.cos(a) : 0, 13); if (i % 5 === 0) H.down('Space');
      for (let k = 0; k < 150; k++) { H.step(1); if (k === 12) H.up('Space'); const p = H.pos(); if (k > 6) for (const c of cars) { const dx = Math.abs(p.x - c.x) - c.hw, dz = Math.abs(p.z - c.z) - c.hl; if (p.y - 0.7 < c.h - 0.1 && Math.max(dx, dz) < 0.3) hits++; } if (g.bailRecovery > 0) { falls++; g.bailRecovery = 0; } } }
    return { hits, dodges, falls }; });
  row('traffic never touches him', t.hits === 0 && t.dodges > 20 && t.falls < 4, t);
}
await load('story_3_lobby');
const c = await page.evaluate(() => { const H = window.__H, g = H.g; g.gameplay.autoPush = true; const n = { dive: 0, pratfall: 0, stunned: 0, caught: 0, spotted: 0 }; g.police.on((e) => { if (e.type in n) n[e.type]++; }); let near = 0, close = 0, air = 0, top = 0, N = 60 * 90;
  for (let i = 0; i < N; i++) { const k = i % 260; if (k === 0) H.down(i % 520 ? 'KeyA' : 'KeyD'); if (k === 45) H.releaseAll(); H.step(1); const d = g.police.nearestDistance; if (d < 14) near++; if (d < 5) close++; for (const o of g.police.officers) { if (o.air) air++; if (o.state === 'chasing') top = Math.max(top, o.speedNow); } } H.releaseAll(); g.gameplay.autoPush = false; return { ...n, near: +(near / N).toFixed(2), close: +(close / N).toFixed(2), airSteps: air, top: +top.toFixed(1) }; });
row('security: always there, always falling over, hardly ever gets him', c.near > 0.5 && c.dive + c.pratfall > 12 && c.caught <= 2 && c.airSteps > 100, c);
await load('ch1_office');
const w = await page.evaluate(() => { const H = window.__H, g = H.g; g.police.clear(); let falls = 0; for (let i = 0; i < 24; i++) { H.clear(); H.place(-6, 0.75, -8, i * 0.26, 14); g.score.addTrick({ id: 'x', name: 'x', basePoints: 100, kind: 'flip' }); for (let k = 0; k < 90; k++) { H.step(1); if (g.bailRecovery > 0) { falls++; break; } } } return { falls }; });
row('riding into things is a bump, not a fall', w.falls <= 1, w);
const fin = await page.evaluate(async () => { const { g } = window.__H, seen = new Set(); let stopped = 0, reach = 9; const H = window.__H; const raf = window.requestAnimationFrame; g.loadLevel('story_5_home'); g.isRunning = false; g.isPaused = false; H.step(3); const draw = g.render; g.render = () => {};
  for (let i = 0; i < 12; i++) { g.endFinale(); if (!g.startFinale()) return { no: true }; window.requestAnimationFrame = () => 0; g.isRunning = true; for (let k = 0; k < 26; k++) { g.lastTime = performance.now() - 50; g.loop(performance.now()); } g.isRunning = false; window.requestAnimationFrame = raf; const f = g.finale, card = document.querySelector('.finale-card'); if (f.stopped && card) stopped++; reach = Math.min(reach, f.reach); seen.add([JSON.stringify(f.face), f.pose.trick, f.film.name, card?.querySelector('h1').textContent].join('|')); }
  g.endFinale(); g.render = draw; return { shots: seen.size, stopped, tidy: !document.querySelector('.finale-card') && !g.renderer.domElement.style.filter, reach }; });
row('the last picture is different every time', fin.shots === 12 && fin.stopped === 12 && fin.tidy, fin);
if (errors.length) { bad++; console.log(errors.slice(0, 4)); } await close(); process.exit(bad ? 1 : 0);
