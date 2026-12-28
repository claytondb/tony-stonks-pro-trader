#!/usr/bin/env python3
"""Sculpt the security guard and write public/rig/guard.bin.   python tools/sculpt/guard.py
A big man in a uniform a size too small: belly, moustache, aviators, peaked cap. Nobody should mistake him for Tony at forty metres.
Feet on y = 0. Sculpted looking down -z like Tony, turned round when written, because PoliceAI's rig looks down +z."""
import sys, os, numpy as np
from sdf import *
import head as H
HIP_Y, HIP_X, KNEE, NECK, SHO_Y, SHO_X, UPPER, FORE, OUT = 0.80, 0.118, 0.42, 1.36, 1.27, 0.228, 0.26, 0.25, 54
ARM = rot('z', OUT); SHOULDER = v(SHO_X, SHO_Y, 0); WRIST = v(0, -UPPER - FORE, 0)
def m(p): q = p.copy(); q[:, 0] = np.abs(q[:, 0]); return q
def side(p): return np.where(p[:, 0] < 0, -1.0, 1.0).astype(f32)
def arm(p): return (m(p) - SHOULDER) @ ARM
B_Y = [0.780, 0.830, 0.890, 0.970, 1.060, 1.150, 1.220, 1.270, 1.310, 1.345, 1.380]
def torso(p): return loft(p, B_Y, [0.170, 0.178, 0.190, 0.196, 0.190, 0.196, 0.198, 0.182, 0.140, 0.094, 0.074], [0.146, 0.158, 0.180, 0.194, 0.172, 0.148, 0.136, 0.120, 0.100, 0.084, 0.074], [0.000, -0.010, -0.026, -0.036, -0.022, -0.004, 0.004, 0.010, 0.012, 0.010, 0.008], power=[2.4] * 7 + [2.4, 2.2, 2.0, 2.0], cap=0.01)
def rolls(q, items, k=0.008): return union(*[rod(q, pts, r) for pts, r in items], k=k)
def shirt(p):
    q = m(p); a = arm(p); d = union(torso(p), ellipsoid(q, (0.180, 1.250, 0.004), (0.084, 0.064, 0.084)), k=0.035); sl = tube(a, [(-0.030, 0.030, 0), (0.002, -0.020, 0), (0.002, -0.110, 0), (0.004, -0.185, 0)], [0.066, 0.0740, 0.0690, 0.0670], k=0.02); d = union(d, sl, k=0.030)
    # Strained over the belly: creases run to the buttons. Bunched above the belt and under the arms.
    s = [([(0.020, 0.985, -0.232), (0.090, 0.992, -0.212), (0.170, 1.010, -0.120)], [0.002, 0.0105, 0.003]), ([(0.020, 0.945, -0.226), (0.100, 0.930, -0.200), (0.176, 0.930, -0.100)], [0.002, 0.0095, 0.003]), ([(0.020, 1.050, -0.198), (0.080, 1.075, -0.178), (0.150, 1.120, -0.110)], [0.002, 0.0095, 0.003]),
         ([(0.030, 0.852, 0.150), (0.110, 0.846, 0.142), (0.182, 0.850, 0.050)], [0.003, 0.0130, 0.004]), ([(0.190, 1.150, 0.076), (0.150, 1.060, 0.126), (0.080, 0.980, 0.150)], [0.004, 0.0120, 0.003]), ([(0.186, 1.100, 0.060), (0.160, 1.000, 0.110), (0.110, 0.920, 0.140)], [0.004, 0.0110, 0.003])]; d = union(d, rolls(q, s), k=0.022)
    hem = np.maximum(np.abs(a[:, 1] + 0.172) - 0.0020, 0) ; d = cut(d, np.where(q[:, 0] > 0.26, hem + 0.0030, 9.0), k=0.0110); d = cut(d, np.where(p[:, 2] < -0.05, np.abs(p[:, 0]) - 0.0015, 9.0) + 0.0030, k=0.0100)
    yoke = np.abs(p[:, 1] - 1.215 + 0.03 * smooth(0, 0.16, q[:, 0])) - 0.002; d = cut(d, np.where(np.maximum(q[:, 0] - 0.18, 0.04 - np.abs(p[:, 2])) < 0, yoke, 9.0) + 0.0035, k=0.0120)
    for x0, y0 in [(0.092, 1.120)]:
        pk = np.maximum(np.abs(q[:, 0] - x0) - 0.040, np.maximum(1.075 - p[:, 1] + 0.10 * np.abs(q[:, 0] - x0), p[:, 1] - 1.165)); fl = np.maximum(np.abs(q[:, 0] - x0) - 0.043, np.maximum(1.143 - p[:, 1] + 0.25 * np.abs(q[:, 0] - x0), p[:, 1] - 1.172)); d = np.where(p[:, 2] < -0.03, np.minimum(np.minimum(d, both(d - 0.0030, pk, k=0.002)), both(d - 0.0062, fl, k=0.002)), d)
    hole = tube(p, [(0, 1.330, 0.010), (0, 1.450, 0.008)], [0.0620, 0.0660]); inside = tube(a, [(0.004, -0.150, 0), (0.006, -0.260, 0)], [0.0560, 0.0600]); return cut(cut(d, union(hole, inside), k=0.004), box(p, (0, 0.72, 0), (0.4, 0.092, 0.4)), k=0.004)
