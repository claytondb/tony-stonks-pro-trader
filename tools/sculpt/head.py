"""Tony's head. Origin where the skull sits on the neck; +y up, -z the way he looks; metres."""
from sdf import *

EYE = v(0.0385, 0.140, -0.0735); EYE_R = 0.0245
def m(p): q = p.copy(); q[:, 0] = np.abs(q[:, 0]); return q          # both sides at once

def skull(p, look=None):
    q = m(p); L = look or {}
    d = ellipsoid(q, (0, 0.170, 0.014), (0.0960, 0.098, 0.1130))                       # cranium
    d = union(d, ellipsoid(q, (0, 0.128, -0.026), (0.0830, 0.085, 0.0830)), k=0.030)    # face mass
    d = union(d, cone(q, (0.050, 0.060, 0.002), (0.018, 0.026, -0.066), 0.030, 0.0215), k=0.030)   # jaw line to chin
    d = union(d, ellipsoid(q, (0, 0.026, -0.074), (0.0300, 0.0215, 0.0200)), k=0.018)   # chin
    d = union(d, ellipsoid(q, (0.0560, 0.102, -0.050), (0.0290, 0.0190, 0.0300)), k=0.022)   # cheekbone
    d = union(d, ellipsoid(q, (0, 0.074, -0.082), (0.0330, 0.0230, 0.0190)), k=0.022)   # muzzle
    d = union(d, tube(q, [(0, 0.1690, -0.0900), (0.030, 0.1735, -0.0890), (0.062, 0.1660, -0.0660)], [0.0120, 0.0135, 0.0100], k=0.004), k=0.016)   # brow ridge
    d = cut(d, ellipsoid(q, (0.0400, 0.1410, -0.1030), (0.0270, 0.0190, 0.0230)), k=0.014)     # sockets
    d = cut(d, ellipsoid(q, (0.0920, 0.1500, -0.0560), (0.0140, 0.0300, 0.0260)), k=0.020)     # temples
    return d
def neck(p): return tube(p, [(0, 0.075, 0.018), (0, 0.010, 0.012), (0, -0.085, 0.012)], [0.0500, 0.0495, 0.0600], k=0.01)
def nose(p):
    q = m(p); d = tube(q, [(0, 0.1610, -0.0925), (0, 0.1380, -0.1040), (0, 0.1120, -0.1240)], [0.0085, 0.0098, 0.0128], k=0.006)
    d = union(d, sphere(q, (0, 0.1080, -0.1240), 0.0150), k=0.008); d = union(d, ellipsoid(q, (0.0150, 0.1015, -0.1080), (0.0098, 0.0088, 0.0125)), k=0.008)
    return cut(d, ellipsoid(q, (0.0080, 0.0935, -0.1130), (0.0044, 0.0040, 0.0060)), k=0.003)
def lids(p, shut=0.36):
    """Upper lid part way down: he has been in meetings all day. Lower lid just holds the eye."""
    q = m(p); s = sphere(q, EYE, EYE_R + 0.0030); up = q - EYE; a = rot('x', 0)
    tilt = 0.10; edge = up[:, 1] - tilt * up[:, 0] * -1
    top = both(s, -(edge - EYE_R * (1 - 2 * shut)), k=0.0016); bot = both(s, edge + EYE_R * 0.66, k=0.0016)
    return union(top, bot)
def lips(p):
    """Up at his left corner. Not much; enough."""
    x = p[:, 0]; lift = 0.0040 * smooth(0.004, 0.026, -x) - 0.0010 * smooth(0.004, 0.026, x)
    q = p.copy(); q[:, 1] -= lift; q[:, 0] = np.abs(q[:, 0])
    upper = tube(q, [(0, 0.0800, -0.1030), (0.009, 0.0812, -0.1022), (0.0255, 0.0762, -0.0910)], [0.0052, 0.0054, 0.0020], k=0.002)
    lower = tube(q, [(0, 0.0680, -0.1010), (0.010, 0.0686, -0.0998), (0.0230, 0.0745, -0.0915)], [0.0068, 0.0062, 0.0018], k=0.002)
    slit = tube(q, [(0, 0.0752, -0.0900), (0, 0.0752, -0.112)], [0.001, 0.001]); part = np.abs(q[:, 1] - np.interp(q[:, 0], [0, 0.012, 0.028], [0.0748, 0.0750, 0.0758]).astype(f32)) - 0.0009
    part = np.maximum(part, np.maximum(q[:, 0] - 0.0270, q[:, 2] + 0.0820)); return union(upper, lower, k=0.0012), part
