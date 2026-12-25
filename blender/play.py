"""Robot-city road, obstacles and gameplay props for ROBOLT -> public/models/play.glb

  blender -b -P blender/play.py

All coordinates in this file are glTF coordinates: X right, Y up, +Z toward the player.
"""
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "models", "play.glb")
TAU, PI = math.tau, math.pi

bpy.ops.wm.read_factory_settings(use_empty=True)


def lin(h):
    def c(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (c(int(h[0:2], 16)), c(int(h[2:4], 16)), c(int(h[4:6], 16)), 1)


# name: (colour, roughness, metallic, emission colour, emission strength)
MATS = {
    "shell": ("F4E6CF", .42, 0, None, 0),
    "brass": ("D9962E", .3, .85, None, 0),
    "dark": ("34384A", .55, .3, None, 0),
    "road": ("34384A", .5, .25, None, 0),
    "glowT": ("22E3DC", .4, 0, "22E3DC", 2.2),
    "glowA": ("FFC46A", .4, 0, "FFC46A", 2.4),
    "bio": ("8E2BC9", .2, 0, None, 0),
    "bioDark": ("6B1FA8", .25, 0, None, 0),
    "bioGlow": ("FF3DC8", .35, 0, "FF3DC8", 1.8),
    "orb": ("FFC52E", .3, .2, "FFC52E", 1.2),
    "hazard": ("FFB52E", .5, 0, "FFB52E", .25),
}
GLOW = {"glowT", "glowA", "bioGlow", "orb"}
# (flat tint, worn-edge tint, occluded multiplier)
SHADE = {
    "shell": (.9, 1.0, (.40, .36, .50)),
    "brass": (.82, 1.0, (.38, .28, .30)),
    "dark": (.62, 1.0, (.30, .30, .38)),
    "road": (.9, 1.0, (.34, .34, .42)),
    "bio": (.72, 1.0, (.32, .22, .42)),
    "bioDark": (.7, 1.0, (.3, .2, .4)),
    "hazard": (.95, 1.0, (.5, .42, .4)),
}


def mat(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    col, rough, metal, em, es = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(col)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if em:
        b.inputs["Emission Color"].default_value = lin(em)
        b.inputs["Emission Strength"].default_value = es
    return m


parts = []
XF = [Matrix()]
rng = random.Random(7)
TO_BL = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


class group:
    """Everything built inside is transformed by M (glTF space)."""
    def __init__(self, M): self.M = M
    def __enter__(self): XF.append(XF[-1] @ self.M)
    def __exit__(self, *a): XF.pop()


def rot(rx=0, ry=0, rz=0):
    return Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rx, 4, "X") @ Matrix.Rotation(rz, 4, "Z")


def T(x, y, z):
    return Matrix.Translation((x, y, z))


def smooth01(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def finish(bm, m, tint=1.0, smooth=True, wear=1.0):
    bmesh.ops.transform(bm, matrix=TO_BL @ XF[-1], verts=bm.verts)
    bm.normal_update()
    for f in bm.faces:
        f.smooth = smooth
    cols = []
    base, hi, _ = SHADE.get(m, (1, 1, None))
    for v in bm.verts:
        c = 0
        if m not in GLOW and v.link_edges:
            for e in v.link_edges:
                d = v.co - e.other_vert(v).co
                if d.length > 1e-7:
                    c += v.normal.dot(d.normalized())
            c /= len(v.link_edges)
        k = (base + (hi - base) * smooth01(.1, .2, c) * wear) * tint
        cols.append((k, k, k, 0 if m in GLOW else (2 + list(SHADE).index(m)) / 16))
    me = bpy.data.meshes.new("p")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat(m))
    ca = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for d, c in zip(ca.data, cols):
        d.color = c
    ob = bpy.data.objects.new("p", me)
    bpy.context.collection.objects.link(ob)
    parts.append(ob)
    return ob


def bevel(bm, w, seg=2, angle=None):
    bm.normal_update()
    edges = bm.edges[:]
    if angle is not None:
        edges = [e for e in edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > angle]
    if w > 0 and edges:
        bmesh.ops.bevel(bm, geom=edges, offset=w, segments=seg, affect="EDGES", profile=.5, clamp_overlap=True)


def box(m, c, s, bv=.05, seg=2, r=(0, 0, 0), tint=1.0, bottom=True, taper=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.y > 0 else 1.0
        v.co = Vector((v.co.x * s[0] * k, v.co.y * s[1], v.co.z * s[2] * k))
    if not bottom:
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y < -s[1] * .49], context="FACES_ONLY")
        bm.normal_update()
        edges = [e for e in bm.edges if len(e.link_faces) == 2]
        if bv:
            bmesh.ops.bevel(bm, geom=edges, offset=bv, segments=seg, affect="EDGES", profile=.5, clamp_overlap=True)
    else:
        bevel(bm, bv, seg)
    bmesh.ops.transform(bm, matrix=T(*c) @ rot(*r), verts=bm.verts)
    return finish(bm, m, tint, bv > 0)


def ico(m, c, s, sub=2, r=(0, 0, 0), tint=1.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    bmesh.ops.transform(bm, matrix=T(*c) @ rot(*r) @ Matrix.Diagonal((*s, 1)), verts=bm.verts)
    return finish(bm, m, tint, True, 0)


def poly(m, pts, z, depth, bv=.03, seg=2, tint=1.0, back=True):
    """Extrude an XY polygon from z-depth to z (front)."""
    bm = bmesh.new()
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) < 0:
        pts = pts[::-1]
    fr = [bm.verts.new((x, y, z)) for x, y in pts]
    bk = [bm.verts.new((x, y, z - depth)) for x, y in pts]
    bm.faces.new(fr)
    if back:
        bm.faces.new(bk[::-1])
    n = len(pts)
    for i in range(n):
        k = (i + 1) % n
        bm.faces.new((fr[i], bk[i], bk[k], fr[k]))
    if not back:
        bm.normal_update()
        es = [e for e in bm.edges if len(e.link_faces) == 2 and all(abs(v.co.z - z) < 1e-5 for v in e.verts)]
        if bv:
            bmesh.ops.bevel(bm, geom=es, offset=bv, segments=seg, affect="EDGES", profile=.5, clamp_overlap=True)
    else:
        bevel(bm, bv, seg, math.radians(20))
    return finish(bm, m, tint, bv > 0)