def collar(p):
    q = m(p); c = p - v(0, 0, 0.008); r = np.sqrt(c[:, 0] ** 2 * 0.96 + c[:, 2] ** 2); back = smooth(-0.05, 0.06, c[:, 2]); top = 1.386 + 0.010 * back; y = p[:, 1]; stand = np.maximum(np.abs(r - 0.0700) - 0.0032, np.maximum(1.330 - y, y - top)); out = 0.0735 + (top - y) * lerp(0.80, 0.50, back); drop = lerp(0.054, 0.040, back) + 0.016 * smooth(0.030, 0.056, q[:, 0]) * (1 - back)
    leaf = np.maximum(np.abs(r - out) * 0.82 - 0.0038, np.maximum(top - drop - y, y - top)); gap = 0.004 + (top - y) * 0.50; leaf = np.where(c[:, 2] < -0.01, np.maximum(leaf, (gap - q[:, 0]) * 0.88), leaf); return union(union(stand, leaf, k=0.003), np.sqrt((r - 0.0718) ** 2 + (y - top) ** 2) - 0.0044, k=0.003)
def straps(p): q = m(p); y0 = 1.336 - 0.22 * (q[:, 0] - 0.09); return np.maximum(np.maximum(np.abs(np.where(True, torso_up(p), 0) - 0.0050) - 0.0028, np.abs(p[:, 2] - 0.006) - 0.0230), np.maximum(0.088 - q[:, 0], q[:, 0] - 0.212)) * 0.9
def torso_up(p): return np.where(p[:, 1] > 1.24, union(torso(p), ellipsoid(m(p), (0.180, 1.250, 0.004), (0.084, 0.064, 0.084)), k=0.035), 9.0)
def tz(p): """How far in front of his shirt a point is.""" ; return -torso(p)
def tie(p):
    y = p[:, 1]; k = np.maximum(np.maximum(np.abs(p[:, 0]) - 0.0150 - 0.26 * (y - 1.325), np.abs(y - 1.338) - 0.0200), np.abs(p[:, 2] + 0.0830) - 0.0120) * 0.85 - 0.004; w = np.interp(y, [1.00, 1.03, 1.06, 1.33], [0.0, 0.0310, 0.0330, 0.0150]).astype(f32); d = torso(p); b = np.maximum(np.maximum(np.abs(p[:, 0]) - w, np.abs(d - 0.0075) - 0.0042), np.maximum(1.00 - y, y - 1.33)) * 0.8; return np.where(p[:, 2] < -0.02, union(k, b, k=0.002), 9.0)
