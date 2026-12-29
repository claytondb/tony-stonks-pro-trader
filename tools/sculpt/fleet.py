#!/usr/bin/env python3
"""Sculpt everything with an engine and write public/rig/fleet.bin.   python tools/sculpt/fleet.py [name ...]
Metres, wheels on y = 0, nose towards +z. A vehicle is a `joint` of the file; src/world/Fleet.ts paints it and hands it out.
A car is four curves (roofline, sill, plan, how far the sides lean) and a glass house on top; the rest is cut out of or laid on that."""
import sys, os, numpy as np
from scipy.interpolate import PchipInterpolator as Curve
from sdf import *
def m(p): q = p.copy(); q[:, 0] = np.abs(q[:, 0]); return q
def curve(pts): z, y = zip(*sorted(pts)); c = Curve(z, y); lo, hi = z[0], z[-1]; return lambda t: c(np.clip(t, lo, hi)).astype(f32)
def plane(a, b, out):
    """Side view line from a to b (z, y): distance to it, positive on the side `out` (z, y) points to."""
    d = np.array([b[0] - a[0], b[1] - a[1]], float); n = np.array([d[1], -d[0]]) / np.hypot(*d); n = n if n @ np.array(out, float) > 0 else -n
    return lambda p: ((p[:, 2] - a[0]) * n[0] + (p[:, 1] - a[1]) * n[1]).astype(f32)
def ring(p, zc, yc): return np.sqrt((p[:, 2] - zc) ** 2 + (p[:, 1] - yc) ** 2)

