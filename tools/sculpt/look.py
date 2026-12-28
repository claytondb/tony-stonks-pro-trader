"""Pictures of the sculpture, lit like the office: a warm key from one side, a soft room, a cool edge behind."""
import bpy, numpy as np, math, sys
def scene(size=420, samples=20):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 3; s.render.resolution_x = s.render.resolution_y = size; s.render.threads_mode = 'AUTO'; s.view_settings.view_transform = 'AgX' if False else 'Standard'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; b = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); b.inputs[0].default_value = (0.55, 0.60, 0.68, 1); b.inputs[1].default_value = 0.55
    for loc, power, color, sz in [((-2.2, -2.6, 3.0), 230, (1, .86, .68), 1.2), ((2.6, 2.2, 2.2), 160, (.70, .82, 1), 1.0), ((2.5, -2.5, 0.5), 50, (1, .95, .9), 2.0)]:
        l = bpy.data.lights.new('l', 'AREA'); l.energy = power; l.color = color; l.size = sz; o = bpy.data.objects.new('l', l); o.location = loc; bpy.context.collection.objects.link(o); d = -np.array(loc); o.rotation_euler = (math.acos(d[2] / np.linalg.norm(d)) + math.pi, 0, math.atan2(d[1], d[0]) - math.pi / 2 + math.pi) if False else __import__('mathutils').Vector(d).to_track_quat('-Z', 'Y').to_euler()
    return s
def add(name, pts, tris, colors, rough=0.6, sss=0.0, flat=False):
    """Ours is y-up looking down -z; Blender's is z-up looking down -y."""
    pts = np.stack([-pts[:, 0], pts[:, 2], pts[:, 1]], -1) if False else np.stack([pts[:, 0], -pts[:, 2] * -1, pts[:, 1]], -1); me = bpy.data.meshes.new(name); me.from_pydata(pts.tolist(), [], tris[:, ::-1].tolist() if False else tris.tolist())
    a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([colors, np.ones((len(colors), 1))], 1).astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', [not flat] * len(me.polygons)); me.update()
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; b = next(x for x in n if x.type == 'BSDF_PRINCIPLED'); c = n.new('ShaderNodeVertexColor'); c.layer_name = 'c'; m.node_tree.links.new(c.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.02, .008, .004); b.inputs['Subsurface Scale'].default_value = 0.6
    me.materials.append(m); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def shoot(s, path, target, angle, dist, height=0.0, lens=70):
    """angle 0 looks him in the face, 180 at his back; positive goes round to his left."""
    from mathutils import Vector
    a = math.radians(angle); t = Vector((target[0], target[2], target[1])); cam = s.camera
    if not cam: cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(cam); s.camera = cam
    cam.data.lens = lens; cam.location = t + Vector((-math.sin(a) * dist, -math.cos(a) * dist, height)); cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = path; bpy.ops.render.render(write_still=True)
