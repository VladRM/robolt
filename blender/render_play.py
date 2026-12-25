"""Contact sheets of public/models/play.glb:  blender -b -P blender/render_play.py -- OUTDIR [shot ...]"""
import bpy, math, os, sys
from mathutils import Vector, Matrix

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = sys.argv[sys.argv.index("--") + 1:]
OUT, want = args[0], args[1:]
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "public", "models", "play.glb"))
src = {o.name: o for o in bpy.context.scene.objects if o.type == "MESH"}
S = bpy.context.scene
for o in src.values():
    S.collection.objects.unlink(o) if o.name in S.collection.objects else [c.objects.unlink(o) for c in o.users_collection]
for m in bpy.data.materials:  # show COLOR_0 as three.js does: base colour * vertex colour
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    if b.inputs["Base Color"].links:
        print("LINKED", m.name, [n.type for n in nt.nodes])
        continue
    base = b.inputs["Base Color"].default_value[:]
    a = nt.nodes.new("ShaderNodeVertexColor")
    mx = nt.nodes.new("ShaderNodeMix")
    mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
    mx.inputs[0].default_value = 1
    mx.inputs[6].default_value = base
    a.layer_name = src["pillar"].data.color_attributes[0].name
    nt.links.new(a.outputs[0], mx.inputs[7])
    nt.links.new(mx.outputs[2], b.inputs["Base Color"])
B = lambda p: Vector((p[0], -p[2], p[1]))
live = []


def put(n, x=0, y=0, z=0, ry=0, mx=1):
    o = src[n].copy()
    S.collection.objects.link(o)
    o.matrix_world = Matrix.Translation(B((x, y, z))) @ Matrix.Rotation(ry, 4, "Z") @ Matrix.Diagonal((mx, 1, 1, 1)) @ src[n].matrix_world
    live.append(o)


def light(d, col, e, soft=.05):
    l = bpy.data.lights.new("s", "SUN")
    l.energy, l.color, l.angle = e, col, soft
    o = bpy.data.objects.new("s", l)
    o.rotation_euler = (-B(d)).to_track_quat("-Z", "Y").to_euler()
    S.collection.objects.link(o)


light((.55, .5, -.75), (1, .72, .42), 4.5)      # low warm key ahead-right
light((-.5, .8, .7), (.55, .72, 1), 1.7, .5)    # cool fill from behind the camera
S.world = bpy.data.worlds.new("w")
S.world.use_nodes = True
S.world.node_tree.nodes["Background"].inputs[0].default_value = (.17, .2, .36, 1)
S.world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
S.render.engine = "BLENDER_EEVEE"
S.eevee.taa_render_samples = 16
S.eevee.use_raytracing = False
S.view_settings.view_transform = "Standard"
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
S.collection.objects.link(cam)
S.camera = cam


def shot(name, pos, at, fov, w=1400, h=930):
    cam.location = B(pos)
    cam.rotation_euler = (B(at) - B(pos)).to_track_quat("-Z", "Y").to_euler()
    cam.data.sensor_fit, cam.data.angle = "VERTICAL", math.radians(fov)
    S.render.resolution_x, S.render.resolution_y = w, h
    S.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
    for o in live:
        bpy.data.objects.remove(o)
    live.clear()


def street(n=7):
    for i in range(n):
        z = 4 - i * 8
        put("road_slab_b" if i % 3 == 1 else "road_slab", 0, 0, z)
        for s in (-1, 1):
            put("road_edge", s * 4.15, 0, z)
            put("lamp" if i % 2 else "beacon", s * 4.15, .56, z - 2)


if not want or "game" in want:
    street()
    put("pillar", -2.4, 0, -5); put("pillar_b", 2.4, 0, -5.5); put("hurdle", 0, 0, -9)
    put("gate", -2.4, 0, -17); put("pillar", 2.4, 0, -22); put("hurdle", 2.4, 0, -14)
    put("creep", 4.15, 0, -1.6); put("creep", -4.15, 0, -9, 0, -1); put("arch", 0, 0, -30)
    for i in range(4):
        put("orb", -1.2 + 1.2, .9, -1 - i * 1.8)
    shot("game", (0, 4, 6.3), (0, 1.2, -8), 59)
if not want or "near" in want:
    street(3)
    put("hurdle", -2.4, 0, -1); put("gate", 0, 0, -1); put("pillar", 2.4, 0, -1)
    put("pillar_b", -2.4, 0, -5); put("orb", 0, .9, 1.2); put("creep", 4.15, 0, -3)
    shot("near", (0, 3.2, 6), (0, .9, -1.5), 50)
if not want or "close" in want:
    street(3)
    put("pillar", -1.15, 0, 0); put("pillar_b", 1.15, 0, 0)
    shot("close", (0, 2.6, 6), (0, 1.45, 0), 36)
if not want or "gates" in want:
    street(6)
    put("arch", 0, 0, -6); put("finish_gate", 0, 0, -22)
    shot("gates", (0, 4, 10), (0, 4, -8), 62)
if not want or "side" in want:
    put("road_slab"); put("pillar", -1.6, 0, 1, .9); put("pillar_b", 1.2, 0, 1, .9); put("gate", -1.6, 0, -2.6, 2.6); put("hurdle", 1.4, 0, -2, 2.6)
    put("creep", 4.6, 0, 0); put("road_edge", 4.6, 0, 0); put("finish_gate", 0, 0, -9)
    shot("side", (0, 3.4, 8), (.6, 1.4, 0), 50)