class Car:
    def __init__(s, **k):
        s.__dict__.update(dict(corner=5.0, lean=0.05, round=0.07, screen_k=0.07, arch=0.055, tyre=0.215, doors=(), pillar=0.036, handle_y=0.80, nose_lamp=(0.60, 0.76), tail_lamp=(0.66, 0.86), lamp_w=(0.42, 1.0), tail_w=(0.55, 1.0), grille=(0.44, 0.62, 0.40), plate_y=0.50, mirrors=True, deck=None, bump=0.46)); s.__dict__.update(k)
        s.top, s.bot = curve(s.top_pts), curve(s.bot_pts); s.zc = (s.L0 + s.L1) / 2; s.hl = (s.L1 - s.L0) / 2
        (a, b, c, d) = s.house; s.scr, s.back, s.rf = plane(a, b, (1, .4)), plane(d, c, (-1, .4)), curve(s.roof_pts)
    # ---- the body below the windows
    def half(s, p):
        u = np.clip(np.abs(p[:, 2] - s.zc) / s.hl, 0, 1.0); y = p[:, 1]; w = s.W * (1 - u ** s.corner * 0.30) ; mid = s.belly; return w - s.lean * np.abs(np.clip((y - mid) / 0.45, -1, 1)) ** 1.7 + 0.010 * np.exp(-((y - s.crease) / 0.05) ** 2)
    def shell(s, p):
        q = m(p); y, z = p[:, 1], p[:, 2]; side = q[:, 0] - s.half(p); ends = np.abs(z - s.zc) - s.hl + 0.10 * (q[:, 0] / s.W) ** 3.0; crown = 0.030 * (q[:, 0] / s.W) ** 2.4
        d = both(side, ends, k=s.round * 1.6); d = both(d, (y - s.top(z) + crown) * 0.92, k=s.round); return both(d, s.bot(z) - y, k=s.round * 0.7)
    def body(s, p):
        q = m(p); d = s.shell(p); x = q[:, 0]
        for zc in s.axles:
            r = ring(p, zc, s.R); lip = np.maximum(np.abs(r - s.R - s.arch - 0.010) - 0.016, np.maximum(s.bot(p[:, 2]) - p[:, 1], 0.55 * s.W - x)); d = union(d, np.maximum(lip, d - 0.012), k=0.016); d = cut(d, np.maximum(r - s.R - s.arch, 0.60 * s.W - x), k=0.010)
        for z0 in s.doors: d = cut(d, np.where((x > 0.5 * s.W) & (p[:, 1] > s.sill + 0.03), np.abs(z0 - p[:, 2] + 0.05 * np.clip(0.55 - p[:, 1], 0, 1)) - 0.003, 9.0) + 0.0020, k=0.013)
        if len(s.doors) > 1: d = cut(d, np.where((x > 0.5 * s.W) & (p[:, 2] > min(s.doors)) & (p[:, 2] < max(s.doors)), np.abs(p[:, 1] - s.sill - 0.03) - 0.003, 9.0) + 0.0020, k=0.013)
        if s.deck: z0, z1, w = s.deck; d = cut(d, np.where((p[:, 1] > 0.5), np.minimum(np.where((p[:, 2] > z0) & (p[:, 2] < z1), np.abs(x - w) - 0.003, 9.0), np.where(x < w, np.abs(p[:, 2] - z0) - 0.003, 9.0)), 9.0) + 0.0020, k=0.014)
        d = cut(d, np.where((p[:, 2] > s.axles[1] + s.R + s.arch) | (p[:, 2] < s.axles[0] - s.R - s.arch), np.abs(p[:, 1] - s.bump) - 0.003, 9.0) + 0.0020, k=0.016)
        g0, g1, gw = s.grille; d = cut(d, box(p, (0, (g0 + g1) / 2, s.L1), (gw, (g1 - g0) / 2, 0.10), 0.03), k=0.02); return d
    # ---- windows and roof
    def glasshouse(s, p):
        q = m(p); y = p[:, 1]; t = np.clip((y - s.belt) / (s.H - s.belt), 0, 1.2); w = lerp(s.gw[0], s.gw[1], t) - 0.030 * np.clip(np.abs(p[:, 2] - s.zmid) / 1.2, 0, 1.2) ** 3; side = (q[:, 0] - w) * 0.97; d = both(s.scr(p) + 0.05 * (q[:, 0] / s.W) ** 2.5, s.back(p) + 0.04 * (q[:, 0] / s.W) ** 2.5, k=s.screen_k); d = both(d, side, k=s.screen_k); return both(both(d, y - s.rf(p[:, 2]) + 0.035 * (q[:, 0] / s.W) ** 2.2, k=s.screen_k), s.belt - 0.12 - y, k=0.01)
    def glass(s, p): return s.glasshouse(p) + 0.018
    def pillars(s):
        a, b, c, d = s.house; w0, w1 = s.gw; up = lambda z, y, w: (w - 0.018, y - 0.012, z); r = s.pillar; out = [([up(a[0], a[1], w0), up(b[0], b[1], w1)], r), ([up(d[0], d[1], w0), up(c[0], c[1], w1)], s.cpillar)]
        for z0, lean in s.posts: out.append(([up(z0, s.belt - .05, w0 + 0.01), up(z0 + lean, s.H - .04, w1 + .01)], r * 1.05))
        return out
    def roof(s, p):
        q = m(p); d = s.H - 0.105 - p[:, 1] + 0.02 * (np.abs(p[:, 2] - s.zmid)); a, b, c, e = s.house; d = np.maximum(d, np.maximum(p[:, 2] - b[0] + 0.02, c[0] - 0.02 - p[:, 2])); d = union(d, *[tube(q, pts, r) for pts, r in s.pillars()], k=0.03)
        if s.panel: z0, z1 = s.panel; d = union(d, np.maximum(np.maximum(z0 - p[:, 2], p[:, 2] - z1), 0.4 * s.W - q[:, 0]), k=0.02); d = union(d, np.maximum(p[:, 2] - z0 - 0.4, z0 - 5 - p[:, 2]), k=0.0) if s.blind else d
        return both(s.glasshouse(p) - 0.009, d, k=0.012)
    def paint(s, p):
        d = union(s.body(p), s.roof(p), k=0.030)
        if s.mirrors: q = m(p); z = s.house[0][0] - 0.42; y = s.belt + 0.07; d = union(d, both(ellipsoid(q, (s.W + 0.075, y, z), (0.105, 0.075, 0.075)), z - 0.045 - p[:, 2], k=0.01), tube(q, [(s.gw[0] - 0.02, y - 0.06, z + 0.01), (s.W + 0.03, y - 0.03, z + 0.01)], 0.020), k=0.012)
        return d
    # ---- laid on it
    def skirt(s, p): return both(s.shell(p) - 0.006, np.maximum(p[:, 1] - s.sill, 0) + np.minimum(p[:, 1] - s.sill, 0), k=0.006) if True else 9
    def dark(s, p):
        d = s.skirt(p); q = m(p)
        for zc in s.axles: d = cut(d, np.maximum(ring(p, zc, s.R) - s.R - s.arch, 0.60 * s.W - q[:, 0]), k=0.008)
        well = np.minimum(*[np.maximum(ring(p, zc, s.R) - s.R - s.arch + 0.004, np.maximum(np.abs(q[:, 0] - 0.62 * s.W) - 0.05, s.bot(p[:, 2]) + 0.01 - p[:, 1])) for zc in s.axles]); g0, g1, gw = s.grille; y = p[:, 1]
        gr = np.maximum(s.shell(p) + 0.030, box(p, (0, (g0 + g1) / 2, s.L1), (gw + .02, (g1 - g0) / 2 + .02, 0.16), 0.02)); bars = np.maximum(s.shell(p) + 0.006, np.maximum(np.abs((y - g0) % 0.052 - 0.026) - 0.008, box(p, (0, (g0 + g1) / 2, s.L1), (gw, (g1 - g0) / 2, 0.16)))); seam = both(s.glasshouse(p) - 0.004, np.abs(y - s.belt - 0.006 + 0.0 * y) - 0.012, k=0.004)
        d = union(d, well, gr, bars, seam)
        for x0 in (-0.36, 0.30): d = union(d, tube(p, [(x0, s.house[0][1] + 0.028, s.house[0][0] + 0.035), (x0 + 0.42, s.house[0][1] + 0.052, s.house[0][0] - 0.010)], 0.009))
        return d
    def lamp(s, p, front):
        y0, y1 = s.nose_lamp if front else s.tail_lamp; a, b = s.lamp_w if front else s.tail_w; q = m(p); z = p[:, 2]; lim = (s.L1 - 0.42 - z) if front else (z - s.L0 - 0.30); sl = 0.05 * (q[:, 0] / s.W - 0.5); return both(s.shell(p) - 0.013, np.maximum(np.maximum(np.abs(p[:, 1] - (y0 + y1) / 2 - sl) - (y1 - y0) / 2, a * s.W - q[:, 0]), np.maximum(lim, q[:, 0] - b * s.W)), k=0.012)
    def head(s, p): return s.lamp(p, True)
    def tail(s, p): return s.lamp(p, False)
    def bright(s, p):
        q = m(p); d = np.full(len(p), 9., f32)
        for z0 in s.handles: d = np.minimum(d, box(q, (s.W - 0.012, s.handle_y, z0), (0.022, 0.012, 0.075), 0.010))
        for z0 in (s.L1 + 0.022, s.L0 - 0.022): d = np.minimum(d, box(p, (0, s.plate_y if z0 < 0 else s.grille[0] - 0.09, z0), (0.17, 0.052, 0.034), 0.006))
        return d
    def side_x(s): return s.W - s.tyre / 2 - 0.022
    def wheel(s, p):
        q = m(p); zc = np.where(np.abs(p[:, 2] - s.axles[0]) < np.abs(p[:, 2] - s.axles[1]), s.axles[0], s.axles[1]); return q[:, 0] - s.side_x(), np.sqrt((p[:, 2] - zc) ** 2 + (p[:, 1] - s.R) ** 2), np.arctan2(p[:, 1] - s.R, p[:, 2] - zc)
    def tyres(s, p): x, r, _ = s.wheel(p); c = 0.045; d = np.sqrt(np.maximum(r - s.R + c, 0) ** 2 + np.maximum(np.abs(x) - s.tyre / 2 + c, 0) ** 2) - c; return cut(d, np.maximum(r - s.R * 0.68, s.tyre / 2 - 0.05 - x), k=0.012)
    def rims(s, p):
        x, r, a = s.wheel(p); R = s.R * 0.68; k = 2 * np.pi / s.spokes; b = np.abs(a - k * np.round(a / k)) * r; dish = s.tyre / 2 - 0.018 - 0.030 * (1 - np.clip(r / R, 0, 1)) ** 2 * 0 - 0.028 * np.exp(-((r - R * 0.55) / (R * 0.35)) ** 2)
        barrel = np.maximum(np.maximum(r - R - 0.002, R - 0.022 - r), np.abs(x - 0.02) - s.tyre / 2 + 0.024); spoke = np.maximum(np.maximum(b - lerp(0.030, 0.020, np.clip(r / R, 0, 1)), r - R + 0.01), np.abs(x - dish + 0.014) - 0.014); hub = np.maximum(r - 0.062, np.abs(x - dish + 0.010) - 0.018); return union(union(spoke, hub, k=0.014), barrel, k=0.008)
    def disc(s, p): x, r, _ = s.wheel(p); return np.maximum(r - s.R * 0.62, np.abs(x - 0.015) - 0.012)
    def parts(s, n=1.0):
        b = ((-s.W - .24, .02, s.L0 - .08), (s.W + .24, s.H + .1, s.L1 + .08)); lo = ((-s.W - .1, -.02, max(s.axles[0], s.L0 - .3) - s.R - .1), (s.W + .1, 2 * s.R + .1, s.axles[1] + s.R + .1)); st = .020
        return [('paint', s.paint, b, st, int(3100 * n), 'paint', 'body'), ('glass', s.glass, b, .024, 420, 'glass', 'glass'), ('dark', s.dark, b, .017, int(1500 * n), 'trim', 'trim'), ('head', s.head, b, .016, 240, 'lamp', 'head'), ('tail', s.tail, b, .016, 240, 'lamp', 'tail'), ('bright', s.bright, b, .010, 260, 'trim', 'chrome'),
                ('tyres', s.tyres, lo, .018, 1200, 'trim', 'tyre'), ('rims', s.rims, lo, .013, 1050, 'rim', 'rim'), ('disc', s.disc, lo, .020, 160, 'trim', 'under')]

