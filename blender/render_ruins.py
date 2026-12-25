"""Moonlit preview of ruins.glb: blender -b -P blender/render_ruins.py -- FILE.glb OUT.png [modules...]
One view per module, framed by its own size, on one contact sheet."""
import bpy, math, os, sys
import numpy as np
from mathutils import Vector as V
glb, out, *names = sys.argv[sys.argv.index("--") + 1:]
R = 620
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=glb)
for m in bpy.data.materials:  # COLOR_0 multiplies the base colour, as in three.js
    nt = m.node_tree
    b = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not b or b.inputs["Base Color"].is_linked:
        continue
    c, mix = nt.nodes.new("ShaderNodeVertexColor"), nt.nodes.new("ShaderNodeVectorMath")
    mix.operation = "MULTIPLY"
    nt.links.new(c.outputs["Color"], mix.inputs[0])
    mix.inputs[1].default_value = b.inputs["Base Color"].default_value[:3]
    nt.links.new(mix.outputs[0], b.inputs["Base Color"])
fam = {o.name: [o, *o.children_recursive] for o in sc.objects if o.parent is None}
names = names or [n for n in fam if not n.endswith("_lo")]
w = bpy.data.worlds.new("w")
sc.world, w.use_nodes = w, True
bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value, bg.inputs[1].default_value = (.045, .10, .17, 1), 1.6


def sun(d, e, col, ang):
    l = bpy.data.lights.new("s", "SUN")
    l.energy, l.color, l.angle = e, col, ang
    o = bpy.data.objects.new("s", l)
    sc.collection.objects.link(o)
    o.rotation_euler = V((d[0], -d[2], d[1])).to_track_quat("-Z", "Y").to_euler()


sun((-.7, -.6, -.5), 4.2, (1, .93, .80), .08)
sun((.7, -.35, -.6), 1.3, (.50, .68, 1), .5)
sun((-.2, -.4, 1), 2.2, (.95, .92, .85), .2)
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
sc.collection.objects.link(cam)
sc.camera, cam.data.angle, cam.data.clip_end = cam, math.radians(30), 600
sc.render.engine, sc.eevee.taa_render_samples = "BLENDER_EEVEE", 16
sc.render.resolution_x = sc.render.resolution_y = R
sc.view_settings.view_transform = "Khronos PBR Neutral"
cols = min(4, len(names))
rows = -(-len(names) // cols)
big = np.zeros((rows * R, cols * R, 4), np.float32)
bpy.context.view_layer.update()
for i, n in enumerate(names):
    for k, objs in fam.items():
        for o in objs:
            o.hide_render = k != n
    pts = [o.matrix_world @ v.co for o in fam[n] if o.type == "MESH" for v in o.data.vertices]
    pts = [p for p in pts if p.z > -2.2]
    lo, hi = (V([f(p[k] for p in pts) for k in range(3)]) for f in (min, max))
    t, d = (lo + hi) / 2, max((hi - lo).length * 1.55, 3)
    y, p = math.radians(24), math.radians(38 if "road" in n else 7)
    c = t + V((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p))) * d
    cam.location, cam.rotation_euler = c, (t - c).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = out + ".tmp.png"
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(out + ".tmp.png")
    a = np.empty(R * R * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    r, q = rows - 1 - i // cols, i % cols
    big[r * R:(r + 1) * R, q * R:(q + 1) * R] = a.reshape(R, R, 4)
os.remove(out + ".tmp.png")
im = bpy.data.images.new("sheet", cols * R, rows * R)
im.pixels.foreach_set(big.ravel())
im.filepath_raw, im.file_format = out, "PNG"
im.save()
