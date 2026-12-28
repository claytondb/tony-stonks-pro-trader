#!/usr/bin/env node
/**
 * PLAYED SESSION — an autopilot plays real 2-minute runs with real key presses and TRIES EVERY GOAL.
 *
 *   node tools/session.mjs [--areas atrium,pool,server,mezzanine] [--seconds 120] [--out DIR] [--shots]
 *
 * It navigates like a person who knows the level: a nav grid is raycast from the level's own
 * colliders (so a wall that is really there blocks it and a prop that is not solid does not), A*
 * finds the way, and W/A/S/D steer it. For each goal it lines up the feature the way the goal text
 * tells a player to, then commits: ride the kicker, pump the quarter pipe, hold E on the rail.
 *
 * What it reports is what the rubric asks of a played session: which goals are completable, how
 * many tries each took, what happened instead, how long the run-up was, and where time was lost to
 * bails, arrests and dead ends. The police are ON, as they are for the player.
 */
import { openGame } from './lib-page.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const AREAS = arg('areas', 'atrium,pool,server,mezzanine').split(','), SECONDS = +arg('seconds', 120), OUT = arg('out', null);
const SHOTS = process.argv.includes('--shots');
const { page, errors, close } = await openGame({ width: SHOTS ? 1280 : 320, height: SHOTS ? 720 : 180 });
if (OUT) mkdirSync(OUT, { recursive: true });

