/** The goal attempts for tools/session.mjs: what a player who has read the checklist would try. */
import { writeFileSync } from 'node:fs';
const PI = Math.PI;
const D = (dx, dz) => Math.atan2(dx, dz);
/** Tasks per area. kind drives how the autopilot commits once it is lined up. */
export function plan(info) {
  const L = Object.fromEntries(info.letters.map((l) => [l.id, l.position]));
  const P = Object.fromEntries(info.pickups.map((p) => [p.id, p.position]));
  const has = (goal, n) => ({ goal, n });
  const gap = (id) => { const g = info.gaps.find((x) => x.id === id); return g; };
  const kicker = (id, dir, L0) => { const g = gap(id); return { name: `gap ${g?.name}`, kind: 'kicker', x: g.from[0], y: 0, z: g.from[2], dir, L: L0, gap: id }; };
  const vert = (id, x, z, dir, y = 0, L0 = 8, extra = {}) => ({ name: `gap ${gap(id)?.name}`, kind: 'vert', x, y, z, dir, L: L0, gap: id, ...extra });
  const rail = (name, a, b, extra = {}) => ({ name, kind: 'rail', x: a[0], y: extra.y ?? 0, z: a[2], dir: D(b[0] - a[0], b[2] - a[2]), L: extra.L ?? 5, len: Math.hypot(b[0] - a[0], b[2] - a[2]), ...extra });
  return {
    atrium: [
      rail('letter T / grind', [-5.5, 0, -1.3], [-11.2, 0, -2.8], { letter: 'T' }),
      rail('grind long rail + confidential file', [-1, 0, -5.6], [12.3, 0, 2.1], { pickup: 'confidential_file', popEnd: true }),
      { ...kicker('kicker_air_0', 1.309, 11), letter: 'S1' },
      vert('qp_air_0', 16.0, -20.5, PI + 0.28, 0, 8, { letter: 'N' }),
      vert('qp_air_1', 6.6, -20.5, PI + 0.28, 0, 8), vert('qp_air_2', -6.6, -20.5, PI + 0.28, 0, 7),
      rail('letter O + doc 0', [9, 0, 16.9], [13.8, 0, 14.2], { letter: 'O', pickup: 'doc_0', L: 4 }),
      rail('doc 1', [14.3, 0, -10.5], [12.6, 0, -8.8], { pickup: 'doc_1', L: 4 }), rail('doc 2', [7.4, 0, -14.8], [9.5, 0, -16], { pickup: 'doc_2', L: 4 }),
      { name: 'petty cash (doc 3)', kind: 'point', x: P.doc_3?.[0], y: 0, z: P.doc_3?.[2], pickup: 'doc_3' },
      rail('petty cash (doc 4)', [-12.2, 0, 8.8], [-15.8, 0, -4.7], { pickup: 'doc_4', L: 4 }),
      { name: 'cooler 1', kind: 'smash', i: 0 }, { name: 'cooler 2', kind: 'smash', i: 1 },
      { name: 'wallride west', kind: 'wall', x: -21.6, y: 0, z: 8, dir: D(-0.55, -1), L: 7, count: 'wallrides' },
      { name: 'wallride east', kind: 'wall', x: 21.6, y: 0, z: 6, dir: D(0.55, 1), L: 7, count: 'wallrides' },
      { name: 'wallride west 2', kind: 'wall', x: -21.6, y: 0, z: -6, dir: D(-0.55, -1), L: 7, count: 'wallrides' },
    ],
    pool: [
      { name: 'gap Pool Drop-In', kind: 'kicker', x: 33.8, y: 2.4, z: -3.5, dir: PI / 2, L: 7, gap: 'pool_drop_in', run: 8 },
      vert('deep_end_air', 41, -12.5, PI, 0, 9, { letter: 'K' }),
      vert('deep_end_air', 41, -12.5, PI, 0, 9, { letter: 'K', name: 'deep end again' }),
      { name: 'pool side air', kind: 'vert', x: 45.5, y: 0, z: -4, dir: PI / 2, L: 7 },
      { name: 'pool out + bench grind', kind: 'rail', x: 37.3, y: 2.4, z: 10.6, dir: PI / 2, L: 3, len: 7.4 },
    ],
    server: [
      rail('letter S2 / tray grind', [-35.5, 0, -7.6], [-35.5, 0, -13.9], { letter: 'S2', L: 4 }),
      vert('duct_air_s', -41, -18.5, PI, 0, 9), vert('duct_air_n', -41, 12.4, 0, 0, 9),
      rail('west tray S', [-46.5, 0, -13.9], [-46.5, 0, -7.6], { L: 3 }), rail('west tray N', [-46.5, 0, 0.6], [-46.5, 0, 7.9], { L: 4 }),
      rail('server corridor rail', [-32.5, 0, -0.8], [-23.5, 0, -0.8], { L: 4 }),
    ],
    mezzanine: [
      { name: 'climb the stairs', kind: 'point', x: -5.3, y: 4.2, z: 17 },
      { ...kicker('mezz_drop_0', PI, 6), y: 4.2, z: 10.3, run: 12 },
      { name: 'back up', kind: 'point', x: 5, y: 4.2, z: 17 },
      { ...kicker('mezz_drop_1', PI, 6), y: 4.2, z: 10.3, run: 12 },
      { name: 'back up 2', kind: 'point', x: 0, y: 4.2, z: 13 },
      rail('conference table', [-2.8, 4.2, 18.6], [2.8, 4.2, 18.6], { y: 4.2, L: 2 }),
    ],
  };
}

