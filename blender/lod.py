"""Light versions of the big city modules for the distance: city.glb -> city_lo.glb   (blender -b -P blender/lod.py)"""
import bpy, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP = {"house": .17, "turbine_tower": .18, "dome_lab": .3, "spire": .22, "crane": .3, "city_gate": .3,
        "house_x": .16, "turbine_tower_x": .16, "dome_lab_x": .26, "hive_spire": .2, "hive_arch": .4, "ruin": .3}
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "public/models/city.glb"))
tops = [o for o in bpy.context.scene.objects if o.parent is None]
for top in tops:
    name = top.name
    if name not in KEEP:
        for o in [top, *top.children_recursive]:
            bpy.data.objects.remove(o)
        continue
    for o in [top, *top.children_recursive]:
        if o.type != "MESH":
            continue
        bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.remove_doubles(threshold=.0015); bpy.ops.object.mode_set(mode="OBJECT")
        m = o.modifiers.new("d", "DECIMATE"); m.ratio = KEEP[name]; bpy.ops.object.modifier_apply(modifier="d")
        bpy.ops.object.shade_auto_smooth(angle=.8) if hasattr(bpy.ops.object, "shade_auto_smooth") else None
    for o in list(top.children_recursive):
        if o.type == "EMPTY":
            bpy.data.objects.remove(o)
    top.name = name + "_lo"
    print("LOD", name, sum(len(p.vertices) - 2 for o in [top, *top.children_recursive] if o.type == "MESH" for p in o.data.polygons))
bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, "public/models/city_lo.glb"), export_format="GLB", export_yup=True, export_apply=True, export_normals=True, export_texcoords=False, export_vertex_color="ACTIVE", export_animations=False)
