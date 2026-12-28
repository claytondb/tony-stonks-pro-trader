"""Tony below the chin. Same frame as the rig's root: the seat of the chair is y = 0, he looks down -z, metres.
He is sculpted standing with his arms out sideways, so that nothing touches anything it should not grow into."""
from sdf import *

# The rig's own joints, straight out of StonksCharacter: change them there and here together.
HIPS, CHEST, HEAD = v(0, 0.085, 0), v(0, 0.430, 0.010), v(0, 0.718, 0.016)
SHOULDER, UPPER, FORE = v(0.188, 0.605, 0.010), 0.265, 0.250
HIP, THIGH, SHIN = v(0.108, 0.075, -0.010), 0.315, 0.450
OUT = 58                                                                # arms out this many degrees from hanging
ARM = rot('z', OUT)
def m(p): q = p.copy(); q[:, 0] = np.abs(q[:, 0]); return q
def side(p): return np.where(p[:, 0] < 0, -1.0, 1.0).astype(f32)        # -1 is his left
def arm(p): """Into the arm's own frame: it hangs down -y from the shoulder.""" ; return (m(p) - SHOULDER) @ ARM

# ---- shirt
TORSO = dict(ys=[0.140, 0.172, 0.200, 0.260, 0.340, 0.420, 0.500, 0.560, 0.600, 0.632, 0.660, 0.690],
             half_w=[0.146, 0.148, 0.158, 0.152, 0.156, 0.166, 0.176, 0.174, 0.160, 0.122, 0.082, 0.062], half_d=[0.108, 0.108, 0.122, 0.112, 0.110, 0.116, 0.121, 0.115, 0.102, 0.086, 0.072, 0.062],
             zs=[0.006, 0.006, 0.006, 0.006, 0.004, 0.002, 0.004, 0.010, 0.014, 0.014, 0.010, 0.008], power=[2.5, 2.5, 2.5, 2.5, 2.5, 2.6, 2.6, 2.6, 2.5, 2.3, 2.1, 2.0])
def rolls(q, s, items, k):
    """Soft rolls of cloth. Each is widest in the middle and sinks into the surface at both ends, so nothing looks laid on."""
    out = []
    for pts, r, sink, only in items:
        c = bezier(*pts, n=9).astype(f32); t = np.linspace(0, 1, 9); bump = np.sin(np.pi * np.clip(0.04 + 0.92 * t, 0, 1)) ** 0.8; inward = -c * v(1, 0, 1); inward /= np.maximum(np.linalg.norm(inward, axis=1), 1e-6)[:, None]; c = c + inward * (sink + r * 1.1 * (1 - bump))[:, None]
        d = tube(q, c, r * (0.45 + 0.55 * bump), k=0.004); out.append(np.where(s == only, d, 9.0) if only else d)
    return union(*out, k=k)
def folds_body(p):
    """Over the belt, out of the armpits, and across the small of the back."""
    return rolls(m(p), side(p), [
        ([(0.158, 0.212, 0.000), (0.158, 0.200, 0.118), (0.010, 0.208, 0.128)], 0.0150, 0.004, 0), ([(0.158, 0.232, 0.010), (0.160, 0.226, -0.110), (0.040, 0.210, -0.122)], 0.0140, 0.004, 0),
        ([(0.152, 0.278, 0.030), (0.130, 0.246, 0.124), (0.010, 0.262, 0.116)], 0.0120, 0.004, -1), ([(0.150, 0.300, 0.030), (0.130, 0.268, 0.122), (0.030, 0.240, 0.118)], 0.0125, 0.004, 1),
        ([(0.176, 0.545, 0.070), (0.150, 0.470, 0.118), (0.060, 0.400, 0.118)], 0.0130, 0.005, 0), ([(0.180, 0.520, 0.040), (0.172, 0.420, 0.092), (0.110, 0.330, 0.108)], 0.0125, 0.005, 0),
        ([(0.178, 0.520, -0.050), (0.164, 0.430, -0.100), (0.090, 0.350, -0.112)], 0.0130, 0.005, 0), ([(0.172, 0.585, 0.080), (0.140, 0.545, 0.128), (0.050, 0.520, 0.126)], 0.0110, 0.005, 0)], 0.010)
