#!/usr/bin/env python3
"""DRESS - what to put on a line, and where, so that coming off one thing sets him up for the next.

  python3 tools/flow/dress.py SURVEYDIR ROUTES.json PLANS.json [LEVEL...]

Walks the loop once and picks the set of things that gives the most to do with the best rests between: a dynamic programme over every metre of
it, so nothing is greedy. What may stand where comes from the ride: a pair of ramps needs 13 straight, level metres; a rail or a ledge will
bend round anything he can turn on and follow a slope; nothing stands where the line crosses itself, or nearer than he can line it up.
Letters hang where the flight or the grind goes; papers lie on the line between things; what there is to smash stands just beside it."""
import json, math, sys, numpy as np
DIR, ROUTES, OUT = sys.argv[1:4]; ONLY = sys.argv[4:]; R = json.load(open(ROUTES))
NAME = dict(ch1_office='office', ch1_garage='garage', ch2_downtown='plaza', story_3_lobby='lobby', story_4_highway='highway', story_5_home='home', story_6_forest='forest', story_7_trainyard='trainyard', story_8_rooftops='rooftops', story_9_finale='pier')
NOT = dict(story_4_highway=lambda x, z: 1.9 < x < 9.2)      # live traffic
GAPH, SPAN, RUN = 0.75, 9.0, 2.75; TABH, TOP = 0.5, 5.0; REST, LO, HI = 9.5, 6, 20
ang = lambda a: math.atan2(math.sin(a), math.cos(a))