def trousers(p):
    q = m(p); d = loft(p, [0.710, 0.760, 0.810, 0.836], [0.172, 0.184, 0.180, 0.178], [0.140, 0.154, 0.156, 0.156], [0.008, 0.004, -0.004, -0.008], power=2.5, cap=0.012); d = union(d, ellipsoid(q, (0.078, 0.735, 0.078), (0.090, 0.094, 0.082)), k=0.030)
    leg = tube(q, [(0.102, 0.770, 0.000), (0.116, 0.640, -0.004), (0.118, 0.500, -0.008), (0.118, 0.420, -0.010), (0.118, 0.330, 0.006), (0.118, 0.220, 0.006), (0.118, 0.110, 0.002)], [0.1040, 0.1000, 0.0850, 0.0780, 0.0790, 0.0740, 0.0720], k=0.03); d = union(d, leg, k=0.024); c = q - v(0.118, 0, 0); c[:, 1] = p[:, 1]
    r = [([(-0.060, y, 0.020), (0, y + 0.004, 0.092), (0.066, y + 0.014, 0.016)], [0.003, 0.0115, 0.003]) for y in (0.460, 0.424, 0.386)] + [([(-0.050, 0.490, -0.040), (0, 0.500, -0.088), (0.052, 0.480, -0.040)], [0.003, 0.010, 0.003]), ([(-0.070, 0.745, -0.050), (-0.010, 0.745, -0.112), (0.070, 0.780, -0.060)], [0.003, 0.012, 0.003])]; r = [rolls(c, r)]
    for y, ph in [(0.205, 0.4), (0.172, 2.6), (0.142, 4.4)]: t = np.linspace(0, 1, 10); th = ph + t * 4.2; b = np.sin(np.pi * t); rr = 0.071 - 0.014 * (1 - b); r.append(tube(q, np.stack([0.118 + rr * np.cos(th), y + 0.018 * (t - 0.5), 0.004 + rr * np.sin(th)], -1), 0.0045 + 0.0080 * b, k=0.004))
    d = union(d, union(*r, k=0.004), k=0.022); d = cut(d, np.where((p[:, 2] > 0.02) & (p[:, 1] > 0.64), np.abs(p[:, 0]) - 0.0015, 9.0) + 0.0030, k=0.0110); return cut(both(d, 0.104 - p[:, 1], k=0.003), tube(q, [(0.118, 0.180, 0.002), (0.118, 0.060, 0.002)], [0.055, 0.064]), k=0.004)
def boots(p):
    q = m(p); d = union(tube(q, [(0.118, 0.052, 0.054), (0.116, 0.052, -0.030), (0.122, 0.050, -0.110), (0.126, 0.046, -0.186)], [0.0440, 0.0450, 0.0490, 0.0430], flat=0.92, up=(0, 1, 0), k=0.02), tube(q, [(0.118, 0.190, 0.006), (0.118, 0.060, 0.010)], [0.0540, 0.0500]), k=0.030); return both(d, 0.016 - q[:, 1], k=0.003)
def soles(p): q = m(p); d = tube(q, [(0.118, 0.012, 0.056), (0.116, 0.012, -0.040), (0.124, 0.012, -0.120), (0.126, 0.013, -0.188)], [0.0470, 0.0460, 0.0530, 0.0480], k=0.03); d = np.maximum(d, np.abs(q[:, 1] - 0.0115) - 0.0105) - 0.001; tread = np.where(q[:, 1] < 0.012, np.abs(((q[:, 2] + 5) % 0.030) - 0.015) - 0.004, 9.0); return cut(d, np.maximum(tread, 0.005 - 0.0 * d - 0.010), k=0.002) if False else d
def belt(p): ring = loft(p, [0.800, 0.846], 0.1860, 0.1650, -0.006, power=2.5, cap=0.005); return both(ring, -(ring + 0.013))
def kit(p):
    """What hangs off the belt: radio, torch, pouches, keys."""
    return union(box(p, (-0.196, 0.800, -0.010), (0.0220, 0.0560, 0.0330), 0.010), tube(p, [(-0.196, 0.850, -0.028), (-0.196, 0.915, -0.030)], [0.0065, 0.0055]), box(p, (0.198, 0.806, -0.030), (0.0200, 0.0380, 0.0340), 0.010), box(p, (0.150, 0.812, 0.116), (0.0340, 0.0300, 0.0190), 0.009, rot('y', -40)), box(p, (-0.150, 0.812, 0.116), (0.0340, 0.0300, 0.0190), 0.009, rot('y', 40)), tube(p, [(0.200, 0.836, 0.056), (0.204, 0.700, 0.060)], [0.0170, 0.0130]), tube(p, [(0.200, 0.850, 0.056), (0.200, 0.834, 0.056)], [0.0215, 0.0215]), box(p, (-0.110, 1.215, -0.118), (0.0170, 0.0240, 0.0100), 0.006), rod(p, [(-0.112, 1.190, -0.122), (-0.150, 1.080, -0.150), (-0.196, 0.940, -0.100), (-0.198, 0.860, -0.020)], 0.0036), k=0.003)
