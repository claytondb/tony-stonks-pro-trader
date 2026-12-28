"""Solid shapes as distance fields, and the mesh you get from them. Points are float32 arrays (n, 3), distances are (n,)."""
import numpy as np
from skimage import measure

f32 = np.float32
def v(*a): return np.array(a, f32)
def length(a): return np.sqrt((a * a).sum(-1))
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lerp(a, b, t): return a + (b - a) * t

# ---- joining
def union(*d, k=0.0):
    r = d[0]
    for e in d[1:]:
        if k <= 0: r = np.minimum(r, e)
        else: h = np.clip(0.5 + 0.5 * (e - r) / k, 0, 1); r = e * (1 - h) + r * h - k * h * (1 - h)
    return r
def cut(a, b, k=0.0):
    if k <= 0: return np.maximum(a, -b)
    h = np.clip(0.5 - 0.5 * (a + b) / k, 0, 1); return a * (1 - h) - b * h + k * h * (1 - h)
def both(a, b, k=0.0):
    if k <= 0: return np.maximum(a, b)
    h = np.clip(0.5 - 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h + k * h * (1 - h)

# ---- shapes
def sphere(p, c, r): return length(p - v(*c)) - r
def ellipsoid(p, c, r):
    q = p - v(*c); r = v(*r); k0 = length(q / r); k1 = length(q / (r * r)); return np.where(k1 > 1e-9, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -r.min())
def box(p, c, half, r=0.0, rot=None):
    q = p - v(*c)
    if rot is not None: q = q @ rot
    q = np.abs(q) - (v(*half) - r); return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def cone(p, a, b, ra, rb):
    """A capsule whose ends have their own radii."""
    a, b = v(*a), v(*b); ab = b - a; t = np.clip(((p - a) @ ab) / max(float(ab @ ab), 1e-12), 0, 1); return length(p - a - t[:, None] * ab) - (ra + (rb - ra) * t)
def tube(p, pts, radii, flat=1.0, up=None, k=0.0):
    """A rod through a list of points. `flat` < 1 squashes it along `up`."""
    pts = np.asarray(pts, f32); radii = np.broadcast_to(np.asarray(radii, f32), (len(pts),)); best = None
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]; ab = b - a; t = np.clip(((p - a) @ ab) / max(float(ab @ ab), 1e-12), 0, 1); q = p - a - t[:, None] * ab
        if flat != 1.0: u = np.asarray(up if np.ndim(up) == 1 else up[i], f32); u = u / np.linalg.norm(u); q = q + (q @ u)[:, None] * u * (1 / flat - 1)
        d = length(q) - (radii[i] + (radii[i + 1] - radii[i]) * t)
        if flat != 1.0: d = d * lerp(1.0, flat, 0.5)
        best = d if best is None else union(best, d, k=k)
    return best
def rod(p, pts, radii, flat=1.0, up=None, n=28):
    """Like `tube`, but bent smoothly through its points and with no swelling where the pieces meet."""
    pts = np.asarray(pts, float); radii = np.broadcast_to(np.asarray(radii, float), (len(pts),)); t = np.linspace(0, len(pts) - 1, n); i = np.clip(t.astype(int), 0, len(pts) - 2); u = (t - i)[:, None]; g = lambda k: pts[np.clip(k, 0, len(pts) - 1)]
    a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2); q = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3); w = np.interp(t, np.arange(len(pts)), radii); ups = np.tile(np.asarray(up if up is not None else (0, 1, 0), f32), (n, 1)); return strand(p, q, w, w * flat, ups)
def strand(p, pts, width, thick, ups, ridge=0.0):
    """One lock of hair or strip of cloth: a flat ribbon along a curve, its width, thickness and lie all running smoothly from end to end."""
    pts = np.asarray(pts, f32); n = len(pts); near = np.full(len(p), 9e9, f32); at = np.zeros(len(p), f32)
    for i in range(n - 1):
        a, ab = pts[i], pts[i + 1] - pts[i]; t = np.clip(((p - a) @ ab) / max(float(ab @ ab), 1e-12), 0, 1); q = p - a - t[:, None] * ab; d = (q * q).sum(-1); w = d < near; near = np.where(w, d, near); at = np.where(w, i + t, at)
    k = np.arange(n); g = lambda a: np.stack([np.interp(at, k, np.asarray(a)[:, j]) for j in range(3)], -1).astype(f32)
    c, u, T = g(pts), g(ups), g(np.gradient(pts, axis=0)); T /= np.maximum(length(T), 1e-9)[:, None]; u -= (u * T).sum(-1)[:, None] * T; u /= np.maximum(length(u), 1e-9)[:, None]; s = np.cross(T, u)
    w = np.interp(at, k, width).astype(f32); h = np.interp(at, k, thick).astype(f32); q = p - c; x, y, z = (q * s).sum(-1), (q * u).sum(-1), (q * T).sum(-1)
    h = h * (1 + ridge * np.cos(np.clip(x / w, -1, 1) * 9.4)); e = np.stack([x / w, y / h, z / np.minimum(w, h * 2)], -1); r = length(e); return (r - 1) * np.minimum(w, h) * np.where(r < 1, 1, lerp(1.0, 0.75, 0.5))
