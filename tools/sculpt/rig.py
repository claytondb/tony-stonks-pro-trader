"""Which joint moves what. The rig's sixteen joints are posed by the game; the rest follow from them (see RiderBody.ts, which does the same sums)."""
from sdf import *
import body as B, head as H
HS = 1.09                                                  # his head is a little big for him
def T(t): a = np.eye(4); a[:3, 3] = t; return a
def R(r): a = np.eye(4); a[:3, :3] = r; return a
mir = np.diag([-1.0, 1, 1, 1])
BONES = []                                                 # name, where it sits in the sculpture
def bone(name, m): BONES.append((name, np.asarray(m, float))); return len(BONES) - 1
def pair(name, m): return bone('L' + name, mir @ m @ mir), bone('R' + name, m)
hips = bone('Hips', T(B.HIPS)); spine = bone('Spine', T(v(0, 0.137, 0.010))); chest = bone('Chest', T(B.CHEST)); head = bone('Head', T(B.HEAD))
sh = T(B.SHOULDER) @ R(B.ARM); el = sh @ T((0, -B.UPPER, 0)); wr = el @ T((0, -B.FORE, 0)); hp = T(B.HIP); kn = hp @ T((0, -B.THIGH, 0)); an = kn @ T((0, -B.SHIN, 0))
Arm, Fore, Hand = pair('Arm', sh), pair('ForeArm', el), pair('Hand', wr); UpLeg, Leg, Foot = pair('UpLeg', hp), pair('Leg', kn), pair('Foot', an)
# Half-way joints: skin at an elbow folds round a joint that has turned half as far, so it does not pinch flat.
ShoulderH, ElbowH, HipH, KneeH = pair('ShoulderHalf', sh), pair('ElbowHalf', el), pair('HipHalf', hp), pair('KneeHalf', kn); neckH = bone('NeckHalf', T(B.HEAD))
Palm = pair('Palm', wr); Fing = [(pair(f'F{i}a', wr @ T((x, y, 0))), pair(f'F{i}b', wr @ T((x * 1.03, y - l1, 0.001)))) for i, (x, y, l1, l2, r) in enumerate(B.FINGERS)]
Th = (pair('T0', wr @ T(B.THUMB[0])), pair('T1', wr @ T(B.THUMB[1])))
at = lambda p: T(B.HEAD + HS * np.asarray(p, float))
Eye, Lid, Brow = pair('Eye', at(H.EYE)), pair('Lid', at(H.EYE)), pair('Brow', at((0.040, 0.174, -0.094))); jaw = bone('Jaw', at((0, 0.098, -0.010))); tuft = bone('Tuft', at((0, 0.280, 0.052)))
TieY = [0.616, 0.516, 0.416, 0.316]; Tie = [bone(f'Tie{i}', T((0.003, y, float(B.tie_z(np.array([y]))[0])))) for i, y in enumerate(TieY)]
Tail = [bone('Tail0', T((-0.050, 0.176, 0.118))), bone('Tail1', T((-0.050, 0.100, 0.130)))]; badge = bone('Badge', T(B.BADGE))
N = len(BONES); BIND = np.array([b for _, b in BONES]); INV = np.linalg.inv(BIND); IDX = {n: i for i, (n, _) in enumerate(BONES)}

class W:
    """Weights being gathered for a set of points."""
    def __init__(s, p): s.p = p; s.w = np.zeros((len(p), N)); s.left = p[:, 0] < 0; s.q = B.m(p)
    def put(s, b, k): s.w[:, b] += k; return s
    def put2(s, pr, k): s.w[s.left, pr[0]] += (k * np.ones(len(s.p)))[s.left]; s.w[~s.left, pr[1]] += (k * np.ones(len(s.p)))[~s.left]; return s
    def done(s):
        w = s.w; o = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, o, 1); ww /= np.maximum(ww.sum(1, keepdims=True), 1e-9); return o, ww
