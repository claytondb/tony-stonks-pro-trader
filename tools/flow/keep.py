#!/usr/bin/env python3
"""KEEP - of several plans for each level, the one that rode best, written out for the game.

  python3 tools/flow/keep.py SURVEYDIR OUT.ts PLANS.json RIDES.json [PLANS.json RIDES.json ...] [--gone FILE]

Names the gaps over the line's ramps as it goes. --gone is the list of old gaps that can no longer be cleared (tools/gaps.mjs says which)."""
import json, math, os, sys, numpy as np
A = sys.argv[1:]; gone = json.load(open(A[A.index('--gone') + 1])) if '--gone' in A else {}; A = A[:A.index('--gone')] if '--gone' in A else A; DIR, OUT, rest = A[0], A[1], A[2:]
NAMES = dict(office=['Quarterly Jump', 'Two-Week Notice', 'Open Plan Gap', 'Synergy Leap'], garage=['Level P1 Gap', 'Ticket Line Gap', 'Long Stay', 'Validated Parking', 'Reserved Space'], plaza=['Closing Bell', 'Lunch Hour', 'Pigeon Scatter', 'Ring The Bell', 'Short Interest', 'Market Open'],
    lobby=['Visitor Pass', 'Executive Drop', 'No Badge', 'Golden Parachute', 'Sign In Please'], highway=['Mind The Trench', 'Lane Discipline', 'Hard Shoulder', 'Rush Hour', 'Abnormal Load', 'Merge In Turn', 'Delays Expected', 'Keep Your Distance'], home=['Over The Hedge Fund', 'Sprinkler Season', 'Curb Appeal', 'Property Line', 'Neighbourhood Watch'],
    forest=['Bear Market', 'Out On A Limb', 'Fork In The Trail', 'Log Off', 'Timber Futures'], trainyard=['Mind The Gap', 'Derailment', 'Points Failure', 'Freight Forward', 'Off The Rails', 'Replacement Bus'], rooftops=['Glass Ceiling', 'Hostile Leap', 'Mind The Alley', 'Golden Handshake', 'Through The Roof'], pier=['Short The Pier', 'Liquid Assets', 'Underwater Mortgage', 'Bridge Loan', 'Offshore Account', 'Jump The Shark'])
SUN = dict(rooftops=-1.35)      # the heading of a sun low enough to white out the first picture
def start(i, q):
    """Where he begins: on the line, near where the level always began, with the most open view ahead and the first thing in it."""
    d = json.load(open(f'{DIR}/{i}.json')); H = np.load(f'{DIR}/{i}.npy'); b, S = d['b'], d['S']; L = np.array(q['loop']); n = len(L); first = [np.array(t['pts'][0] if 'pts' in t else [t['at'][0] - math.sin(t['yaw']) * 6.7, 0, t['at'][2] - math.cos(t['yaw']) * 6.7]) for t in q['items']]; top = None
    stuff = []; sun = SUN.get(q['level'])
    for t in q['items']:
        if 'pts' in t:
            for a, c in zip(t['pts'], t['pts'][1:]): stuff += [(a[0] + (c[0] - a[0]) * k / 4, a[2] + (c[2] - a[2]) * k / 4) for k in range(5)]
        else: stuff += [(t['at'][0] + math.sin(t['yaw']) * k, t['at'][2] + math.cos(t['yaw']) * k) for k in range(-6, 7, 2)]
    stuff = np.array(stuff); signs = np.array([(a[0], a[2]) for a in q['letters']])
    def sight(x, y, z, u, far):
        for o in np.arange(1, far, 0.5):
            a, e = int(round((z + math.cos(u) * o - b['minZ']) / S)), int(round((x + math.sin(u) * o - b['minX']) / S)); h = H[a, e] if 0 <= a < H.shape[0] and 0 <= e < H.shape[1] else np.nan
            if h != h or h > y + 1.2: return o
        return far
    for s in range(0, n, 2):
        x, y, z = L[s]; c = L[(s + 4) % n]; u = math.atan2(c[0] - x, c[2] - z)
        if sun is not None and abs((u - sun + math.pi) % (2 * math.pi) - math.pi) < 0.8: continue      # not straight into a low sun
        back = (x - math.sin(u) * 3, z - math.cos(u) * 3)      # where he sits, and where the camera sits behind him: nothing of the line in either
        if min(np.hypot(stuff[:, 0] - px, stuff[:, 1] - pz).min() for px, pz in ((x, z), back)) < 2.4 or min(np.hypot(signs[:, 0] - px, signs[:, 1] - pz).min() for px, pz in ((x, z), back)) < 4 or sight(x, y, z, u + math.pi, 6) < 5: continue
        view = min(sight(x, y, z, u, 45), 6 + 1.6 * sight(x, y, z, u - 0.22, 30), 6 + 1.6 * sight(x, y, z, u + 0.22, 30))
        away = math.hypot(x - d['start'][0], z - d['start'][2]); near = min((math.hypot(f[0] - x, f[2] - z) for f in first if (f[0] - x) * math.sin(u) + (f[2] - z) * math.cos(u) > 0), default=40); ex = d['exit']
        if near < 5 or (ex and math.hypot(x - ex[0], z - ex[2]) < max(18, 0.75 * math.hypot(d['start'][0] - ex[0], d['start'][2] - ex[2]))): continue
        v = min(view, 34) - 0.4 * max(0, away - 8) - 0.8 * max(0, near - 12) + (12 * math.cos(u - math.atan2(ex[0] - x, ex[2] - z)) if ex else 0)      # and facing into the level, not away from the way out
        if top is None or v > top[0]: top = (v, [float(x), float(y), float(z), round(u, 3)], view, away)
    return top