SEDAN = Car(L0=-2.30, L1=2.30, W=0.905, H=1.435, belt=0.930, R=0.325, axles=(-1.36, 1.40), belly=0.56, crease=0.74, sill=0.285, spokes=5, zmid=-0.25, blind=False, panel=None,
    top_pts=[(-2.35, 0.86), (-2.20, 0.945), (-1.70, 0.985), (-1.0, 0.955), (0.6, 0.945), (1.05, 0.925), (1.7, 0.835), (2.15, 0.725), (2.36, 0.61)], bot_pts=[(-2.35, 0.36), (-2.0, 0.24), (-1.5, 0.20), (1.6, 0.18), (2.1, 0.20), (2.35, 0.27)],
    house=((1.12, 0.905), (0.28, 1.405), (-0.96, 1.390), (-1.78, 0.950)), roof_pts=[(-1.4, 1.36), (-0.9, 1.412), (-0.2, 1.435), (0.25, 1.420), (0.7, 1.37)], gw=(0.785, 0.565), cpillar=0.075, posts=[(-0.22, -0.05)], doors=(-1.02, -0.20, 0.80), handles=(-0.80, 0.02), deck=None)
SUV = Car(L0=-2.42, L1=2.42, W=0.985, H=1.880, belt=1.120, R=0.395, axles=(-1.44, 1.50), belly=0.66, crease=0.92, sill=0.40, spokes=6, tyre=.26, zmid=-0.6, blind=False, panel=None, corner=7.0, lean=0.035, round=0.075, arch=0.065,
    top_pts=[(-2.45, 1.10), (-2.2, 1.140), (0.9, 1.140), (1.25, 1.120), (2.0, 1.055), (2.30, 0.985), (2.46, 0.80)], bot_pts=[(-2.45, 0.46), (-2.1, 0.34), (-1.4, 0.30), (1.5, 0.30), (2.1, 0.33), (2.45, 0.44)],
    house=((1.22, 1.105), (0.50, 1.840), (-2.16, 1.820), (-2.36, 1.110)), roof_pts=[(-2.3, 1.80), (-1.5, 1.870), (-0.2, 1.880), (0.45, 1.855), (0.9, 1.80)], gw=(0.880, 0.735), cpillar=0.060, posts=[(-0.22, -0.02), (-1.32, -0.02)], doors=(-1.30, -0.20, 0.92), handles=(-1.05, 0.05), handle_y=0.985, bump=0.60, nose_lamp=(0.80, 0.96), tail_lamp=(0.90, 1.16), tail_w=(0.80, 1.05), lamp_w=(0.52, 1.02), grille=(0.62, 0.92, 0.46), plate_y=0.78)