def plan(i):
    d = json.load(open(f'{DIR}/{i}.json')); H = np.load(f'{DIR}/{i}.npy'); b, S = d['b'], d['S']; L = np.array(R[i]['loop'], float); n = len(L); tw = NOT.get(i, lambda x, z: False)
    def at(x, z):
        a, c = int(round((z - b['minZ']) / S)), int(round((x - b['minX']) / S)); return H[a, c] if 0 <= a < H.shape[0] and 0 <= c < H.shape[1] else np.nan
    nxt = np.roll(L, -1, 0) - L; th = np.arctan2(nxt[:, 0], nxt[:, 2]); P = lambda s: L[int(s) % n]; T = lambda s: th[int(s) % n]
    def room(s, w, lift=0.35):
        x, y, z = P(s); u = T(s)
        for o in np.arange(-w, w + 0.01, 0.5):
            h = at(x + math.cos(u) * o, z - math.sin(u) * o)
            if h != h or abs(h - y) > lift: return False
        return True
    cross = np.zeros(n, bool)
    for s in range(n):
        far = np.array([min((s - q) % n, (q - s) % n) > 14 for q in range(n)]); cross[s] = (np.hypot(L[far, 0] - L[s, 0], L[far, 2] - L[s, 2]) < 3.4).any()
    wide = np.array([room(s, 1.9) for s in range(n)]); thin = np.array([room(s, 0.8, 0.5) for s in range(n)]); bad = np.array([tw(x, z) for x, _, z in L]); ex = d['exit']
    if ex: bad |= np.hypot(L[:, 0] - ex[0], L[:, 2] - ex[2]) < 6.5
    dh = np.array([P(s + 1)[1] - P(s)[1] for s in range(n)])
    def bend(s, l): return sum(abs(ang(T(s + k + 1) - T(s + k))) for k in range(int(l)))
    def chord(s, l): return max(abs(ang(T(s + k) - math.atan2(P(s + l)[0] - P(s)[0], P(s + l)[2] - P(s)[2]))) for k in range(int(l)))
    def level(s, l): ys = [P(s + k)[1] for k in range(int(l) + 1)]; return max(ys) - min(ys)
    def may(kind, s, l):
        r = range(int(s), int(s + l) + 1)
        if any(bad[q % n] or cross[q % n] for q in r): return None
        if kind in ('gap', 'table'):
            if level(s - 2, l + 5) > 0.34 or not all(wide[q % n] for q in range(int(s) - 1, int(s + l) + 4)) or chord(s, l) > 0.19: return None
            # and the landing: what he sails over afterwards must be somewhere to land
            if any(not thin[int(s + l + q) % n] for q in range(1, 6)) or bend(s + l, 5) > 0.5: return None
            return 0.05
        if not all(thin[q % n] for q in r): return None
        k = max(abs(ang(T(s + q + 1) - T(s + q))) for q in range(int(l)))
        if k > 1 / 6.0: return None
        ys = [dh[q % n] for q in r]
        if max(ys) > 0.42 or min(ys) < -0.5: return None
        if kind == 'ledge' and level(s, l) > 0.12: return None
        # coming on to it: the last few metres have to point at it
        if bend(s - 5, 5) > 0.75: return None
        return 0.12 * (bend(s, l) > 0.5) + 0.02 * (l - 8)
    kinds = [('gap', round(SPAN + 2 * GAPH * RUN + 0.5)), ('table', round(TOP + 2 * TABH * RUN))] + [('rail', l) for l in (8, 10, 12, 14)] + [('ledge', l) for l in (7, 9, 11)]; base = dict(gap=1.6, table=0.95, rail=1.0, ledge=0.92)
    first, last = 8, n - 3; F = {}; order = []
    for s in range(first, last):
        for k, l in kinds:
            if s + l < last:
                v = may(k, s, l)
                if v is not None: F[(s, k, l)] = base[k] + v; order.append((s, k, l))
        if dh[s] < -0.8: F[(s, 'drop', 3)] = 1.0; order.append((s, 'drop', 3))
    best, came = {}, {}
    byend = {}
    for c in order:
        s, k, l = c; top, prev = (-0.03 * abs(s - first), None)
        for g in range(LO, 90):
            for p in byend.get(s - g, []):
                # a rest of about nine metres is two thirds of a second's look round; twenty is a coast
                pen = 0.045 * abs(g - REST) if g < REST else 0.05 * (g - REST); pk = p[1]; pen += 0.55 if pk == k else 0; pp = came.get(p); pen += 0.25 if pp and pp[1] == k else 0
                if p[1] in ('gap', 'table', 'drop') and g < 8: pen += 0.3
                if best[p] - pen > top: top, prev = best[p] - pen, p
        best[c] = top + F[c]; came[c] = prev; byend.setdefault(s + l, []).append(c)
    if not best: return None
    end = max(best, key=lambda c: best[c] - 0.03 * (last - c[0] - c[2])); seq = []
    while end: seq.append(end); end = came[end]
    seq.reverse(); items, where = [], []
    for s, k, l in seq:
        if k == 'drop': where.append((s + 3, 1.2)); continue
        if k in ('gap', 'table'):
            a, c = P(s), P(s + l); m = (a + c) / 2; yaw = math.atan2(c[0] - a[0], c[2] - a[2]); y = min(a[1], c[1], at(m[0], m[2])); it = dict(kind=k, at=[m[0], y, m[2]], yaw=yaw, w=3.6 if k == 'gap' else 3.2, h=GAPH if k == 'gap' else TABH); it['span' if k == 'gap' else 'top'] = SPAN if k == 'gap' else TOP; items.append(it); where.append((s + l / 2, 1.9 if k == 'gap' else 1.1)); continue
        m = max(2, int(round(l / 1.4)) + 1) if bend(s, l) > 0.12 or level(s, l) > 0.1 else 2; u = np.linspace(s, s + l, m); pts = []
        for q in u: f = int(q); p = P(f) + (P(f + 1) - P(f)) * (q - f); pts.append(list(p))
        items.append(dict(kind=k, pts=pts, h=0.5 if k == 'rail' else 0.4)); where.append((s + l / 2, 0.35))
    # letters go round the loop in order, on the biggest things first
    pick = [where[round(q)] for q in np.linspace(0, len(where) - 1, 6)] if len(where) >= 6 else where
    letters = [[P(s)[0], P(s)[1] + up, P(s)[2]] for s, up in pick]
    ends = [(seq[q][0] + seq[q][2], seq[q + 1][0]) for q in range(len(seq) - 1)] + [(seq[-1][0] + seq[-1][2], n + seq[0][0])]
    np_, ns = sum(1 for q in d['items'] if q[0] not in ('S1', 'T', 'O', 'N', 'K', 'S2', 'confidential_file') and not q[0].startswith('job_')), len(d['smash'])
    spots = lambda m, off, t: [(lambda s, q: [P(s)[0] + math.cos(T(s)) * off * (1 if q % 2 else -1), P(s)[1], P(s)[2] - math.sin(T(s)) * off * (1 if q % 2 else -1)])(ends[int((q + t) * len(ends) / m) % len(ends)][0] * 0.5 + ends[int((q + t) * len(ends) / m) % len(ends)][1] * 0.5, q) for q in range(m)] if m else []
    at0 = P(0); return dict(level=NAME[i], loop=L[::1].tolist(), items=items, letters=letters, smash=spots(ns, 0.85, 0.5), papers=spots(np_, 0.0, 0.0), spawn=[at0[0], at0[1], at0[2], T(0)]), seq, ends
def rnd(o): return round(o, 3) if isinstance(o, float) else [rnd(v) for v in o] if isinstance(o, (list, tuple)) else {k: rnd(v) for k, v in o.items()} if isinstance(o, dict) else float(round(o, 3)) if isinstance(o, np.floating) else o
if __name__ == '__main__':
    import os; out = json.load(open(OUT)) if os.path.exists(OUT) else {}
    for i in R:
        if ONLY and i not in ONLY: continue
        r = plan(i)
        if not r: print(i, 'NOTHING FITS'); continue
        p, seq, ends = r; out[i] = rnd(p); gaps = [b - a for a, b in ends]; print(f"{i:20} {len(p['loop'])} m, {len(seq)} things: {' '.join(k[0] if k != 'drop' else 'D' for _, k, _ in seq)}   rests {sorted(gaps)}")
    json.dump(out, open(OUT, 'w'))
