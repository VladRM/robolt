"""Preview of city.glb: blender -b -P blender/render_city.py -- FILE.glb OUTDIR SHEETNAME [modules...]
One 3/4 road-side view per module (warm key from ahead-right, cool fill), then a contact sheet."""
import bpy, math, os, sys
import numpy as np
from mathutils import Vector as V
glb, outdir, sheet, *names = sys.argv[sys.argv.index("--") + 1:]
RES = 900
# glTF space: target, distance, yaw (deg, + = seen from +X side), pitch
SHOTS = {"house": ((0, 2.2, 0), 25, 32, 7), "turbine_tower": ((0, 8, 0), 44, 32, 2), "dome_lab": ((0, 2.8, 0), 22, 32, 10), "spire": ((0, 7, 0), 38, 32, 3), "crane": ((1.2, 4.2, 0), 26, 25, 5),
         "skyline_a": ((0, 9, 0), 100, 8, 2), "skyline_b": ((0, 9, 0), 100, -8, 2), "city_gate": ((0, 7.4, 0), 60, 14, 2), "rotor": ((0, 0, 0), 5.2, 25, 5), "citizen": ((0, .55, 0), 3.0, 25, 8),
         "hive_spire": ((0, 7.4, 0), 42, 28, 3), "hive_arch": ((0, 6.6, 0), 56, 20, 3), "eggs": ((0, .7, 0), 8.5, 25, 18), "ruin": ((0, 2.5, 0), 26, 22, 8)}
for k in ("house", "turbine_tower", "dome_lab"):
    SHOTS[k + "_x"] = SHOTS[k]
SHOTS["citizen@wave"] = SHOTS["citizen"]
SHOTS["house@low"], SHOTS["house@bots"] = ((0, -2.5, 0), 40, 32, 2), ((.6, 1.4, 2.5), 11, 25, 9)
g2b = lambda p: V((p[0], -p[2], p[1]))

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
roots = {o.name: o for o in sc.objects if o.parent is None}
fam = {n: [o] + list(o.children_recursive) for n, o in roots.items()}
rotor, bot = roots.get("rotor"), roots.get("citizen")
for n, objs in list(fam.items()):
    for e in list(objs):
        src = rotor if e.name.startswith("rotor_") else bot if e.name.startswith("bot_") else None
        if e.type == "EMPTY" and src:
            for s in [src] + list(src.children):
                d = bpy.data.objects.new("inst", s.data)
                sc.collection.objects.link(d)
                d.parent = e
                if s is not src:
                    d.location = s.location
                    if e.name.startswith("bot_1") and s.name.startswith("armL") or e.name.startswith("bot_2") and s.name.startswith("armR"):
                        d.rotation_euler = (0, math.radians(-85 if "L" in s.name else 85), 0)
                objs.append(d)
w = bpy.data.worlds.new("w")
sc.world, w.use_nodes = w, True
nt = w.node_tree
bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
tc, sep, rmp = nt.nodes.new("ShaderNodeTexCoord"), nt.nodes.new("ShaderNodeSeparateXYZ"), nt.nodes.new("ShaderNodeValToRGB")
nt.links.new(tc.outputs["Generated"], sep.inputs[0])
nt.links.new(sep.outputs[2], rmp.inputs[0])
nt.links.new(rmp.outputs[0], bg.inputs[0])
el = rmp.color_ramp.elements
el[0].position, el[0].color = .0, (.55, .27, .22, 1)
el[1].position, el[1].color = .55, (.03, .09, .19, 1)
el.new(.16).color = (.24, .17, .30, 1)
bg.inputs[1].default_value = 1.15


def sun(d, e, col, ang):
    l = bpy.data.lights.new("s", "SUN")
    l.energy, l.color, l.angle = e, col, ang
    o = bpy.data.objects.new("s", l)
    sc.collection.objects.link(o)
    o.rotation_euler = g2b(d).to_track_quat("-Z", "Y").to_euler()


sun((-.85, -.62, -.30), 6.0, (1, .82, .60), .08)    # key: right of the view, warm
sun((.7, -.35, -.6), 1.6, (.50, .68, 1), .5)       # fill: left, cool
sun((-.2, -.3, 1), 1.4, (1, .62, .42), .3)          # sunset rim from ahead
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
sc.collection.objects.link(cam)
sc.camera, cam.data.angle = cam, math.radians(28)
cam.data.clip_end = 500
sc.render.engine = "BLENDER_EEVEE"
sc.eevee.taa_render_samples = 16
sc.render.resolution_x = sc.render.resolution_y = RES
sc.view_settings.view_transform = "Khronos PBR Neutral"
os.makedirs(outdir, exist_ok=True)
names = names or [n for n in SHOTS if n in roots]
for n in names:
    for k, objs in fam.items():
        for o in objs:
            o.hide_render = k != n.split("@")[0]
    for o in (bot.children if bot else ()):  # wave check: arms turn about the shoulder
        o.rotation_mode = "XYZ"
        o.rotation_euler = (0, math.radians((-85 if o.name.startswith("armL") else 85) if "@wave" in n else 0), 0)
    t, dist, yaw, pit = SHOTS[n]
    y, p = math.radians(yaw), math.radians(pit)
    c = g2b(V(t) + V((math.sin(y) * math.cos(p), math.sin(p), math.cos(y) * math.cos(p))) * dist)
    cam.location, cam.rotation_euler = c, (g2b(t) - c).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = os.path.join(outdir, f"{sheet}_{n}.png")
    bpy.ops.render.render(write_still=True)
cols = min(3, len(names))
rows, h = -(-len(names) // cols), 640
big = np.zeros((rows * h, cols * h, 4), np.float32)
idx = (np.arange(h) * RES / h).astype(int)
for i, n in enumerate(names):
    im = bpy.data.images.load(os.path.join(outdir, f"{sheet}_{n}.png"))
    a = np.empty(RES * RES * 4, np.float32)
    im.pixels.foreach_get(a)
    r, c = rows - 1 - i // cols, i % cols
    big[r * h:(r + 1) * h, c * h:(c + 1) * h] = a.reshape(RES, RES, 4)[idx][:, idx]
im = bpy.data.images.new("sheet", cols * h, rows * h)
im.pixels.foreach_set(big.ravel())
im.filepath_raw, im.file_format = os.path.join(outdir, f"sheet_{sheet}.png"), "PNG"
im.save()