def ear(p):
    q = m(p); c = v(0.0930, 0.1200, 0.0140); R = rot('y', -17) @ rot('x', -8); u = (q - c) @ R; u = u + 0
    oval = u * v(1, 0.72, 1.12); rim = np.sqrt((np.sqrt(oval[:, 1] ** 2 + oval[:, 2] ** 2) - 0.0215) ** 2 + (oval[:, 0] - 0.006) ** 2) - 0.0052
    bowl = np.maximum(np.sqrt(oval[:, 1] ** 2 + oval[:, 2] ** 2) - 0.0215, np.abs(oval[:, 0] - 0.001) - 0.0040); lobe = ellipsoid(u, (0.003, -0.0290, -0.0060), (0.0055, 0.0095, 0.0080))
    inner = tube(u, [(0.006, 0.012, 0.004), (0.007, 0.000, 0.009), (0.006, -0.012, 0.002)], [0.003, 0.0036, 0.003]); return union(union(bowl, rim, k=0.004), union(lobe, inner), k=0.005)
def face(p):
    d = skull(p); d = union(d, nose(p), k=0.0070); lip, part = lips(p); d = union(d, lip, k=0.0050); d = cut(d, part, k=0.0008)
    d = cut(d, tube(m(p), [(0.0185, 0.0980, -0.1080), (0.0310, 0.0830, -0.0960), (0.0345, 0.0660, -0.0850)], [0.0012, 0.0026, 0.0012], k=0.004), k=0.010)      # the smile line
    d = union(d, ear(p), k=0.0050); return d
def skin(p): return union(union(face(p), neck(p), k=0.020), lids(p), k=0.0022)
def eyes(p): return sphere(m(p), EYE, EYE_R)
def brows(p):
    """Heavy, and one of them always asking a question."""
    s = p[:, 0] < 0; q = m(p); q[:, 1] -= np.where(s, 0.0050 * smooth(0.012, 0.045, q[:, 0]), 0)
    return tube(q, [(0.0140, 0.1690, -0.1005), (0.0330, 0.1772, -0.1010), (0.0520, 0.1770, -0.0900), (0.0680, 0.1675, -0.0700)], [0.0066, 0.0078, 0.0064, 0.0022], flat=0.70, up=(0, 0.35, 1), k=0.004)

