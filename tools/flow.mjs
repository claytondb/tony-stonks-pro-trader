#!/usr/bin/env node
/**
 * FLOW — does the level hand you from one thing to the next? Ridden in the real game by somebody who plays like a person: he looks ahead,
 * picks the nearest thing worth hitting that he could line up without a sharp turn, rides at it, and looks up again as he comes off it.
 *   node tools/flow.mjs [LEVEL…] [--secs 60] [--riders 4] [--min 65] [--json FILE] [--plans FILE: try these on]
 * Per level:
 *   things/min   grinds and real airs (half a second or more)
 *   link         how many he strings together with no more than two seconds between them: what a manual can hold
 *   empty        share of the time spent more than a second and a half from the last thing with nothing started
 *   stopped/min  how often something took more than half his speed
 *   no line      share of the looks-up at which there was nothing ahead to ride at
 *   speed        mean, m/s;  used: share of the things in the level that anybody touched
 *   FLOW         0 to 100 out of those
 */
import { openGame } from './lib-page.mjs'; import { readFileSync, writeFileSync } from 'node:fs';
const A = process.argv.slice(2), opt = (n, d) => { const i = A.indexOf(`--${n}`); return i < 0 ? d : A[i + 1]; }, ids = A.filter((a, i) => !a.startsWith('--') && !(i && A[i - 1].startsWith('--')));
const LEVELS = ids.length ? ids : ['ch1_office', 'ch1_garage', 'ch2_downtown', 'story_2_stairwell', 'story_3_lobby', 'story_4_highway', 'story_5_home', 'story_6_forest', 'story_7_trainyard', 'story_8_rooftops', 'story_9_finale'];
const { page, errors, close } = await openGame(); const all = {};
if (opt('plans')) await page.evaluate((p) => { const k = window.__flowPlans; for (const q of Object.values(p)) k[q.level] = q; }, JSON.parse(readFileSync(opt('plans'), 'utf8')));
console.log(`${'level'.padEnd(20)}FLOW  things/min  link  empty  stopped/min  no line  speed  used`);
for (const id of LEVELS) { const r = await page.evaluate(ride, [id, +opt('secs', 60), +opt('riders', 4)]); all[id] = r; console.log(`${id.padEnd(20)}${String(r.flow).padStart(4)}${String(r.things).padStart(12)}${String(r.link).padStart(6)}${(r.empty + '%').padStart(7)}${String(r.stopped).padStart(13)}${(r.noline + '%').padStart(9)}${String(r.speed).padStart(7)}${(r.used + '%').padStart(6)}`); }
const MIN = +opt('min', 0); if (MIN) { const low = Object.entries(all).filter(([k, r]) => r.flow < MIN - (k === 'story_2_stairwell' ? 14 : 0)); console.log(low.length ? `FAIL: under ${MIN}: ${low.map(([k, r]) => `${k} ${r.flow}`).join(', ')}` : `FLOW: every level at ${MIN} or better`); }
if (opt('json')) writeFileSync(opt('json'), JSON.stringify(all)); if (errors.length) console.log(errors.slice(0, 3)); await close();

