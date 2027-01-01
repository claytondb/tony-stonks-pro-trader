#!/usr/bin/env python3
"""ROUTE - the best way round a building, before there is anything in it to ride on.

  python3 tools/flow/route.py SURVEYDIR OUT.json [LEVEL...] [--tries 8] [--steps 60000]

A line is a closed curve ridden at speed. It is scored on what a rider feels: can the chair hold the turns (nothing under seven metres
across at 13 m/s), is there room either side, does it climb anything it cannot, does it come to an edge; then on what makes a level: how
much of the floor it takes him to, how much of it is straight enough to put something on, and whether it runs alongside itself. Annealed
from several random starts; the best of them is kept. Nothing about it is drawn by hand."""
import json, sys, math, numpy as np
from collections import deque
from numba import njit
A = sys.argv[1:]; opt = lambda n, d: type(d)(A[A.index('--' + n) + 1]) if '--' + n in A else d
pos = [a for i, a in enumerate(A) if not a.startswith('--') and not (i and A[i - 1].startswith('--'))]
DIR, OUT, ONLY = pos[0], pos[1], pos[2:]; TRIES, STEPS, SEED = opt('tries', 8), opt('steps', 60000), opt('seed', 0)

def floors(d):
    """The floor he is on, cell by cell, flooding out from where he starts: level or down a storey, or up a slope."""
    nx, nz, S, b, L = d['nx'], d['nz'], d['S'], d['b'], d['layers']; H = np.full((nz, nx), np.nan); s = d['start']; i0, j0 = round((s[2] - b['minZ']) / S), round((s[0] - b['minX']) / S); H[i0, j0] = s[1]
    level, falls = deque([(i0, j0)]), deque()
    while level or falls:
        i, j = level.popleft() if level else falls.popleft(); h = H[i, j]
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, c = i + di, j + dj
            if not (0 <= a < nz and 0 <= c < nx) or not np.isnan(H[a, c]): continue
            ys = L[a * nx + c]; near = [y for y in ys if abs(y - h) < 0.62]
            if near: H[a, c] = min(near, key=lambda y: abs(y - h)); level.append((a, c)); continue
            below = [y for y in ys if h - 3.3 < y < h]
            if below: falls.append((a, c, max(below))) if False else None; H[a, c] = max(below); falls.append((a, c))
    return H

@njit(cache=True)
def curve(P, out):
    K = len(P); n = 0; M = len(out)
    for k in range(K):
        p0, p1, p2, p3 = P[(k - 1) % K], P[k], P[(k + 1) % K], P[(k + 2) % K]; l = math.hypot(p2[0] - p1[0], p2[1] - p1[1]); m = max(2, int(l * 1.0) + 1)
        for q in range(m):
            t = q / m; t2, t3 = t * t, t * t * t
            if n >= M: return n
            for c in range(2): out[n, c] = 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3)
            n += 1
    return n