def sleeve(p):
    a = arm(p); d = tube(a, [(-0.035, 0.030, 0), (0, -0.010, 0), (0.002, -0.080, 0), (0.002, -0.175, 0)], [0.062, 0.0660, 0.0610, 0.0560], k=0.02)
    # Creases that wind round the arm, because the sleeve has been pushed up it.
    for y0, tw, r in [(-0.066, 0.4, 0.0065), (-0.100, 2.6, 0.0075), (-0.136, 4.4, 0.0080)]:
        t = np.linspace(0, 1, 7); th = tw + t * 3.6; d = union(d, tube(a, np.stack([0.0585 * np.cos(th), y0 + 0.030 * (t - 0.5), 0.0585 * np.sin(th)], -1), r * np.sin(np.pi * (0.12 + 0.76 * t))), k=0.012)
    return d
def cuffs(p):
    a = arm(p); u = a + v(0, 0.188, 0); r = np.sqrt(u[:, 0] ** 2 + u[:, 2] ** 2); th = np.arctan2(u[:, 2], u[:, 0]); y = u[:, 1] + 0.004 * np.sin(th * 2 + side(p)); w = 0.0012 * np.sin(th * 5 + 1.7)
    big = np.sqrt(np.maximum(np.abs(y) - 0.015, 0) ** 2 + np.maximum(np.abs(r - 0.0590 - w) - 0.0035, 0) ** 2) - 0.0050; fold = np.sqrt(np.maximum(np.abs(y + 0.017) - 0.004, 0) ** 2 + np.maximum(np.abs(r - 0.0535 - w) - 0.0035, 0) ** 2) - 0.0045; return union(big, fold, k=0.002)
def shirt_solid(p):
    d = loft(p, **TORSO, cap=0.01); d = union(d, ellipsoid(m(p), (0.150, 0.590, 0.010), (0.075, 0.058, 0.076)), k=0.035)                    # shoulders
    d = union(d, ellipsoid(m(p), (0.080, 0.545, 0.086), (0.062, 0.070, 0.045)), k=0.030)                                                 # shoulder blades
    d = union(d, sleeve(p), k=0.030); return union(d, folds_body(p), k=0.026)
def shirt(p): return union(shirt_body(p), tail(p), k=0.014)
def shirt_body(p):
    d = shirt_solid(p); q = m(p)
    # What makes it a shirt from behind: a yoke, and a pleat down the middle of the back.
    yoke = np.abs(p[:, 1] - (0.560 - 0.016 * smooth(0.0, 0.15, q[:, 0]))) - 0.0020; yoke = np.where(p[:, 2] > 0.035, np.maximum(yoke, q[:, 0] - 0.160), 9.0); d = cut(d, yoke + 0.0040, k=0.0120)
    pleat = np.maximum(np.maximum(np.abs(q[:, 0] - 0.0170 - 0.010 * smooth(0.54, 0.30, p[:, 1])) - 0.0020, 0.300 - p[:, 1]), p[:, 1] - 0.556); d = cut(d, np.where(p[:, 2] > 0.05, pleat, 9.0) + 0.0040, k=0.0120)
    # The front: a strip down the middle for the buttons, and a pocket.
    strip = np.maximum(np.abs(p[:, 0]) - 0.0165, np.maximum(0.150 - p[:, 1], p[:, 1] - 0.645)); front = p[:, 2] < -0.03; d = np.where(front, np.minimum(d, both(d - 0.0026, strip, k=0.0020)), d)
    pocket = np.maximum(np.abs(p[:, 0] + 0.088) - 0.036 + 0.0 * p[:, 1], np.maximum(0.432 - p[:, 1] + 0.12 * np.abs(p[:, 0] + 0.088), p[:, 1] - 0.520)); d = np.where(front, np.minimum(d, both(d - 0.0028, pocket, k=0.0020)), d)
    return cut(d, union(neck_hole(p), box(p, (0, 0.10, 0), (0.4, 0.055, 0.4))), k=0.004)