def three(t): """From one joint to the next by way of the half-way one.""" ; return np.clip(1 - 2 * t, 0, 1), 1 - np.abs(2 * t - 1), np.clip(2 * t - 1, 0, 1)
def torso(w, k=1.0): y = w.p[:, 1]; h = 1 - smooth(0.185, 0.330, y); c = smooth(0.300, 0.500, y); w.put(hips, h * k); w.put(chest, c * k); w.put(spine, np.clip(1 - h - c, 0, 1) * k)
def along_arm(w): a = B.arm(w.p); return -a[:, 1], np.sqrt(a[:, 0] ** 2 + a[:, 2] ** 2)
def arm_chain(w, k, lead=None):
    s, _ = along_arm(w); a, h, b = three(smooth(-0.055, 0.060, s) if lead is None else lead); e0, e1, e2 = three(smooth(-0.055, 0.050, s - B.UPPER)); torso(w, k * a); w.put2(ShoulderH, k * h); w.put2(Arm, k * b * e0); w.put2(ElbowH, k * b * e1); return k * b * e2
def shirt(p): w = W(p); s, r = along_arm(w); near = 1 - smooth(0.080, 0.140, r); w.put2(Fore, arm_chain(w, 1.0, smooth(-0.055, 0.060, s) * near)); y = p[:, 1]; t = smooth(0.180, 0.112, y) * (p[:, 2] > 0) * (y < 0.182); u = smooth(0.115, 0.060, y); w.w *= (1 - t)[:, None]; w.put(Tail[0], t * (1 - u)); w.put(Tail[1], t * u); return w.done()
def limbs(p):
    w = W(p); s, _ = along_arm(w); rest = arm_chain(w, 1.0); h = B.arm(p) - B.WRIST; t = smooth(-0.030, 0.022, s - B.UPPER - B.FORE); w.put2(Fore, rest * (1 - t)); k = rest * t
    d = np.stack([tube(h, [(x, y + 0.004, 0), (x * 1.03, y - l1, 0.001), (x * 1.04, y - l1 - l2, 0.004)], r) for x, y, l1, l2, r in B.FINGERS] + [tube(h, B.THUMB, [0.016, 0.0142, 0.0112])], 1); d = np.maximum(d, -0.004); g = np.exp(-d / 0.0016); g /= np.maximum(g.sum(1, keepdims=True), 1e-9)
    onf = np.zeros(len(p))
    for i, (x, y, l1, l2, r) in enumerate(B.FINGERS): a = smooth(0.012, -0.010, h[:, 1] - y) * g[:, i]; b = smooth(0.008, -0.008, h[:, 1] - (y - l1)); w.put2(Fing[i][0], k * a * (1 - b)); w.put2(Fing[i][1], k * a * b); onf += a
    t0, t1 = v(*B.THUMB[0]), v(*B.THUMB[1]); ax = t1 - t0; L = np.linalg.norm(ax); s0 = (h - t0) @ ax / L; a = smooth(-0.012, 0.014, s0) * g[:, 4]; b = smooth(-0.008, 0.008, s0 - L); w.put2(Th[0], k * a * (1 - b)); w.put2(Th[1], k * a * b); onf += a; w.put2(Palm, k * np.clip(1 - onf, 0, 1)); return w.done()
def trousers(p):
    w = W(p); q = w.q; s = B.HIP[1] - p[:, 1]; seat = smooth(0.0, 0.09, p[:, 2]); t = smooth(-0.050, 0.070, s - 0.055 * seat) * lerp(smooth(-0.004, 0.080, q[:, 0]), 1, smooth(0.030, 0.095, s)); a, h, b = three(t); k0, k1, k2 = three(smooth(-0.092, 0.084, s - B.THIGH)); w.put(hips, a)
    right = smooth(-0.034, 0.034, p[:, 0])                 # between his legs the cloth belongs to both of them
    for i, k in ((0, 1 - right), (1, right)): w.put(HipH[i], h * k); w.put(UpLeg[i], b * k0 * k); w.put(KneeH[i], b * k1 * k); w.put(Leg[i], b * k2 * k)
    return w.done()