VAN = Car(L0=-2.90, L1=2.75, W=1.010, H=2.420, belt=1.260, R=0.350, axles=(-1.70, 1.85), belly=0.70, crease=0.98, sill=0.36, spokes=8, tyre=.24, zmid=-0.6, blind=True, panel=(-2.96, 0.62), corner=14.0, lean=0.030, round=0.075,
    top_pts=[(-2.95, 1.27), (-2.7, 1.280), (1.5, 1.280), (1.9, 1.240), (2.45, 1.060), (2.68, 0.90), (2.8, 0.72)], bot_pts=[(-2.85, 0.40), (-2.4, 0.30), (2.2, 0.28), (2.8, 0.36)],
    house=((2.02, 1.230), (1.02, 2.330), (-2.76, 2.390), (-2.88, 1.250)), roof_pts=[(-2.8, 2.36), (-1.8, 2.42), (0.2, 2.42), (1.0, 2.35), (1.5, 2.2)], gw=(0.950, 0.840), cpillar=0.060, posts=[(0.66, -0.02)], doors=(-0.30, 0.62, 1.62), handles=(0.80, -0.12), handle_y=1.12, bump=0.58, nose_lamp=(0.72, 0.96), tail_lamp=(0.86, 1.30), tail_w=(0.86, 1.05), lamp_w=(0.56, 1.02), grille=(0.56, 0.74, 0.50), plate_y=0.62)
