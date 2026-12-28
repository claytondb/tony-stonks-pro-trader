#!/usr/bin/env python3
"""Sculpt the rider and write public/rig/rider.bin.   python tools/sculpt/tony.py [--draft]
Needs: pip install bpy scikit-image numpy  (Blender as a library, used only to thin the meshes out)"""
import sys, json, struct, time, os
import numpy as np
from sdf import *
import head as H, body as B, rig as G
DRAFT = '--draft' in sys.argv; HERE = os.path.dirname(os.path.abspath(__file__)); K = 1.35 if DRAFT else 1.0
PAINT = ['skin', 'lip', 'stubble', 'shirt', 'collar', 'button', 'trousers', 'belt', 'metal', 'shoe', 'lace', 'sole', 'strap', 'dial', 'nail', 'tie', 'tieDark', 'badge', 'badgeBlue', 'hair', 'hairLight', 'brow', 'white', 'iris', 'pupil', 'mouth', 'teeth', 'blush', 'ink']; P = {n: i for i, n in enumerate(PAINT)}
SURF = ['skin', 'cloth', 'hair', 'gloss']
def thin(p, f, n):
    """Fewer triangles, kept where the shape turns."""
    import bpy
    if len(f) <= n: return p, f
    me = bpy.data.meshes.new('t'); me.from_pydata(p.tolist(), [], f.tolist()); o = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / len(f); m.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); q = np.empty(len(e.vertices) * 3, f32); e.vertices.foreach_get('co', q); e.calc_loop_triangles(); t = np.empty(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', t); bpy.data.objects.remove(o); return q.reshape(-1, 3), t.reshape(-1, 3)
hb = ((-.15, -.09, -.16), (.15, .36, .18)); tor = ((-.5, .12, -.18), (.5, .72, .18)); shr = ((-.5, 0.0, -.18), (.5, .72, .20)); arms = ((-.84, .10, -.10), (.84, .62, .10)); wat = ((-.66, .28, -.08), (-.52, .42, .08))
def flat(n): return lambda p: (np.full(len(p), P[n]), np.full(len(p), P[n]), np.zeros(len(p)))
def skin_paint(p):
    lip, _ = H.lips(p); a = smooth(.0022, -.0003, lip); st = smooth(.100, .070, p[:, 1]) * smooth(-.010, -.050, p[:, 2]) * smooth(.012, .030, p[:, 1]) * 0.18; q = B.m(p); bl = np.exp(-((length(q - v(.055, .102, -.072)) / .026) ** 2)) * .16; aux = np.where(a > .02, P['lip'], np.where(bl > st, P['blush'], P['stubble'])); mix = np.where(a > .02, a, np.maximum(bl, st))
    _, part = H.lips(p); deep = (part < .0012) & (p[:, 2] > -.0965); return np.where(deep, P['mouth'], P['skin']), aux, np.where(deep, 0, mix)
def hair_paint(p): _, w = H.lock_field(p); r = np.random.default_rng(3).uniform(0, 1, 200)[w]; return np.full(len(p), P['hair']), np.full(len(p), P['hairLight']), r * .8
def eye_paint(p):
    q = B.m(p); d = (q - H.EYE) / H.EYE_R; L = np.array([-.05, 0, -1.]); L /= np.linalg.norm(L); a = np.degrees(np.arccos(np.clip(d @ L, -1, 1))); i = np.full(len(p), P['white']); i[a < 32] = P['iris']; i[a < 17] = P['pupil']; aux = np.full(len(p), P['pupil']); mix = np.where((a >= 26) & (a < 32), .65, 0.); return i, aux, mix
def tie_paint(p): s = np.sin((p[:, 0] * .8 + p[:, 1]) * 205); return np.full(len(p), P['tie']), np.full(len(p), P['tieDark']), (s > .72) * .75
def badge_paint(p): q = (p - B.BADGE) @ rot('y', -72); i = np.where(q[:, 1] > -.022, P['badgeBlue'], P['badge']); i = np.where((np.abs(q[:, 0] + .010) < .009) & (np.abs(q[:, 1] + .046) < .012), P['skin'], i); i = np.where((np.abs(q[:, 1] + .068) < .0028) & (np.abs(q[:, 0]) < .018), P['ink'], i); return np.where(q[:, 1] > -.010, P['metal'], i), i, np.zeros(len(p))
# name, field, box, step, triangles, surface, paint, weights, what shades it, in the head's frame
PARTS = [
 ('shirt', B.shirt, shr, .0024, 7000, 'cloth', flat('shirt'), G.shirt, None, 0), ('collar', B.collar, ((-.12, .60, -.13), (.12, .74, .14)), .0022, 1500, 'cloth', flat('collar'), G.rigid(G.chest), None, 0), ('cuffs', B.cuffs, tor, .0024, 1300, 'cloth', flat('collar'), G.limbs, None, 0),
 ('buttons', B.buttons, ((-.02, .2, -.14), (.02, .42, -.09)), .0011, 180, 'gloss', flat('button'), G.shirt, None, 0),
 ('trousers', B.trousers, ((-.26, -.70, -.16), (.26, .20, .18)), .0026, 5200, 'cloth', flat('trousers'), G.trousers, None, 0), ('belt', B.belt, ((-.2, .13, -.15), (.2, .2, .15)), .0022, 900, 'gloss', flat('belt'), G.rigid(G.hips), None, 0), ('buckle', B.buckle, ((-.03, .14, -.125), (.03, .19, -.1)), .0010, 240, 'gloss', flat('metal'), G.rigid(G.hips), None, 0),
 ('shoes', B.shoe_top, ((-.2, -.82, -.25), (.2, -.62, .12)), .0024, 2200, 'gloss', flat('shoe'), G.shoes, None, 0), ('laces', B.laces, ((-.2, -.75, -.12), (.2, -.69, -.02)), .0013, 420, 'cloth', flat('lace'), G.rigid2(G.Foot), None, 0), ('sole', B.sole, ((-.2, -.82, -.26), (.2, -.75, .12)), .0024, 900, 'cloth', flat('sole'), G.rigid2(G.Foot), None, 0),
 ('limbs', B.limbs, arms, .0022, 5600, 'skin', flat('skin'), G.limbs, None, 0), ('nails', B.nails, arms, .0011, 360, 'gloss', flat('nail'), G.limbs, None, 0), ('strap', B.watch, wat, .0013, 420, 'cloth', flat('strap'), G.limbs, None, 0), ('dial', B.watch_face, wat, .0013, 200, 'gloss', flat('dial'), G.limbs, None, 0),
 ('knot', B.knot, ((-.05, .58, -.12), (.06, .68, -.04)), .0015, 220, 'cloth', tie_paint, G.rigid(G.chest), None, 0), ('blade', B.blade, ((-.06, .2, -.16), (.06, .63, -.07)), .0015, 1500, 'cloth', tie_paint, G.tie, None, 0), ('badge', B.badge, ((.1, .03, -.1), (.22, .18, .03)), .0012, 900, 'gloss', badge_paint, G.rigid(G.badge), None, 0),
 ('head', H.skin, hb, .0017, 8200, 'skin', skin_paint, G.skin, None, 1), ('eyes', H.eyes, hb, .0016, 1500, 'gloss', eye_paint, G.rigid2(G.Eye), None, 1), ('brows', H.brows, hb, .0014, 420, 'hair', flat('brow'), G.rigid2(G.Brow), None, 1), ('hair', H.hair, hb, .0022, 6800, 'hair', hair_paint, G.hair, None, 1),
]
def build():
    out = []; t = time.time()
    for name, fld, bx, step, n, surf, paint, weigh, shade, inhead in PARTS:
        p, f = mesh(fld, *bx, step * K); p, f = thin(p, f, n); g = grad(fld, p, .0016)
        ao = occlusion(lambda q: np.minimum(H.skin(q), H.cap(q)) if name == 'head' else fld(q), p, g, .040); a, b, mix = paint(p); idx, w = weigh(p); q = p
        t0, t1, t2 = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]; back = (np.cross(t1 - t0, t2 - t0) * (g[f[:, 0]] + g[f[:, 1]] + g[f[:, 2]])).sum(1) < 0; f = np.where(back[:, None], f[:, ::-1], f)      # every triangle faces out
        if inhead: q = p * G.HS + B.HEAD
        out.append(dict(name=name, surf=surf, p=q.astype(f32), n=g.astype(f32), f=f, a=a, b=b, mix=mix, ao=ao, idx=idx, w=w)); print(f'{name:9s}{len(f):6d} triangles  {time.time() - t:5.1f} s', flush=True)
    return out