def shoes(p): w = W(p); t = smooth(-0.735, -0.680, p[:, 1]) * 0.45; w.put2(Foot, 1 - t); w.put2(Leg, t); return w.done()
def rigid(b): return lambda p: W(p).put(b, 1).done()
def rigid2(b): return lambda p: W(p).put2(b, 1).done()
def tie(p): w = W(p); y = p[:, 1]; t = np.interp(-y, [-a for a in TieY] + [-0.216], [0, 1, 2, 3, 4]); [w.put(b, np.clip(1 - np.abs(t - i - 0.35), 0, 1) if 0 < i < 3 else (np.clip(1.35 - t, 0, 1) if i == 0 else np.clip(t - 2.35, 0, 1))) for i, b in enumerate(Tie)]; return w.done()
def tail(p): w = W(p); t = smooth(0.182, 0.120, p[:, 1]); u = smooth(0.125, 0.070, p[:, 1]); w.put(hips, 1 - t); w.put(Tail[0], t * (1 - u)); w.put(Tail[1], t * u); return w.done()
def skin(p):
    """Head and neck, in the head's own (unscaled) frame."""
    w = W(p); q = w.q; x, y, z = q[:, 0], p[:, 1], p[:, 2]; t = np.maximum(smooth(-0.075, 0.035, y), smooth(-0.020, -0.055, z)); a, h, b = three(t); w.put(chest, a); w.put(neckH, h)
    lift = 0.0040 * smooth(0.004, 0.026, -p[:, 0]) - 0.0010 * smooth(0.004, 0.026, p[:, 0]); line = np.interp(x, [0, 0.012, 0.028], [0.0748, 0.0750, 0.0758]) + lift
    soft = smooth(0.086, 0.052, y); hard = (y < line).astype(float); lip = smooth(0.036, 0.024, x) * smooth(-0.078, -0.088, z); j = lerp(soft, hard, lip) * smooth(0.012, -0.050, z) * smooth(0.074, 0.050, x)
    e = length(q - H.EYE) - H.EYE_R; up = q[:, 1] - H.EYE[1] + 0.10 * (q[:, 0] - H.EYE[0]) ; ld = smooth(0.0052, 0.0034, e) * (up > -0.004); w.put2(Lid, b * ld); w.put(jaw, b * (1 - ld) * j); w.put(head, b * (1 - ld) * (1 - j)); return w.done()
def hair(p): w = W(p); t = smooth(0.292, 0.306, p[:, 1]) * smooth(0.040, 0.056, p[:, 2]); w.put(tuft, t); w.put(head, 1 - t); return w.done()

# ---- posing, for pictures here; the game does its own
def quat(m):
    m = m[:3, :3]; w = np.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2; x = np.sqrt(max(0, 1 + m[0, 0] - m[1, 1] - m[2, 2])) / 2; y = np.sqrt(max(0, 1 - m[0, 0] + m[1, 1] - m[2, 2])) / 2; z = np.sqrt(max(0, 1 - m[0, 0] - m[1, 1] + m[2, 2])) / 2
    return np.array([w, np.copysign(x, m[2, 1] - m[1, 2]), np.copysign(y, m[0, 2] - m[2, 0]), np.copysign(z, m[1, 0] - m[0, 1])])
def turn(m, k):
    """The rotation in m, k of the way."""
    q = quat(m); q /= np.linalg.norm(q); a = 2 * np.arccos(np.clip(q[0], -1, 1)); s = np.sin(a / 2)
    if s < 1e-6: return np.eye(4)
    x, y, z = q[1:] / s; a *= k; c, s = np.cos(a), np.sin(a); C = 1 - c; r = np.eye(4); r[:3, :3] = [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]]; return r