def neck_hole(p): return tube(p, [(0, 0.640, 0.012), (0, 0.760, 0.010)], [0.0540, 0.0600])
def collar(p):
    """A stand round the neck and two leaves folded down from it, open at the front: the tie has been loosened."""
    q = m(p); c = p - v(0, 0, 0.008); r = np.sqrt(c[:, 0] ** 2 * 0.96 + c[:, 2] ** 2); back = smooth(-0.05, 0.06, c[:, 2]); top = 0.690 + 0.014 * back; y = p[:, 1]
    stand = np.maximum(np.abs(r - 0.0600) - 0.0030, np.maximum(0.642 - y, y - top)); out = 0.0635 + (top - y) * lerp(0.58, 0.42, back); drop = lerp(0.056, 0.040, back) + 0.020 * smooth(0.030, 0.052, q[:, 0]) * (1 - back); leaf = np.maximum(np.abs(r - out) * 0.86 - 0.0034, np.maximum(top - drop - y, y - top))
    gap = 0.012 + (top - y) * 0.62; leaf = np.where(c[:, 2] < -0.01, np.maximum(leaf, (gap - q[:, 0]) * 0.85), leaf); roll = torus(p * v(0.98, 1, 1) - v(0, 0, 0.008), (0, 0, 0), 0.0622, 0.0040) * 0 + np.sqrt((r - 0.0622) ** 2 + (y - top) ** 2) - 0.0042; roll = np.where(c[:, 2] < -0.01, np.maximum(roll, gap - q[:, 0]), roll)
    return union(union(stand, leaf, k=0.003), roll, k=0.003)
def buttons(p): return union(*[ellipsoid(p, (0, y, z), (0.0056, 0.0056, 0.0030)) for y, z in [(0.255, -0.1120), (0.325, -0.1125), (0.395, -0.1185)]])
def tail(p):
    """Half of it has come out at the back. It did that on the first ollie."""
    x, y = p[:, 0] + 0.040, p[:, 1]; w = 0.118 - 0.022 * smooth(0.100, 0.015, y); low = 0.030 + 4.2 * x * x + 0.10 * x; under = np.minimum(trouser_bulk(p), loft(p, [0.140, 0.230], [0.152, 0.152], [0.114, 0.116], 0.006, power=2.5, cap=0.02))
    off = under - 0.0075 - 0.011 * smooth(0.13, 0.02, y) - 0.0052 * np.sin(x * 66 + 0.6) * smooth(0.17, 0.05, y) - 0.0035 * np.sin(x * 31 - 1.1); d = np.maximum(np.maximum(np.abs(off) - 0.0032, np.abs(x) - w), np.maximum(low - y, y - 0.215)); return np.where(p[:, 2] > 0.0, d, 9.0) * 0.8

# ---- trousers and belt
def trouser_bulk(p):
    q = m(p); d = loft(p, [0.030, 0.075, 0.120, 0.160, 0.176], [0.150, 0.158, 0.154, 0.147, 0.146], [0.104, 0.112, 0.110, 0.108, 0.108], [0.012, 0.010, 0.006, 0.006, 0.006], power=2.5, cap=0.012)
    d = union(d, ellipsoid(q, (0.068, 0.052, 0.062), (0.076, 0.084, 0.072)), k=0.030)
    leg = tube(q, [(0.092, 0.060, 0.000), (0.104, -0.060, -0.004), (0.108, -0.170, -0.010), (0.108, -0.240, -0.014), (0.108, -0.330, 0.004), (0.108, -0.480, 0.004), (0.108, -0.640, -0.006), (0.108, -0.676, -0.008)], [0.0900, 0.0860, 0.0740, 0.0680, 0.0665, 0.0625, 0.0590, 0.0610], k=0.03); return union(d, leg, k=0.022)