def pack(parts, path, paint, surfs, bones, by=lambda x: x['surf']):
    """One file: a line of JSON saying what is where, then the numbers. RiderBody.ts reads it. Parts with the same `by` are drawn together."""
    order = {s: i for i, s in enumerate(surfs)}; keys = sorted({by(x) for x in parts}, key=lambda k: (order[k], '') if isinstance(k, str) else (order[k[1]], k[0])); parts = [x for k in keys for x in parts if by(x) == k]; groups, tri, vs, ts = [], [], 0, 0
    for k in keys:
        o = 0; t = 0
        for x in parts:
            if by(x) == k: tri.append(x['f'] + o); o += len(x['p']); t += len(x['f'])
        groups.append(dict(surf=k if isinstance(k, str) else k[1], joint=None if isinstance(k, str) else k[0], v=vs, nv=o, i=ts * 3, ni=t * 3)); vs += o; ts += t
    cat = lambda k: np.concatenate([x[k] for x in parts]); P0 = cat('p'); big = float(np.abs(P0).max()) * 1.0001; q = np.round(P0 / big * 32767).astype('<i2'); n = np.round(cat('n') * 127).astype('i1'); pa = np.stack([cat('a'), cat('b'), np.round(np.clip(cat('mix'), 0, 1) * 255), np.round(np.clip(cat('ao'), 0, 1) * 255)], 1).astype('u1')
    w = np.round(cat('w') * 255).astype(int); w[:, 0] += 255 - w.sum(1); blocks = [q.tobytes(), n.tobytes(), pa.tobytes(), cat('idx').astype('u1').tobytes(), w.astype('u1').tobytes(), np.concatenate(tri).astype('<u4' if max(g['nv'] for g in groups) > 65535 else '<u2').tobytes()]; blocks = [b + b'\0' * (-len(b) % 4) for b in blocks]
    head = json.dumps(dict(v=1, scale=big, nv=vs, ni=ts * 3, paint=paint, groups=groups, bones=bones, sizes=[len(b) for b in blocks]), separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4); open(path, 'wb').write(b'TSPR' + struct.pack('<I', len(head)) + head + b''.join(blocks)); print(os.path.basename(path), os.path.getsize(path) // 1024, 'KB', vs, 'points', ts, 'triangles')
if __name__ == '__main__':
    parts = build(); np.save('/tmp/rider-parts.npy', np.array(parts, dtype=object), allow_pickle=True)
    pack(parts, os.path.join(HERE, '../../public/rig/rider.bin'), PAINT, SURF, [[n, [round(float(x), 6) for x in b.T.ravel()]] for n, b in G.BONES])