def limit(m, deg): q = quat(m); a = np.degrees(2 * np.arccos(np.clip(abs(q[0]), 0, 1))); return turn(m, min(1, deg / max(a, 1e-6)))
def Rx(d): return R(rot('x', d))
def Rz(d): return R(rot('z', d))
def pose(j, grip=(1, 1), curl=None, mouth=0.0, wide=0.0, look=(0, 0)):
    """j: the game's joint matrices by its own names. Everything else is worked out from them."""
    M = np.zeros((N, 4, 4)); g = lambda n: np.array(j[n]).reshape(4, 4).T
    for n in ['Hips', 'Spine', 'Chest', 'Head']: M[IDX[n]] = g(n)
    for s, S in (('L', 'Left'), ('R', 'Right')):
        for n in ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot']: M[IDX[s + n]] = g(S + n)
    def half(out, parent, child, k=0.5): b0 = INV[parent] @ BIND[child]; b = np.linalg.inv(M[parent]) @ M[child]; rel = np.eye(4); rel[:3, :3] = b[:3, :3] @ b0[:3, :3].T; r = turn(rel, k); r[:3, :3] = r[:3, :3] @ b0[:3, :3]; r[:3, 3] = b[:3, 3]; M[out] = M[parent] @ r
    for i, s in enumerate('LR'):
        half(ShoulderH[i], chest, Arm[i]); half(ElbowH[i], Arm[i], Fore[i]); half(HipH[i], hips, UpLeg[i]); half(KneeH[i], UpLeg[i], Leg[i])
        fw = np.linalg.inv(M[Leg[i]]) @ M[Foot[i]]; f = limit(fw, 48); f[:3, 3] = fw[:3, 3]; M[Foot[i]] = M[Leg[i]] @ f
        k = grip[i]; rel = np.linalg.inv(M[Fore[i]]) @ M[Hand[i]]; free = limit(rel, 35); held = rel.copy(); held[:3, 3] = 0; held = held @ Rx(74); mix = free @ turn(np.linalg.inv(free) @ held, k); mix[:3, 3] = rel[:3, 3]; M[Palm[i]] = M[Fore[i]] @ mix
        sg = -1 if i == 0 else 1; c = curl[i] if curl else k; P = M[Palm[i]] @ INV[Palm[i]]
        for n, (a, b) in enumerate(Fing):
            spread = (n - 1.5) * lerp(-7, -1, c); A = P @ BIND[a[i]] @ R(rot('z', -sg * spread)) @ Rx(-lerp(12, 62, c)); M[a[i]] = A; M[b[i]] = A @ np.linalg.inv(BIND[a[i]]) @ BIND[b[i]] @ Rx(-lerp(16, 58, c))
        a, b = Th; A = P @ BIND[a[i]] @ R(rot('y', sg * lerp(8, 34, c))) @ Rx(-lerp(4, 26, c)) @ R(rot('z', sg * lerp(0, 10, c))); M[a[i]] = A; M[b[i]] = A @ np.linalg.inv(BIND[a[i]]) @ BIND[b[i]] @ Rx(-lerp(4, 22, c))
    half(neckH, chest, head); HB = M[head] @ INV[head]
    for i in range(2): M[Eye[i]] = HB @ BIND[Eye[i]] @ R(rot('y', look[0])) @ Rx(look[1]); M[Lid[i]] = HB @ BIND[Lid[i]] @ Rx(28 * wide); M[Brow[i]] = HB @ BIND[Brow[i]] @ T((0, 0.010 * wide, 0))
    M[jaw] = HB @ BIND[jaw] @ Rx(-17 * mouth); M[tuft] = HB @ BIND[tuft]
    # Cloth hangs: turn each piece so it points down, as far as his chest or backside will let it.
    def hang(first, frame, down, lim):
        F = M[frame] @ INV[frame]; prev = F
        for n, b in enumerate(first):
            A = prev @ BIND[b]; want = np.linalg.inv(A)[:3, :3] @ v(*down); ang = np.degrees(np.arctan2(-want[2], -want[1])); ang = np.clip(ang, *lim) / (len(first) if n else 1.6); A = A @ Rx(-ang if False else ang); M[b] = A; prev = A @ INV[b]
    hang(Tie, chest, (0, -1, 0), (-2, 70)); hang(Tail, hips, (0, -1, 0.10), (-60, 6)); hang([badge], hips, (0, -1, 0), (-60, 60)); return M
def skinned(p, idx, w, M): X = np.einsum('nij,njk->nik', M, INV); h = np.concatenate([p, np.ones((len(p), 1))], 1); return np.einsum('vb,vbij,vj->vi', w, X[idx], h)[:, :3].astype(f32)