def skin(m, rings, cap0=True, cap1=True, closed=False, tint=1.0, wear=1.0, smooth=True, bm=None):
    """Quads between successive rings of points (all the same length)."""
    own = bm is None
    if own:
        bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(rings[0])
    fs = []
    for a, b in list(zip(vs, vs[1:])) + ([(vs[-1], vs[0])] if closed else []):
        for i in range(n):
            k = (i + 1) % n
            fs.append(bm.faces.new((a[i], a[k], b[k], b[i])))
    if not closed:
        if cap0:
            fs.append(bm.faces.new(vs[0][::-1]))
        if cap1:
            fs.append(bm.faces.new(vs[-1]))
    if own:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return finish(bm, m, tint, smooth, wear)


def lathe(m, prof, n=12, c=(0, 0, 0), r=(0, 0, 0), tint=1.0, smooth=True, cap0=False, wear=1.0):
    """prof: [(radius, y)] bottom to top."""
    M = T(*c) @ rot(*r)
    return skin(m, [[M @ Vector((math.cos(TAU * (i + .5) / n) * R, y, math.sin(TAU * (i + .5) / n) * R)) for i in range(n)]
                    for R, y in prof], cap0, True, tint=tint, smooth=smooth, wear=wear)


def catmull(pts, k):
    P = [Vector(p) for p in pts]
    P = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for j in range(k):
            t = j / k
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[-2])
    return out


def tube_rings(pts, rad, n=8, k=4):
    path = catmull(pts, k) if k > 1 else [Vector(p) for p in pts]
    L = len(path) - 1
    rad = rad if isinstance(rad, (list, tuple)) else [rad, rad]
    u = None
    rings = []
    for i, p in enumerate(path):
        d = (path[min(i + 1, L)] - path[max(i - 1, 0)]).normalized()
        if u is None:
            u = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized()
        u = (u - d * u.dot(d)).normalized()
        w = d.cross(u)
        f = i / L * (len(rad) - 1)
        j = min(int(f), len(rad) - 2)
        R = rad[j] + (rad[j + 1] - rad[j]) * (f - j)
        rings.append([p + (u * math.cos(TAU * q / n) + w * math.sin(TAU * q / n)) * R for q in range(n)])
    return rings


def tube(m, pts, rad, n=8, k=4, tint=1.0, bm=None, wear=0):
    return skin(m, tube_rings(pts, rad, n, k), tint=tint, bm=bm, wear=wear)


def flesh(m, tubes=(), blobs=(), voxel=.045, tris=2000, smooth=6, tint=1.0, clip=None):
    """Melt tubes and blobs into one organic skin: voxel remesh, smooth, decimate."""
    bm = bmesh.new()
    for pts, rad in tubes:
        tube(None, pts, rad, 8, 4, bm=bm)
    for c, s in blobs:
        g = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1)
        bmesh.ops.transform(bm, matrix=T(*c) @ Matrix.Diagonal((*s, 1)), verts=g["verts"])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("f")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("f", me)
    bpy.context.collection.objects.link(ob)
    a = ob.modifiers.new("r", "REMESH")
    a.mode, a.voxel_size = "VOXEL", voxel
    a = ob.modifiers.new("s", "SMOOTH")
    a.factor, a.iterations = .5, smooth
    dg = bpy.context.evaluated_depsgraph_get()
    cnt = sum(len(p.vertices) - 2 for p in ob.evaluated_get(dg).data.polygons)
    a = ob.modifiers.new("d", "DECIMATE")
    a.ratio = min(1, tris / cnt)
    ob.update_tag()
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    bm.from_mesh(ob.evaluated_get(dg).data)
    bpy.data.objects.remove(ob)
    if clip:
        for v in bm.verts:
            clip(v.co)
    return finish(bm, m, tint, True, 1.0)


def clip_poly(sub, win):
    """Sutherland-Hodgman, win convex and counter-clockwise."""
    for a, b in zip(win, win[1:] + win[:1]):
        side = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
        out = []
        for p, q in zip(sub, sub[1:] + sub[:1]):
            sp, sq = side(p), side(q)
            if sp >= 0:
                out.append(p)
            if (sp > 0 > sq) or (sp < 0 < sq):
                t = sp / (sp - sq)
                out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
        sub = out
        if len(sub) < 3:
            return []
    return sub


def area(p):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2


def dedupe(p, e=.012):
    out = []
    for q in p:
        if not out or math.dist(q, out[-1]) > e:
            out.append(q)
    if len(out) > 1 and math.dist(out[0], out[-1]) <= e:
        out.pop()
    return out


def cracks(win, R, gap, z, off=(0, 0), depth=.1, tint=.8):
    """Dark hexagon cells over a magenta backing: the gaps are the glowing cracks."""
    poly("bioGlow", win, z - .045, .03, 0, back=False)
    xs, ys = [p[0] for p in win], [p[1] for p in win]
    r = R - gap / math.sqrt(3)
    for i in range(-8, 9):
        for j in range(-8, 9):
            cx = off[0] + i * 1.5 * R
            cy = off[1] + (j + (i % 2) / 2) * math.sqrt(3) * R
            h = [(cx + math.cos(TAU * k / 6) * r, cy + math.sin(TAU * k / 6) * r) for k in range(6)]
            h = [(x + R * .13 * math.sin(4.1 * y / R * .5 + x * 3), y + R * .13 * math.sin(3.3 * x / R * .5 + 1.3 + y * 2)) for x, y in h]
            h = dedupe(clip_poly(h, win))
            if len(h) >= 3 and area(h) > R * R * .12:
                poly("dark", h, z, depth, min(.028, R * .12), 2, tint * rng.uniform(.9, 1.08), back=False)