@njit(cache=True)
def cost(P, H, x0, z0, S, start, cells, buf, want, live):
    n = curve(P, buf); nz, nx = H.shape; e = 0.0; L = 0.0; straight = 0.0; run = 0.0; hp = np.nan; hs = np.empty(n); th = np.empty(n)
    def at(x, z):
        i, j = int(round((z - z0) / S)), int(round((x - x0) / S)); return H[i, j] if 0 <= i < nz and 0 <= j < nx else np.nan
    for i in range(n): hs[i] = at(buf[i, 0], buf[i, 1]); q = (i + 1) % n; th[i] = math.atan2(buf[q, 0] - buf[i, 0], buf[q, 1] - buf[i, 1])
    for i in range(n):
        q = (i + 1) % n; dx, dz = buf[q, 0] - buf[i, 0], buf[q, 1] - buf[i, 1]; l = max(0.05, math.hypot(dx, dz)); L += l; h = hs[i]
        if h != h: e += 45 * l; run = 0; continue
        g = hs[q] - h if hs[q] == hs[q] else 0.0
        if g > 0.3 * l: e += (g - 0.3 * l) * 9
        if g > 0.8: e += 45
        if g < -0.8: e += 1.2 if g > -3.4 else 45
        if live[0] < buf[i, 0] < live[1]: e += 2.2 * l
        ux, uz = dx / l, dz / l
        for o, w, v in ((1.0, 9.0, 0.6), (2.0, 1.2, 0.3), (3.0, 0.5, 0.06), (4.2, 0.15, 0.0)):
            for s in (-1, 1):
                a = at(buf[i, 0] + uz * o * s, buf[i, 1] - ux * o * s)
                if a != a or a - h > 0.35 + 0.35 * o: e += w * l
                elif a - h < -1.0: e += v * l
        d = th[q] - th[i]; d = abs(math.atan2(math.sin(d), math.cos(d))); k = d / l
        if k > 1 / 8.5: e += (k * 8.5 - 1) * 2.4 * l
        if k > 1 / 5.0: e += (k * 5.0 - 1) * 9 * l
        if k < 1 / 32: run += l; straight += l if run > 9 else 0
        else: run = 0
    e /= max(L, 30.0); near = 0
    for i in range(0, n, 3):
        for j in range(i + 18, n, 3):
            if n - j + i < 18: continue
            d = math.hypot(buf[i, 0] - buf[j, 0], buf[i, 1] - buf[j, 1])
            if d < 7 and abs(math.sin(th[i] - th[j])) < 0.55: near += 1
    got = 0
    for c in range(len(cells)):
        for i in range(0, n, 3):
            if abs(buf[i, 0] - cells[c, 0]) < 8 and abs(buf[i, 1] - cells[c, 1]) < 8 and math.hypot(buf[i, 0] - cells[c, 0], buf[i, 1] - cells[c, 1]) < 7.0: got += 1; break
    ds = 1e9
    for i in range(n): ds = min(ds, math.hypot(buf[i, 0] - start[0], buf[i, 1] - start[1]))
    cov = got / max(1, len(cells)); return e * 1.6 - 3.4 * cov - 0.9 * straight / L + 0.09 * near + 0.03 * max(0.0, ds - 4) + max(0.0, want - L) * 0.01, cov, straight / L, L

@njit(cache=True)
def anneal(P, H, x0, z0, S, start, cells, steps, seed, span, want, live):
    np.random.seed(seed); buf = np.empty((900, 2)); cur = cost(P, H, x0, z0, S, start, cells, buf, want, live)[0]; best, bestP = cur, P.copy()
    for it in range(steps):
        T = 0.35 * (1 - it / steps) ** 2 + 0.004; Q = P.copy(); r = np.random.random(); K = len(P)
        if r < 0.72: k = np.random.randint(K); s = span * (0.02 + 0.22 * (1 - it / steps)) * np.random.random(); Q[k, 0] += np.random.normal() * s; Q[k, 1] += np.random.normal() * s
        elif r < 0.84: k = np.random.randint(K); s = span * 0.08 * np.random.random(); a, b = np.random.normal() * s, np.random.normal() * s; Q[k, 0] += a; Q[k, 1] += b; Q[(k + 1) % K, 0] += a; Q[(k + 1) % K, 1] += b
        elif r < 0.92 and K < 26:
            k = np.random.randint(K); m = (P[k] + P[(k + 1) % K]) / 2; Q = np.empty((K + 1, 2)); Q[:k + 1] = P[:k + 1]; Q[k + 1, 0] = m[0] + np.random.normal() * 3; Q[k + 1, 1] = m[1] + np.random.normal() * 3; Q[k + 2:] = P[k + 1:]
        elif K > 6: k = np.random.randint(K); Q = np.empty((K - 1, 2)); Q[:k] = P[:k]; Q[k:] = P[k + 1:]
        c = cost(Q, H, x0, z0, S, start, cells, buf, want, live)[0]
        if c < cur or np.random.random() < math.exp((cur - c) / T):
            P, cur = Q, c
            if c < best: best, bestP = c, Q.copy()
    return best, bestP

