#!/usr/bin/env python3
"""Sculpt the rider's chair and write public/rig/chair.bin.   python tools/sculpt/chair.py
The same chair as ChairModel's tier 1, joint for joint and to the same measurements: hands, knee and casters are all placed by them."""
import sys, os, numpy as np
from sdf import *
SEAT_W, SEAT_D, SEAT_T, SEAT_Y, BACK_W, BACK_H, GAP, SPOKE, R, W = 0.46, 0.44, 0.105, 0.455, 0.405, 0.315, 0.100, 0.275, 0.028, 0.022
FORK_Y = R * 2.05; SPOKE_Y = FORK_Y + 0.020; TOP_Y = FORK_Y + 0.080; TRAIL = R * 0.42
def m(p): q = p.copy(); q[:, 0] = np.abs(q[:, 0]); return q
def sq(x, z, a, b, n): return ((np.abs(x) / a) ** n + (np.abs(z) / b) ** n + 1e-9) ** (1 / n)
def cyl(p, y0, y1, r0, r1, c=0.003, cx=0.0, cz=0.0):
    y = p[:, 1]; t = np.clip((y - y0) / (y1 - y0), 0, 1); r = np.sqrt((p[:, 0] - cx) ** 2 + (p[:, 2] - cz) ** 2) - (r0 + (r1 - r0) * t) + c; h = np.maximum(y0 - y, y - y1) + c; return np.sqrt(np.maximum(r, 0) ** 2 + np.maximum(h, 0) ** 2) + np.minimum(np.maximum(r, h), 0) - c

# ---- under him: five legs, five casters, the gas lift
def base(p):
    a = np.arctan2(p[:, 0], p[:, 2]) - np.pi; k = 2 * np.pi / 5; a = a - k * np.round(a / k); r = np.sqrt(p[:, 0] ** 2 + p[:, 2] ** 2); x, z, y = r * np.sin(a), r * np.cos(a), p[:, 1]
    t = np.clip(z / SPOKE, 0, 1); w = lerp(0.0360, 0.0165, t ** 0.8); h = lerp(0.0240, 0.0125, t); yc = SPOKE_Y + 0.020 * (1 - t) ** 2 - 0.002; e = np.maximum(-z, z - SPOKE + 0.004)
    leg = np.sqrt((x / w) ** 2 + (np.maximum(np.abs(y - yc) - h * 0.35, 0) / (h * 0.65)) ** 2 + 1e-9) - 1; leg = both(leg * np.minimum(w, h), e, k=0.010); q = np.stack([x, y, z], -1); leg = union(leg, cyl(q, SPOKE_Y - 0.022, SPOKE_Y + 0.012, 0.0205, 0.0195, 0.005, 0, SPOKE - 0.006), k=0.012)
    rib = np.maximum(np.maximum(np.abs(x) - 0.0035, np.abs(z - 0.150) - 0.080), -(y - yc)); leg = cut(leg, np.where(y > yc, rib, 9.0), k=0.006); return union(leg, cyl(p, SPOKE_Y - 0.020, SPOKE_Y + 0.052, 0.0560, 0.0440, 0.012), k=0.022)
def fork(p):
    ax = v(0, -(FORK_Y - R), TRAIL); d = cyl(p, -0.022, 0.028, 0.0100, 0.0080, 0.002); q = p - ax; r = np.sqrt(q[:, 1] ** 2 + q[:, 2] ** 2); hood = np.maximum(np.abs(r - R - 0.0062) - 0.0024, np.abs(q[:, 0]) - W - 0.0075); hood = np.maximum(hood, -(q[:, 1] * 0.8 - q[:, 2] * -0.55) - 0.006); web = np.maximum(np.maximum(r - R * 0.92, np.abs(q[:, 0]) - 0.0028), -q[:, 1] - 0.004)
    return union(d, union(hood, web, k=0.004), ellipsoid(p, (0, -0.020, 0.002), (0.0150, 0.0080, 0.0170)), k=0.007)
def wheels(p): q = m(p) - v(W * 0.60 + 0.004, 0, 0); r = np.sqrt(q[:, 1] ** 2 + q[:, 2] ** 2); d = np.sqrt(np.maximum(r - R + 0.0075, 0) ** 2 + np.maximum(np.abs(q[:, 0]) - W * 0.5 + 0.0075, 0) ** 2) - 0.0075; return cut(d, np.maximum(np.maximum(np.abs(r - 0.0185) - 0.0012, 0), W * 0.5 - 0.0015 - q[:, 0]) - 0.0004, k=0.002)
def hubs(p): q = m(p) - v(W * 1.10 + 0.0045, 0, 0); r = np.sqrt(q[:, 1] ** 2 + q[:, 2] ** 2); return np.maximum(r - 0.0115, np.abs(q[:, 0]) - 0.0024 - 0.0016 * smooth(0.010, 0.0, r))
RISE = SEAT_Y - TOP_Y - 0.100
def lift(p): return union(cyl(p, 0.0, RISE * 0.58, 0.0330, 0.0290, 0.003), cyl(p, RISE * 0.40, RISE + 0.030, 0.0190, 0.0190, 0.002))
def lift_dark(p): return union(cyl(p, -0.012, 0.012, 0.0430, 0.0380, 0.006), cyl(p, RISE * 0.55, RISE * 0.55 + 0.020, 0.0350, 0.0320, 0.006), k=0.004)

