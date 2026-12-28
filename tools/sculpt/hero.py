"""The title picture: the same Tony, mid-air. Run tony.py and chair.py first, then:
   python tools/sculpt/hero.py OUT.png grabD 1.0 0.7 -42 5.2 -.55 .10 1400 90 17      (pose, mouth, eyes, angle, distance, height, aim, size, samples, tilt)
poses.json holds the joints as the game had them in each pose."""
import sys, json, os; HERE = os.path.dirname(os.path.abspath(__file__)); import numpy as np, look, rig as G, chair as C, bpy
from tony import PAINT; from sdf import rot
src=open(HERE+'/../../src/player/StonksCharacter.ts').read(); import re
com=dict(re.findall(r'(\w+): (0x[0-9a-f]+)',src[src.index('const COMMON'):src.index('export const RIDER_LOOKS')])); t=src[src.index('tony_stonks: { rim'):src.index('stonks_guy: { rim')]; com.update(dict(re.findall(r'(\w+): (0x[0-9a-f]+)',t)))
ch=open(HERE+'/../../src/world/ChairModel.ts').read(); cp=dict(re.findall(r'(\w+): (0x[0-9a-f]+)',ch[ch.index('const SCULPTED'):ch.index('* Swap the tier 1')]))
lin=lambda h: (lambda c: np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4))(np.array([(h>>16)&255,(h>>8)&255,h&255])/255)
pal=np.array([lin(int(com.get(n,'0xff00ff'),16)) for n in PAINT]); cpal=np.array([lin(int(cp[n],16)) for n in C.PAINT])
poses=json.load(open(os.path.join(HERE,'poses.json'))); pn,mouth,wide,ang,dist,h,y,size=sys.argv[2],float(sys.argv[3]),float(sys.argv[4]),float(sys.argv[5]),float(sys.argv[6]),float(sys.argv[7]),float(sys.argv[8]),int(sys.argv[9]); J=poses[pn]
S=look.scene(size,int(sys.argv[10]) if len(sys.argv)>10 else 24); S.render.film_transparent=True; S.render.image_settings.color_mode='RGBA'
gr=(1,1) if pn in('ride','idle','crouch','coast','turn') else (.9,.1) if pn=='grabD' else (.2,.2)
M=G.pose(J,grip=gr if pn in('ride','idle','crouch','coast','turn') else (0,0),curl=gr,mouth=mouth,wide=wide)
R=dict(skin=.48,cloth=.8,hair=.45,gloss=.25)
for x in np.load('/tmp/rider-parts.npy',allow_pickle=True): c=(pal[x['a']]*(1-x['mix'][:,None])+pal[x['b']]*x['mix'][:,None])*(.55+.45*x['ao'])[:,None]; look.add(x['name'],G.skinned(x['p'],x['idx'],x['w'],M),x['f'],c,R[x['surf']],.25 if x['surf']=='skin' else 0)
def T(*t): a=np.eye(4); a[:3,3]=t; return a
def Rm(ax,d): a=np.eye(4); a[:3,:3]=rot(ax,d); return a
K=np.array(J['_chair']).reshape(4,4).T; seat=T(0,C.SEAT_Y,0); at=dict(base=[T(0,0,0)],column=[T(0,C.TOP_Y,0)],seat=[seat],back=[seat@T(0,C.SEAT_T*.5,C.SEAT_D*.5-.015)@Rm('x',np.degrees(.13))],fork=[],wheel=[])
for i in range(5): a=np.pi+i/5*2*np.pi; f=T(np.sin(a)*(C.SPOKE-.005),C.FORK_Y,np.cos(a)*(C.SPOKE-.005))@Rm('y',55*i); at['fork'].append(f); at['wheel'].append(f@T(0,-(C.FORK_Y-C.R),C.TRAIL))
for x in np.load('/tmp/chair-parts.npy',allow_pickle=True):
    for m in at[x['joint']]: m=K@m; p=(m[:3,:3]@x['p'].T).T+m[:3,3]; look.add(x['name'],p.astype(np.float32),x['f'],np.repeat(cpal[x['a'][0]][None],len(p),0)*(.5+.5*x['ao'])[:,None],dict(cloth=.85,gloss=.35,metal=.2)[x['surf']])
ROLL=float(sys.argv[11]) if len(sys.argv)>11 else 0
if ROLL:
    import mathutils, math
    e=bpy.data.objects.new('e',None); bpy.context.collection.objects.link(e)
    a=math.radians(ang); ax=mathutils.Vector((-math.sin(a),-math.cos(a),0)); e.matrix_world=mathutils.Matrix.Translation((0,-.1,.15))@mathutils.Matrix.Rotation(math.radians(ROLL),4,ax)@mathutils.Matrix.Translation((0,.1,-.15))
    for o in bpy.data.objects:
        if o.type=='MESH': o.parent=e
look.shoot(S,sys.argv[1],(0,y,-.1),ang,dist,h,85)