# strips that may be crossed but not followed: the two lanes the traffic runs in
LIVE = dict(story_4_highway=(1.9, 9.2))
def level(path):
    d = json.load(open(path)); H = floors(d); b, S = d['b'], d['S']; x0, z0 = b['minX'], b['minZ']; nz, nx = H.shape; ok = ~np.isnan(H); live = np.array(LIVE.get(d['id'], (1e9, 1e9)))
    if live[0] < 1e8: a, c = [int((v - x0) / S) for v in live]; ok[:, a:c] = False
    # the floor there is to cover: open ground, a couple of metres from anything
    cells = [(x0 + j * S, z0 + i * S) for i in range(3, nz - 3, 5) for j in range(3, nx - 3, 5) if ok[i - 3:i + 4, j - 3:j + 4].all() and np.ptp(H[i - 3:i + 4, j - 3:j + 4]) < 1.2]; C = np.array(cells, float)
    st = np.array([d['start'][0], d['start'][2]], float); span = max(b['maxX'] - b['minX'], b['maxZ'] - b['minZ']); best = None; area = len(C) * (5 * S) ** 2; want = min(420.0, area / 11)
    for t in range(TRIES):
        rng = np.random.default_rng((t + SEED * 100) * 77 + 5); K = [8, 10, 12, 14][t % 4]; c, (w, l) = C.mean(0), np.ptp(C, 0) / 2; a = np.sort(rng.random(K) * 0.5 + np.arange(K)) / K * 2 * math.pi * (1 if t % 2 else -1); r = rng.uniform(0.45, 0.95, K)
        P = np.stack([c[0] + np.sin(a) * w * r, c[1] + np.cos(a) * l * r], 1); e, P = anneal(P, H, x0, z0, S, st, C, STEPS, t + 1 + SEED * 100, span, want, live)
        if best is None or e < best[0]: best = (e, P)
    e, P = best; buf = np.empty((900, 2)); full = cost(P, H, x0, z0, S, st, C, buf, want, live); n = curve(P, buf); L = buf[:n].copy()
    # evenly spaced, a metre apart, from the place nearest the start, going the way he faces
    D = np.r_[0, np.cumsum(np.hypot(*(np.roll(L, -1, 0) - L).T))]; m = int(round(D[-1])); u = np.linspace(0, D[-1], m, endpoint=False); Lc = np.r_[L, L[:1]]; R = np.stack([np.interp(u, D, Lc[:, 0]), np.interp(u, D, Lc[:, 1])], 1)
    k = int(np.argmin(np.hypot(*(R - st).T))); R = np.roll(R, -k, 0); hs = [H[min(nz - 1, max(0, int(round((z - z0) / S)))), min(nx - 1, max(0, int(round((x - x0) / S))))] for x, z in R]
    return d['id'], dict(loop=[[round(float(x), 2), 0 if h != h else round(float(h), 2), round(float(z), 2)] for (x, z), h in zip(R, hs)], score=round(-full[0], 2), covers=round(full[1], 2), straight=round(full[2], 2), length=round(full[3])), H
if __name__ == '__main__':
    import os, glob; out = json.load(open(OUT)) if os.path.exists(OUT) else {}
    for p in sorted(glob.glob(DIR + '/*.json')):
        if ONLY and os.path.basename(p)[:-5] not in ONLY: continue
        i, r, H = level(p); out[i] = r; np.save(p[:-5] + '.npy', H); print(f"{i:20} score {r['score']:5}  covers {r['covers']:.0%} of the open floor  straight {r['straight']:.0%}  {r['length']} m"); json.dump(out, open(OUT, 'w'))
