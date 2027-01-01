#!/usr/bin/env python3
"""FILL - what the riders ran out of, put where they ran out of it.

  python3 tools/flow/fill.py SURVEYDIR PLANS.json RIDES.json OUT.json [--most 10]

RIDES is tools/flow.mjs --json on those plans. Wherever somebody had been a second and a half with nothing to do, a rail or a ledge could
have helped. Every spot and direction with room for one is scored on how many of those moments it stood in the way of, how many riders were
already going its way, and whether riding off its end leads back to the line. The best is put down and its moments struck off, and again."""
import json, math, sys, numpy as np
from dress import NAME, NOT
A = sys.argv[1:]; MOST = int(A[A.index('--most') + 1]) if '--most' in A else 10; DIR, PL, RD, OUT = A[:4]; P, R = json.load(open(PL)), json.load(open(RD)); out = {}
for i, p in P.items():
    d = json.load(open(f'{DIR}/{i}.json')); H = np.load(f'{DIR}/{i}.npy'); b, S = d['b'], d['S']; tw = NOT.get(i, lambda x, z: False); L = np.array(p['loop']); th = np.arctan2(*(np.roll(L, -1, 0) - L)[:, [0, 2]].T)
    def at(x, z):
        a, c = int(round((z - b['minZ']) / S)), int(round((x - b['minX']) / S)); return H[a, c] if 0 <= a < H.shape[0] and 0 <= c < H.shape[1] else np.nan
    E = np.array(R[i]['gapsAt'], float).reshape(-1, 2); q = np.array(R[i]['heat'], float)[:, :2]; v = np.diff(q, axis=0); ok = np.hypot(*v.T); ok = (ok > 1.5) & (ok < 6); hp, hv = q[:-1][ok], np.arctan2(v[ok, 0], v[ok, 1])
    # what is there already, as points
    T = [[r[0] + (r[3] - r[0]) * t, r[2] + (r[5] - r[2]) * t] for r in d['rails'] for t in np.linspace(0, 1, 6)]
    for it in p['items']: T += [[a[0], a[2]] for a in it['pts']] if 'pts' in it else [[it['at'][0] + math.sin(it['yaw']) * o, it['at'][2] + math.cos(it['yaw']) * o] for o in np.arange(-6, 6.1, 2)]
    T = [list(t) for t in T] + [[t[0], t[1]] for t in np.array(d['ramps'] and [[r['x'], r['z']] for r in d['ramps']] or np.zeros((0, 2)))]; add = []
    def fits(x, z, u, l):
        sx, sz = math.sin(u), math.cos(u); base = at(x, z)
        if base != base: return None
        prev = None
        for o in np.arange(-l / 2 - 5, l / 2 + 7.1, 1.0):
            for w in (-0.9, 0, 0.9):
                h = at(x + sx * o + sz * w, z + sz * o - sx * w)
                if h != h or abs(h - base) > 0.3 + 0.2 * abs(o): return None
                if w == 0:
                    if prev is not None and abs(h - prev) > 0.35: return None
                    prev = h
            if abs(o) <= l / 2 and tw(x + sx * o, z): return None
        ex = d['exit']
        if ex and math.hypot(x - ex[0], z - ex[2]) < 9: return None
        pts = np.array([[x + sx * o, z + sz * o] for o in np.linspace(-l / 2, l / 2, 5)])
        if len(T) and min(np.hypot(*(np.array(T) - a).T).min() for a in pts) < 3.4: return None
        for a in pts:
            k = np.hypot(L[:, 0] - a[0], L[:, 2] - a[1]); j = int(k.argmin())
            if k[j] < 3.3: return None
        return pts
    def feeds(x, z, u, l):      # off the end, and on to the line at an easy angle
        for o in range(5, 17, 2):
            a = (x + math.sin(u) * (l / 2 + o), z + math.cos(u) * (l / 2 + o)); k = np.hypot(L[:, 0] - a[0], L[:, 2] - a[1]); j = int(k.argmin())
            if k[j] < 2: return 1 if abs(math.sin(th[j] - u)) < 0.75 else 0.3
        return 0
    spots = [(x, z) for x in np.arange(b['minX'] + 3, b['maxX'] - 2, 2.0) for z in np.arange(b['minZ'] + 3, b['maxZ'] - 2, 2.0)]; alive = np.ones(len(E), bool)
    for n in range(MOST):
        best = None
        for x, z in spots:
            near = alive & (np.hypot(E[:, 0] - x, E[:, 1] - z) < 8) if len(E) else np.zeros(0, bool); c = near.sum()
            if c < 3: continue
            w = np.hypot(hp[:, 0] - x, hp[:, 1] - z) < 6; dirs = hv[w]
            for u in np.arange(0, math.pi, math.pi / 12):
                go = max(1e-9, len(dirs)); along = (np.abs(np.sin(dirs - u)) < 0.35).sum() / go; s = c * (0.35 + along) * (1 + 0.35 * (feeds(x, z, u, 8) + feeds(x, z, u + math.pi, 8)))
                if (best is None or s > best[0]) and fits(x, z, u, 8) is not None: best = (s, x, z, u, near)
        if not best: break
        _, x, z, u, near = best; l = 10 if fits(x, z, u, 10) is not None else 8; e = [(x + math.sin(u) * o, z + math.cos(u) * o) for o in (-l / 2, l / 2)]; add.append(dict(kind='rail' if n % 3 != 1 else 'ledge', pts=[[round(a, 2), round(float(at(a, c)), 2), round(c, 2)] for a, c in e], h=0.5 if n % 3 != 1 else 0.4)); T += fits(x, z, u, 8).tolist(); alive &= ~(np.hypot(E[:, 0] - x, E[:, 1] - z) < 6)
    out[i] = {**p, 'items': p['items'] + add}; print(f"{i:20} {len(add)} more; {1 - alive.mean():.0%} of the empty moments answered")
json.dump(out, open(OUT, 'w'))