def buckle(p): return box(p, (0, 0.822, -0.1740), (0.0300, 0.0215, 0.0050), 0.004)
def badge(p):
    q = p - v(0.092, 1.205, 0); d = torso(p); x, y = np.abs(q[:, 0]), q[:, 1]; shield = np.maximum(x - 0.0260 + 0.40 * np.maximum(-y, 0) + 0.18 * np.maximum(y - 0.012, 0), np.abs(y) - 0.0320); star = np.sqrt(q[:, 0] ** 2 + y ** 2) - 0.0120; b = np.where(p[:, 2] < -0.03, np.minimum(np.maximum(shield, np.abs(d - 0.0090) - 0.0040), np.maximum(star, np.abs(d - 0.0130) - 0.0030)), 9.0) * 0.9
    n = np.where(p[:, 2] < -0.03, np.maximum(np.maximum(np.abs(p[:, 0] + 0.092) - 0.0340, np.abs(p[:, 1] - 1.192) - 0.0085), np.abs(d - 0.0090) - 0.0040), 9.0) * 0.9; return np.minimum(b, n)
def limbs(p): a = arm(p); return union(tube(a, [(0.002, -0.140, 0), (0, -0.210, 0), (0, -0.255, 0.004), (0.002, -0.320, 0), (0.002, -0.400, 0), (0, -0.470, 0)], [0.0540, 0.0520, 0.0470, 0.0540, 0.0480, 0.0380], k=0.02), ellipsoid(a, (0, -0.262, 0.030), (0.026, 0.028, 0.022)), k=0.02)
def gloves(p):
    """Fists: he means it."""
    h = arm(p) - WRIST; d = tube(h, [(0, 0.055, 0), (0, 0.010, 0), (0, -0.050, 0.004)], [0.0400, 0.0385, 0.0450], k=0.012); d = union(d, box(h, (0, -0.058, 0.006), (0.0480, 0.0420, 0.0330), 0.022), k=0.014); d = union(d, torus(h - v(0, 0.056, 0), (0, 0, 0), 0.0395, 0.0068), k=0.004)
    for i, x in enumerate([-0.0345, -0.0118, 0.0118, 0.0340]): d = union(d, rod(h, [(x, -0.052, -0.028), (x, -0.094, -0.024), (x, -0.102, 0.012), (x, -0.074, 0.034), (x, -0.050, 0.030)], [0.0130, 0.0142, 0.0136, 0.0124, 0.0110], 1.0, (1, 0, 0)), k=0.003)
    return union(d, rod(h, [(-0.036, -0.018, 0.010), (-0.052, -0.052, 0.020), (-0.034, -0.082, 0.040), (-0.010, -0.084, 0.044)], [0.0170, 0.0160, 0.0140, 0.0120], 1.0, (1, 0, 0)), k=0.008)
def baton(p): h = arm(p) - WRIST; d = union(tube(h, [(0, -0.066, 0.110), (0, -0.066, -0.360)], [0.0150, 0.0165]), torus(h - v(0, -0.066, -0.064), (0, 0, 0), 0.0190, 0.0070, axis=2), sphere(h, (0, -0.066, -0.360), 0.0190), k=0.004); return np.where(p[:, 0] < 0, d, 9.0)       # his right hand, once he is turned round

# ---- head: Tony's bones under a lot more face
def hp(p): return (p - v(0, NECK, 0.004)) / 1.10
WIDE = v(1.13, 1.0, 1.05)
def skin(p):
    q = hp(p); w = q / WIDE; d = H.skull(w); d = union(d, ellipsoid(m(q), (0.052, 0.062, -0.026), (0.048, 0.046, 0.056)), k=0.030); d = union(d, ellipsoid(q, (0, 0.024, -0.036), (0.070, 0.034, 0.052)), k=0.026)              # jowls, and a second chin
    d = union(d, union(ellipsoid(q, (0, 0.112, -0.122), (0.0230, 0.0210, 0.0210)), ellipsoid(m(q), (0.0190, 0.1070, -0.1100), (0.0125, 0.0115, 0.0140)), k=0.008), k=0.012); d = union(d, tube(q, [(0, 0.160, -0.100), (0, 0.118, -0.120)], [0.0110, 0.0150]), k=0.010); lip = tube(m(q), [(0, 0.0660, -0.1040), (0.026, 0.0640, -0.0930)], [0.0080, 0.0030]); d = union(d, lip, k=0.006); d = union(d, H.ear(w * v(1, 1, 1)), k=0.005)
    n = tube(q, [(0, 0.060, 0.012), (0, 0.000, 0.004), (0, -0.060, 0.002)], [0.0640, 0.0620, 0.0640], k=0.01); return union(d, n, k=0.022) * 1.05