def trousers(p):
    q = m(p); s = side(p); d = trouser_bulk(p); r = []
    for y, ph in [(-0.560, 0.5), (-0.596, 2.4), (-0.630, 4.2)]:
        t = np.linspace(0, 1, 10); th = ph + t * 4.2; b = np.sin(np.pi * t); rr = 0.0575 - 0.012 * (1 - b); r.append(tube(q, np.stack([0.108 + rr * np.cos(th), y + 0.018 * (t - 0.5), -0.004 + rr * np.sin(th)], -1), 0.0045 + 0.0070 * b, k=0.004))
    c = q - v(0.106, 0, -0.004); c[:, 1] = q[:, 1]        # the leg's own middle, so rolls sink towards it
    r.append(rolls(c, s, [([(-0.076, 0.030, -0.040), (-0.020, 0.030, -0.128), (0.060, 0.072, -0.070)], 0.0140, 0.004, 0), ([(-0.076, -0.004, -0.030), (-0.010, -0.016, -0.118), (0.070, 0.026, -0.050)], 0.0130, 0.004, 0), ([(-0.076, -0.020, 0.040), (-0.010, -0.050, 0.110), (0.074, -0.014, 0.040)], 0.0130, 0.004, 0),
        ([(-0.056, -0.200, 0.020), (0.000, -0.200, 0.108), (0.060, -0.176, 0.016)], 0.0120, 0.004, 0), ([(-0.056, -0.242, 0.020), (0.000, -0.238, 0.108), (0.060, -0.222, 0.016)], 0.0130, 0.004, 0), ([(-0.054, -0.286, 0.020), (0.000, -0.282, 0.104), (0.058, -0.262, 0.016)], 0.0120, 0.004, 0),
        ([(-0.054, -0.180, -0.030), (0.000, -0.166, -0.110), (0.054, -0.196, -0.026)], 0.0110, 0.004, 0), ([(-0.050, -0.290, -0.024), (0.000, -0.322, -0.096), (0.052, -0.286, -0.022)], 0.0120, 0.004, 0)], 0.008))
    d = union(d, union(*r, k=0.004), k=0.022)
    # Seams and pockets, the ones the camera behind him sees.
    c = p - v(0, 0, 0); seam = np.where((p[:, 2] > 0.02) & (p[:, 1] > -0.01), np.abs(p[:, 0]) - 0.0015, 9.0); d = cut(d, seam + 0.0030, k=0.0110)
    flap = np.maximum(np.abs(q[:, 0] - 0.084) - 0.034, np.abs(p[:, 1] - 0.0980 - 0.05 * (q[:, 0] - 0.084)) - 0.0018); d = cut(d, np.where(p[:, 2] > 0.02, flap, 9.0) + 0.0030, k=0.0110)
    hem = np.maximum(np.abs(p[:, 1] + 0.654) - 0.0010, 0.0) - 0.0004; d = cut(d, np.where(p[:, 1] < -0.6, np.maximum(hem, d - 0.002) + 0, 9.0), k=0.0040)
    inside = tube(q, [(0.108, -0.600, -0.006), (0.108, -0.720, -0.008)], [0.044, 0.052]); return cut(both(d, -0.680 - p[:, 1], k=0.003), inside, k=0.004)
def belt(p):
    ring = loft(p, [0.150, 0.182], 0.1520, 0.1130, 0.006, power=2.5, cap=0.004); d = both(ring, -(ring + 0.010)); loops = [box(m(p), c, (0.0065, 0.0215, 0.0065), 0.002) for c in [(0.134, 0.166, 0.062), (0.086, 0.166, -0.092)]]; return union(d, *loops, k=0.001)
def buckle(p): f = box(p, (0, 0.166, -0.1105), (0.0235, 0.0190, 0.0045), 0.003); return union(cut(f, box(p, (0, 0.166, -0.1105), (0.0165, 0.0120, 0.02), 0.002), k=0.001), box(p, (0.004, 0.166, -0.1120), (0.0125, 0.0022, 0.0030), 0.001))