# ---- hair: short and close at the sides, locks on top that start at the brow, stand up, and go back over the crown
SKULL_C, SKULL_R = np.array([0, 0.168, 0.014]), np.array([0.0965, 0.0985, 0.1140])
def on_skull(d, off): d = d / np.linalg.norm(d, axis=-1, keepdims=True); return SKULL_C + d * (1 / np.linalg.norm(d / SKULL_R, axis=-1) + off)[:, None]
def lock_list():
    r = np.random.default_rng(5); out = []; n = 14; t = np.linspace(0, 1, n); rad = np.radians
    def over(lat, a0, a1, off, w, th, drift=0.0, tip=0.10, root=0.75):
        """From front to back over the top: `lat` is how far to the side it lies, a0 to a1 the arc (0 straight ahead, 90 the top, 180 straight behind)."""
        a = rad(a0 + (a1 - a0) * t); l = rad(lat + drift * t); d = np.stack([np.sin(l), np.cos(l) * np.sin(a), -np.cos(l) * np.cos(a)], -1); pts = on_skull(d, np.interp(t, np.linspace(0, 1, len(off)), off)); ups = (pts - SKULL_C); ups /= np.linalg.norm(ups, axis=1)[:, None]
        shape = np.interp(t, [0, 0.18, 0.55, 0.82, 1], [root, 1, 1, 0.70, tip]); out.append((pts, w * shape, th * np.interp(t, [0, 0.2, 0.7, 1], [0.8, 1, 0.9, 0.35]), ups))
    def round_side(sx, el, a0, a1, off, w, th, drop=0.0):
        a = rad(a0 + (a1 - a0) * t); e = rad(el - drop * t); d = np.stack([sx * np.cos(e) * np.sin(a), np.sin(e), -np.cos(e) * np.cos(a)], -1); pts = on_skull(d, np.interp(t, np.linspace(0, 1, len(off)), off)); ups = pts - SKULL_C; ups /= np.linalg.norm(ups, axis=1)[:, None]
        out.append((pts, w * np.interp(t, [0, 0.2, 0.6, 1], [0.5, 1, 1, 0.12]), th * np.interp(t, [0, 0.2, 0.7, 1], [0.7, 1, 0.9, 0.35]), ups))
    j = lambda s: r.uniform(-s, s)
    # Nape first, then each row lies on the one below it.
    for lat in np.linspace(-44, 44, 6): over(lat + j(2), 166 + j(3), 231 - abs(lat) * 0.16 + j(4), [-0.004, 0.0065, 0.0045, -0.0035], 0.0185, 0.0075, drift=-lat * 0.16 + 3)
    for sx in (-1, 1):
        for el, a0, a1, w in [(6, 74, 138, 0.0125), (20, 62, 146, 0.0145), (35, 54, 150, 0.0160)]: round_side(sx, el + j(1), a0, a1 + j(4), [0.000, 0.0065, 0.0075, 0.0010], w, 0.0068, drop=14)
    for lat in np.linspace(-50, 50, 6): over(lat + j(2), 126 + j(4), 206 + j(6), [-0.003, 0.0100, 0.0095, 0.0040, 0.000], 0.0205, 0.0088, drift=7)
    for lat in np.linspace(-44, 44, 5): over(lat + j(2), 98 + j(4), 178 + j(8), [-0.002, 0.015, 0.0145, 0.0085, 0.003], 0.0215, 0.0100, drift=9)
    for i, lat in enumerate([-40, -24, -7, 10, 27, 42]):
        h = [0.022, 0.034, 0.042, 0.040, 0.030, 0.020][i]; over(lat, 39 + abs(lat) * 0.20, 128 + j(6), [0.001, h * 0.80, h, h * 0.72, 0.016, 0.005], 0.0195, 0.0125, drift=9, root=0.62)
    # Two that will not lie down.
    a = bezier((0.004, 0.284, 0.046), (0.002, 0.346, 0.050), (0.018, 0.372, 0.078), (0.044, 0.352, 0.112), n=n); out.append((a, 0.0125 * np.linspace(1, 0.12, n), 0.0085 * np.linspace(1, 0.3, n), np.tile([0, 0.6, -0.8], (n, 1))))
    a = bezier((-0.014, 0.276, 0.062), (-0.026, 0.322, 0.074), (-0.026, 0.336, 0.104), (-0.010, 0.312, 0.134), n=n); out.append((a, 0.0110 * np.linspace(1, 0.12, n), 0.0075 * np.linspace(1, 0.3, n), np.tile([0, 0.6, -0.8], (n, 1))))
    return out
LOCKS = lock_list()
def lock_field(p):
    """Distance to the hair, and which lock is nearest (they are not all quite the same colour)."""
    best = np.full(len(p), 9.0, f32); who = np.zeros(len(p), np.int32)
    for i, (pts, w, h, ups) in enumerate(LOCKS):
        mid = pts.mean(0); sel = length(p - mid.astype(f32)) < np.linalg.norm(pts - mid, axis=1).max() + w.max() + 0.025
        if not sel.any(): continue
        d = strand(p[sel], pts, w, h, ups, ridge=0.10); e = best[sel]; ww = who[sel]; ww[d < e] = i; who[sel] = ww; best[sel] = union(e, d, k=0.0012)
    return best, who
def hairline(q):
    front = np.interp(q[:, 2], [-0.12, -0.086, -0.066, -0.040, -0.024, 0.000, 0.030, 0.050, 0.075, 0.13], [0.216, 0.215, 0.200, 0.176, 0.158, 0.156, 0.150, 0.110, 0.074, 0.066]).astype(f32); return np.where(q[:, 2] < -0.03, lerp(0.218, front, smooth(0.030, 0.070, q[:, 0])), front)
def cap(p):
    q = m(p); d = ellipsoid(q, tuple(SKULL_C), tuple(SKULL_R + 0.0022)); d = both(d, hairline(q) - q[:, 1], k=0.004)
    burn = both(ellipsoid(q, (0, 0.140, -0.010), (0.0925, 0.095, 0.1050)), box(q, (0.090, 0.136, -0.0200), (0.030, 0.030, 0.0100), 0.004, rot('x', 6)), k=0.002); return union(d, burn, k=0.004)
def hair(p): l, _ = lock_field(p); return union(l, cap(p), k=0.0030)