def tache(p): q = m(hp(p)); d = rod(q, [(0.000, 0.0880, -0.1190), (0.018, 0.0870, -0.1170), (0.036, 0.0780, -0.1050), (0.050, 0.0600, -0.0900)], [0.0120, 0.0135, 0.0110, 0.0040], 0.72, (0, 0.2, -1)); return (d + 0.0012 * np.sin(q[:, 0] * 520 + q[:, 1] * 180)) * 1.05
def hair(p): q = hp(p) / WIDE; return union(both(H.cap(q) - 0.0030, q[:, 1] - 0.205, k=0.004), 0 * q[:, 0] + 9) * 1.05
def lens(p): q = m(hp(p)); c = q - v(0.0425, 0.1430, 0); x, y = c[:, 0], c[:, 1]; o = (np.sqrt((x / 0.0345) ** 2 + ((y - 0.10 * np.abs(x)) / 0.0260) ** 2 + 0.6 * np.maximum(-y, 0) * np.maximum(-x, 0) / 0.0009) - 1) * 0.026; z = q[:, 2] + 0.1120 - 3.2 * q[:, 0] ** 2; return np.maximum(o, np.abs(z) - 0.0030) * 0.95
def frame(p): q = m(hp(p)); c = q - v(0.0425, 0.1430, 0); x, y = c[:, 0], c[:, 1]; o = (np.sqrt((x / 0.0345) ** 2 + ((y - 0.10 * np.abs(x)) / 0.0260) ** 2 + 0.6 * np.maximum(-y, 0) * np.maximum(-x, 0) / 0.0009) - 1) * 0.026; z = q[:, 2] + 0.1120 - 3.2 * q[:, 0] ** 2; rim = np.sqrt(o ** 2 + z ** 2) - 0.0030; arms_ = tube(q, [(0.0760, 0.1520, -0.0920), (0.1080, 0.1500, -0.0560), (0.1130, 0.1440, 0.0100)], 0.0028); return union(rim, arms_, tube(q, [(0, 0.1560, -0.1140), (0.0140, 0.1540, -0.1120)], 0.0028), k=0.002)
def capd(p): return hp(p) - v(0, 0.206, 0.006)
def crown(p):
    q = capd(p) @ rot('x', 5); y = q[:, 1]; k = smooth(0.028, 0.078, y); a, b = lerp(0.1120, 0.1440, k), lerp(0.1240, 0.1520, k); r = (sq(q[:, 0], q[:, 2], a, b) - 1) * 0.12; top = 0.088 + 0.016 * smooth(0.02, -0.14, q[:, 2]) - 0.05 * (q[:, 0] ** 2 + q[:, 2] ** 2); return both(r, np.maximum(0.024 - y, y - top), k=0.016) * 1.05
def sq(x, z, a, b): return np.sqrt((x / a) ** 2 + (z / b) ** 2 + 1e-9)
def band(p): q = capd(p) @ rot('x', 5); r = (sq(q[:, 0], q[:, 2], 0.1135, 0.1255) - 1) * 0.118; return both(np.abs(r) - 0.0045, np.abs(q[:, 1] - 0.014) - 0.0170, k=0.003) * 1.05
def visor(p): q = capd(p) @ rot('x', 5); r = (sq(q[:, 0], q[:, 2] + 0.052, 0.1010, 0.1220) - 1) * 0.11; z = q[:, 1] + 0.004 - 0.30 * (q[:, 2] + 0.115) + 2.0 * q[:, 0] ** 2; inner = (sq(q[:, 0], q[:, 2], 0.1100, 0.1220) - 1) * 0.116; return np.maximum(np.maximum(np.maximum(r, -inner), np.abs(z) - 0.0034), q[:, 2] + 0.040) * 0.95
def capbadge(p): q = capd(p) @ rot('x', 5); c = q - v(0, 0.052, -0.1400); x, y = np.abs(c[:, 0]), c[:, 1]; return np.maximum(np.maximum(x - 0.0210 + 0.4 * np.maximum(-y, 0), np.abs(y) - 0.0240), np.abs(c[:, 2] - 0.10 * y) - 0.0080) * 0.9 - 0.001