# The front of a lorry: what is behind the cab (a box, a flat bed, a car carrier) is the level's business. Bed height 1.05.
CAB = Car(L0=0.50, L1=3.30, W=1.130, H=2.560, belt=1.500, R=0.480, axles=(-9.0, 2.30), belly=0.90, crease=1.15, sill=0.62, spokes=8, tyre=.30, zmid=1.3, blind=False, panel=None, corner=11.0, lean=0.035, round=0.085, arch=0.080,
    top_pts=[(0.6, 1.52), (1.9, 1.520), (2.2, 1.470), (2.8, 1.380), (3.15, 1.250), (3.35, 0.95)], bot_pts=[(0.6, 0.52), (3.0, 0.50), (3.35, 0.60)],
    house=((2.26, 1.470), (1.62, 2.500), (0.56, 2.500), (0.52, 1.500)), roof_pts=[(0.6, 2.50), (1.0, 2.55), (1.4, 2.55), (1.8, 2.46)], gw=(1.040, 0.930), cpillar=0.120, posts=[], doors=(0.86, 1.86), handles=(1.02,), handle_y=1.32, bump=0.82, nose_lamp=(0.88, 1.10), tail_lamp=(0.70, 0.72), lamp_w=(0.60, 1.02), grille=(0.86, 1.22, 0.56), plate_y=0.8)

# ---- the helicopter: a light turbine, 9 m, on skids. The rotors turn, so they are joints of their own.
RZ, RY = 0.15, 2.72
def hull(p):
    z = p[:, 2]; Z = [-1.95, -1.55, -1.0, -0.3, 0.6, 1.3, 1.85, 2.25, 2.48]; w = curve(list(zip(Z, [.30, .46, .66, .80, .82, .74, .55, .33, .10])))(z); t = curve(list(zip(Z, [1.98, 2.10, 2.22, 2.28, 2.24, 2.02, 1.62, 1.28, 1.06])))(z); b = curve(list(zip(Z, [1.42, 1.02, .76, .62, .60, .62, .68, .78, .92])))(z)
    c, h = (t + b) / 2, (t - b) / 2; r = ((np.abs(p[:, 0]) / w) ** 2.5 + (np.abs(p[:, 1] - c) / h) ** 2.5 + 1e-9) ** (1 / 2.5); d = (r - 1) * np.minimum(w, h) * 0.8; return np.maximum(d, np.maximum(z - 2.5, -1.95 - z))