await page.evaluate(() => {
  const H = window.__H, g = H.g, V = H.V;
  H.step(30);   // the ray queries need a stepped world, and a loaded machine may not have given it one
  // ---------------------------------------------------------------- nav grid ---
  const RES = 0.5, X0 = -49.5, Z0 = -23.5, NX = 198, NZ = 94, N = NX * NZ;
  const TOP = [3.55, 7.0];
  const Y = [new Float32Array(N).fill(NaN), new Float32Array(N).fill(NaN)], COST = [new Float32Array(N), new Float32Array(N)];
  const ray = (x, y, z, dx, dy, dz, m) => g.physics.castRay({ x, y, z }, { x: dx, y: dy, z: dz }, m, g.chairBody);
  for (let l = 0; l < 2; l++) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + i * RES, z = Z0 + j * RES; const d = ray(x, TOP[l], z, 0, -1, 0, l ? 3.6 : 4.5); if (d === null || d < 0.02) continue;
    const y = TOP[l] - d; if (l === 1 && y < 3.55) continue;
    let c = 9; for (let a = 0; a < 8; a++) { const s = Math.sin(a * Math.PI / 4), k = Math.cos(a * Math.PI / 4); for (const h of [0.35, 0.95]) { const t = ray(x, y + h, z, s, 0, k, 2); if (t !== null) c = Math.min(c, t); } }
    if (c < 0.55) continue;
    Y[l][j * NX + i] = y; COST[l][j * NX + i] = c < 0.9 ? 6 : c < 1.4 ? 2 : c < 2 ? 0.6 : 0;
  }
  const near = (x, y, z) => { let b = -1, bd = 1e9; const ci = Math.round((x - X0) / RES), cj = Math.round((z - Z0) / RES); for (let l = 0; l < 2; l++) for (let dj = -5; dj <= 5; dj++) for (let di = -5; di <= 5; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= NX || j >= NZ) continue; const yy = Y[l][j * NX + i]; if (Number.isNaN(yy)) continue; const d = di * di + dj * dj + 30 * (yy - y) ** 2; if (d < bd) { bd = d; b = l * N + j * NX + i; } } return b; };
  H.path = (x0, y0, z0, x1, y1, z1) => {
    const s = near(x0, y0, z0), e = near(x1, y1, z1); if (s < 0 || e < 0) return null;
    const G = new Float64Array(2 * N).fill(Infinity), P = new Int32Array(2 * N).fill(-1); const heap = [];
    const push = (f, n) => { heap.push([f, n]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let a = 2 * i + 1; if (a >= heap.length) break; if (a + 1 < heap.length && heap[a + 1][0] < heap[a][0]) a++; if (heap[i][0] <= heap[a][0]) break; [heap[a], heap[i]] = [heap[i], heap[a]]; i = a; } } return r; };
    const ex = (e % N) % NX, ez = ((e % N) / NX) | 0; const hh = (n) => Math.hypot((n % N) % NX - ex, (((n % N) / NX) | 0) - ez); G[s] = 0; push(hh(s), s);
    while (heap.length) {
      const [, n] = pop(); if (n === e) break; const l = n >= N ? 1 : 0, c = n % N, i = c % NX, j = (c / NX) | 0, y = Y[l][c];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NX || b >= NZ) continue; const m = b * NX + a; for (let L = 0; L < 2; L++) { const yy = Y[L][m]; if (Number.isNaN(yy)) continue; const dy = yy - y; const wing = X0 + a * RES > 33.5;
          // Rolling along, stepping off a drop, or (in the pool only) riding up and out over the lip.
          let ex = 0; if (Math.abs(dy) > (di && dj ? 0.5 : 0.36)) { if (dy < 0 && dy > -4.6) ex = 3; else if (wing && dy > 0 && dy < 1.7) ex = 10; else continue; }
          const ng = G[n] + Math.hypot(di, dj) * (1 + COST[L][m]) + ex; const id = L * N + m; if (ng < G[id] - 1e-6) { G[id] = ng; P[id] = n; push(ng + hh(id), id); } } }
    }
    if (P[e] < 0 && e !== s) return null; const out = []; for (let n = e; n >= 0; n = P[n]) { const c = n % N; out.push([X0 + (c % NX) * RES, Z0 + ((c / NX) | 0) * RES]); if (n === s) break; } return out.reverse();
  };
  H.comp = () => { const seen = new Uint8Array(2 * N), out = []; for (let s0 = 0; s0 < 2 * N; s0++) { if (seen[s0] || Number.isNaN(Y[s0 >= N ? 1 : 0][s0 % N])) continue; const st = [s0]; seen[s0] = 1; let k = 0, bx = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; while (st.length) { const n = st.pop(), l = n >= N ? 1 : 0, c = n % N, i = c % NX, j = (c / NX) | 0, y = Y[l][c]; k++; const x = X0 + i * RES, z = Z0 + j * RES; bx = [Math.min(bx[0], x), Math.max(bx[1], x), Math.min(bx[2], z), Math.max(bx[3], z), Math.min(bx[4], y), Math.max(bx[5], y)]; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= NX || b >= NZ) continue; for (let L = 0; L < 2; L++) { const m = L * N + b * NX + a; if (!seen[m] && !Number.isNaN(Y[L][b * NX + a]) && Math.abs(Y[L][b * NX + a] - y) < 0.4) { seen[m] = 1; st.push(m); } } } } if (k > 30) out.push([k, ...bx.map((v) => +v.toFixed(1))]); } return out.sort((a, b) => b[0] - a[0]); };
  // Smooth a grid path so pure pursuit does not chase stair-steps.
  const smooth = (p) => { for (let k = 0; k < 6; k++) for (let i = 1; i < p.length - 1; i++) { p[i] = [(p[i - 1][0] + 2 * p[i][0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * p[i][1] + p[i + 1][1]) / 4]; } return p; };
  // ---------------------------------------------------------------- driving ---
  const S = H.S = { t: 0, bails: 0, police: 0, idle: 0, log: [], samples: [] };
  let wasBail = 0; const spotted = [];
  // Count by simulated time: the game's own 400 ms bail guard runs on the wall clock, which a fast harness outruns.
  const orig = g.bail.bind(g); let lastB = -9; g.bail = (why, ...r) => { if (S.t - lastB < 0.4) return; lastB = S.t; g.lastBailTime = -1e9; S.bails++; S.why = S.why ?? {}; S.why[why] = (S.why[why] ?? 0) + 1; if (why === 'police') S.police++; const p = H.pos(); S.log.push({ t: +S.t.toFixed(1), ev: 'bail:' + why + (why === 'landing' ? `/${g.balance.state?.mode}/${g.heldGrabId ?? ''}/${g.playerState.isManualing}/${S.lastMan?.toFixed(1)}` : ''), at: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)] }); return orig(why, ...r); };
  const tm = g.balance.tryStartManual.bind(g.balance); g.balance.tryStartManual = (...a) => { const r = tm(...a); if (r) { S.lastMan = S.t; S.mans = (S.mans ?? 0) + 1; } return r; };
  const frame = () => {
    // Hold the balance needle, as a player reading the meter does (reaction ~0.12 s of lead).
    H.step(); S.t += H.DT; const v = H.vel(); if (Math.hypot(v.x, v.z) < 0.8) S.idle += H.DT;
    { const a = !g.playerState.isGrounded && !g.grindSystem.isGrinding(); if (a) S.air = (S.air ?? 0) + 1; else { if (S.air > 20) { const p = H.pos(), q = g.takeoffPos; S.log.push({ t: +S.t.toFixed(1), ev: 'air ' + (S.air / 60).toFixed(2) + 's from ' + [q.x, q.y, q.z].map((v) => v.toFixed(1)), at: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)] }); } S.air = 0; } }
    if (Math.floor(S.t * 4) !== Math.floor((S.t - H.DT) * 4)) { const p = H.pos(); S.samples.push([+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), +Math.hypot(v.x, v.z).toFixed(1)]); }
  };
  let sk = null; const steer = (k) => { if (k === sk) return; if (sk) H.up(sk); if (k) H.down(k); sk = k; };
  const balance = () => { const b = g.balance; if (!b.isActive) return false; const st = b.state; const b01 = b.balance01 - 0.5, vel = (b01 - (S.lb ?? b01)) / H.DT; S.lb = b01; const e = b01 + vel * 0.15; steer(e > 0.06 ? 'KeyA' : e < -0.06 ? 'KeyD' : null); return true; };
  /** Follow points at speed; opts.rail = hold E when a rail is offered; opts.until() ends early. */
  H.follow = (pts, opts = {}) => {
    let i = 0, slow = 0; const max = opts.max ?? 14; const t0 = S.t;
    while (S.t - t0 < max && S.t < S.limit) {
      const p = H.pos(), v = H.vel(), sp = Math.hypot(v.x, v.z), yaw = H.yaw();
      if (opts.until?.()) { steer(null); return 'done'; }
      while (i < pts.length - 1 && Math.hypot(pts[i][0] - p.x, pts[i][1] - p.z) > Math.hypot(pts[i + 1][0] - p.x, pts[i + 1][1] - p.z)) i++;
      const L = 1.8 + sp * 0.32; let k = i; while (k < pts.length - 1 && Math.hypot(pts[k][0] - p.x, pts[k][1] - p.z) < L) k++;
      if (i >= pts.length - 1 && Math.hypot(pts[i][0] - p.x, pts[i][1] - p.z) < 2.2) { steer(null); if (!opts.coast) return 'arrived'; }
      const err = H.wrap(Math.atan2(pts[k][0] - p.x, pts[k][1] - p.z) - yaw); const grind = g.grindSystem.isGrinding();
      if (g.balance.isActive) balance(); else if (g.playerState.isGrounded || !opts.straightAir) steer(err > 0.05 ? 'KeyA' : err < -0.05 ? 'KeyD' : null); else steer(null);
      const cap = opts.speed ?? 11; const bend = Math.abs(err);
      // Brake and push like fingers do: a brake is held at least 0.3 s, and W never lands inside the
      // 250 ms S-then-W window (that gesture is the manual, and a real player does not mean one here).
      const wantBrake = bend > 1.3 && sp > 4;
      if (S.sAt !== undefined) { if (S.t - S.sAt > 0.32 && !wantBrake) { H.up('KeyS'); S.sAt = undefined; } }
      else if (wantBrake && S.t - (S.wAt ?? -9) > 0.28) { H.up('KeyW'); S.wAt = undefined; H.down('KeyS'); S.sAt = S.t; }
      else if (sp < cap && !(bend > 0.6 && sp > 6)) { if (S.wAt === undefined) S.wAt = S.t; H.down('KeyW'); }
      else if (S.wAt !== undefined && S.t - S.wAt > 0.28) { H.up('KeyW'); S.wAt = undefined; }
      if (opts.rail) { const pr = g.grindSystem.probeRail(new V(p.x, p.y, p.z), new V(v.x, v.y, v.z)); if (pr && pr.horizontalDist < 1.7) H.down('KeyE'); else if (!grind) H.up('KeyE'); }
      opts.each?.(p, v, sp);
      frame();
      slow = sp < 0.7 && !(g.bailRecovery > 0) ? slow + H.DT : 0; if (slow > 1.2) { S.log.push({ t: +S.t.toFixed(1), ev: 'stopped', at: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)] }); H.up('KeyW'); H.down('KeyS'); for (let q = 0; q < 50; q++) frame(); H.up('KeyS'); S.sAt = S.wAt = undefined; return 'stuck'; }
    }
    steer(null); return 'timeout';
  };
  H.goto = (x, y, z, dir, L, opts) => {  // arrive at (x,z) travelling along dir, after a straight run of L
    const ax = x - Math.sin(dir) * L, az = z - Math.cos(dir) * L; const p = H.pos();
    let nav = H.path(p.x, p.y - 0.7, p.z, ax, y, az);
    if (!nav) { S.log.push({ t: +S.t.toFixed(1), ev: 'nopath', at: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)] }); const h = H.yaw(); H.follow(H.line(p.x, p.z, h, 8), { max: 1.6 }); const q = H.pos(); nav = H.path(q.x, q.y - 0.7, q.z, ax, y, az); }
    // In a bowl there is no path out along the floor: ride at a wall and press the ride-out button over the lip, as the prompt says.
    for (let k = 0; !nav && k < 5; k++) { H.down('KeyW'); for (let i = 0; i < 240; i++) { if (g.vertAir && !g.playerState.isGrounded) H.down('KeyX'); else H.up('KeyX'); frame(); const q = H.pos(); if (q.y > 2.7 && g.playerState.isGrounded && (g.surfaceAngle ?? 0) < 5) break; } H.up('KeyX'); H.up('KeyW'); const q = H.pos(); nav = H.path(q.x, q.y - 0.7, q.z, ax, y, az); }
    if (!nav) return 'nopath';
    const pts = smooth(nav); const n = Math.ceil(L / 0.5); for (let k = 1; k <= n; k++) pts.push([ax + Math.sin(dir) * L * k / n, az + Math.cos(dir) * L * k / n]);
    return H.follow(pts, { max: 16, ...opts });
  };
  H.line = (x, z, dir, L) => { const o = []; for (let k = 0; k <= L * 2; k++) o.push([x + Math.sin(dir) * k / 2, z + Math.cos(dir) * k / 2]); return o; };
  H.release = () => { steer(null); H.releaseAll(); S.sAt = S.wAt = undefined; };
  H.settle = (n) => { for (let i = 0; i < n; i++) frame(); };
  H.frame = frame;
  H.goalState = () => Object.fromEntries((Array.isArray(g.goals.progress) ? g.goals.progress : g.goals.progress.goals ?? []).map((o) => [o.id, { d: o.description, c: o.current, t: o.target, ok: o.complete }]));
});