export async function run({ page, close, errors, info, AREAS, SECONDS, OUT, SHOTS }) {
  const tasks = plan(info); const all = {};
  for (const area of AREAS) {
    const r = await page.evaluate(({ list, SECONDS }) => {
      const H = window.__H, g = H.g, S = H.S; S.limit = SECONDS; S.t = 0;
      const smash = [...(g.destructibles?.props ?? [])];
      const out = []; const gapsHit = new Set(); const o = g.goals.notifyGap.bind(g.goals); g.goals.notifyGap = (id, ...r) => { gapsHit.add(id); return o(id, ...r); };
      const taken = (id) => g.collectibles.find((c) => c.id === id)?.taken; let grinds = 0, wr = 0; const n = g.goals.notifyTrickAt.bind(g.goals); g.goals.notifyTrickAt = (id, ...r) => { if (id === 'wallride') wr++; else if (g.grindSystem.isGrinding()) grinds++; return n(id, ...r); };
      const state = () => ({ grinds, wr, gaps: gapsHit.size, smash: S.smash ?? 0 });
      const onSm = g.goals.notifySmash.bind(g.goals); const smashed = new Set(); g.goals.notifySmash = (id) => { smashed.add(id); return onSm(id); };
      const goalSm = (g.goals.states ?? []).find((s) => s.def.kind === 'smash')?.def; const targets = goalSm?.targets ?? goalSm?.smashTargets ?? goalSm?.props ?? [];
      const ok = (t) => (!t.gap || gapsHit.has(t.gap)) && (!t.letter || taken(t.letter)) && (!t.pickup || taken(t.pickup));
      for (const t of list) {
        if (t.kind === 'smash') { const p = targets[t.i]?.position; if (!p) { out.push({ name: t.name, result: 'NO TARGET' }); continue; } t.x = p[0]; t.y = 0; t.z = p[2]; t.id = targets[t.i].id; }
        const rec = { name: t.name, tries: 0, t0: +S.t.toFixed(1), how: [] };
        while (rec.tries < 3 && S.t < SECONDS) {
          rec.tries++; const b0 = S.bails, g0 = grinds, w0 = wr; let res;
          if (t.kind === 'point' || t.kind === 'smash') { const p = H.pos(); const nav = H.path(p.x, p.y - 0.7, p.z, t.x, t.y, t.z); if (nav) nav.push([t.x, t.z]); res = nav ? H.follow(nav, { max: 18, until: () => (t.pickup && taken(t.pickup)) || (t.id && smashed.has(t.id)) }) : 'nopath'; }
          else {
            const runIn = t.kind === 'kicker' ? 0 : t.kind === 'vert' ? 0 : 0;
            res = H.goto(t.x, t.y, t.z, t.dir, t.L, { max: 18, rail: t.kind === 'rail', until: t.kind === 'rail' ? () => g.grindSystem.isGrinding() : undefined, speed: t.kind === 'rail' ? 9 : 13 });
            if (res === 'nopath') { rec.how.push(res); break; }
            if (t.kind === 'kicker') { H.follow(H.line(t.x, t.z, t.dir, t.run ?? 14), { max: 3.2, straightAir: true, speed: 14 }); }
            if (t.kind === 'vert') { let up = false, tt = 0; H.follow(H.line(t.x, t.z, t.dir, 5), { max: 3, straightAir: true, speed: 15, until: () => { const a = !g.playerState.isGrounded; if (a) { up = true; tt++; } return up && !a && tt > 20; } }); H.up('KeyW'); H.settle(20); }
            if (t.kind === 'rail') { const x1 = t.x + Math.sin(t.dir) * t.len, z1 = t.z + Math.cos(t.dir) * t.len; let popped = false; H.follow(H.line(t.x, t.z, t.dir, t.len + 5), { max: 4, rail: true, straightAir: true, each: (p) => { const left = (x1 - p.x) * Math.sin(t.dir) + (z1 - p.z) * Math.cos(t.dir); if (t.popEnd) { if (left < 2.4 && left > 0.9) H.down('Space'); else if (left <= 0.9) { H.up('Space'); popped = true; } } } }); H.up('Space'); }
            if (t.kind === 'wall') { let j = 0; H.follow(H.line(t.x, t.z, t.dir, 9), { max: 2.4, straightAir: true, speed: 12, each: () => { j++; if (j === 1) H.down('Space'); if (j === 8) H.up('Space'); if (j > 9) H.down('KeyE'); } }); H.up('KeyE'); H.up('Space'); H.settle(15); }
          }
          H.release();
          const won = t.kind === 'wall' ? wr > w0 : t.kind === 'smash' ? smashed.has(t.id) : t.gap || t.letter || t.pickup ? ok(t) : t.kind === 'rail' ? grinds > g0 : t.kind === 'point' ? res === 'arrived' : true;
          rec.how.push(res + (S.bails > b0 ? '+bail' : '') + (won ? '' : `(gap:${t.gap ? gapsHit.has(t.gap) : '-'} let:${t.letter ? !!taken(t.letter) : '-'} pick:${t.pickup ? !!taken(t.pickup) : '-'} gr:${grinds - g0})`));
          rec.result = won ? 'CLEARED' : 'missed'; if (won) break;
        }
        rec.t1 = +S.t.toFixed(1); out.push(rec);
      }
      return { out, t: +S.t.toFixed(1), bails: S.bails, police: S.police, idle: +S.idle.toFixed(1), why: S.why, log: S.log, goals: H.goalState(), samples: S.samples, score: g.score.getRunSummary?.() };
    }, { list: tasks[area], SECONDS });
    all[area] = r;
    console.log(`\n== ${area}: ${r.t}s played, bails ${r.bails} ${JSON.stringify(r.why ?? {})}, standing still ${r.idle}s`);
    for (const o of r.out) console.log(`  ${(o.result ?? '-').padEnd(8)} ${String(o.tries ?? 0)}x  ${String(o.t0).padStart(6)}→${String(o.t1).padEnd(6)} ${o.name}  [${(o.how ?? []).join(' | ')}]`);
    console.log('  goals:', Object.entries(r.goals).map(([k, v]) => `${k} ${v.c}/${v.t}${v.ok ? '✓' : ''}`).join('  '));
    console.log('  log:', r.log.map((l) => `${l.t}s ${l.ev}@${l.at}`).join('  '));
  }
  if (OUT) writeFileSync(`${OUT}/session-${AREAS.join('_')}.json`, JSON.stringify({ all, errors }, null, 1));
  if (errors.length) console.log('PAGE ERRORS', errors);
  await globalThis.__saveFilm?.();
  await close();
}