best = {}
for p, r in zip(rest[::2], rest[1::2]):
    P, R = json.load(open(p)), json.load(open(r))
    for i, q in P.items():
        if i in R and (i not in best or R[i]['flow'] > best[i][0]): best[i] = (R[i]['flow'], q, R[i], p)
TRIM = {'lobby': [(-11.83, -20.29, 0.9)]}      # ends that came out inside something thinner than the survey's half metre: x, z, how much to take off
for _, q, _, _ in best.values():
    for t in q['items']:
        for x, z, cut in TRIM.get(q['level'], []):
            if 'pts' in t and math.hypot(t['pts'][0][0] - x, t['pts'][0][2] - z) < 0.3: a, b = t['pts'][:2]; f = cut / math.dist(a, b); t['pts'][0] = [round(u + (v - u) * f, 2) for u, v in zip(a, b)]
rows = []
for i, (f, q, r, p) in sorted(best.items()):
    q = dict(q); lv = q['level']; gs = []
    for n, it in enumerate([t for t in q['items'] if t['kind'] == 'gap'][:len(NAMES[lv])]):
        x, y, z = it['at']; s, c = math.sin(it['yaw']), math.cos(it['yaw']); at = lambda o, up: [round(x + s * o, 2), round(y + up, 2), round(z + c * o, 2)]
        gs.append(dict(id=f'line_{n + 1}', name=NAMES[lv][n], bonus=300 + 50 * n, **{'from': at(-it['span'] / 2, it['h'] + 0.75)}, to=at(it['span'] / 2 + 3.4, 0.7), radius=4))
    st = start(i, q); q['spawn'] = st[1]; q['gaps'] = gs; q['gone'] = gone.get(i, []); q['loop'] = [[round(v, 1) if k != 1 else round(v, 2) for k, v in enumerate(a)] for a in q['loop']]; rows.append(f"  // FLOW {f}: {r['things']} things a minute, {r['link']} in a row, {r['empty']}% of the time empty\n  {lv}: {json.dumps(q, separators=(',', ':'))}"); print(i.ljust(20), f, p, f'starts {st[3]:.0f} m from where it did, looking {st[2]:.0f} m ahead')
open(OUT, 'w').write("/* Generated by tools/flow (route.py, dress.py, fill.py, keep.py) and ridden by tools/flow.mjs. Do not edit by hand: change the building and run them again. */\nimport type { FlowPlan } from './Line';\nexport const PLANS: Record<string, FlowPlan> = {\n" + ',\n'.join(rows) + "\n} as unknown as Record<string, FlowPlan>;\n")