# ---- joints
def T(t): a = np.eye(4); a[:3, 3] = t; return a
def R(r): a = np.eye(4); a[:3, :3] = r; return a
mir = np.diag([-1.0, 1, 1, 1]); BONES = []
def bone(n, mm): BONES.append((n, np.asarray(mm, float))); return len(BONES) - 1
def pair(n, mm): return bone('L' + n, mir @ mm @ mir), bone('R' + n, mm)
tors, headb, neckh = bone('Torso', T((0, HIP_Y, 0))), bone('Head', T((0, NECK, 0))), bone('NeckHalf', T((0, NECK, 0)))
sh = T(SHOULDER) @ R(ARM); el = sh @ T((0, -UPPER, 0)); hj = T((HIP_X, HIP_Y, 0)); kj = T((HIP_X, KNEE, 0)); aj = T((HIP_X, 0.095, 0.004))
Arm, Fore, UpLeg, Leg = pair('Arm', sh), pair('ForeArm', el), pair('UpLeg', hj), pair('Leg', kj); ShoH, ElbH, HipHf, KneeHf, Foot = pair('ShoulderHalf', sh), pair('ElbowHalf', el), pair('HipHalf', hj), pair('KneeHalf', kj), pair('Foot', aj); N = len(BONES)
class W:
    def __init__(s, p): s.p = p; s.w = np.zeros((len(p), N)); s.l = p[:, 0] < 0; s.q = m(p)
    def put(s, b, k): s.w[:, b] += k; return s
    def put2(s, pr, k): k = k * np.ones(len(s.p)); s.w[s.l, pr[0]] += k[s.l]; s.w[~s.l, pr[1]] += k[~s.l]; return s
    def done(s): o = np.argsort(-s.w, 1)[:, :4]; ww = np.take_along_axis(s.w, o, 1); return o, ww / np.maximum(ww.sum(1, keepdims=True), 1e-9)
def three(t): return np.clip(1 - 2 * t, 0, 1), 1 - np.abs(2 * t - 1), np.clip(2 * t - 1, 0, 1)
def w_arm(p): w = W(p); a = arm(p); s, r = -a[:, 1], np.sqrt(a[:, 0] ** 2 + a[:, 2] ** 2); t, h, b = three(smooth(-0.060, 0.065, s) * (1 - smooth(0.090, 0.150, r))); e0, e1, e2 = three(smooth(-0.055, 0.050, s - UPPER)); w.put(tors, t); w.put2(ShoH, h); w.put2(Arm, b * e0); w.put2(ElbH, b * e1); w.put2(Fore, b * e2); return w.done()
def w_leg(p):
    w = W(p); s = HIP_Y - p[:, 1]; seat = smooth(0, 0.10, p[:, 2]); t = smooth(-0.050, 0.080, s - 0.055 * seat) * lerp(smooth(-0.004, 0.085, w.q[:, 0]), 1, smooth(0.030, 0.100, s)); a, h, b = three(t); k0, k1, k2 = three(smooth(-0.090, 0.082, s - (HIP_Y - KNEE))); w.put(tors, a); right = smooth(-0.034, 0.034, p[:, 0])
    for i, k in ((0, 1 - right), (1, right)): w.put(HipHf[i], h * k); w.put(UpLeg[i], b * k0 * k); w.put(KneeHf[i], b * k1 * k); w.put(Leg[i], b * k2 * k)
    return w.done()