# ---- the seat: a slab of foam in tight cloth
def cushion(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]; r = sq(x, z, SEAT_W * 0.5, SEAT_D * 0.5, 4.2); front = smooth(-0.06, -0.22, z)
    top = SEAT_T - 0.014 * np.exp(-((x / 0.13) ** 2 + ((z - 0.05) / 0.13) ** 2)) + 0.010 * smooth(0.13, 0.21, np.abs(x)) * (1 - front) - 0.034 * front ** 1.5 + 0.008 * smooth(0.12, 0.20, z); bottom = 0.004 + 0.010 * front
    mid, half = (top + bottom) / 2, (top - bottom) / 2; side = (r - 1) * 0.21; c = 0.040; a, b = np.maximum(side + c, 0), np.maximum(np.abs(y - mid) - half + c, 0); d = np.sqrt(a * a + b * b) + np.minimum(np.maximum(side + c, np.abs(y - mid) - half + c), 0) - c
    # Sewn: one line round the edge, one across where the front rolls over.
    d = cut(d, np.maximum(np.abs(y - lerp(0.066, 0.045, front)) - 0.0016, np.abs(side) - 0.02) + 0.0008, k=0.0100); d = cut(d, np.where(y > 0.05, np.abs(z + 0.118 + 0.10 * x * x) - 0.0014, 9.0) + 0.0008, k=0.0120)
    for x0, z0, ang, l in [(0.060, -0.080, 0.5, 0.06), (-0.075, -0.060, -0.7, 0.07), (0.020, 0.110, 0.1, 0.05), (-0.110, 0.080, 1.1, 0.05)]: dx, dz = np.cos(ang) * l, np.sin(ang) * l; d = union(d, tube(p, [(x0 - dx, top.mean() * 0 + 0.086, z0 - dz), (x0, 0.0905, z0), (x0 + dx, 0.086, z0 + dz)], [0.003, 0.0065, 0.003]), k=0.016)
    return d
def piping(p):
    x, z = p[:, 0], p[:, 2]; front = smooth(-0.06, -0.22, z); side = (sq(x, z, SEAT_W * 0.5, SEAT_D * 0.5, 4.2) - 1) * 0.21; return np.sqrt((side + 0.0015) ** 2 + (p[:, 1] - lerp(0.066, 0.045, front)) ** 2) - 0.0036
def pan(p):
    x, z = p[:, 0], p[:, 2]; r = (sq(x, z, SEAT_W * 0.455, SEAT_D * 0.455, 3.6) - 1) * 0.19; d = both(r, np.maximum(-0.048 + 0.020 * smooth(0.10, 0.20, np.abs(x)) - p[:, 1], p[:, 1] - 0.012), k=0.016); return union(d, box(p, (0, -0.082, 0.012), (0.0780, 0.0360, 0.0880), 0.016), k=0.014)
def knobs(p): return union(tube(p, [(0.070, -0.082, -0.030), (0.140, -0.086, -0.034), (0.205, -0.078, -0.040)], [0.0052, 0.0052, 0.0052]), tube(p, [(0.186, -0.0795, -0.039), (0.240, -0.074, -0.043)], [0.0088, 0.0100], flat=0.55, up=(0, 1, 0)), cyl(p[:, [1, 2, 0]] + v(0, 0, 0), 0, 1e-3, 1e-3, 1e-3) * 0 + 9, cyl(np.stack([p[:, 0], p[:, 2] + 0.072, p[:, 1] + 0.086], -1), -0.034, 0.0, 0.0240, 0.0240, 0.005))
ARM_X = SEAT_W * 0.5 + 0.020
def arms(p):
    q = m(p); up = (1, 0, 0); hoop = rod(q, [(0.130, -0.030, 0.085), (ARM_X - 0.012, -0.036, 0.090), (ARM_X + 0.003, 0.010, 0.096), (ARM_X, 0.090, 0.104), (ARM_X, 0.158, 0.108), (ARM_X, 0.178, 0.070), (ARM_X, 0.177, 0.000), (ARM_X, 0.177, -0.080)], [0.0140, 0.0160, 0.0165, 0.0150, 0.0140, 0.0130, 0.0125, 0.0120], 0.66, up, 40)
    return union(hoop, rod(q, [(0.130, -0.030, 0.006), (ARM_X - 0.012, -0.036, 0.000), (ARM_X + 0.003, 0.010, -0.014), (ARM_X, 0.090, -0.050), (ARM_X, 0.176, -0.090)], [0.0130, 0.0150, 0.0155, 0.0140, 0.0120], 0.66, up, 32), k=0.010)