// --nocops: is the goal itself clearable? (With the squad on, a miss may just be an arrest.)
if (process.argv.includes('--nocops')) await page.evaluate(() => { const g = window.__H.g; g.police?.reset(); g.police = null; });
const info = await page.evaluate(() => { const g = window.__H.g; return { goals: window.__H.goalState(), gaps: g.goals.gaps, letters: g.goals.letterPlacements, pickups: g.goals.pickupPlacements, rails: g.grindSystem.rails.map((r) => ({ s: r.start.toArray().map((v) => +v.toFixed(1)), e: r.end.toArray().map((v) => +v.toFixed(1)), l: +r.length.toFixed(1) })) }; });
if (OUT) writeFileSync(`${OUT}/goals.json`, JSON.stringify(info, null, 1));
if (process.argv.includes('--comp')) { console.log(JSON.stringify(await page.evaluate(() => window.__H.comp())).replace(/\],/g, '],\n')); await close(); process.exit(0); }
if (process.argv.includes('--info')) { console.log(JSON.stringify(info.goals, null, 1)); console.log(JSON.stringify(info.gaps)); console.log(JSON.stringify(info.letters)); console.log(JSON.stringify(info.pickups)); console.log(info.rails.map((r) => JSON.stringify(r)).join('\n')); }
// --film DIR [--film-to 14]: the first seconds of the run as pictures, seven a second, taken as it is played.
const FILM = arg('film', null);
if (FILM) await page.evaluate((to) => { const H = window.__H, S = H.S, step = H.step; window.__film = []; let n = 0; H.step = (k = 1) => { step(k); if (S.t < to && n++ % 8 === 0) { H.renderFrame(); window.__film.push(document.querySelector('#game-canvas').toDataURL('image/jpeg', 0.85)); } }; }, +arg('film-to', 14));
if (errors.length) console.log('PAGE ERRORS', errors);
export { page, close, errors, info, AREAS, SECONDS, OUT, SHOTS };
if (FILM) { const c0 = close; void c0; const { mkdirSync, writeFileSync } = await import('node:fs'); mkdirSync(FILM, { recursive: true }); const save = async () => { const f = await page.evaluate(() => window.__film); f.forEach((d, i) => writeFileSync(`${FILM}/f${String(i).padStart(3, '0')}.jpg`, Buffer.from(d.split(',')[1], 'base64'))); console.log('film', f.length); }; globalThis.__saveFilm = save; }
if (process.argv.includes('--info')) await close();
else await (await import('./session-plan.mjs')).run({ page, close, errors, info, AREAS, SECONDS, OUT, SHOTS });
