"""Preview renders of the exported GLBs: blender -b -P render_characters.py -- OUTDIR [names...]"""
import bpy, math, os, sys
from mathutils import Vector as V
a = sys.argv[sys.argv.index("--") + 1:]
outdir, names = a[0], a[1:] or ["hero", "beetle", "spitter", "queen", "guard", "brute"]
MODELS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "models")
# name: {shot: (camera pos, target, fov deg)} in Blender axes
SHOTS = {
    "hero": {"game": ((0, -5.2, 3.0), (0, 0, 1.0), 26), "back34": ((-2.8, -4.4, 2.2), (0, 0, .95), 25),
             "front": ((0, 5.4, 1.5), (0, 0, .95), 24), "front34": ((3.0, 4.4, 1.9), (0, 0, .95), 25)},
    "beetle": {"front": ((0, -5.4, 1.9), (0, 0, .72), 24), "q34": ((3.0, -4.4, 2.2), (0, 0, .72), 25),
               "back": ((-2, 5, 2.6), (0, 0, .72), 25), "far": ((0, -15, 5), (0, 0, .72), 24)},
    "spitter": {"front": ((0, -5.4, 1.2), (0, 0, 0), 24), "q34": ((3.0, -4.4, 1.6), (0, -.1, 0), 25),
                "back": ((-2, 5, 2), (0, 0, 0), 25), "far": ((0, -15, 4), (0, 0, 0), 24)},
    "brute": {"front": ((0, -7.5, 2.4), (0, 0, 1.35), 26), "q34": ((4.2, -6.2, 3.0), (0, 0, 1.35), 26),
              "back": ((-3, 7, 3.6), (0, 0, 1.35), 26), "far": ((0, -20, 6), (0, 0, 1.2), 24)},
    "queen": {"front": ((0, -32, -1.5), (0, 0, 1.0), 27), "q34": ((15, -26, 3), (0, 0, 1.0), 27),
              "back": ((-10, 23, 6), (0, 0, 1.0), 26), "far": ((0, -34, 6), (0, 0, 0), 26)},
    "guard": {"front": ((0, -29, 4), (0, -.2, 2.95), 31), "q34": ((12, -23, 9), (0, 0, 3), 34),
              "scar": ((-12, -23, 7), (0, 0, 3), 34)},
}
for nm in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, nm + ".glb"))
    if nm == "brute":
        old = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, "beetle.glb"))
        pal = [o for o in bpy.data.objects if o not in old]
        for o in pal:
            if o.parent is None:
                o.location.x += 2.4
    for m in bpy.data.materials:  # show COLOR_0 the way three.js does: multiplied into base colour
        nt = m.node_tree
        b = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not b or b.inputs["Base Color"].is_linked:
            continue
        c = nt.nodes.new("ShaderNodeVertexColor")
        mix = nt.nodes.new("ShaderNodeVectorMath"); mix.operation = "MULTIPLY"
        nt.links.new(c.outputs["Color"], mix.inputs[0])
        mix.inputs[1].default_value = b.inputs["Base Color"].default_value[:3]
        nt.links.new(mix.outputs[0], b.inputs["Base Color"])
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    bg = next((n for n in w.node_tree.nodes if n.type == "BACKGROUND"), None)
    bg.inputs[0].default_value = (.62, .52, .56, 1); bg.inputs[1].default_value = .75
    s = 1 if nm == "queen" else .35
    front = 1 if nm == "hero" else -1
    def sun(d, e, col, ang=.15):
        l = bpy.data.lights.new("s", "SUN"); l.energy = e; l.color = col; l.angle = ang
        o = bpy.data.objects.new("s", l); sc.collection.objects.link(o)
        o.rotation_euler = V(d).to_track_quat("-Z", "Y").to_euler()
    sun((.5, .55, -.9), 3.2, (1, .87, .68)); sun((-.6, -.7, -.5), 1.5, (.75, .8, 1)); 
    me = bpy.data.meshes.new("g"); z = 0 if nm in ("hero", "beetle", "brute", "guard") else (-1.0 if nm == "spitter" else -3.0)
    me.from_pydata([(-60, -60, z), (60, -60, z), (60, 60, z), (-60, 60, z)], [], [(0, 1, 2, 3)])
    gm = bpy.data.materials.new("g"); gm.use_nodes = True
    next(n for n in gm.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (.62, .40, .25, 1)
    me.materials.append(gm); sc.collection.objects.link(bpy.data.objects.new("g", me))
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "BLENDER_EEVEE_NEXT"
    sc.eevee.taa_render_samples = 24
    sc.render.resolution_x = sc.render.resolution_y = 600
    sc.view_settings.view_transform = "Standard"
    for shot, (p, t, fov) in SHOTS[nm].items():
        if nm == "guard":
            bpy.data.objects["crack"].hide_render = shot != "scar"
        if nm == "brute":
            for o in pal:
                o.hide_render = shot != "far"
        cam.location = p; cam.rotation_euler = (V(t) - V(p)).to_track_quat("-Z", "Y").to_euler()
        cam.data.angle = math.radians(fov)
        sc.render.filepath = os.path.join(outdir, f"{nm}_{shot}.png")
        bpy.ops.render.render(write_still=True)