def pads(p): d = rod(m(p), [(ARM_X, 0.186, 0.142), (ARM_X, 0.1895, 0.060), (ARM_X, 0.1895, -0.050), (ARM_X + 0.002, 0.181, -0.122)], [0.0270, 0.0290, 0.0290, 0.0250], flat=0.56); return both(d, 0.1735 - p[:, 1], k=0.004)

# ---- the back: a moulded shell behind, two cushions in front, a rolled top edge for his hands
def bend(p): q = p.copy(); y = p[:, 1] - GAP; q[:, 2] = p[:, 2] + 0.55 * p[:, 0] ** 2 + 0.010 * np.cos(np.clip(y / BACK_H, -0.2, 1.1) * np.pi * 1.15 - 0.4); return q
def shell(p):
    q = bend(p); y = q[:, 1] - GAP - BACK_H * 0.5; r = (sq(q[:, 0], y, BACK_W * 0.5 - 0.022 * smooth(0.02, -0.16, y), BACK_H * 0.5 + 0.004, 4.0) - 1) * 0.16; z = q[:, 2] - 0.0400; d = both(r, np.abs(z) - 0.0110 - 0.0030 * smooth(0, -0.10, r), k=0.012)
    ribs = np.where(q[:, 2] > 0.045, np.maximum(np.abs(np.abs(q[:, 0]) - 0.110) - 0.0020, np.abs(y) - 0.105), 9.0); d = cut(d, ribs + 0.0008, k=0.0090)
    spine = tube(p, [(0, -0.052, -0.040), (0, 0.000, 0.020), (0, 0.070, 0.0500), (0, 0.190, 0.0480)], [0.0300, 0.0330, 0.0360, 0.0260], flat=0.42, up=(0, 0.25, 1), k=0.02); return union(d, spine, k=0.012)
def pad(p, yc, hh, w, zc, tk, belly):
    q = bend(p); y = q[:, 1] - GAP - yc; r = (sq(q[:, 0], y, w, hh, 3.8) - 1) * min(w, hh); z = zc - belly * np.clip(1 - (q[:, 0] / w) ** 2, 0, 1) * np.clip(1 - (y / hh) ** 2, 0, 1); c = 0.020; a, b = np.maximum(r + c, 0), np.maximum(np.abs(q[:, 2] - z) - tk + c, 0); return np.sqrt(a * a + b * b) + np.minimum(np.maximum(r + c, np.abs(q[:, 2] - z) - tk + c), 0) - c
def back_cushion(p):
    low, up = pad(p, 0.074, 0.074, BACK_W * 0.470, 0.0040, 0.0270, 0.018), pad(p, 0.228, 0.080, BACK_W * 0.455, 0.0080, 0.0250, 0.008); d = union(low, up, k=0.003); q = bend(p)
    lip = rod(q, [(-0.172, GAP + BACK_H - 0.030, 0.014), (-0.130, GAP + BACK_H + 0.000, 0.011), (0, GAP + BACK_H + 0.010, 0.010), (0.130, GAP + BACK_H + 0.000, 0.011), (0.172, GAP + BACK_H - 0.030, 0.014)], [0.0240, 0.0280, 0.0290, 0.0280, 0.0240], 1.0, (0, 0, 1), 36); d = union(d, lip, k=0.006)
    return cut(d, np.where(q[:, 2] < 0.0, np.maximum(np.abs(np.abs(q[:, 0]) - 0.082 - 0.10 * (q[:, 1] - GAP - 0.20) ** 2) - 0.0014, np.abs(q[:, 1] - GAP - 0.16) - 0.135), 9.0) + 0.0008, k=0.0110)
def shell_face(p): q = bend(p); return q[:, 0], q[:, 1] - GAP - 0.182, q[:, 2] - 0.0528
def sticker(p): x, y, z = shell_face(p); r = np.sqrt((x + 0.004) ** 2 + y ** 2); return np.maximum(r - 0.0570, np.abs(z) - 0.0022)
def arrow(p):
    """What he stuck on the back of it: a line going up."""
    x, y, z = shell_face(p); x = -x; q = np.stack([x - 0.004 + 0.004, y, np.zeros_like(x)], -1).astype(f32); d = tube(q, [(-0.038, -0.022, 0), (-0.014, -0.001, 0), (0.001, -0.013, 0), (0.026, 0.018, 0)], 0.0052); hd = np.array([0.0335, 0.0270, 0], f32); u = q - hd; k = (u[:, 0] + u[:, 1]) * 0.7071; w = np.abs(u[:, 0] - u[:, 1]) * 0.7071; head = np.maximum(k - 0.006, (w + (k - 0.006) * 0.75)) - 0.000; head = np.maximum(head, -k - 0.012); return np.maximum(np.minimum(d, head), np.abs(z) - 0.0036)