# ---- shoes: his good ones, on rubber soles
def last(q): return union(tube(q, [(0.108, -0.752, 0.040), (0.106, -0.752, -0.030), (0.110, -0.760, -0.110), (0.112, -0.766, -0.176)], [0.0380, 0.0390, 0.0430, 0.0340], flat=0.90, up=(0, 1, 0), k=0.02), tube(q, [(0.108, -0.680, -0.002), (0.108, -0.740, 0.004)], [0.0440, 0.0420]), k=0.030)
def shoe_top(p):
    q = m(p); d = both(last(q), -0.786 - q[:, 1], k=0.003); d = cut(d, tube(q, [(0.108, -0.640, -0.004), (0.108, -0.700, -0.002)], [0.036, 0.036]), k=0.004)
    d = union(d, tube(q, [(0.108, -0.676, 0.044), (0.140, -0.680, 0.010), (0.140, -0.690, -0.022), (0.108, -0.700, -0.046), (0.076, -0.690, -0.022), (0.076, -0.680, 0.010), (0.108, -0.676, 0.044)], 0.0055, k=0.002), k=0.004)
    toe = np.where(q[:, 1] > -0.780, np.abs(q[:, 2] + 0.134 - 2.2 * (q[:, 0] - 0.111) ** 2 * 3) - 0.0010, 9.0); return cut(d, toe, k=0.0040)
def laces(p):
    q = m(p); r = [tube(q, [(0.108 - 0.022, y, z + 0.004), (0.108, y + 0.0062, z), (0.108 + 0.022, y, z + 0.004)], [0.0034, 0.0038, 0.0034], k=0.001) for y, z in [(-0.7130, -0.0520), (-0.7200, -0.0680), (-0.7245, -0.0850)]]; return union(*r)
def sole(p):
    q = m(p); d = tube(q * v(1, 1, 1), [(0.108, -0.790, 0.042), (0.106, -0.790, -0.040), (0.112, -0.790, -0.120), (0.112, -0.788, -0.178)], [0.0420, 0.0410, 0.0480, 0.0400], k=0.03); d = np.maximum(d, np.abs(q[:, 1] + 0.7890 - 0.010 * smooth(-0.14, -0.22, q[:, 2])) - 0.0125); welt = np.abs(q[:, 1] + 0.7830) - 0.0008; return cut(d, np.maximum(welt, d - 0.0), k=0.002) if False else d - 0.0015

# ---- arms and hands
def bare(p):
    a = arm(p); d = tube(a, [(0, -0.120, 0), (0, -0.200, 0), (0, -0.255, 0.004), (0.002, -0.310, 0.000), (0.002, -0.370, -0.002), (0, -0.450, 0), (0, -0.505, 0)], [0.0470, 0.0440, 0.0405, 0.0445, 0.0425, 0.0325, 0.0290], k=0.02)
    d = union(d, ellipsoid(a, (0.0, -0.262, 0.026), (0.022, 0.026, 0.020)), k=0.020); w = a - v(0, -0.505, 0); return union(d, ellipsoid(w, (0, 0.000, 0), (0.0315, 0.030, 0.0235)), k=0.015)
# The hand hangs straight down from the wrist, back of it forward (-z), palm behind, thumb towards his body (-x here).
WRIST = v(0, -UPPER - FORE, 0)
FINGERS = [(-0.0330, -0.0940, 0.0375, 0.0345, 0.0120), (-0.0110, -0.0980, 0.0430, 0.0380, 0.0124), (0.0115, -0.0955, 0.0395, 0.0355, 0.0120), (0.0325, -0.0880, 0.0310, 0.0285, 0.0106)]   # across, knuckle, first length, rest, thickness
THUMB = [(-0.0300, -0.0300, 0.0060), (-0.0520, -0.0620, 0.0085), (-0.0610, -0.0980, 0.0075)]
def hand(p):
    h = arm(p) - WRIST; palm = tube(h, [(0, 0.010, 0), (0, -0.030, 0.001), (0, -0.078, 0.000)], [0.0290, 0.0370, 0.0405], k=0.02); palm = both(palm, box(h, (0, -0.040, 0.001), (0.0440, 0.0620, 0.0185), 0.014), k=0.012); d = union(palm, ellipsoid(h, (-0.0240, -0.0420, 0.0100), (0.0170, 0.0300, 0.0130)), k=0.014)
    for i, (x, y, l1, l2, r) in enumerate(FINGERS): f = tube(h, [(x * 0.90, y + 0.030, 0), (x, y, -0.001), (x * 1.03, y - l1, 0.001), (x * 1.04, y - l1 - l2, 0.004)], [r * 0.95, r * 1.06, r * 0.98, r * 0.80], k=0.004); f = union(f, sphere(h, (x, y, -0.0035), r * 1.05), k=0.006); d = union(d, f, k=0.0045)
    return union(d, tube(h, THUMB, [0.0160, 0.0142, 0.0112], k=0.006), k=0.010)