def heli(p):
    q = m(p); d = hull(p); eng = ellipsoid(p, (0, 2.34, -0.45), (0.40, 0.30, 1.05)); d = union(d, eng, k=0.14); boom = cone(p, (0, 1.80, -1.55), (0, 2.10, -5.15), 0.250, 0.105); d = union(d, boom, k=0.16)
    fin = np.maximum(np.abs(p[:, 0]) - 0.035, np.maximum(np.maximum(plane((-4.75, 2.0), (-5.35, 3.05), (1, 0))(p), plane((-5.25, 2.0), (-5.75, 3.05), (-1, 0))(p)), np.maximum(p[:, 1] - 3.02, 1.25 - p[:, 1]))); tp = box(p, (0, 2.03, -4.35), (0.82, 0.018, 0.16), 0.015); end = box(q, (0.82, 2.06, -4.40), (0.016, 0.21, 0.22), 0.012); d = union(d, fin, tp, end, k=0.03)
    glass = canopy(p); d = cut(d, glass - 0.012, k=0.01)
    for z0 in (-0.62, 0.34): d = cut(d, np.where((q[:, 0] > 0.4) & (p[:, 1] > 0.78) & (p[:, 1] < 2.05), np.abs(p[:, 2] - z0) - 0.004, 9.) + .002, k=.014)
    return cut(d, np.maximum(box(q, (0.42, 2.38, 0.36), (0.12, 0.10, 0.20), 0.05), 0), k=0.03)
def canopy(p):
    q = m(p); d = hull(p) - 0.010; z = p[:, 2]; y = p[:, 1]; front = np.maximum(0.62 - z, np.maximum(1.10 + 0.10 * (z - 1.4) - y, y - 2.06)); post = np.abs(z - 1.02 + (y - 1.4) * 0.30) - 0.035; mid = np.maximum(0.028 - q[:, 0], 0) if False else np.abs(p[:, 0]) - 0.026; f = np.maximum(front, -np.minimum(post, np.where(z > 0.9, mid, 9.))); side = np.maximum(np.maximum(-0.46 - z, z - 0.22), np.maximum(1.28 - y, np.maximum(y - 1.92, 0.4 - q[:, 0]))); return both(d, np.minimum(f, side), k=0.02)
def interior(p): return np.maximum(hull(p) + 0.075, np.maximum(p[:, 1] - 2.0, 1.0 - p[:, 1]))
def skids(p):
    q = m(p); d = rod(q, [(1.02, 0.20, 2.05), (1.05, 0.055, 1.72), (1.05, 0.045, 1.0), (1.05, 0.045, -0.4), (1.05, 0.045, -1.35)], 0.045, n=24); return union(d, *[tube(q, [(0.0, 0.70, z), (0.55, 0.62, z), (1.05, 0.05, z)], 0.036, k=0.02) for z in (1.05, -0.75)], k=0.02)
def mast(p): c = p - v(0, 0, RZ); r = np.sqrt(c[:, 0] ** 2 + c[:, 2] ** 2); d = np.maximum(r - 0.055, np.maximum(2.2 - p[:, 1], p[:, 1] - RY - 0.05)); d = union(d, ellipsoid(p, (0, RY - 0.12, RZ), (0.16, 0.05, 0.16)), k=.03); ex = tube(m(p), [(0.20, 2.42, -0.85), (0.34, 2.52, -1.25)], [0.095, 0.105]); return union(d, cut(ex, tube(m(p), [(0.30, 2.49, -1.10), (0.36, 2.54, -1.35)], 0.080)))
def rotor(p):
    r = np.sqrt(p[:, 0] ** 2 + p[:, 2] ** 2); a = np.arctan2(p[:, 0], p[:, 2]); k = np.pi / 2; a = a - k * np.round(a / k); x, z = r * np.sin(a), r * np.cos(a); y = p[:, 1] - 0.035 + 0.0052 * z ** 2 + 0.10 * (x + 0.03) * smooth(0.4, 1.0, z); d = np.maximum(np.maximum(np.abs(x + 0.03) - 0.120, np.abs(y) - 0.012 * (1 - 0.6 * np.abs(x) / .13)), np.maximum(0.62 - z, z - 4.45)); return union(d, box(np.stack([x, y, z], -1), (0, 0, 0.40), (0.045, 0.030, 0.36), 0.02), np.maximum(r - 0.13, np.abs(p[:, 1] - 0.02) - 0.07), k=0.01)