def tape(p): x, y, z = shell_face(p); u = (x - 0.128) * 0.94 + (y + 0.080) * 0.34; w = -(x - 0.128) * 0.34 + (y + 0.080) * 0.94; return np.maximum(np.maximum(np.abs(u) - 0.034, np.abs(w) - 0.0125), np.abs(z + 0.0004) - 0.0020)

PAINT = ['cloth', 'pipe', 'plastic', 'dark', 'chrome', 'tyre', 'hub', 'cream', 'green', 'tape', 'pad']; I = {n: i for i, n in enumerate(PAINT)}; SURF = ['cloth', 'gloss', 'metal']
# joint, name, field, box, step, triangles, surface, paint
PARTS = [
 ('base', 'base', base, ((-.32, .03, -.32), (.32, .16, .32)), .0030, 3400, 'gloss', 'plastic'), ('fork', 'fork', fork, ((-.05, -.06, -.05), (.05, .04, .08)), .0013, 620, 'gloss', 'dark'), ('wheel', 'wheels', wheels, ((-.05, -.04, -.04), (.05, .04, .04)), .0013, 900, 'cloth', 'tyre'), ('wheel', 'hubs', hubs, ((-.05, -.02, -.02), (.05, .02, .02)), .0011, 160, 'gloss', 'hub'),
 ('column', 'lift', lift, ((-.05, -.02, -.05), (.05, .32, .05)), .0020, 700, 'metal', 'chrome'), ('column', 'collars', lift_dark, ((-.06, -.03, -.06), (.06, .20, .06)), .0022, 500, 'gloss', 'dark'),
 ('seat', 'cushion', cushion, ((-.27, -.03, -.26), (.27, .15, .26)), .0032, 4200, 'cloth', 'cloth'), ('seat', 'piping', piping, ((-.27, .02, -.26), (.27, .09, .26)), .0018, 1500, 'cloth', 'pipe'), ('seat', 'pan', pan, ((-.25, -.14, -.24), (.25, .04, .24)), .0032, 1500, 'gloss', 'dark'), ('seat', 'knobs', knobs, ((.02, -.13, -.13), (.27, -.04, .02)), .0018, 460, 'gloss', 'dark'),
 ('seat', 'arms', arms, ((-.29, -.07, -.15), (.29, .21, .15)), .0024, 2400, 'gloss', 'plastic'), ('seat', 'pads', pads, ((-.30, .15, -.17), (.30, .22, .19)), .0022, 900, 'cloth', 'pad'),
 ('back', 'shell', shell, ((-.23, -.10, -.08), (.23, .45, .10)), .0030, 2600, 'gloss', 'plastic'), ('back', 'cushion', back_cushion, ((-.23, .07, -.08), (.23, .47, .07)), .0030, 3600, 'cloth', 'cloth'), ('back', 'sticker', sticker, ((-.08, .20, -.02), (.08, .36, .08)), .0016, 700, 'gloss', 'cream'), ('back', 'arrow', arrow, ((-.08, .20, -.02), (.08, .36, .08)), .0011, 700, 'gloss', 'green'), ('back', 'tape', tape, ((.07, .16, -.02), (.19, .25, .08)), .0013, 260, 'cloth', 'tape'),
]
if __name__ == '__main__':
    import tony; out = []
    for joint, name, fld, bx, step, n, surf, paint in PARTS:
        p, f = mesh(fld, *bx, step); p, f = tony.thin(p, f, n); g = grad(fld, p, .0014); ao = occlusion(fld, p, g, .035); t0, t1, t2 = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]; back = (np.cross(t1 - t0, t2 - t0) * (g[f[:, 0]] + g[f[:, 1]] + g[f[:, 2]])).sum(1) < 0; f = np.where(back[:, None], f[:, ::-1], f); k = len(p)
        out.append(dict(name=name, joint=joint, surf=surf, p=p, n=g.astype(f32), f=f, a=np.full(k, I[paint]), b=np.full(k, I[paint]), mix=np.zeros(k), ao=ao, idx=np.zeros((k, 4), int), w=np.tile([1., 0, 0, 0], (k, 1)))); print(f'{joint:7s}{name:9s}{len(f):6d}')
    np.save('/tmp/chair-parts.npy', np.array(out, dtype=object), allow_pickle=True); tony.pack(out, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/rig/chair.bin'), PAINT, SURF, [], by=lambda x: (x['joint'], x['surf']))