def w_boot(p): w = W(p); t = smooth(0.105, 0.185, p[:, 1]); w.put2(Foot, 1 - t); w.put2(Leg, t); return w.done()
def w_head(p): w = W(p); q = hp(p); t = np.maximum(smooth(-0.050, 0.040, q[:, 1]), smooth(-0.030, -0.070, q[:, 2])); a, h, b = three(t); w.put(tors, a); w.put(neckh, h); w.put(headb, b); return w.done()
def only(b): return lambda p: W(p).put(b, 1).done()
def only2(b): return lambda p: W(p).put2(b, 1).done()
PAINT = ['skin', 'shirt', 'trim', 'trousers', 'tie', 'leather', 'boot', 'sole', 'gold', 'lens', 'tache', 'cap', 'capBand', 'kit', 'glove']; I = {n: i for i, n in enumerate(PAINT)}; SURF = ['skin', 'cloth', 'gloss']
arms = ((-.80, .70, -.42), (.80, 1.36, .16)); tb = ((-.50, .78, -.26), (.50, 1.42, .22)); hb = ((-.20, 1.27, -.20), (.20, 1.74, .22)); lb = ((-.26, 0, -.27), (.26, .24, .14))
PARTS = [('shirt', shirt, tb, .0032, 5200, 'cloth', 'shirt', w_arm), ('collar', collar, tb, .0026, 1100, 'cloth', 'trim', only(tors)), ('straps', straps, tb, .0024, 420, 'cloth', 'capBand', only(tors)), ('tie', tie, tb, .0022, 700, 'cloth', 'tie', only(tors)), ('trousers', trousers, ((-.28, .08, -.22), (.28, .86, .22)), .0034, 3800, 'cloth', 'trousers', w_leg),
 ('boots', boots, lb, .0028, 1500, 'gloss', 'boot', w_boot), ('soles', soles, lb, .0028, 600, 'cloth', 'sole', only2(Foot)), ('belt', belt, ((-.22, .78, -.20), (.22, .87, .20)), .0026, 700, 'gloss', 'leather', only(tors)), ('kit', kit, ((-.25, .66, -.18), (.25, 1.26, .16)), .0024, 1900, 'gloss', 'kit', only(tors)), ('buckle', buckle, ((-.05, .79, -.19), (.05, .86, -.16)), .0014, 140, 'gloss', 'gold', only(tors)), ('badge', badge, ((-.15, 1.15, -.18), (.15, 1.26, -.08)), .0014, 700, 'gloss', 'gold', only(tors)),
 ('arms', limbs, arms, .0028, 1900, 'skin', 'skin', w_arm), ('gloves', gloves, arms, .0024, 2600, 'cloth', 'glove', only2(Fore)), ('baton', baton, arms, .0030, 500, 'gloss', 'kit', only2(Fore)),
 ('head', skin, hb, .0026, 3800, 'skin', 'skin', w_head), ('tache', tache, hb, .0018, 700, 'cloth', 'tache', only(headb)), ('hair', hair, hb, .0028, 700, 'cloth', 'tache', only(headb)), ('lens', lens, hb, .0018, 420, 'gloss', 'lens', only(headb)), ('frame', frame, hb, .0014, 700, 'gloss', 'gold', only(headb)), ('crown', crown, hb, .0030, 1300, 'cloth', 'cap', only(headb)), ('band', band, hb, .0024, 700, 'cloth', 'capBand', only(headb)), ('visor', visor, hb, .0022, 600, 'gloss', 'boot', only(headb)), ('capbadge', capbadge, hb, .0014, 260, 'gloss', 'gold', only(headb))]
if __name__ == '__main__':
    import tony; out = []; turn = np.diag([-1.0, 1, -1]).astype(f32); keep = []
    for name, fld, bx, step, n, surf, paint, weigh in PARTS:
        p, f = mesh(fld, *bx, step); p, f = tony.thin(p, f, n); g = grad(fld, p, .0016); ao = occlusion(fld, p, g, .040); idx, w = weigh(p); t0, t1, t2 = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]; back = (np.cross(t1 - t0, t2 - t0) * (g[f[:, 0]] + g[f[:, 1]] + g[f[:, 2]])).sum(1) < 0; f = np.where(back[:, None], f[:, ::-1], f); k = len(p)
        out.append(dict(name=name, surf=surf, p=p @ turn, n=(g @ turn).astype(f32), f=f, a=np.full(k, I[paint]), b=np.full(k, I[paint]), mix=np.zeros(k), ao=ao, idx=idx, w=w)); print(f'{name:9s}{len(f):6d}')
    np.save('/tmp/guard-parts.npy', np.array(out, dtype=object), allow_pickle=True); H4 = np.diag([-1.0, 1, -1, 1])
    # Turned round, his left is where his right was: the rig counts sides by x, so the names go by x too.
    names = {n: b for n, b in BONES}; swap = lambda n: n if n in ('Torso', 'Head', 'NeckHalf') else ('R' if n[0] == 'L' else 'L') + n[1:]
    tony.pack(out, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/rig/guard.bin'), PAINT, SURF, [[swap(n), [round(float(x), 6) for x in (H4 @ b @ H4).T.ravel()]] for n, b in BONES])