def limbs(p): return union(bare(p), hand(p), k=0.012)
def nails(p): h = arm(p) - WRIST; return union(*[ellipsoid(h, (x * 1.04, y - l1 - l2 - r * 0.10, -r * 0.42), (r * 0.60, r * 0.78, r * 0.40)) for x, y, l1, l2, r in FINGERS])
def watch(p):
    a = arm(p) - v(0, -0.478, 0); u = a.copy(); r = np.sqrt((u[:, 0] * 0.96) ** 2 + (u[:, 2] * 1.12) ** 2); d = np.sqrt(np.maximum(np.abs(u[:, 1]) - 0.0070, 0) ** 2 + np.maximum(np.abs(r - 0.0335) - 0.0010, 0) ** 2) - 0.0020; return np.where(p[:, 0] < 0, d, 9.0)
def watch_face(p): a = arm(p) - v(0, -0.478, -0.0312); d = np.maximum(np.sqrt(a[:, 0] ** 2 + a[:, 1] ** 2) - 0.0165, np.abs(a[:, 2]) - 0.0036) - 0.0015; return np.where(p[:, 0] < 0, d, 9.0)

# ---- tie: the knot has slipped two fingers down
def knot(p): q = p - v(0.004, 0.641, -0.0795); w = 0.0150 + 0.30 * (q[:, 1] + 0.015); return np.maximum(np.maximum(np.abs(q[:, 0] + 0.10 * q[:, 1]) - w, np.abs(q[:, 1]) - 0.0190), np.abs(q[:, 2] + 0.10 * q[:, 1]) - 0.0125) * 0.85 - 0.004
TIE_TOP, TIE_LONG = v(0.003, 0.616, -0.0890), 0.400
def tie_z(y): return np.interp(y, [0.20, 0.26, 0.34, 0.42, 0.50, 0.56, 0.617], [-0.1250, -0.1235, -0.1230, -0.1280, -0.1290, -0.1180, -0.0920]).astype(f32)
def blade(p):
    y = p[:, 1]; t = (TIE_TOP[1] - y) / TIE_LONG; w = np.interp(t, [0, 0.10, 0.80, 0.90, 1.0], [0.0135, 0.0165, 0.0345, 0.0330, 0.0]).astype(f32); x = p[:, 0] - TIE_TOP[0]; z = p[:, 2] - tie_z(y); th = 0.0042 - 0.0016 * smooth(0.5, 1, np.abs(x) / np.maximum(w, 1e-4)) + 0.0016 * smooth(0.006, 0.0, np.abs(x)) * smooth(0.22, 0.05, t)
    return np.maximum(np.maximum(np.abs(x) - w, np.abs(z) - th), np.maximum(-t, t - 1) * TIE_LONG) * 0.80
# ---- the badge that opens the doors, on its clip at his right hip
BADGE = v(0.158, 0.150, -0.040)
def badge(p): q = (p - BADGE) @ rot('y', -72); return union(box(q, (0, -0.052, 0), (0.0270, 0.0400, 0.0022), 0.002), box(q, (0, -0.0040, 0), (0.0075, 0.0110, 0.0035), 0.002))