def torus(p, c, R, r, axis=1):
    q = p - v(*c); o = [i for i in range(3) if i != axis]; return np.sqrt((np.sqrt(q[:, o[0]] ** 2 + q[:, o[1]] ** 2) - R) ** 2 + q[:, axis] ** 2) - r
def loft(p, ys, half_w, half_d, zs=0.0, xs=0.0, power=2.4, cap=0.02):
    """A body given as a stack of rounded-off ovals: height, half width, half depth, how far back each one sits."""
    y = p[:, 1]; ys = np.asarray(ys, f32); o = np.argsort(ys); g = lambda a: np.interp(y, ys[o], np.broadcast_to(np.asarray(a, f32), ys.shape)[o]).astype(f32)
    a, b, z0, x0 = g(half_w), g(half_d), g(zs), g(xs); n = g(power)
    x, z = np.abs(p[:, 0] - x0) / a, np.abs(p[:, 2] - z0) / b; r = np.maximum((x ** n + z ** n), 1e-12) ** (1 / n); side = (r - 1) * np.minimum(a, b)
    ends = np.maximum(ys.min() - y, y - ys.max()); return both(side, ends, k=cap)
def bezier(*pts, n=9):
    pts = np.array(pts, float); t = np.linspace(0, 1, n)[:, None]
    while len(pts) > 1 and pts.ndim == 2: pts = (pts[:-1, None] * (1 - t) + pts[1:, None] * t) if pts.ndim == 2 else pts
    while pts.shape[0] > 1: pts = pts[:-1] * (1 - t) + pts[1:] * t
    return pts[0]
def rot(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis], f32)
def noise(p, scale, seed=0):
    """Soft bumps, -1 to 1."""
    r = np.random.default_rng(seed); out = 0
    for _ in range(5): d = r.normal(size=3); d /= np.linalg.norm(d); out = out + np.sin((p @ d.astype(f32)) * scale * r.uniform(0.7, 1.4) + r.uniform(0, 6.28))
    return out / 5

# ---- from field to mesh
def mesh(field, lo, hi, step):
    """Marching cubes, worked out only near the surface: whole blocks that are clearly inside or outside are skipped."""
    B = 8; lo, hi = np.array(lo, float), np.array(hi, float); nb = np.ceil((hi - lo) / (step * B)).astype(int); n = nb * B + 1; vol = np.empty(n, f32)
    c = np.stack(np.meshgrid(*[lo[i] + (np.arange(nb[i]) + 0.5) * step * B for i in range(3)], indexing='ij'), -1).reshape(-1, 3).astype(f32)
    d = np.concatenate([field(q) for q in np.array_split(c, max(1, len(c) // 200000))]).reshape(nb); near = np.abs(d) < step * B * 1.75
    for i in range(3): vol_fill = None
    vol[:-1, :-1, :-1] = np.repeat(np.repeat(np.repeat(np.sign(d) * step * B, B, 0), B, 1), B, 2); vol[-1] = vol[-2]; vol[:, -1] = vol[:, -2]; vol[:, :, -1] = vol[:, :, -2]
    idx = np.argwhere(near); o = np.stack(np.meshgrid(*[np.arange(B + 1)] * 3, indexing='ij'), -1).reshape(-1, 3)
    for part in np.array_split(idx, max(1, len(idx) // 260)):
        g = (part[:, None] * B + o[None]).reshape(-1, 3); vol[g[:, 0], g[:, 1], g[:, 2]] = field((lo + g * step).astype(f32))
    pts, tri, _, _ = measure.marching_cubes(vol, 0.0, spacing=(step,) * 3); return (pts + lo).astype(f32), tri[:, ::-1].astype(np.int32)
def grad(field, p, e=0.0012):
    g = np.stack([field(p + v(*[e if j == i else 0 for j in range(3)])) - field(p - v(*[e if j == i else 0 for j in range(3)])) for i in range(3)], -1); return g / np.maximum(length(g), 1e-9)[:, None]
def occlusion(field, p, n, reach=0.045, taps=6):
    """How shut-in each point is, 0 to 1: how far the field falls short of open air along the normal."""
    s = 0; w = 0
    for i in range(1, taps + 1): h = reach * i / taps; k = 0.75 ** i; s = s + k * np.clip((h - field(p + n * h)) / h, 0, 1); w += k
    return 1 - s / w