def tail_rotor(p): r = np.sqrt(p[:, 1] ** 2 + p[:, 2] ** 2); a = np.arctan2(p[:, 1], p[:, 2]); a = a - np.pi * np.round(a / np.pi); z, y = r * np.cos(a), r * np.sin(a); return union(np.maximum(np.maximum(np.abs(y) - 0.055, np.abs(p[:, 0]) - 0.009), z - 0.62), np.maximum(r - 0.07, np.abs(p[:, 0]) - 0.06))
def beacon(p): return union(ellipsoid(p, (0, 3.06, -5.55), (0.04, 0.06, 0.07)), ellipsoid(p, (0, 0.60, 0.6), (0.07, 0.05, 0.07)))
hb = ((-1.3, 0, -6), (1.3, 3.2, 2.7))
HELI = [('paint', heli, hb, .024, 4200, 'paint', 'body'), ('glass', canopy, hb, .020, 900, 'glass', 'glass'), ('inside', interior, hb, .04, 300, 'trim', 'under'), ('skids', skids, hb, .018, 900, 'trim', 'trim'), ('mast', mast, hb, .018, 700, 'trim', 'under'), ('beacon', beacon, hb, .015, 200, 'lamp', 'tail')]
FLEET = {'sedan': SEDAN.parts(), 'suv': SUV.parts(), 'van': VAN.parts(), 'cab': [x for x in CAB.parts() if x[0] not in ('tail', 'bright')], 'heli': HELI, 'rotor': [('blades', rotor, ((-4.6, -.2, -4.6), (4.6, .2, 4.6)), .020, 1400, 'trim', 'blade')], 'tailrotor': [('blades', tail_rotor, ((-.1, -.7, -.7), (.1, .7, .7)), .010, 260, 'trim', 'blade')]}
PAINT = ['body', 'glass', 'trim', 'head', 'tail', 'chrome', 'tyre', 'rim', 'under', 'blade']; I = {n: i for i, n in enumerate(PAINT)}; SURF = ['paint', 'glass', 'trim', 'rim', 'lamp']
def build(names):
    import tony; out = []; order = list(FLEET)
    for joint in names:
        n0 = 0
        for name, fld, bx, step, n, surf, paint in FLEET[joint]:
            p, f = mesh(fld, *bx, step); 
            if len(f) == 0: print(joint, name, 'EMPTY'); continue
            p, f = tony.thin(p, f, n); g = grad(fld, p, .004); ao = occlusion(fld, p, g, .16); t0, t1, t2 = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]; back = (np.cross(t1 - t0, t2 - t0) * (g[f[:, 0]] + g[f[:, 1]] + g[f[:, 2]])).sum(1) < 0; f = np.where(back[:, None], f[:, ::-1], f); k = len(p); n0 += len(f)
            if joint in ('sedan', 'suv', 'van', 'cab'): ao = ao * lerp(0.55, 1.0, smooth(0.05, 0.75, p[:, 1]))      # the road shuts the light out from below
            out.append(dict(name=name, joint=joint, surf=surf, p=p, n=g.astype(f32), f=f, a=np.full(k, I[paint]), b=np.full(k, I[paint]), mix=np.zeros(k), ao=ao, idx=np.zeros((k, 4), int), w=np.tile([1., 0, 0, 0], (k, 1))))
        print(f'{joint:10s}{n0:6d} triangles', flush=True)
    return out
if __name__ == '__main__':
    import tony; names = sys.argv[1:] or list(FLEET); out = build(names); np.save('/tmp/fleet-parts.npy', np.array(out, dtype=object), allow_pickle=True)
    if not sys.argv[1:]: tony.pack(out, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/rig/fleet.bin'), PAINT, SURF, [], by=lambda x: (x['joint'], x['surf']))