def egg(c, s, r=(0, 0, 0), sub=2):
    """Bulging magenta cells in a violet net."""
    M = T(*c) @ rot(*r) @ Matrix.Diagonal((*s, 1))
    src = bmesh.new()
    bmesh.ops.create_icosphere(src, subdivisions=sub, radius=1)
    bm = bmesh.new()
    for v in src.verts:
        nrm = v.co.normalized()
        ax = nrm.orthogonal().normalized()
        ay = nrm.cross(ax)
        ce = [f.calc_center_median().normalized() for f in v.link_faces]
        ce.sort(key=lambda p: math.atan2(p.dot(ay), p.dot(ax)))
        rings = [[M @ (nrm.lerp(p, k).normalized() * h) for p in ce] for k, h in ((.91, .97), (.82, 1.06), (.45, 1.12))]
        vs = [[bm.verts.new(p) for p in q] for q in rings]
        n = len(ce)
        for a, b in zip(vs, vs[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bm.faces.new(vs[-1])
    src.free()
    finish(bm, "bioGlow")
    ico("bio", c, s, sub, r, .9)


def gear(m, c, R, hole, depth, teeth=9, r=(0, 0, 0), bv=.025):
    M = T(*c) @ rot(*r)
    out = []
    for i in range(teeth):
        for da, rr in ((-.30, .80), (-.17, 1), (.17, 1), (.30, .80)):
            a = TAU * (i + da) / teeth
            out.append((math.cos(a) * R * rr, math.sin(a) * R * rr))
    inn = [(p[0] / math.hypot(*p) * hole, p[1] / math.hypot(*p) * hole) for p in out]
    bm = bmesh.new()
    n = len(out)
    V = [[bm.verts.new((x, y, z)) for x, y in ps] for ps, z in ((out, depth / 2), (out, -depth / 2), (inn, -depth / 2), (inn, depth / 2))]
    for a, b in zip(V, V[1:] + V[:1]):
        for i in range(n):
            bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bevel(bm, bv, 1, math.radians(60))
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    finish(bm, m)


def arc(m, prof, c, a0, a1, n, inset=.03, tint=1.0):
    """Sweep a (radius, z) profile round the Z axis with bevelled ends."""
    mr = sum(p[0] for p in prof) / len(prof)
    mz = sum(p[1] for p in prof) / len(prof)
    da = inset / mr
    st = [(a0, inset), (a0 + da * .3, inset * .3), (a0 + da, 0)] + [(a0 + (a1 - a0) * i / n, 0) for i in range(1, n)] + \
         [(a1 - da, 0), (a1 - da * .3, inset * .3), (a1, inset)]
    if inset == 0:
        st = [(a0 + (a1 - a0) * i / n, 0) for i in range(n + 1)]
    rings = []
    for a, k in st:
        q = []
        for R, z in prof:
            R2 = R - math.copysign(min(k, abs(R - mr)), R - mr)
            z2 = z - math.copysign(min(k, abs(z - mz)), z - mz)
            q.append((c[0] + math.cos(a) * R2, c[1] + math.sin(a) * R2, c[2] + z2))
        rings.append(q)
    return skin(m, rings, tint=tint)


def rrect(x0, x1, y0, y1, b):
    """Rounded rectangle (2-segment corners), counter-clockwise."""
    k = b * .29
    return [(x0 + b, y0), (x1 - b, y0), (x1 - k, y0 + k), (x1, y0 + b), (x1, y1 - b), (x1 - k, y1 - k), (x1 - b, y1),
            (x0 + b, y1), (x0 + k, y1 - k), (x0, y1 - b), (x0, y0 + b), (x0 + k, y0 + k)]


def extrude_z(m, prof, z0, z1, segs, bv=.03, tint=1.0, caps=True):
    """Sweep an (x, y) profile along Z with softened ends and `segs` pieces for the world bend."""
    mx = sum(p[0] for p in prof) / len(prof)
    my = sum(p[1] for p in prof) / len(prof)
    st = [(z0, bv), (z0 + bv, 0)] + [(z0 + (z1 - z0) * i / segs, 0) for i in range(1, segs)] + [(z1 - bv, 0), (z1, bv)]
    if bv == 0:
        st = [(z0 + (z1 - z0) * i / segs, 0) for i in range(segs + 1)]
    return skin(m, [[(x - math.copysign(min(k, abs(x - mx)), x - mx), y - math.copysign(min(k, abs(y - my)), y - my), z)
                     for x, y in prof] for z, k in st], caps, caps, tint=tint)


def done(name, ground=True, low=.8, grad=None, deform=None, dist=.9, rays=28):
    """Join, bake AO + soft vertical gradient into COLOR_0, weight the normals."""
    global parts
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    me = ob.data
    if deform:
        for v in me.vertices:
            p = deform(Vector((v.co.x, v.co.z, -v.co.y)))
            v.co = Vector((p.x, -p.z, p.y))
    me.validate()
    me.update()
    verts = [v.co.copy() for v in me.vertices]
    tris = [tuple(p.vertices) for p in me.polygons]
    if ground:
        k = len(verts)
        verts += [Vector(p) for p in ((-9, -9, -.002), (9, -9, -.002), (9, 9, -.002), (-9, 9, -.002))]
        tris.append((k, k + 1, k + 2, k + 3))
    bvh = BVHTree.FromPolygons(verts, tris)
    zs = [v.co.z for v in me.vertices]
    y0, y1 = grad or (min(zs), max(zs))
    normals = [Vector(n.vector) for n in me.vertex_normals]
    r2 = random.Random(5)
    dirs = []
    for i in range(rays):  # cosine-ish hemisphere
        u, a = (i + .5) / rays, i * 2.39996
        dirs.append((math.sqrt(u) * math.cos(a), math.sqrt(u) * math.sin(a), math.sqrt(1 - u)))
    names = list(SHADE)
    col = me.color_attributes["Color"]
    for i, v in enumerate(me.vertices):
        r, g, b, tag = col.data[i].color
        if tag < .05:
            col.data[i].color = (r, g, b, 1)
            continue
        n = normals[i]
        ax = n.orthogonal().normalized()
        ay = n.cross(ax)
        o = v.co + n * .012
        occ = 0
        for d in dirs:
            hit = bvh.ray_cast(o, ax * d[0] + ay * d[1] + n * d[2], dist)
            if hit[0] is not None:
                occ += 1 - .6 * hit[3] / dist
        ao = max(0, 1 - occ / rays * 1.15)
        ao *= low + (1 - low) * smooth01(y0, y1, v.co.z)
        ao *= 1 - .12 * max(0, -n.z)
        dk = SHADE[names[round(tag * 16) - 2]][2]
        k = [q + (1 - q) * ao for q in dk]
        col.data[i].color = (min(1, r * k[0]), min(1, g * k[1]), min(1, b * k[2]), 1)
    me.color_attributes.active_color_index = 0
    me.color_attributes.render_color_index = 0
    mod = ob.modifiers.new("wn", "WEIGHTED_NORMAL")
    mod.keep_sharp = True
    mod.weight = 80
    bpy.ops.object.modifier_apply(modifier=mod.name)
    parts = []
    return ob


# ---------------------------------------------------------------- road
def plate(x0, x1, z0, z1, tint=1.0, y=0.0, b=.035, cr=.09, h=.07, mid=True):
    """Armour plate with rounded corners and a 2-segment bevelled seam; an extra cut at mid length for the bend."""
    def outline(i):
        a0, a1, c0, c1, q = x0 + i, x1 - i, z0 + i, z1 - i, max(.01, cr - i)
        k = q * .29
        zm = (z0 + z1) / 2
        o = [(a0 + q, c0), (a1 - q, c0), (a1 - k, c0 + k), (a1, c0 + q)] + ([(a1, zm)] if mid else []) + \
            [(a1, c1 - q), (a1 - k, c1 - k), (a1 - q, c1), (a0 + q, c1), (a0 + k, c1 - k), (a0, c1 - q)] + \
            ([(a0, zm)] if mid else []) + [(a0, c0 + q), (a0 + k, c0 + k)]
        return o
    bm = bmesh.new()
    R = [[bm.verts.new((x, yy, z)) for x, z in outline(i)] for i, yy in ((0, y - h), (b * .3, y - b * .3), (b, y))]
    n = len(R[0])
    for a, c in zip(R, R[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], c[(i + 1) % n], c[i]))
    t = R[-1]
    if mid:
        bm.faces.new(t[0:5] + t[11:])
        bm.faces.new(t[4:12])
    else:
        bm.faces.new(t)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(f.normal.y for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return finish(bm, "road", tint, True, .8)


def road(name, hatch):
    global rng
    rng = random.Random(11)
    L = 8.0
    extrude_z("road", [(-3.8, -.6), (3.8, -.6), (3.8, -.055), (-3.8, -.055)], -L / 2, L / 2, 6, 0, .3)
    for ix, (x0, x1) in enumerate(((-3.52, -1.285), (-1.115, 1.115), (1.285, 3.52))):
        for k in range(3):
            z0 = -L / 2 + L / 3 * k + .018
            z1 = z0 + L / 3 - .036
            plate(x0, x1, z0, z1, rng.uniform(.9, 1.0))
            for x, z in ((x0 + .16, z0 + .16), (x1 - .16, z1 - .16)):
                # rivet: dark countersunk rim with a low head
                lathe("road", [(.055, -.002), (.036, .003)], 6, (x, 0, z), tint=.55, wear=0)
    for sx in (-1, 1):
        for k in range(3):
            z0 = -L / 2 + L / 3 * k + .018
            a, b = sorted((sx * 3.56, sx * 3.8))
            plate(a, b, z0, z0 + L / 3 - .036, .72, cr=.03, b=.03, mid=False)
        extrude_z("glowT", [(sx * 1.2 - .06, -.06), (sx * 1.2 + .06, -.06), (sx * 1.2 + .06, -.012), (sx * 1.2 + .045, -.002),
                            (sx * 1.2 - .045, -.002), (sx * 1.2 - .06, -.012)], -L / 2, L / 2, 6, 0, caps=False)
    if hatch:
        # a service hatch almost flush with the middle plate
        lathe("road", [(.62, -.003), (.6, .003), (.55, .003)], 16, (0, .001, 0), tint=.6, wear=0)
        lathe("road", [(.535, .0), (.515, .007)], 16, (0, .001, 0), tint=1.0, wear=.3)
    done(name, False, 1, dist=.12, rays=12)


COPING = .56


def road_edge():
    L = 8.0
    # dark body with a groove on both faces for the light strip
    pr = [(-.24, -1.2), (.24, -1.2), (.34, -.75), (.34, .07), (.29, .1), (.29, .24), (.34, .27), (.34, .4),
          (-.34, .4), (-.34, .27), (-.29, .24), (-.29, .1), (-.34, .07), (-.34, -.75)]
    extrude_z("dark", pr, -L / 2, L / 2, 6, 0, 1.05)
    cop = [(-.3, .34), (.3, .34), (.36, .39), (.36, .47), (.335, .52), (.28, .545), (-.28, .545), (-.335, .52), (-.36, .47), (-.36, .39)]
    for z0, z1 in ((-4, -2), (-2, 0), (0, 2), (2, 4)):
        extrude_z("shell", cop, z0 + .012, z1 - .012, 2, .022)
    for sx in (-1, 1):
        for z0, z1, s in ((-4, -2.5, 2), (-1.5, 1.5, 3), (2.5, 4, 2)):
            q = [(sx * .28, .115), (sx * .31, .125), (sx * .31, .215), (sx * .28, .225)]
            extrude_z("glowT", q, z0, z1, s, 0)
    br = [(-.35, .02), (.35, .02), (.385, .06), (.4, .42), (.385, .5), (.3, COPING), (-.3, COPING), (-.385, .5), (-.4, .42), (-.385, .06)]
    for z in (-2, 2):
        extrude_z("brass", br, z - .27, z + .27, 1, .035)
        box("glowT", (0, COPING + .003, z), (.36, .02, .28), .008, 1, bottom=False)
    done("road_edge", False, .55, (-1.2, .1), dist=.5)


# ---------------------------------------------------------------- lights on the parapet
def bollard():
    """Low rounded post with one warm ring of light."""
    lathe("brass", [(.3, 0), (.32, .03), (.32, .12), (.27, .17)], 14)
    lathe("shell", [(.25, .15), (.27, .3), (.255, .56), (.24, .6)], 14)
    lathe("glowA", [(.215, .59), (.215, .71)], 14)
    lathe("brass", [(.24, .7), (.27, .72), (.27, .77), (.24, .79)], 14)
    lathe("shell", [(.25, .78), (.235, .9), (.17, 1.01), (.08, 1.06), (.02, 1.07)], 14)
    done("bollard", True, .9)


def gearpost():
    """A standing gear on an ivory plinth: the city's emblem, no light."""
    lathe("shell", [(.3, 0), (.31, .03), (.31, .2), (.26, .26), (.2, .3)], 14)
    lathe("brass", [(.2, .29), (.22, .32), (.22, .38), (.15, .43), (.12, .5), (.12, .58)], 12)
    gear("brass", (0, .98, 0), .46, .2, .13, teeth=9)
    ico("shell", (0, .98, 0), (.15, .15, .1), 2)
    done("gearpost", True, .9)


def beacon():
    lathe("shell", [(.29, 0), (.3, .03), (.3, .2), (.27, .24), (.22, .25)], 12)
    lathe("brass", [(.24, .24), (.255, .27), (.255, .34), (.2, .4), (.17, .42)], 12)
    lathe("dark", [(.17, .4), (.17, 1.14)], 12)
    for i in range(6):
        a = TAU * i / 6 + PI / 2
        with group(Matrix.Rotation(a, 4, "Y")):
            box("glowT", (.165, .77, 0), (.05, .56, .11), .015, 1)
    lathe("brass", [(.17, 1.1), (.235, 1.13), (.235, 1.2), (.2, 1.22)], 12)
    lathe("glowT", [(.19, 1.21), (.19, 1.29)], 12)
    lathe("brass", [(.2, 1.28), (.24, 1.3), (.24, 1.36), (.19, 1.42), (.08, 1.47), (.05, 1.5)], 12)
    done("beacon", True, .9)


# ---------------------------------------------------------------- obstacles
def pillar():
    global rng
    rng = random.Random(21)
    box("shell", (0, .13, 0), (1.86, .26, 1.36), .07, 3, tint=.86)
    box("dark", (0, .27, 0), (1.7, .06, 1.38), .02, 1)
    box("dark", (0, 1.4, -.02), (1.5, 2.4, 1.1), .06)
    # broken ivory casing: chunks run the full depth so the sides are solid too
    poly("shell", [(-.87, 2.93), (-.87, 2.38), (-.62, 2.3), (-.36, 2.42), (-.08, 2.3), (.1, 2.42), (.02, 2.93)], .65, 1.3, .07, 3)
    poly("shell", [(.07, 2.93), (.16, 2.42), (.4, 2.36), (.58, 2.12), (.87, 2.2), (.87, 2.86), (.74, 2.95)], .65, 1.3, .07, 3)
    poly("shell", [(-.87, .27), (-.6, .27), (-.64, .8), (-.55, 1.15), (-.68, 1.5), (-.6, 1.95), (-.66, 2.24), (-.87, 2.32)], .65, 1.3, .055, 2)
    poly("shell", [(.87, 1.0), (.66, .96), (.58, 1.3), (.71, 1.62), (.62, 2.04), (.87, 2.13)], .65, 1.3, .055, 2)
    poly("shell", [(-.02, .27), (.87, .27), (.87, .94), (.56, .89), (.3, .98), (.06, .84)], .67, 1.33, .055, 2)
    cracks([(-.6, .55), (-.1, .5), (.62, .9), (.68, 2.2), (-.1, 2.42), (-.62, 2.32)], .37, .075, .6, (.0, 1.45), .14, .75)
    # screen
    box("brass", (.45, .57, .675), (.56, .36, .09), .035, 2)
    box("dark", (.45, .57, .715), (.42, .22, .03), .012, 1, tint=.5)
    for y, w in ((.61, .32), (.53, .24)):
        box("glowT", (.45 - (.32 - w) / 2, y, .73), (w, .042, .02), 0)
    # pipe
    tube("brass", [(-.22, .24, .6), (-.22, .5, .6), (-.23, .66, .6), (-.33, .76, .6), (-.5, .77, .6), (-.8, .77, .6)], .095, 10, 3)
    for c, r in (((-.22, .33, .6), (0, 0, 0)), ((-.52, .77, .6), (0, 0, PI / 2))):
        lathe("brass", [(.09, -.06), (.13, -.045), (.13, .045), (.09, .06)], 10, c, r)
    gear("brass", (-.44, 2.66, .69), .4, .19, .13, 9, (0, .12, .1))
    # rivets
    for x, y in ((-.77, .42), (.78, .8), (.76, 2.02), (.74, 2.74)):
        lathe("brass", [(.045, 0), (.035, .02), (.015, .028)], 8, (x, y, .655), (PI / 2, 0, 0))
    # goo
    flesh("bio", [
        ([(-.1, 2.95, .1), (.4, 2.97, .3), (.78, 2.9, .5), (.86, 2.6, .58), (.84, 2.2, .62), (.87, 1.7, .6), (.86, 1.35, .62)], [.08, .13, .14, .12, .08, .07, .05]),
        ([(.3, 2.96, 0), (.45, 2.95, .55), (.46, 2.75, .69), (.44, 2.45, .69), (.46, 2.2, .67)], [.12, .13, .1, .06, .07]),
        ([(.5, 2.95, -.4), (.88, 2.7, -.3), (.88, 1.8, -.2), (.86, .9, -.1), (.9, .1, 0)], [.14, .12, .08, .08, .13]),
        ([(-.87, 2.0, .2), (-.9, 1.4, .45), (-.88, .8, .5), (-.88, .2, .55), (-.7, .06, .66)], [.04, .07, .09, .13, .12]),
        ([(-.9, 1.5, -.3), (-.9, .6, -.2), (-.88, .1, 0)], [.05, .09, .14]),
        ([(-.88, .05, .3), (-.75, .04, .68), (-.4, .03, .7), (-.15, .02, .69)], [.13, .11, .08, .04]),
    ], [((.45, 2.92, 0), (.42, .1, .55)), ((.86, 1.3, .62), (.07, .1, .07)), ((.46, 2.17, .67), (.08, .11, .07))],
        voxel=.036, tris=2500, smooth=4,
        clip=lambda c: (setattr(c, "y", max(0, c.y)), setattr(c, "x", max(-.98, min(.98, c.x))), setattr(c, "z", min(.77, c.z))))

    def lean(p):  # toy-like taper with a tired lean
        k = 1 - .035 * p.y
        return Vector((p.x * k + .018 * p.y * p.y * .5, p.y, p.z * (1 - .02 * p.y)))
    done("pillar", True, .72, (0, 2.6), lean)


def spike(b, d, L, r, bend, tint=1.0):
    """Curved horn: starts at b, heads along d, curls by `bend`."""
    b, d, bend = Vector(b), Vector(d).normalized(), Vector(bend)
    pts = [b + d * L * t + bend * t * t for t in (0, .25, .5, .75, 1)]
    tube("bioDark", pts, [r, r * .93, r * .72, r * .42, .012], 9, 2, tint, wear=0)


def hive_wall():
    """One lane of the Swarm's barrier. Strands leave both sides at the same points, so three in a row grow into one wall."""
    global rng
    rng = random.Random(41)
    W = 1.24
    def strand(y0, pts, r):  # starts and ends at height y0 on the seams
        return ([(-W, y0, 0)] + pts + [(W, y0, 0)], [r] + [r * k for k in (1.15, .95, 1.1)][:len(pts)] + [r])
    flesh("bio", [
        strand(.3, [(-.6, .2, .16), (0, .3, .1), (.6, .18, .18)], .3),
        strand(1.12, [(-.72, 1.0, .2), (0, .62, .1), (.72, 1.0, .2)], .19),
        strand(1.95, [(-.6, 2.1, .1), (0, 2.28, .04), (.6, 2.1, .1)], .21),
        ([(-.98, 0, .25), (-.86, .7, .22), (-.78, 1.4, .24), (-.5, 2.1, .08)], [.3, .2, .17, .15]),
        ([(.98, 0, .25), (.86, .7, .22), (.78, 1.4, .24), (.5, 2.1, .08)], [.3, .2, .17, .15]),
        ([(-1.1, 2.0, 0), (-.8, 1.55, .22), (-.86, .9, .26), (-1.15, .4, .1)], [.1, .12, .11, .12]),
        ([(1.1, 2.0, 0), (.8, 1.55, .22), (.86, .9, .26), (1.15, .4, .1)], [.1, .12, .11, .12]),
        ([(-.6, .05, .62), (-.3, .3, .42), (0, .36, .36)], [.08, .15, .16]),
        ([(.6, .05, .62), (.3, .3, .42), (0, .36, .36)], [.08, .15, .16]),
    ], voxel=.05, tris=1900, smooth=4, clip=lambda c: (setattr(c, "y", max(0, c.y)), setattr(c, "z", min(.74, c.z))))
    # dark membrane between the strands: no way through
    flesh("bioDark", [], [((0, 1.15, -.12), (1.3, 1.12, .14))], voxel=.09, tris=260, smooth=2)
    egg((0, 1.3, .16), (.56, .66, .36), sub=2)          # the heart: aim here
    egg((-1.0, 1.55, .12), (.17, .2, .14), sub=1)
    egg((1.02, .72, .14), (.15, .18, .13), sub=1)
    for x, L, b in ((-.95, .75, -.2), (-.45, 1.0, -.12), (.08, 1.15, .1), (.55, .95, .14), (1.0, .7, .2)):
        spike((x, 1.95, -.02), (x * .25, 1, .12), L, .17, (b, .05, .25))
    done("hive_wall", True, .62, (0, 2.5))


def child(ob, parent, pivot):
    """Hang a finished part on `parent` as its own node, hinged at `pivot`, so the game can swing it."""
    p = (TO_BL @ Vector(pivot).to_4d()).to_3d()
    ob.data.transform(Matrix.Translation(-p))
    ob.location = p
    ob.parent = parent


def fang(m, b, d, L, r, bend=(0, 0, 0), n=6, tint=1.0):
    """Lighter cousin of spike(), in any material."""
    b, d, bend = Vector(b), Vector(d).normalized(), Vector(bend)
    tube(m, [b + d * L * t + bend * t * t for t in (0, .35, .7, 1)], [r, r * .88, r * .5, .008], n, 1, tint)


def maw():
    """A jaw of the Swarm hung across one lane: slide under the fangs.
    Nodes: maw (roots, shoulders, horns) > jaw, tendL, tendR. Only the roots reach below y = 1.12."""
    global rng
    rng = random.Random(63)
    W = 1.24

    def keep(c):  # stay inside the lane, and leave the way under the jaw open
        c.y, c.z = max(0, c.y), max(-.72, min(.72, c.z))
        if c.y < 1.2:
            c.x = math.copysign(max(.96, abs(c.x)), c.x)
        c.x = max(-W, min(W, c.x))
    limbs = []
    for s in (-1, 1):
        limbs += [
            ([(s * 1.14, 0, .1), (s * 1.08, .36, .14), (s * 1.12, .74, .2), (s * 1.15, 1.08, -.04), (s * 1.08, 1.55, .02), (s * .92, 2.1, -.2), (s * .45, 2.4, -.3)], [.2, .1, .17, .1, .19, .25, .2]),
            ([(s * 1.2, 0, -.5), (s * 1.2, .5, -.2), (s * 1.06, .85, .02), (s * 1.12, 1.25, .14), (s * 1.0, 1.7, .05)], [.13, .08, .1, .08, .12]),
            ([(s * 1.08, .02, .6), (s * 1.12, .16, .4), (s * 1.13, .45, .14)], [.07, .11, .1]),
            ([(s * W, 1.95, -.1), (s * 1.0, 2.0, -.1), (s * .7, 2.2, -.25)], [.25, .24, .2]),
        ]
    flesh("bio", limbs + [([(-.6, 2.36, -.3), (0, 2.46, -.34), (.6, 2.36, -.3)], .2)], voxel=.045, tris=960, smooth=3, clip=keep)
    flesh("bioDark", [], [((0, 1.95, -.42), (1.05, .5, .1))], voxel=.09, tris=160, smooth=1)  # membrane behind the head
    for x, L, r, b in ((-.98, .6, .13, .1), (-.6, .62, .13, -.16), (.6, .62, .13, .16), (.98, .6, .13, -.1)):
        spike((x, 2.12 + .25 * (1 - abs(x)), -.22), (x * .45, 1, .1), L, r, (b, -.03, .22))
    for s in (-1, 1):
        fang("shell", (s * 1.08, .07, .5), (0, -.1, 1), .22, .065, (0, -.03, 0))
        fang("bioDark", (s * 1.1, .78, .28), (0, .35, 1), .34, .1, (0, .14, 0))  # knee and elbow thorns
        fang("bioDark", (s * 1.12, 1.42, .1), (0, .4, 1), .4, .1, (0, .16, 0))
    body = done("maw", True, .62, (0, 2.4))

    # the head: a heavy brow over an open, glowing mouth
    lip = [(-.8, 1.5, .1), (-.66, 1.68, .42), (-.3, 1.76, .58), (0, 1.73, .62), (.3, 1.76, .58), (.66, 1.68, .42), (.8, 1.5, .1)]
    flesh("bio", [(lip, [.1, .11, .1, .11, .1, .11, .1]),
                  ([(0, 2.02, .56), (0, 2.4, .28), (0, 2.5, -.2)], [.09, .13, .15])],
          [((0, 2.06, .02), (.8, .4, .46)), ((-.6, 1.86, .1), (.26, .3, .34)), ((.6, 1.86, .1), (.26, .3, .34))],
          voxel=.042, tris=1350, smooth=3)
    for s in (-1, 1):  # chitin brows that sweep up into horns
        tube("bioDark", [(0, 1.98, .56), (s * .24, 2.12, .55), (s * .52, 2.27, .4), (s * .78, 2.48, .24), (s * .86, 2.8, .2)], [.07, .11, .125, .085, .008], 7, 2)
        tube("bioDark", [(s * .12, 2.36, .4), (s * .42, 2.44, .16), (s * .6, 2.42, -.1)], [.05, .1, .05], 6, 2)
    ico("bioGlow", (0, 1.6, .1), (.72, .2, .3), 1)  # throat
    for x, y, L, r in ((-.76, 1.54, .3, .08), (-.55, 1.7, .57, .115), (-.33, 1.7, .33, .075), (-.13, 1.7, .46, .09),
                       (.08, 1.7, .3, .07), (.3, 1.7, .42, .085), (.54, 1.7, .55, .115), (.76, 1.54, .34, .08)):
        fang("shell", (x, y, .6 - .5 * x * x / .6), (x * .1, -1, .1), L, r, (-x * .1, 0, -.08), 7, 1.8)
    for x, y, z, r, slit in ((-.3, 1.99, .5, .115, 1), (.3, 1.99, .5, .115, 1), (-.55, 2.06, .4, .08, 1), (.55, 2.06, .4, .08, 1), (0, 2.2, .575, .07, 0)):
        tilt = .55 * x / .3 if abs(x) < .4 else .6 * x / .55
        with group(T(x, y, z) @ rot(-.1, x * .9, 0) @ Matrix.Rotation(tilt, 4, "Z") @ Matrix.Diagonal((1.25, .72, 1, 1))):
            lathe("glowA", [(r, -.03), (r * .92, r * .4), (r * .6, r * .75), (r * .1, r * .9)], 10, (0, 0, 0), (PI / 2, 0, 0))
            if slit:
                ico("dark", (0, 0, r * .72), (r * .17, r * .85, r * .26), 1, (0, 0, 0), .3)
    spike((0, 2.45, .16), (0, 1, .35), .5, .1, (0, .02, -.16))
    child(done("jaw", False, .75, (1.4, 2.4), dist=.6), body, (0, 2.3, -.3))

    for s, n in ((-1, "tendL"), (1, "tendR")):
        tube("bio", [(s * .93, 1.9, .2), (s * .97, 1.72, .36), (s * .92, 1.5, .4), (s * .97, 1.32, .38), (s * .93, 1.2, .43)], [.075, .065, .05, .04, .012], 6, 2)
        ico("bioGlow", (s * .945, 1.5, .425), (.05, .07, .05), 1)
        child(done(n, False, .8, dist=.3), body, (s * .93, 1.9, .2))


def orb():
    ico("orb", (0, 0, 0), (.21, .21, .21), 3)
    M = rot(.32, 0, .3)
    n = 22
    skin("orb", [[M @ Vector((math.cos(TAU * i / n) * R, y, math.sin(TAU * i / n) * R)) for R, y in ((.25, -.016), (.285, 0), (.25, .016))]
                 for i in range(n)], closed=True)
    done("orb", False, 1)


# ---------------------------------------------------------------- gates over the road
def arch():
    sp = 2.0
    for sx in (-1, 1):
        x = sx * 6.0
        box("dark", (x, -2.6, 0), (.8, 4.4, .8), .1, taper=1.3)
        box("shell", (x, -.2, 0), (1.25, .8, 1.5), .12, 3)
        box("brass", (x, .28, 0), (1.12, .2, 1.36), .06)
        box("shell", (x, 1.05, 0), (.86, 1.45, 1.05), .1, 3)
        box("glowT", (x, 1.05, .53), (.2, 1.0, .05), .02, 1)
        box("brass", (x, 1.85, 0), (1.1, .28, 1.32), .07)
    n = 7
    pr = rrect(5.55, 6.35, -.45, .45, .1)
    for i in range(n):
        a0, a1 = PI * i / n, PI * (i + 1) / n
        arc("shell", pr, (0, sp, 0), a0 + .012, a1 - .012, 4, .03)
        arc("glowT", [(5.86, .4), (6.04, .4), (6.04, .485), (5.86, .485)], (0, sp, 0), a0 + .055, a1 - .055, 4, 0)
        if i:
            arc("brass", rrect(5.5, 6.45, -.54, .54, .06), (0, sp, 0), a0 - .03, a0 + .03, 1, .02)
    # crest
    box("brass", (0, sp + 6.5, 0), (1.5, .34, 1.1), .1, taper=.8)
    lathe("brass", [(.55, -.28), (.6, -.24), (.6, .24), (.55, .28), (.44, .28), (.42, .2)], 20, (0, sp + 6.88, 0), (PI / 2, 0, 0))
    lathe("glowT", [(.42, -.2), (.42, .2), (.2, .24)], 20, (0, sp + 6.88, 0), (PI / 2, 0, 0))
    gear("brass", (0, sp + 6.88, .24), .3, .13, .08, 8)
    done("arch", False, .55, (-4, 1), dist=1.0, rays=20)


def finish_gate():
    sp = 2.5
    for sx in (-1, 1):
        x = sx * 5.4
        lathe("dark", [(.65, -6), (.8, -.6)], 14, (x, 0, 0))
        lathe("shell", [(.84, -.7), (.9, -.62), (.9, 0), (.86, .1), (.8, .14)], 16, (x, 0, 0))
        lathe("brass", [(.8, .1), (.84, .14), (.84, .3), (.8, .36), (.7, .38)], 16, (x, 0, 0))
        lathe("shell", [(.7, .36), (.68, 2.0)], 16, (x, 0, 0))
        for a in (-.75, 0, .75):
            with group(T(x, 0, 0) @ Matrix.Rotation(a, 4, "Y")):
                box("glowT", (0, 1.2, .675), (.17, 1.2, .06), .02, 1)
        lathe("brass", [(.72, 1.96), (.86, 2.04), (.9, 2.1), (.9, 2.3), (.84, 2.4), (.6, 2.44)], 16, (x, 0, 0))
        # outer turret with dome and pennant
        x = sx * 6.35
        lathe("dark", [(.4, -3), (.62, -.4)], 12, (x, 0, 0))
        lathe("shell", [(.62, -.45), (.66, -.38), (.62, .2), (.52, .3), (.5, 3.1), (.6, 3.2), (.62, 3.3), (.62, 3.5), (.56, 3.58)], 14, (x, 0, 0))
        lathe("brass", [(.54, .28), (.6, .32), (.6, .46), (.54, .5)], 14, (x, 0, 0))
        lathe("glowT", [(.5, 2.62), (.53, 2.64), (.53, 2.92), (.5, 2.94)], 14, (x, 0, 0))
        lathe("brass", [(.58, 3.54), (.64, 3.58), (.64, 3.7), (.56, 3.74), (.5, 3.95), (.36, 4.18), (.16, 4.32), (.09, 4.36),
                        (.07, 4.5), (.045, 4.6), (.045, 6.7), (.02, 6.72)], 14, (x, 0, 0))
        ico("brass", (x, 6.78, 0), (.12, .12, .12), 2)
        up = [(0, 6.6), (.4, 6.52), (.8, 6.5), (1.25, 6.3)]
        dn = [(.8, 5.98), (.4, 5.82), (0, 5.8)]
        poly("glowT", [(x + sx * (.04 + a), y) for a, y in up + dn], .03, .06, .012, 1)
    n = 8
    for i in range(n):
        a0, a1 = PI * i / n, PI * (i + 1) / n
        arc("shell", rrect(4.62, 5.4, -.5, .5, .1), (0, sp, 0), a0 + .012, a1 - .012, 3, .03)
        arc("glowT", [(4.9, .45), (5.1, .45), (5.1, .54), (4.9, .54)], (0, sp, 0), a0 + .05, a1 - .05, 3, 0)
        if i:
            arc("brass", rrect(4.52, 5.8, -.64, .64, .07), (0, sp, 0), a0 - .035, a0 + .035, 1, .02)
    arc("brass", rrect(5.36, 5.62, -.6, .6, .05), (0, sp, 0), 0, PI, 26, 0)
    arc("brass", rrect(4.5, 4.66, -.58, .58, .04), (0, sp, 0), 0, PI, 26, 0)
    # turbine emblem, like the ones on the hero's back
    cy = 8.75
    box("brass", (0, 7.75, 0), (2.3, .5, 1.3), .14, 3, taper=.75)
    c, r = (0, cy, 0), (PI / 2, 0, 0)
    lathe("shell", [(1.42, -.4), (1.5, -.34), (1.5, .3), (1.42, .38), (1.3, .38), (1.25, .2)], 28, c, r, cap0=True)
    lathe("brass", [(1.36, .3), (1.36, .44), (1.3, .5), (1.16, .5), (1.1, .44), (1.1, .2)], 28, c, r)
    lathe("dark", [(1.12, .2), (1.1, .24)], 24, c, r, tint=.6)
    for i in range(8):
        a = TAU * i / 8
        q = [(.34, -.1), (1.02, -.13), (1.04, .22), (.36, .1)]
        poly("glowT", [(math.cos(a) * u - math.sin(a) * v, cy + math.sin(a) * u + math.cos(a) * v) for u, v in q], .33, .1, .015, 1)
    lathe("brass", [(.32, .24), (.32, .42), (.26, .48), (.12, .52)], 14, c, r)
    lathe("brass", [(.2, 1.45), (.22, 1.5), (.1, 1.62), (.06, 1.75)], 10, c)
    done("finish_gate", False, .55, (-4, 1.5), dist=1.0, rays=20)


# ---------------------------------------------------------------- swarm growth on the parapet
def creep():
    """Right-hand side: the lanes are toward -X."""
    global rng
    rng = random.Random(77)
    t = [([(.3, .5, -2.45), (.1, .58, -1.7), (-.12, .6, -.8), (.12, .61, .1), (-.05, .6, 1.0), (.15, .59, 1.8), (.32, .5, 2.4)],
          [.03, .1, .16, .17, .16, .1, .03])]
    for z, L, r in ((-1.55, .12, .09), (-.75, -.62, .13), (-.15, .25, .08), (.45, -.5, .12), (1.05, -.05, .09), (1.6, .3, .07)):
        d = rng.uniform(-.15, .15)
        p = [(.44, .1, z - d), (.42, .5, z - d * .5), (.1, .6, z), (-.3, .59, z + d * .5), (-.43, .42, z + d)]
        if L < 0:  # reaches the road and creeps out a little
            p += [(-.43, .15, z + d * 1.2), (-.48, .05, z + d * 1.4), (L, .03, z + d * 2.2)]
            rad = [.05, .1, r * 1.1, r * 1.1, r, r * .85, r * .8, .035]
        else:
            p += [(-.43, L, z + d)]
            rad = [.05, .1, r, r, r * .8, r * .75]
        t.append((p, rad))
    flesh("bio", t, [((-.05, .6, -.5), (.24, .15, .5)), ((.05, .6, .7), (.22, .14, .4))], voxel=.045, tris=2600, smooth=4,
          clip=lambda c: (setattr(c, "x", max(-.69, c.x)), setattr(c, "y", max(.004, c.y) if c.x < -.36 else c.y)))
    egg((-.02, .8, -.45), (.2, .24, .2), (.1, 0, .12), 2)
    egg((.06, .74, .72), (.13, .15, .13), sub=1)
    egg((-.1, .7, -1.05), (.09, .1, .09), sub=1)
    spike((.12, .6, .15), (.25, 1, .2), .5, .09, (-.05, .05, .1))
    spike((.14, .6, -.95), (.4, 1, -.3), .42, .08, (-.08, .05, 0))
    spike((.1, .6, 1.2), (.2, 1, .5), .36, .07, (0, .08, 0))
    done("creep", False, .75, (0, .7), dist=.4)


road("road_slab", False)
road("road_slab_b", True)
road_edge()
bollard()
gearpost()
beacon()
pillar()
hive_wall()
maw()
orb()
arch()
finish_gate()
creep()

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_apply=True,
                          export_normals=True, export_texcoords=False, export_vertex_color="ACTIVE",
                          export_animations=False, export_cameras=False, export_lights=False)
print("EXPORTED", OUT)