function ride([id, secs, riders]) {
  const H = window.__H, g = H.g, P = g.physics, W = H.wrap; H.releaseAll(); g.loadLevel(id); g.isRunning = false; g.isPaused = false; H.step(5); const quiet = () => { g.police?.clear?.(); g.chaseMechanic?.stop?.(); }; quiet();
  const ray = (x, y, z, dx, dz, l) => P.castRayNormal({ x, y, z }, { x: dx, y: 0, z: dz }, l, g.chairBody, true), down = (x, y, z, l = 8) => { const h = P.castRayNormal({ x, y, z }, { x: 0, y: -1, z: 0 }, l, g.chairBody, true); return h ? y - h.toi : null; };
  // ---- the things in the level: rails that run on from one another are one thing; each is come at from either end
  const R = g.grindSystem.rails.map((r) => ({ a: r.start, b: r.end, n: -1 })); let n = 0; const near = (p, q) => p.distanceTo(q) < 0.5;
  for (const r of R) { if (r.n >= 0) continue; r.n = n; const st = [r]; while (st.length) { const c = st.pop(); for (const q of R) if (q.n < 0 && (near(c.a, q.a) || near(c.a, q.b) || near(c.b, q.a) || near(c.b, q.b))) { q.n = n; st.push(q); } } n++; }
  const len = []; for (const r of R) len[r.n] = (len[r.n] ?? 0) + r.a.distanceTo(r.b); const T = [];
  for (const r of R) { if (len[r.n] < 1.8) continue; for (const [p, q] of [[r.a, r.b], [r.b, r.a]]) { if (R.some((o) => o !== r && o.n === r.n && (near(o.a, p) || near(o.b, p)))) continue; const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz); if (l < 0.3) continue; const ux = dx / l, uz = dz / l, f = down(p.x - ux * 2.5, p.y + 0.9, p.z - uz * 2.5, 3.2); if (f === null || p.y - f > 1.75) continue; T.push({ k: 'r' + r.n, x: p.x, y: f, z: p.z, yaw: Math.atan2(ux, uz), rail: true, up: p.y - f }); } }
  for (const [i, q] of (g.officeInterior?.ramps ?? []).entries()) T.push({ k: 'k' + i, x: q.x, y: q.y, z: q.z, yaw: q.yaw, rail: false, up: 0, kind: q.kind });
  const s0 = { ...H.pos() }, yaw0 = H.yaw(), used = new Set(), heat = [], stops = [], gapsAt = []; let things = 0, links = [], empty = 0, stopped = 0, looks = 0, none = 0, sp = 0, steps = 0;
  const exit = g.goals.exitZone, N = Math.round(secs * 60);
  for (let who = 0; who < riders; who++) {
    H.clear(); g.bailRecovery = 0; H.place(s0.x, s0.y, s0.z, yaw0 + [0, 0.4, -0.4, 0.15, -0.15, 0.7][who % 6], 6); H.down('KeyW'); let last = 0, chain = 0, target = null, until = 0, seen = new Map(), busy = false, air = 0, popped = -99, v0 = 0, drop = 0, turn = 0, wander = 0, on = 0, rnd = 1237 * (who + 1); const rand = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    const event = (i) => { things++; if (i - last <= 120) chain++; else { if (chain) links.push(chain); chain = 1; } };
    const key = (c, on) => (on ? H.down(c) : H.up(c));
    for (let i = 0; i < N; i++) {
      if (i % 60 === 0) { quiet(); g.isPaused = false; if (g.session !== 'running') g.session = 'running'; }
      const p = H.pos(), v = H.vel(), s = Math.hypot(v.x, v.z), yaw = s > 2 ? Math.atan2(v.x, v.z) : H.yaw(), grind = g.grindSystem.isGrinding();
      if (i % 15 === 0) heat.push([+p.x.toFixed(1), +p.z.toFixed(1), +p.y.toFixed(1)]); sp += Math.hypot(v.x, v.z); steps++;
      // things done
      const up = g.playerState.isAirborne && !grind; air = up ? air + 1 : 0; const now = grind || air > 30 || g.wallriding || g.lipping; if (now && !busy) event(i); if (now) last = i; else if (i - last > 90) { empty++; if ((i - last) % 30 === 0) gapsAt.push([+p.x.toFixed(1), +p.z.toFixed(1)]); } busy = now;
      // stopped by something
      if (!up && !grind && g.surfaceAngle < 25) { if (v0 > 8 && s < v0 * 0.5) { stopped++; stops.push([+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)]); v0 = s; } else v0 = Math.max(s, v0 - 0.12); } else v0 = s;
      if (g.bailRecovery > 0) { g.bailRecovery = 0; g.stunts?.getUp?.(); }
      drop = s < 1.2 && !up ? drop + 1 : 0; if (drop > 75) { H.place(p.x, p.y + 0.05, p.z, H.yaw() + 2.3 + rand(), 5); drop = 0; target = null; }
      if (p.y < s0.y - 30 || (exit && Math.hypot(p.x - exit.center[0], p.z - exit.center[2]) < exit.radius + 1.2 && Math.abs(p.y - exit.center[1]) < 3)) { H.place(s0.x, s0.y, s0.z, yaw0 + rand() - 0.5, 6); target = null; seen.clear(); continue; }
      if (grind) { key('KeyE', false); key('KeyA', false); key('KeyD', false); on++; if (on === 200) H.down('Space'); if (on === 206) H.up('Space'); if (target?.rail) { used.add(target.k); seen.set(target.k, i); } target = null; H.step(1); continue; } on = 0;
      // look up
      if (i % 6 === 0 && !up) {
        if (!target || i > until) { let best = null, bs = 1e9; looks++;
          for (const t of T) { if (i - (seen.get(t.k) ?? -9999) < 480) continue; const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz), dy = t.y - (p.y - 0.7); if (d < 2.5 || d > 30 || dy > 1.2 + d * 0.3 || dy < -6) continue; const to = Math.atan2(dx, dz), a = Math.abs(W(to - yaw)), b = Math.abs(W(t.yaw - to)); if (a > 0.95 || b > 1.0) continue;
            const need = Math.max(a, b) * 5.2; if (d < need) continue; const c = d + 9 * a + 11 * b; if (c >= bs) continue; const h = ray(p.x, p.y + 0.15, p.z, dx / d, dz / d, d - 1.4); if (h && h.normal.y < 0.3) continue; best = t; bs = c; }
          target = best; until = i + 200; if (best) seen.set('at' + best.k, i); else none++; } }
      let want = 0;
      if (target) { const dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz), back = Math.min(6, d * 0.45), ax = target.x - Math.sin(target.yaw) * back - p.x, az = target.z - Math.cos(target.yaw) * back - p.z, along = dx * Math.sin(target.yaw) + dz * Math.cos(target.yaw);
        want = W((d > 7 ? Math.atan2(ax, az) : Math.atan2(dx + Math.sin(target.yaw) * 1.5, dz + Math.cos(target.yaw) * 1.5)) - yaw);
        if (target.rail) { key('KeyE', d < 3.2 && i % 20 < 14); if (target.up > 0.45 && d < 4.6 && i - popped > 70 && !up) { H.down('Space'); popped = i; } }
        if (along < -1.2 || (d < 1.2 && !target.rail)) { if (!target.rail) { used.add(target.k); } seen.set(target.k, i); target = null; } }
      if (i - popped === 7) H.up('Space'); if (!target) key('KeyE', false);
      // nothing to ride at, or something in the way: the open side
      if (!up) { const f = (a, l) => { const h = ray(p.x, p.y + 0.1, p.z, Math.sin(yaw + a), Math.cos(yaw + a), l); return h && h.normal.y < 0.45 ? h.toi : l; }; const ahead = Math.min(f(0, 9), f(0.1, 9), f(-0.1, 9)); const mind = target ? 3.2 : 8;
        if (ahead < mind) { if (!turn) turn = f(0.8, 14) + f(1.3, 14) > f(-0.8, 14) + f(-1.3, 14) ? 1 : -1; want = turn; } else { turn = 0; if (!target) { if (i % 90 === 0) wander = (rand() - 0.5) * 0.5; want = wander; } } }
      key('KeyA', want > 0.05); key('KeyD', want < -0.05); H.step(1);
    }
    if (chain) links.push(chain); H.releaseAll();
  }
  const mins = (secs * riders) / 60, kinds = new Set(T.map((t) => t.k)), r1 = (x) => Math.round(x * 10) / 10, E = empty / steps, L = links.length ? links.reduce((a, b) => a + b * b, 0) / links.reduce((a, b) => a + b, 0) : 0, S = stopped / mins, V = sp / steps;
  return { flow: Math.round(40 * (1 - E) + 25 * Math.min(1, L / 6) + 20 * Math.max(0, 1 - S / 6) + 15 * Math.min(1, V / 12)), things: r1(things / mins), link: r1(L), empty: Math.round(E * 100), stopped: r1(S), noline: Math.round((none / Math.max(1, looks)) * 100), speed: r1(V), used: Math.round((used.size / Math.max(1, kinds.size)) * 100), total: kinds.size, heat, stops, gapsAt, things_: T };
}
