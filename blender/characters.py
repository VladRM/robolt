"""TURBODOR characters: hero, beetle, spitter, queen -> public/models/*.glb

    blender -b -P blender/characters.py [-- hero beetle spitter queen]

Everything is built procedurally from a few surface tools (star-shaped superellipsoids, raised panels wrapped
on them, lathes, tubes, puffed plates). Geometry is authored in world space, rest pose, then re-based on the
pivot of its node, so every node has identity rotation, unit scale and its origin at the joint.
Blender axes: Z up. glTF = (x, z, -y). Hero faces +Y, enemies face -Y. Suffix L/R = the character's own side.
Shade variations and AO live in the vertex colours (COLOR_0), so materials (= draw calls) stay few.
"""
import bpy, math, os, random, sys
from mathutils import Vector as V, Matrix
from mathutils.bvhtree import BVHTree

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "models")
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
PI = math.pi
LOD = 1.0                  # per character tessellation factor, set by Rig


def seg_(n, lo=6):
    return max(lo, int(round(n * LOD)))


# ---------------------------------------------------------------- materials
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]


MATS = {  # name: (colour, metallic, roughness, emissive strength, alpha)
    "ivory": ("#FFF3DC", 0, .36, 0, 1),
    "gold": ("#FFB52E", .65, .28, 0, 1),
    "joint": ("#51443E", .25, .55, 0, 1),
    "coral": ("#FF4B3E", 0, .7, 0, 1),
    "visor": ("#182033", .2, .12, 0, 1),
    "teal": ("#2FE6C8", 0, .4, 2.2, 1),
    "shell": ("#8A4BF2", .1, .24, 0, 1),
    "soft": ("#FBEBFF", 0, .42, 0, 1),
    "eye": ("#FF3DA5", 0, .15, .55, 1),
    "ink": ("#22102F", 0, .2, 0, 1),
    "shot": ("#7DF3FF", 0, .4, 2.6, 1),
    "basalt": ("#3B2F45", .25, .42, 0, 1),
    "core": ("#FFD23F", 0, .4, 1.5, 1),
    "wing": ("#C9A6FF", 0, .2, .12, .55),
}


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    col, metal, rough, emit, alpha = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    c = (*lin(col), 1)
    b.inputs["Base Color"].default_value = c
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    b.inputs["Alpha"].default_value = alpha
    if emit:
        b.inputs["Emission Color"].default_value = c
        b.inputs["Emission Strength"].default_value = emit
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    return m


# ---------------------------------------------------------------- parts
class Part:
    def __init__(s, v, f, mat, tint=(1, 1, 1), ref=None):
        s.v, s.f, s.mat = [V(p) for p in v], f, mat
        s.tint = (tint,) * 3 if isinstance(tint, (int, float)) else tint
        ref = ref if ref is not None else sum(s.v, V()) / len(s.v)
        vol = 0
        for q in f:  # signed volume around ref decides the orientation
            a = s.v[q[0]] - ref
            for i in range(1, len(q) - 1):
                vol += a.dot((s.v[q[i]] - ref).cross(s.v[q[i + 1]] - ref))
        if vol < 0:
            s.flip()

    def flip(s):
        s.f = [tuple(reversed(q)) for q in s.f]

    def map(s, fn, flip=False):
        p = Part.__new__(Part)
        p.v, p.f, p.mat, p.tint = [fn(q) for q in s.v], list(s.f), s.mat, s.tint
        if flip:
            p.flip()
        return p


def mirror(parts):
    return [p.map(lambda q: V((-q.x, q.y, q.z)), True) for p in parts]


def turn(parts, axis, deg, pivot):
    m, o = Matrix.Rotation(math.radians(deg), 3, V(axis)), V(pivot)
    return [p.map(lambda q: m @ (q - o) + o) for p in parts]


def frame(axis, up=None):
    z = V(axis).normalized()
    u = V(up) if up else (Z if abs(z.z) < .9 else Y)
    x = u.cross(z).normalized()
    return x, z.cross(x), z


def chaikin(p, k=2, closed=False):
    p = [V(q) for q in p]
    for _ in range(k):
        o = [] if closed else [p[0]]
        n = len(p)
        for i in range(n if closed else n - 1):
            a, b = p[i], p[(i + 1) % n]
            o += [a * .75 + b * .25, a * .25 + b * .75]
        p = o if closed else o + [p[-1]]
    return p


def resample(p, n, closed=False):
    q = p + [p[0]] if closed else p
    d = [0]
    for a, b in zip(q, q[1:]):
        d.append(d[-1] + (b - a).length)
    out, j = [], 0
    for i in range(n):
        t = d[-1] * i / (n if closed else n - 1)
        while j < len(q) - 2 and d[j + 1] < t:
            j += 1
        w = (t - d[j]) / max(1e-9, d[j + 1] - d[j])
        out.append(q[j].lerp(q[j + 1], min(1, w)))
    return out


# 2D outlines (star-shaped around their centroid)
def ell(a, b, p=2, n=32, cx=0, cy=0, rot=0):
    o, r = [], math.radians(rot)
    for i in range(n):
        t = 2 * PI * i / n
        c, s = math.cos(t), math.sin(t)
        x = a * math.copysign(abs(c) ** (2 / p), c)
        y = b * math.copysign(abs(s) ** (2 / p), s)
        o.append(V((cx + x * math.cos(r) - y * math.sin(r), cy + x * math.sin(r) + y * math.cos(r))))
    return o


def poly(pts, n=36, k=3):
    return resample(chaikin([V(p) for p in pts], k, True), n, True)


def flipx(o):
    return [V((-p.x, p.y)) for p in o]


class Surf:
    """Superellipsoid addressed by direction; e<1 is boxier."""

    def __init__(s, c, r, e1=1, e2=1, deform=None):
        s.c, s.r, s.e1, s.e2, s.deform = V(c), r, e1, e2, deform

    def at(s, d, h=0):
        x, y, z = (abs(d[i]) / s.r[i] for i in range(3))
        f = ((x ** (2 / s.e2) + y ** (2 / s.e2)) ** (s.e2 / s.e1) + z ** (2 / s.e1)) ** (-s.e1 / 2)
        p = V(d) * f
        if s.deform:
            p = V(s.deform(p))
        if h:
            p = p + s.nrm(d) * h
        return s.c + p

    def nrm(s, d):
        a, b, d = frame(d)
        e = .02
        n = (s.at(d + a * e) - s.at(d - a * e)).cross(s.at(d + b * e) - s.at(d - b * e))
        return n.normalized()

    def grow(s, k):
        return Surf(s.c, [r + k for r in s.r], s.e1, s.e2, s.deform)


def blob(s, mat, n=10, tint=1):
    n = max(3, round(n * (LOD ** .45 if n >= 11 else LOD)))
    idx, v, f = {}, [], []

    def vid(p):
        k = tuple(round(c, 5) for c in p)
        if k not in idx:
            idx[k] = len(v)
            v.append(s.at(V(p).normalized()))
        return idx[k]
    g = [math.tan((i / n * 2 - 1) * PI / 4) for i in range(n + 1)]
    for ax in range(3):
        for sg in (-1, 1):
            def pt(i, j):
                p = [0, 0, 0]
                p[ax], p[(ax + 1) % 3], p[(ax + 2) % 3] = sg, g[i], g[j]
                return p
            for i in range(n):
                for j in range(n):
                    q = [vid(pt(i, j)), vid(pt(i + 1, j)), vid(pt(i + 1, j + 1)), vid(pt(i, j + 1))]
                    f.append(tuple(q if sg > 0 else q[::-1]))
    return Part(v, f, mat, tint, s.c)


def ball(c, r, mat, n=6, tint=1, e=1):
    return blob(Surf(c, (r, r, r) if isinstance(r, (int, float)) else r, e, e), mat, n, tint)


def rings(rows, mat, tint, closed=True, tip0=None, tip1=None, ref=None):
    """Skin a list of vertex rows of equal length."""
    n, v, f = len(rows[0]), [p for r in rows for p in r], []
    for i in range(len(rows) - 1):
        for j in range(n if closed else n - 1):
            k = (j + 1) % n
            f.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
    if tip0 is not None:
        v.append(tip0)
        f += [(len(v) - 1, (j + 1) % n, j) for j in range(n)]
    if tip1 is not None:
        v.append(tip1)
        b = (len(rows) - 1) * n
        f += [(len(v) - 1, b + j, b + (j + 1) % n) for j in range(n)]
    return Part(v, f, mat, tint, ref)


def panel(s, d, out, h, mat, tint=1, bev=.14, nr=3, dome=0, up=None, back=None, sink=.012):
    """Raised plate wrapped on surface s around direction d; outline in radians (azimuthal equidistant)."""
    if LOD < 1:
        out, nr = resample(list(out), seg_(len(out), 12), True), max(1, round(nr * LOD))
    t, b, d = frame(d, up)
    c = sum(out, V((0, 0))) / len(out)

    def at(q, hh):
        a = q.length
        dr = d if a < 1e-6 else d * math.cos(a) + (t * q.x + b * q.y) * (math.sin(a) / a)
        return s.at(dr, hh)
    prof = [(1, h * .5), (1 - bev * .3, h * .88), (1 - bev, h)]
    prof += [((1 - bev) * (1 - i / nr), h) for i in range(1, nr)]
    rows = [[at(c + (p - c) * r, hh + dome * (1 - r * r)) for p in out] for r, hh in prof]
    if back is None:
        rows.insert(0, [at(p, -sink) for p in out])
        return rings(rows, mat, tint, tip1=at(c, h + dome), ref=s.c)
    low = [[at(c + (p - c) * r, -back) for p in out] for r in [(1 - bev) * i / nr for i in range(1, nr + 1)]]
    low.append([at(c + (p - c) * (1 - bev * .3), -back * .8) for p in out])
    p = rings(low + rows, mat, tint, tip0=at(c, -back), tip1=at(c, h + dome), ref=s.c)
    return p


def band(s, lo, hi, h, mat, tint=1, n=40, axis=Z):
    """Raised belt between two latitudes (degrees) of a surface."""
    n = seg_(n)
    x, y, z = frame(axis)
    lo, hi = math.radians(lo), math.radians(hi)
    e = (hi - lo) * .18
    rows = []
    for el, hh in ((lo, -.012), (lo, h * .5), (lo + e, h), ((lo + hi) / 2, h * 1.1), (hi - e, h), (hi, h * .5), (hi, -.012)):
        rows.append([s.at((x * math.cos(a) + y * math.sin(a)) * math.cos(el) + z * math.sin(el), hh)
                     for a in (2 * PI * i / n for i in range(n))])
    rows.append(rows[0])
    k = len(rows) - 1
    m = n
    v = [p for r in rows[:-1] for p in r]
    f = [(i * m + j, i * m + (j + 1) % m, ((i + 1) % k) * m + (j + 1) % m, ((i + 1) % k) * m + j)
         for i in range(k) for j in range(m)]
    return Part(v, f, mat, tint, s.c)


def lathe(o, axis, prof, mat, tint=1, n=28, k=1, up=None):
    """Closed revolution; prof = (radius, distance along axis), first/last points are capped on the axis."""
    n = seg_(n, 8)
    x, y, z = frame(axis, up)
    o = V(o)
    p = chaikin([V(q) for q in prof], k)
    rows = [[o + (x * math.cos(a) + y * math.sin(a)) * q.x + z * q.y for a in (2 * PI * i / n for i in range(n))]
            for q in p if q.x > 1e-4]
    return rings(rows, mat, tint, tip0=o + z * p[0].y, tip1=o + z * p[-1].y)


def torus(o, axis, R, r, mat, tint=1, n=32, m=8, sq=1):
    n, m = seg_(n, 12), seg_(m, 5)
    x, y, z = frame(axis)
    o, v, f = V(o), [], []
    for i in range(n):
        a = 2 * PI * i / n
        e = x * math.cos(a) + y * math.sin(a)
        for j in range(m):
            b = 2 * PI * j / m
            v.append(o + e * (R + r * math.cos(b)) + z * (r * sq * math.sin(b)))
    for i in range(n):
        for j in range(m):
            k, l = (i + 1) % n, (j + 1) % m
            f.append((i * m + j, k * m + j, k * m + l, i * m + l))
    return Part(v, f, mat, tint, o)


def tube(pts, rad, mat, tint=1, n=12, seg=10, sq=1, up=None, k=2):
    """Smooth swept tube; rad = list of radii spread along the path; sq flattens it along its side axis."""
    n, seg = seg_(n, 6), seg_(seg, 4)
    c = resample(chaikin(pts, k), seg)
    x = None
    rows = []
    for i, p in enumerate(c):
        t = (c[min(i + 1, seg - 1)] - c[max(i - 1, 0)]).normalized()
        x = frame(t, up)[0] if x is None else (x - t * x.dot(t)).normalized()
        y = t.cross(x)
        w = i / (seg - 1) * (len(rad) - 1)
        j = min(int(w), len(rad) - 2)
        r = rad[j] + (rad[j + 1] - rad[j]) * (w - j)
        row = lambda q, r: [q + x * (math.cos(a) * r * sq) + y * (math.sin(a) * r) for a in (2 * PI * u / n for u in range(n))]
        if i == 0:
            rows.append(row(p - t * r * .35, r * .75))
            t0 = p - t * r * .6
        rows.append(row(p, r))
        if i == seg - 1:
            rows.append(row(p + t * r * .35, r * .75))
            t1 = p + t * r * .6
    return rings(rows, mat, tint, tip0=t0, tip1=t1)


def plate(out, o, ex, ey, th, mat, tint=1, bev=.12, puff=0, nr=3, bend=None):
    """Free-standing pillow plate from a 2D outline; bend(p2d) -> extra offset along the plate normal."""
    if LOD < 1:
        out, nr = resample(list(out), seg_(len(out), 12), True), max(1, round(nr * LOD))
    o, ex, ey = V(o), V(ex).normalized(), V(ey).normalized()
    ez = ex.cross(ey).normalized()
    c = sum(out, V((0, 0))) / len(out)

    def at(q, h):
        return o + ex * q.x + ey * q.y + ez * (h + (bend(q) if bend else 0))
    half = [(1, .3), (1 - bev * .35, .82), (1 - bev, 1)] + [((1 - bev) * (1 - i / nr), 1) for i in range(1, nr)]
    rows = [[at(c + (p - c) * r, sg * (th / 2 * w + puff * (1 - r * r))) for p in out]
            for sg, hs in ((-1, half[::-1]), (1, half)) for r, w in hs]
    return rings(rows, mat, tint, tip0=at(c, -th / 2 - puff), tip1=at(c, th / 2 + puff))


def crest(s, a0, a1, hfn, w, mat, tint=1, n=22, sink=.02, side=0.0):
    """Fin running over a surface in the YZ plane; angle 0 = +Y, 90 = top, 180 = -Y."""
    n = seg_(n)
    rows = []
    for i in range(n):
        t = i / (n - 1)
        a = math.radians(a0 + (a1 - a0) * t)
        d = V((side, math.cos(a), math.sin(a))).normalized()
        p, nn, h = s.at(d), s.nrm(d), hfn(t)
        ww = w * (.45 + .55 * min(1, 4 * t, 4 * (1 - t)))
        rows.append([p + X * (ww * x) + nn * y for x, y in
                     ((-1, -sink), (-1, h * .35), (-.72, h * .85), (-.3, h), (.3, h), (.72, h * .85), (1, h * .35), (1, -sink))])
    e0, e1 = (sum(rows[k], V()) / 8 for k in (0, -1))
    return rings(rows, mat, tint, tip0=e0, tip1=e1)


# ---------------------------------------------------------------- assembling, AO, export
class Rig:
    def __init__(s, name, lod):
        global LOD
        LOD = lod
        s.name, s.nodes = name, []

    def node(s, name, parent, pivot, parts=None):
        s.nodes.append((name, parent, V(pivot), parts))

    def pair(s, name, parent, pivot, parts, side=-1):
        """parts are modelled on the +X side; side=+1 when +X is the character's left."""
        pv = V(pivot)
        for sfx, sg in (("L", side), ("R", -side)):
            pa = parent if not parent.endswith("*") else parent[:-1] + sfx
            nm = name.replace("*", sfx)
            s.node(nm, pa, (pv.x * sg, pv.y, pv.z), (parts if sg > 0 else mirror(parts)) if parts else None)

    def build(s, ao_dist, floor=False, ao_tint=(.42, .30, .36), grad=.82):
        random.seed(3)
        av, af = [], []
        for _, _, _, parts in s.nodes:
            for p in parts or []:
                if p.mat == "wing":
                    continue
                b = len(av)
                av += p.v
                af += [tuple(i + b for i in q) for q in p.f]
        z0, z1 = min(p.z for p in av), max(p.z for p in av)
        if floor:
            b = len(av)
            av += [V((-9, -9, 0)), V((9, -9, 0)), V((9, 9, 0)), V((-9, 9, 0))]
            af.append((b, b + 1, b + 2, b + 3))
        tree = BVHTree.FromPolygons(av, af)
        rays = []
        for i in range(28):  # cosine hemisphere, golden spiral
            u, a = (i + .5) / 28, i * 2.39996
            rays.append((math.sqrt(u) * math.cos(a), math.sqrt(u) * math.sin(a), math.sqrt(1 - u)))

        def cull(parts):
            """drop faces that are completely covered by other geometry of the same node (never visible)"""
            v, f = [], []
            for p in parts:
                b = len(v)
                v += p.v
                f += [tuple(i + b for i in q) for q in p.f]
            tr = BVHTree.FromPolygons(v, f)
            for p in parts:
                if p.mat == "wing":
                    continue
                ns = [V() for _ in p.v]
                for q in p.f:
                    n = (p.v[q[1]] - p.v[q[0]]).cross(p.v[q[2]] - p.v[q[0]])
                    if len(q) == 4:
                        n += (p.v[q[2]] - p.v[q[0]]).cross(p.v[q[3]] - p.v[q[0]])
                    for i in q:
                        ns[i] += n
                def covered(co, n):
                    a, b, c = frame(n)
                    o = co + c * ao_dist * .015
                    return all(tr.ray_cast(o, a * r[0] + b * r[1] + c * r[2], ao_dist * 1.5)[0] is not None for r in rays)

                def gone(q):  # corners, edge midpoints and centre must all be covered
                    n = sum((ns[i].normalized() for i in q), V())
                    return all(hid[i] for i in q) and covered(sum((p.v[i] for i in q), V()) / len(q), n) and all(
                        covered((p.v[i] + p.v[j]) / 2, n) for i, j in zip(q, q[1:] + q[:1]))
                hid = [covered(co, n) for co, n in zip(p.v, ns)]
                p.f = [q for q in p.f if not gone(q)]
                used = sorted({i for q in p.f for i in q})
                m = {i: k for k, i in enumerate(used)}
                p.v, p.f = [p.v[i] for i in used], [tuple(m[i] for i in q) for q in p.f]
            return [p for p in parts if p.f]
        objs, piv, tris = {}, {}, 0
        for name, parent, pivot, parts in s.nodes:
            if parts:
                parts = cull(parts)
                me = bpy.data.meshes.new(name)
                v, f, mi, tint, mats = [], [], [], [], []
                for p in parts:
                    if p.mat not in mats:
                        mats.append(p.mat)
                    b = len(v)
                    v += [q - pivot for q in p.v]
                    tint += [p.tint] * len(p.v)
                    f += [tuple(i + b for i in q) for q in p.f]
                    mi += [mats.index(p.mat)] * len(p.f)
                me.from_pydata(v, [], f)
                for m in mats:
                    me.materials.append(material(m))
                me.polygons.foreach_set("material_index", mi)
                me.polygons.foreach_set("use_smooth", [True] * len(f))
                me.update()
                me.set_sharp_from_angle(angle=math.radians(62))
                col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
                aos, buried = [], []
                for i, vert in enumerate(me.vertices):
                    n = vert.normal
                    a, b2, c = frame(n)
                    o = vert.co + pivot + n * ao_dist * .02
                    hit = near = 0
                    for r in rays:
                        h = tree.ray_cast(o, a * r[0] + b2 * r[1] + c * r[2], ao_dist)
                        if h[0] is not None:
                            hit += 1 - .6 * h[3] / ao_dist
                            near += 1
                    aos.append(max(0, 1 - 1.15 * hit / len(rays)))
                    if near >= len(rays) - 1:
                        buried.append(i)
                nb = [[] for _ in aos]
                for e in me.edges:
                    i, j = e.vertices
                    nb[i].append(j)
                    nb[j].append(i)
                todo = set(buried)
                for _ in range(4):
                    new = {i: [aos[j] for j in nb[i] if j not in todo] for i in todo}
                    for i, q in new.items():
                        if q:
                            aos[i] = sum(q) / len(q)
                            todo.discard(i)
                for i, vert in enumerate(me.vertices):
                    ao = aos[i]
                    g = grad + (1 - grad) * min(1, 1.3 * (vert.co.z + pivot.z - z0) / (z1 - z0))
                    col.data[i].color = (*(tint[i][k] * g * (ao_tint[k] + (1 - ao_tint[k]) * ao) for k in range(3)), 1)
                me.color_attributes.active_color = col
                me.color_attributes.render_color_index = 0
                tris += sum(len(q) - 2 for q in f)
                ob = bpy.data.objects.new(name, me)
            else:
                ob = bpy.data.objects.new(name, None)
                ob.empty_display_size = .1
            bpy.context.scene.collection.objects.link(ob)
            objs[name], piv[name] = ob, pivot
            if parent:
                ob.parent = objs[parent]
                ob.location = pivot - piv[parent]
            else:
                ob.location = pivot
        os.makedirs(OUT, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, s.name + ".glb"), export_format="GLB", export_yup=True,
                                  export_apply=True, export_animations=False, export_skins=False, export_morph=False,
                                  export_texcoords=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                                  export_cameras=False, export_lights=False)
        print(f"== {s.name}: {tris} tris")


# ---------------------------------------------------------------- HERO
SAND = (.80, .66, .47)     # tint on ivory: secondary armour
def hero():
    r = Rig("hero", .65)
    r.node("root", None, (0, 0, 0))

    # hips
    hs = Surf((0, 0, .57), (.215, .175, .115), .8, .8)
    r.node("hips", "root", (0, 0, .58), [
        blob(hs, "joint", 8),
        band(Surf((0, 0, .60), (.225, .185, .12), .8, .8), 0, 32, .012, "gold", n=32),
        panel(hs.grow(.02), (0, 1, -.35), poly([(-.42, .3), (.42, .3), (.34, -.45), (0, -.75), (-.34, -.45)], 24), .025, "ivory", bev=.2),
        panel(hs.grow(.02), (0, -1, -.35), poly([(-.55, .3), (.55, .3), (.45, -.5), (0, -.7), (-.45, -.5)], 24), .025, "ivory", bev=.2),
        panel(hs.grow(.03), (1, 0, -.3), ell(.62, .5, 3, 24), .025, "ivory", SAND, bev=.2),
        panel(hs.grow(.03), (-1, 0, -.3), ell(.62, .5, 3, 24), .025, "ivory", SAND, bev=.2),
    ])

    # torso
    ts = Surf((0, 0, .90), (.30, .235, .24), .78, .8, lambda p: (p.x * (1 + .55 * p.z), p.y * (1 + .25 * p.z), p.z))
    tor = [
        ball((0, 0, .68), (.20, .165, .10), "joint", 6),
        blob(ts, "ivory", 11),
        panel(ts, (0, 1, .12), poly([(-.8, .55), (.8, .55), (.62, -.35), (0, -.75), (-.62, -.35)], 36), .022, "ivory", bev=.12),
        lathe((0, .225, .93), (0, 1, .08), [(0, 0), (.098, 0), (.098, .045), (.075, .06), (.062, .045), (0, .045)], "gold", n=24),
        ball((0, .272, .934), (.06, .026, .06), "teal", 5),
        lathe((0, 0, 1.06), Z, [(0, 0), (.15, 0), (.15, .12), (0, .12)], "joint", n=20),
        # coral collar: two soft wraps and a knot at the nape
        torus((0, -.005, 1.095), (0, .10, 1), .205, .062, "coral", n=32, m=10, sq=.8),
        torus((0, -.01, 1.135), (0, .22, 1), .175, .052, "coral", .88, n=32, m=10, sq=.85),
        ball((0, -.235, 1.115), (.075, .055, .058), "coral", 6),
    ]
    for sx in (1, -1):
        tor += [lathe((sx * .24, 0, 1.0), (sx, 0, .1), [(0, 0), (.115, 0), (.115, .09), (0, .09)], "joint", n=20),
                panel(ts, (sx * .9, .25, -.5), ell(.36, .24, 3, 20), .018, "ivory", SAND, bev=.25)]
    r.node("torso", "hips", (0, 0, .66), tor)

    # head
    hd = Surf((0, 0, 1.452), (.405, .385, .335), .86, .88,
              lambda p: (p.x * (1 - .16 * p.z), p.y * (1 - .08 * p.z), p.z))
    head = [
        blob(hd, "ivory", 15),
        band(hd, -47, -33, .02, "gold", n=48),
        panel(hd, (0, 1, -.05), ell(1.02, .60, 3.2, 44), .032, "gold", bev=.10, nr=2),
        panel(hd, (0, 1, -.05), ell(.92, .50, 3.2, 44), .036, "visor", bev=.10, nr=4, dome=.012),
        crest(hd, 40, 208, lambda t: .03 + .085 * math.sin(PI * min(1, t * 1.05) ** 1.0) ** .8 * (1 - .25 * t), .036, "gold", n=26),
        crest(hd, 34, 212, lambda t: .022, .075, "ivory", SAND, n=26),
        # nape port
        panel(hd, (0, -1, -.30), ell(.27, .17, 3, 26), .040, "gold", bev=.2, nr=2),
        panel(hd, (0, -1, -.30), ell(.19, .09, 3, 22), .052, "teal", bev=.3, nr=1),
    ]
    for sx in (1, -1):
        e = V((sx * .28, .96, -.03))
        head += [
            panel(hd, e, ell(.115, .20, 2.5, 24), .055, "teal", bev=.35, nr=2),
            # rear armour plates on each side of the crest, with a small louvre below
            panel(hd, (sx * .66, -1, .34), ell(.43, .47, 3.4, 36), .028, "ivory", bev=.10),
            panel(hd, (sx * .72, -1, -.36), ell(.34, .13, 3, 28), .028, "ivory", SAND, bev=.22, nr=2),
            panel(hd, (sx * .55, 1, 1.15), ell(.30, .16, 3, 24, rot=-sx * 14), .02, "ivory", SAND, bev=.25, nr=2),
            # ear discs
            lathe((sx * .375, -.03, 1.43), (sx, 0, 0), [(0, 0), (.165, 0), (.165, .05), (.14, .075), (0, .075)], "ivory", SAND, n=28),
            torus((sx * .452, -.03, 1.43), (1, 0, 0), .112, .026, "gold", n=28, m=8),
            lathe((sx * .43, -.03, 1.43), (sx, 0, 0), [(0, 0), (.09, 0), (.09, .035), (.05, .05), (0, .05)], "joint", n=20),
            ball((sx * .478, -.03, 1.43), (.022, .05, .05), "teal", 5),
        ]
        fin = plate(poly([(-.02, .10), (.07, .10), (.0, .30), (-.15, .40), (-.10, .24)], 24), (0, 0, 0), Y, Z, .034, "gold", bev=.3, nr=2)
        fin = fin.map(lambda q: q + V((0, -.03, 1.43)) + X * .425)
        fin = turn([fin], Y, 14, (.425, -.03, 1.43))
        head += fin if sx > 0 else mirror(fin)
    r.node("head", "torso", (0, 0, 1.12), head)

    # turbine pack
    pk = Surf((0, -.33, .90), (.25, .15, .19), .62, .62)
    pack = [
        blob(pk, "ivory", 9, SAND),
        lathe((0, -.18, .90), (0, -1, 0), [(0, 0), (.16, 0), (.16, .1), (0, .1)], "joint", n=20),
        crest(Surf((0, -.33, .90), (.25, .15, .19), .62, .62), 95, 262, lambda t: .035, .045, "gold", n=18),
        ball((0, -.36, 1.095), (.05, .06, .025), "teal", 5),
    ]
    nz = V((.205, -.36, .875))
    ax = V((.10, -1, -.06)).normalized()
    pod = [
        # barrel -> flared cowl -> inner bowl
        lathe(nz + ax * -.12, ax, [(0, 0), (.09, 0), (.155, .05), (.172, .14), (.165, .24), (.185, .30), (.185, .335),
                                   (.145, .335), (.135, .25), (0, .25)], "ivory", n=32),
        torus(nz + ax * .085, ax, .166, .014, "gold", n=32, m=6),
        torus(nz + ax * .213, ax, .168, .031, "gold", n=32, m=10),
        lathe(nz + ax * .10, ax, [(0, 0), (.146, 0), (.146, .095), (.118, .045), (0, .045)], "joint", n=28),
        lathe(nz + ax * .12, ax, [(0, 0), (.118, 0), (.112, .035), (.06, .05), (0, .055)], "teal", n=28),
        lathe(nz + ax * .15, ax, [(0, 0), (.045, 0), (.04, .035), (.012, .065), (0, .067)], "gold", n=16),
    ]
    e1, e2, _ = frame(ax)
    for i in range(6):
        a = 2 * PI * i / 6 + .3
        d = e1 * math.cos(a) + e2 * math.sin(a)
        d2 = e1 * math.cos(a + .35) + e2 * math.sin(a + .35)
        c0 = nz + ax * .172
        pod.append(tube([c0 + d * .035, c0 + d * .08, c0 + d2 * .125], [.012, .010, .014], "joint", n=6, seg=4, k=1))
    wing = plate(poly([(0, .06), (.10, .10), (.26, .24), (.22, .06), (.12, -.06), (0, -.08)], 28), (.19, -.31, 1.0),
                 (1, -.25, 0), Z, .04, "ivory", bev=.25, nr=2)
    wtrim = plate(poly([(.14, .09), (.27, .26), (.235, .05)], 18, 2), (.19, -.31, 1.0), (1, -.25, 0), Z, .052, "gold", bev=.3, nr=2)
    pod += [wing, wtrim]
    r.node("pack", "torso", (0, -.21, .92), pack + pod + mirror(pod))
    m = nz + ax * .235
    r.pair("nozzle*", "pack", m, None)
    r.node("scarfAnchor", "torso", (0, -.25, 1.12))
    r.node("shieldAnchor", "torso", (0, .235 + .9, .92))

    # arms (modelled on +X)
    sh, el, wr = V((.345, 0, 1.015)), V((.475, -.005, .82)), V((.545, .015, .665))
    ps = Surf((.425, 0, 1.035), (.165, .175, .145), .9, .9, lambda p: (p.x, p.y, p.z if p.z > -.05 else -.05 + (p.z + .05) * .4))
    paul = [blob(ps, "ivory", 9), band(ps, -24, -4, .014, "gold", n=30),
            panel(ps, (.35, -.1, 1), ell(.62, .62, 3, 28), .02, "ivory", bev=.16)]
    r.pair("arm*", "torso", sh, turn(paul, Y, 14, (.425, 0, 1.03)) + [
        tube([sh, (.42, 0, .93), el], [.085, .072, .075], "joint", n=12, seg=7),
        ball(el, .082, "joint", 6)])
    ad = (wr - el).normalized()
    r.pair("fore*", "arm*", el, [
        lathe(el + ad * -.01, ad, [(0, 0), (.085, 0), (.105, .03), (.125, .10), (.158, .165), (.158, .20), (.12, .205), (0, .205)], "ivory", n=26),
        torus(el + ad * .185, ad, .156, .022, "gold", n=26, m=8),
        torus(el + ad * .035, ad, .106, .013, "gold", n=26, m=6),
        lathe(el + ad * .10 + V((.105, 0, .035)), (.9, 0, .32), [(0, 0), (.038, 0), (.038, .024), (0, .032)], "teal", n=14)])
    fs = Surf((.585, .02, .525), (.188, .208, .135), .78, .78)
    fist = [blob(fs, "ivory", 10), ball(wr, .10, "joint", 5),
            blob(Surf((.578, .02, .42), (.165, .185, .125), .7, .7), "joint", 6)]
    for i, yy in enumerate((-.150, -.050, .050, .150)):
        big = 1 if i in (1, 2) else .92
        fist.append(blob(Surf((.578, .02 + yy, .405), (.205, .0465, .155 * big), .8, .9), "ivory", 7))
        fist.append(blob(Surf((.742, .02 + yy, .345), (.050, .037, .058), .8, .9), "gold", 5))
    fist += [tube([(.52, .20, .56), (.475, .245, .47), (.45, .215, .37)], [.062, .066, .056], "ivory", SAND, n=12, seg=7),
             panel(fs, (1, 0, .30), ell(.62, .36, 3.2, 28), .026, "ivory", bev=.16),
             lathe((.768, .02, .535), (1, 0, .3), [(0, 0), (.05, 0), (.05, .025), (0, .03)], "gold", n=18),
             lathe((.772, .02, .537), (1, 0, .3), [(0, 0), (.032, 0), (.032, .032), (0, .038)], "teal", n=14),
             panel(fs, (.1, -1, .25), ell(.44, .30, 3.4, 24), .013, "ivory", SAND, bev=.15, nr=2)]
    r.pair("fist*", "fore*", wr, fist)

    # legs
    hp, kn, an = V((.135, 0, .54)), V((.155, .012, .36)), V((.17, -.01, .185))
    r.pair("leg*", "hips", hp, [
        tube([hp, kn], [.088, .08], "joint", n=12, seg=5),
        lathe((.145, .004, .525), kn - hp, [(0, 0), (.10, 0), (.118, .03), (.112, .10), (0, .10)], "ivory", n=22)])
    sd = an - kn
    r.pair("shin*", "leg*", kn, [
        ball(kn, .088, "joint", 6),
        lathe(kn + V((0, 0, -.015)), sd, [(0, 0), (.10, 0), (.122, .04), (.138, .11), (.150, .155), (.150, .185), (0, .185)], "ivory", n=26),
        torus(kn + sd * .90, sd, .151, .017, "gold", n=26, m=8),
        lathe((.157, .085, .355), (0, 1, .15), [(0, 0), (.06, 0), (.06, .035), (.035, .05), (0, .05)], "gold", n=18)])
    flat = lambda b: (lambda p: (p.x * (1 + .35 * max(0, p.y)), p.y, max(p.z, b)))
    bt = Surf((.175, .055, .135), (.148, .245, .135), .8, .78, flat(-.09))
    r.pair("foot*", "shin*", an, [
        blob(bt, "ivory", 10),
        blob(Surf((.175, .055, .05), (.163, .262, .05), .45, .78, lambda p: (p.x * (1 + .35 * max(0, p.y)), p.y, p.z)), "joint", 8),
        panel(bt, (0, 1, .22), ell(.80, .42, 3, 32), .02, "gold", bev=.16),
        panel(bt, (0, -1, .28), ell(.62, .40, 3, 26), .022, "ivory", SAND, bev=.18),
        lathe((.175, -.185, .15), (0, -1, .1), [(0, 0), (.045, 0), (.045, .035), (0, .042)], "teal", n=16)])
    r.build(.22, floor=True)


# ---------------------------------------------------------------- ENEMY helpers
DEEP, NIGHT = (.34, .22, .50), (.16, .10, .30)       # tints on shell violet
HORN, PINK, LILAC = (.93, .78, 1.0), (1.0, .60, .86), (.62, .36, .95)     # tints on soft


def eye(s, d, a, b, look=(0, 0), k=1.0, h=.03, rim=1.16):
    """dark socket, magenta dome, pupil, two glints. look = pupil offset in radians."""
    lx, ly = look
    o = [panel(s, d, ell(a * rim, b * rim, 2.2, 28), h * .5, "ink", bev=.12, nr=2),
         panel(s, d, ell(a, b, 2.2, 28), h * .7, "eye", bev=.18, nr=3, dome=h * .9)]
    top = Surf(s.c, s.r, s.e1, s.e2, s.deform)
    o.append(panel(top, d, ell(a * .48, b * .56, 2.1, 22, lx, ly), h * 1.75, "ink", bev=.25, nr=2, dome=h * .25))
    o.append(panel(top, d, ell(a * .19, b * .19, 2, 14, lx - a * .17, ly + b * .26), h * 2.25, "soft", bev=.4, nr=1, dome=h * .15))
    return o


def dshell(front, side, back, gap=.016):
    """half-dome outline around the top pole; +y = tail side"""
    return poly([(gap, -front), (gap, -front), (gap, -front), (side * .62, -front * 1.05), (side, -front * .35), (side * 1.02, back * .30),
                 (side * .72, back * .85), (gap, back), (gap, back), (gap, back)], 48, 3)


# ---------------------------------------------------------------- BEETLE
def beetle():
    r = Rig("beetle", .59)
    r.node("root", None, (0, 0, 0))
    bs = Surf((0, -.06, .62), (.64, .66, .47), .92, .92)
    body = [blob(bs, "shell", 12, DEEP)]
    # segmented belly + the "punch me" spot
    body += [panel(bs, (0, -1, -.28), ell(.95, .62, 2.6, 36), .03, "shell", (.62, .50, .74), bev=.12, nr=3),
             panel(bs, (0, -1, -.30), ell(.43, .40, 2, 36), .055, "shell", NIGHT, bev=.10, nr=1),
             panel(bs, (0, -1, -.30), ell(.375, .348, 2, 34), .075, "soft", bev=.14, nr=3, dome=.02),
             panel(bs, (0, -1, -.30), ell(.255, .235, 2, 28), .098, "soft", (1.0, .32, .62), bev=.2, nr=2, dome=.012),
             panel(bs, (0, -1, -.30), ell(.12, .11, 2, 20), .118, "soft", bev=.3, nr=1, dome=.01)]
    r.node("body", "root", (0, 0, .60), body)

    hs = Surf((0, -.40, .985), (.50, .36, .315), .88, .9, lambda p: (p.x * (1 - .28 * p.z), p.y, p.z))
    head = [blob(hs, "shell", 12),
            # forehead plate and horn
            panel(hs, (0, -.55, 1), poly([(-.42, .40), (.42, .40), (.30, -.18), (0, -.48), (-.30, -.18)], 30), .03, "shell", (.62, .55, .78), bev=.16),
            tube([(0, -.50, 1.22), (0, -.62, 1.36), (0, -.78, 1.42), (0, -.88, 1.52)], [.115, .085, .055, .018], "soft", HORN, n=14, seg=10),
            torus((0, -.525, 1.265), (0, -.45, 1), .108, .028, "shell", DEEP, n=22, m=8),
            # grumpy mouth
            panel(hs, (0, -1, -.44), poly([(-.36, -.10), (-.22, .07), (0, .11), (.22, .07), (.36, -.10), (.2, -.05), (0, -.01), (-.2, -.05)], 32, 2), .022, "ink", bev=.3, nr=1)]
    for sx in (1, -1):
        d = (sx * .47, -1, .10)
        head += eye(hs, d, .34, .36, look=(-sx * .07, -.05), h=.045)
        # heavy angry brow: slanted inwards and down
        head.append(panel(hs, (sx * .50, -1, .47), ell(.42, .125, 2.8, 28, rot=sx * 24), .105, "shell", NIGHT, bev=.30, nr=2))
        f0 = hs.at(V((sx * .27, -1, -.44)).normalized(), .015)
        head.append(tube([f0 + V((0, .01, -.02)), f0 + V((0, -.03, .03)), f0 + V((sx * .012, -.02, .12))], [.040, .038, .010], "soft", n=11, seg=8))
        head += [tube([(sx * .27, -.42, 1.22), (sx * .36, -.50, 1.36), (sx * .50, -.60, 1.40)], [.024, .020, .02], "shell", NIGHT, n=8, seg=7),
                 ball((sx * .52, -.61, 1.40), .056, "eye", 5)]
    r.node("head", "body", (0, -.22, .92), head)

    ds = Surf((0, .10, .72), (.80, .68, .62), .95, .95)
    tilt = V((0, .22, 1)).normalized()
    out = dshell(.72, 1.60, 1.72)
    w = [panel(ds, tilt, out, .03, "shell", DEEP, bev=.06, nr=6, up=Y, back=.03),
         panel(ds, tilt, [V((.80, .30)) + (p - V((.80, .30))) * .925 for p in out], .062, "shell", bev=.09, nr=7, up=Y)]
    for a, b, rr in ((.55, -.18, .21), (1.10, .28, .25), (.52, .78, .22)):
        w.append(panel(ds, tilt, ell(rr, rr, 2, 24, a, b), .078, "soft", LILAC, bev=.2, nr=2, up=Y))
    r.pair("wing*", "body", (.10, .62, 1.05), w, side=1)

    for i, (yy, sw) in enumerate(((-.30, -.10), (.06, 0), (.40, .12)), 1):
        p0 = V((.40, yy, .36))
        r.pair(f"leg*{i}", "body", p0, [
            tube([p0, (.60, yy + sw * .6, .36), (.67, yy + sw, .22), (.68, yy + sw, .10)], [.10, .095, .085, .09], "shell", DEEP, n=10, seg=7),
            blob(Surf((.70, yy + sw - .03, .075), (.115, .135, .075), .8, .9), "shell", 5, NIGHT)], side=1)
    r.build(.28, floor=True, ao_tint=(.40, .30, .46))


# ---------------------------------------------------------------- SPITTER
def spitter():
    r = Rig("spitter", .69)
    r.node("root", None, (0, 0, 0))
    bs = Surf((0, .08, 0), (.50, .50, .47), .95, .95)
    tilt = V((0, .45, 1)).normalized()
    body = [blob(bs, "shell", 12, DEEP),
            panel(bs, (0, -.25, -1), ell(.75, .85, 2.2, 32), .02, "shell", (.62, .50, .74), bev=.12, nr=3, up=Y)]
    half = dshell(.60, 1.45, 1.75)
    hp = [panel(bs, tilt, half, .05, "shell", bev=.07, nr=6, up=Y),
          panel(bs, tilt, ell(.24, .24, 2, 24, .62, .55), .066, "soft", LILAC, bev=.2, nr=2, up=Y),
          panel(bs, tilt, ell(.17, .17, 2, 20, 1.08, 0), .066, "soft", LILAC, bev=.2, nr=2, up=Y)]
    body += hp + mirror(hp)
    # tail stinger and dangling feet
    body.append(tube([(0, .50, -.10), (0, .72, -.16), (0, .84, .02), (0, .80, .20)], [.15, .11, .075, .015], "soft", HORN, n=12, seg=10))
    for sx in (1, -1):
        body += eye(bs, (sx * .60, -1, .60), .33, .36, look=(-sx * .06, -.09), h=.045)
        body.append(panel(bs, (sx * .56, -1, .98), ell(.44, .125, 2.8, 28, rot=sx * 20), .095, "shell", NIGHT, bev=.30, nr=2))
        for yy in (-.12, .22):
            body += [tube([(sx * .24, yy, -.38), (sx * .33, yy, -.52), (sx * .25, yy - .06, -.62)], [.065, .055, .045], "shell", NIGHT, n=8, seg=6)]
        body += [tube([(sx * .16, -.12, .44), (sx * .20, -.22, .60), (sx * .32, -.32, .66)], [.022, .018, .018], "shell", NIGHT, n=8, seg=6),
                 ball((sx * .33, -.33, .66), .05, "eye", 5)]
    r.node("body", "root", (0, 0, 0), body)
    o, ax = V((0, -.30, -.10)), V((0, -1, 0))
    snout = [
        lathe(o, ax, [(0, -.05), (.27, -.05), (.27, .06), (.20, .14), (.17, .28), (.18, .42), (.25, .54), (.345, .63), (.365, .68),
                      (.33, .70), (.26, .66), (.17, .56), (.14, .44), (0, .44)], "shell", n=32),
        torus(o + ax * .665, ax, .350, .042, "soft", HORN, n=32, m=10),
        torus(o + ax * .10, ax, .235, .045, "shell", NIGHT, n=30, m=8),
        torus(o + ax * .25, ax, .185, .034, "shell", DEEP, n=28, m=8),
        torus(o + ax * .38, ax, .185, .034, "shell", DEEP, n=28, m=8),
        lathe(o + ax * .50, ax, [(0, 0), (.225, .06), (.275, .125), (.23, .14), (.12, .17), (0, .19)], "shot", n=28),
    ]
    r.node("snout", "body", o, snout)
    r.node("muzzle", "snout", o + ax * .74)
    wo = V((.34, .20, .28))
    def wg(L, W, ang, dy):
        a = math.radians(ang)
        ex, ey = V((math.cos(a), .25, math.sin(a))), V((-math.sin(a), 0, math.cos(a)))
        return [plate(poly([(0, .03), (L * .4, W * .5), (L * .85, W * .55), (L, W * .1), (L * .8, -W * .35), (L * .35, -W * .3), (0, -.03)], 28),
                      wo + V((0, dy, 0)), ex, ey, .022, "wing", bev=.12, nr=2),
                tube([wo + V((0, dy, 0)), wo + V((0, dy, 0)) + ex.normalized() * L * .55 + ey * W * .16, wo + V((0, dy, 0)) + ex.normalized() * L * .92 + ey * W * .2],
                     [.036, .024, .014], "shell", DEEP, n=8, seg=7)]
    r.pair("wing*", "body", wo, wg(.66, .38, 36, 0) + wg(.50, .30, 2, .06) + [ball(wo, .075, "shell", 5, NIGHT)], side=1)
    r.build(.25, ao_tint=(.40, .30, .46))


# ---------------------------------------------------------------- QUEEN
def queen():
    r = Rig("queen", .66)
    r.node("root", None, (0, 0, 0))
    bs = Surf((0, 0, 0), (1.12, .90, .92), .9, .9)
    body = [blob(bs, "shell", 13, DEEP),
            panel(bs, (0, -1, -.35), ell(.80, .78, 2.4, 40), .06, "soft", LILAC, bev=.12, nr=3),
            panel(bs, (0, -1, -.50), ell(.52, .15, 2.6, 28), .10, "soft", HORN, bev=.25, nr=2),
            panel(bs, (0, -1, -.95), ell(.44, .14, 2.6, 28), .10, "soft", HORN, bev=.25, nr=2)]
    # royal ruff: layered petals around the neck
    for i in range(11):
        t = (i / 10 - .5) * 2
        a = t * math.radians(128)
        L = 1.50 - .38 * abs(t)
        ex = V((math.cos(a), 0, -math.sin(a)))
        ey = V((math.sin(a) * .97, .34, math.cos(a) * .97)).normalized()
        o = V((math.sin(a) * .62, -.30 + .03 * (i % 2), .55 + math.cos(a) * .55))
        leaf = poly([(-.15, 0), (-.31, L * .5), (-.21, L * .82), (0, L), (.21, L * .82), (.31, L * .5), (.15, 0)], 24)
        body += [plate(leaf, o, ex, ey, .09, "shell", (.62, .55, .78) if i % 2 else (1, 1, 1), bev=.2, nr=2, puff=.02),
                 plate([p * .60 + V((0, L * .30)) for p in leaf], o - ex.cross(ey) * 0 + V((0, -.055, .02)), ex, ey, .05, "soft", LILAC, bev=.25, nr=2, puff=.02)]
    for sx in (1, -1):
        body.append(ball((sx * 1.02, -.15, .12), (.40, .42, .40), "shell", 8, NIGHT))
    r.node("body", "root", (0, 0, 0), body)

    # head
    hs = Surf((0, -1.0, 1.0), (1.16, .84, .92), .88, .9, lambda p: (p.x * (1 - .10 * p.z), p.y, p.z))
    head = [blob(hs, "shell", 15),
            panel(hs, (0, -.42, 1), poly([(-.62, .5), (.62, .5), (.36, -.22), (0, -.62), (-.36, -.22)], 36), .06, "shell", (.62, .55, .78), bev=.12),
            panel(hs, (0, -1, .62), ell(.11, .16, 1.5, 20), .10, "eye", bev=.35, nr=2, dome=.03),
            # mouth cavity with the glowing throat
            panel(hs, (0, -1, -.66), ell(.56, .30, 2.5, 36), .035, "ink", bev=.12, nr=2),
            panel(hs, (0, -1, -.66), ell(.42, .20, 2.2, 32), .05, "shot", bev=.2, nr=3, dome=.05),
            tube([(0, -.8, .4), (0, -.35, .1)], [.55, .6], "shell", NIGHT, n=16, seg=4)]
    # crown: gem-tipped horns on a band
    for i in range(5):
        t = i / 2 - 1
        base = V((t * .74, -1.02 + .16 * abs(t), 1.80 - .22 * t * t))
        H = .78 - .20 * abs(t)
        tip = base + V((t * .42, -.05, H))
        mid = base + V((t * .36, -.16, H * .5))
        head += [tube([base - V((0, 0, .1)), mid, tip], [.185, .135, .025], "soft", HORN, n=14, seg=10),
                 torus(base + V((t * .06, -.03, .09)), (t * .45, -.15, 1), .175, .048, "shell", NIGHT, n=22, m=8)]
    for sx in (1, -1):
        d = (sx * .52, -1, .17)
        head += eye(hs, d, .36, .40, look=(-sx * .05, -.05), h=.10, rim=1.13)
        # sleek lid with two lashes
        head.append(panel(hs, (sx * .56, -1, .60), ell(.47, .11, 2.6, 32, rot=sx * 21), .22, "shell", NIGHT, bev=.30, nr=2))
        for k, (ax_, el_, ln) in enumerate(((1.10, .50, .42), (1.20, .26, .34))):
            p = hs.at(V((sx * ax_, -1, el_)).normalized(), .02)
            head.append(tube([p, p + V((sx * ln * .6, -.12, ln * .22)), p + V((sx * ln, -.06, ln * .8))], [.075, .055, .012], "shell", NIGHT, n=8, seg=7))
        # cheek blush + upper fangs
        head.append(panel(hs, (sx * .90, -1, -.32), ell(.17, .11, 2, 20), .025, "soft", PINK, bev=.35, nr=2))
        f0 = hs.at(V((sx * .30, -1, -.38)).normalized(), .06)
        head.append(tube([f0 + V((0, 0, .05)), f0 + V((0, -.03, -.10)), f0 + V((-sx * .03, 0, -.24))], [.085, .07, .012], "soft", n=10, seg=7))
        # antennae
        head += [tube([(sx * .62, -1.0, 1.70), (sx * 1.15, -1.1, 2.12), (sx * 1.60, -1.3, 1.90)], [.05, .04, .035], "shell", NIGHT, n=8, seg=10),
                 ball((sx * 1.64, -1.32, 1.88), .115, "eye", 6)]
    r.node("head", "body", (0, -.45, .70), head)
    js = hs.grow(.03)
    jaw = [panel(js, (0, -1, -1.0), poly([(-.74, .24), (-.45, .10), (0, .04), (.45, .10), (.74, .24), (.62, -.25), (.3, -.50), (-.3, -.50), (-.62, -.25)], 44, 2),
                 .09, "shell", (.62, .55, .78), bev=.16, nr=3, back=.05)]
    for sx in (1, -1):
        f0 = js.at(V((sx * .58, -1, -.80)).normalized(), .08)
        jaw.append(tube([f0 - V((0, 0, .10)), f0 + V((sx * .08, -.08, .06)), f0 + V((sx * .03, -.05, .30))], [.10, .085, .012], "soft", n=10, seg=7))
    r.node("jaw", "head", (0, -.80, .50), jaw)
    r.node("muzzle", "head", hs.at(V((0, -1, -.66)).normalized(), .15))

    # abdomen: fat segmented drop, slightly curled forward
    ab = Surf((0, .55, -1.02), (1.08, 1.12, 1.10), .95, .95, lambda p: (p.x * (1 + .16 * p.z), p.y, p.z))
    axis = V((0, .35, 1)).normalized()
    abd = [blob(ab, "shell", 12, DEEP)]
    for lo, hi, t in ((52, 74, 1), (28, 48, 1), (2, 24, .92), (-24, -2, .82), (-48, -28, .72)):
        abd.append(band(ab, lo, hi, .075, "shell", t, n=44, axis=axis))
    abd += [panel(ab, (0, -1, z), ell(w, .125, 2.8, 28), .125, "soft", HORN if i % 2 else PINK, bev=.25, nr=2)
            for i, (z, w) in enumerate(((-.12, .42), (-.62, .36), (-1.45, .30)))]
    abd.append(tube([(0, .72, -1.9), (0, .55, -2.12), (0, .18, -2.16)], [.26, .17, .02], "soft", HORN, n=12, seg=8))
    r.node("abdomen", "body", (0, .25, -.45), abd)

    # wings: two layered shell plates + two translucent membranes
    wo = V((.70, .45, .42))
    def fr(ang, sweep):
        a = math.radians(ang)
        ex = V((math.cos(a), sweep, math.sin(a))).normalized()
        return ex, V((-math.sin(a), 0, math.cos(a)))
    def leaf(L, W, n=44):
        return poly([(-.05, .10), (L * .25, W * .52), (L * .62, W * .62), (L * .93, W * .36), (L, 0), (L * .88, -W * .28), (L * .5, -W * .42), (L * .18, -W * .30), (-.05, -.10)], n)
    def add(L, W, ang, sweep, off, th, mat, tint, puff=0, curve=.10):
        ex, ey = fr(ang, sweep)
        return plate(leaf(L, W), wo + V(off), ex, ey, th, mat, tint, bev=.07, puff=puff, nr=4, bend=lambda q: curve * (q.x / L) ** 2 * L)
    w = []
    ex, ey = fr(34, .10)
    big = leaf(2.45, 1.50)
    bnd = lambda q: .12 * (q.x / 2.45) ** 2 * 2.45
    w.append(plate(big, wo, ex, ey, .15, "shell", NIGHT, bev=.07, nr=4, puff=.05, bend=bnd))
    c = V((1.18, .12))
    w.append(plate([c + (p - c) * .90 for p in big], wo + V((0, -.09, 0)), ex, ey, .12, "shell", 1, bev=.10, nr=4, puff=.09, bend=bnd))
    for px, py, rr in ((.72, .22, .20), (1.35, .30, .29), (1.95, .16, .20)):
        w.append(plate(ell(rr * 1.15, rr, 2, 24, px, py), wo + V((0, -.20, 0)), ex, ey, .10, "soft", LILAC, bev=.25, nr=2, puff=.02, bend=bnd))
    w.append(add(2.70, 1.15, 12, .16, (0, .14, -.05), .035, "wing", 1))
    w.append(add(2.25, .95, -14, .20, (0, .24, -.12), .035, "wing", 1))
    for ang, sw, off, L in ((12, .16, (0, .14, -.05), 2.70), (-14, .20, (0, .24, -.12), 2.25)):
        e, u = fr(ang, sw)
        o = wo + V(off)
        nn = e.cross(u).normalized()
        P = lambda x, y: o + e * x * L + u * y + nn * (.10 * x * x * L)
        w += [tube([P(0, 0), P(.45, .16), P(.92, .10)], [.075, .05, .02], "shell", DEEP, n=8, seg=9),
              tube([P(.30, .10), P(.55, -.06), P(.78, -.20)], [.04, .03, .012], "shell", DEEP, n=6, seg=7)]
    w.append(ball(wo, (.26, .24, .26), "shell", 6, NIGHT))
    r.pair("wing*", "body", wo, w, side=1)

    # claws: upper arm, forearm, giant pincer
    so, e_, w_ = V((1.15, -.20, .05)), V((1.98, -.50, -.95)), V((2.30, -.95, -.72))
    pc = V((2.38, -1.12, -.30))
    ps = Surf(pc, (.52, .42, .50), .88, .9)
    cf = (-.10, -1, .25)
    claw = [tube([so, (1.62, -.30, -.15), e_], [.26, .21, .21], "shell", DEEP, n=12, seg=8),
            ball(so, .34, "shell", 7), ball(e_, .30, "shell", 7, NIGHT),
            tube([e_, w_], [.22, .24], "shell", DEEP, n=12, seg=4),
            torus(w_ + V((.03, -.08, .06)), (.12, -.25, 1), .29, .10, "soft", HORN, n=26, m=8),
            blob(ps, "shell", 10),
            panel(ps, cf, ell(.70, .62, 2.6, 30), .05, "shell", (.62, .55, .78), bev=.14),
            panel(ps, cf, ell(.30, .28, 2, 22), .085, "soft", LILAC, bev=.25, nr=2),
            # crab pincer raised like a boxer's guard: heavy outer finger, slimmer hinged inner one
            tube([pc + V((.24, 0, .10)), pc + V((.66, -.04, .55)), pc + V((.52, -.12, 1.15)), pc + V((-.02, -.16, 1.38))], [.32, .33, .23, .03], "shell", n=14, seg=13, k=3),
            tube([pc + V((-.26, 0, .12)), pc + V((-.50, -.04, .48)), pc + V((-.44, -.10, .88)), pc + V((-.12, -.14, 1.10))], [.25, .23, .16, .025], "shell", (.62, .55, .78), n=14, seg=11, k=3)]
    for q, rr in (((.24, -.06, .60), .10), ((.26, -.09, .84), .085), ((-.24, -.05, .56), .08)):
        claw.append(ball(pc + V(q), rr, "soft", 5))
    r.pair("claw*", "body", so, claw, side=1)
    r.build(.85, ao_tint=(.40, .30, .46), grad=.85)


# ---------------------------------------------------------------- BRUTE ("Colos", only the laser breaks it)
def brute():
    r = Rig("brute", .50)
    r.node("root", None, (0, 0, 0))
    DARK = (.62, .58, .66)
    ts = Surf((0, .06, 1.46), (.72, .56, .72), .88, .85, lambda p: (p.x * (1 + .22 * p.z), p.y, p.z))
    body = [blob(ts, "shell", 10, DEEP),
            ball((0, .02, .86), (.50, .42, .26), "shell", 6, NIGHT),
            band(Surf((0, .02, .92), (.54, .46, .26), .8, .8), -12, 22, .03, "gold", n=36)]
    # chest armour, two belly lames, and the cracked core in a heavy gold socket
    body += [panel(ts, (0, -1, .16), poly([(-1.0, .62), (1.0, .62), (1.02, -.10), (.55, -.62), (-.55, -.62), (-1.02, -.10)], 44), .08, "basalt", bev=.10, nr=3),
             panel(ts, (0, -1, -.80), ell(.66, .15, 3, 30), .09, "basalt", DARK, bev=.22, nr=2),
             panel(ts, (0, -1, -1.35), ell(.62, .14, 3, 30), .07, "basalt", DARK, bev=.22, nr=2)]
    c = V((0, -.55, 1.52))
    body += [lathe(c, (0, -1, 0), [(0, -.05), (.47, -.05), (.47, .06), (.41, .13), (.35, .13), (.33, .05), (0, .05)], "gold", n=40),
             ]
    cs = Surf(c + V((0, -.02, 0)), (.345, .19, .345))
    body.append(blob(cs, "core", 10))
    cr = [[(0, .02), (.10, .10), (.08, .19), (.19, .30)], [(0, .02), (-.11, .07), (-.16, .17), (-.29, .16)],
          [(0, .02), (-.04, -.12), (.04, -.20), (-.02, -.33)], [(-.02, -.06), (.13, -.10), (.20, -.03), (.32, -.08)],
          [(-.03, -.10), (-.15, -.12), (-.22, -.22)]]
    for q in cr:
        pts = []
        for (x, z), (x2, z2) in zip(q, q[1:]):
            pts += [cs.at(V((x + (x2 - x) * w, -.19 * math.sqrt(max(.02, 1 - (x * x + z * z) / .12)), z + (z2 - z) * w)).normalized(), .004) for w in (0, .5)]
        pts.append(cs.at(V((q[-1][0], -.06, q[-1][1])).normalized(), .004))
        body.append(tube(pts, [.026, .020, .012], "ink", n=7, seg=11, k=0))
    stud = [(0, 0), (.040, 0), (.036, .035), (.018, .052), (0, .056)]
    for a in range(0, 360, 60):  # rivets on the socket
        t = math.radians(a + 30)
        body.append(lathe(c + V((math.cos(t) * .435, -.10, math.sin(t) * .435)), (0, -1, 0), stud, "basalt", n=14, k=0))
    # layered carapace on the back
    bk = Surf((0, .16, 1.55), (.80, .66, .80), .9, .9)
    for el, h, w in ((-.42, .03, .86), (.18, .06, .98), (.85, .09, .92)):
        body.append(panel(bk, (0, 1, el), ell(w, .36, 3, 40), h - .03, "gold", bev=.06, nr=2))
        body.append(panel(bk, (0, 1, el + .05), ell(w * .94, .31, 3, 40), h + .035, "basalt", bev=.14, nr=3))
    for z, y, h in ((2.16, .62, .24), (1.72, .86, .20)):
        body.append(tube([(0, y - .12, z - .08), (0, y + .02, z + .04), (0, y + .06, z + h)], [.13, .09, .012], "gold", n=10, seg=7))
    r.node("body", "root", (0, 0, .92), body)

    # small bucket helm sunk between the shoulders
    hs = Surf((0, -.36, 2.24), (.37, .36, .31), .72, .78, lambda p: (p.x * (1 - .2 * p.z), p.y, p.z))
    head = [ball((0, -.14, 2.04), (.30, .28, .20), "shell", 6, NIGHT),
            blob(hs, "basalt", 11),
            panel(hs, (0, -1, .10), ell(.80, .27, 3.4, 40), .035, "gold", bev=.12, nr=2),
            panel(hs, (0, -1, .10), ell(.71, .19, 3.4, 36), .045, "ink", bev=.14, nr=2),
            crest(hs, -10, 118, lambda t: .07, .045, "gold", n=18),
            panel(hs, (0, -1, -.62), poly([(-.42, .16), (.42, .16), (.26, -.26), (0, -.36), (-.26, -.26)], 28), .055, "basalt", DARK, bev=.2, nr=2)]
    for sx in (1, -1):
        head += [panel(hs, (sx * .36, -1, .10), poly([(-sx * .24, -.13), (sx * .25, -.10), (sx * .25, .17), (-sx * .24, .02)], 26, 2), .07, "eye", bev=.25, nr=2, dome=.012),
                 # heavy bull horns: the silhouette
                 torus((sx * .36, -.32, 2.33), (sx, 0, .35), .125, .04, "gold", n=22, m=8),
                 tube([(sx * .30, -.32, 2.31), (sx * .56, -.34, 2.36), (sx * .74, -.42, 2.50), (sx * .66, -.50, 2.72)], [.125, .115, .08, .012], "soft", HORN, n=14, seg=14)]
    r.node("head", "body", (0, -.16, 2.02), head)

    # arm (+X side): spiked pauldron, violet upper arm, tower-shield forearm
    sh = V((.70, .04, 1.90))
    ps = Surf((.80, .04, 1.95), (.33, .40, .30), .85, .85, lambda p: (p.x, p.y, p.z if p.z > -.10 else -.10 + (p.z + .10) * .3))
    pa = [blob(ps, "basalt", 10), band(ps, -22, 0, .035, "gold", n=34),
          tube([(.84, .02, 2.18), (.90, .02, 2.32), (.93, .02, 2.50)], [.12, .09, .012], "gold", n=10, seg=6)]
    arm = turn(pa, Y, 12, sh) + [
        tube([sh, (.88, .06, 1.50), (.86, -.14, 1.12)], [.20, .20, .205], "shell", DEEP, n=12, seg=8),
        tube([(.87, -.02, 1.22), (.82, -.36, 1.00), (.78, -.46, .70)], [.205, .22, .20], "shell", DEEP, n=12, seg=7),
        blob(Surf((.76, -.44, .60), (.19, .20, .18), .75, .8), "basalt", 7)]
    so, ex, ey = V((.80, -.62, 1.02)), V((.90, .40, 0)).normalized(), V((0, .10, 1)).normalized()
    nn = ex.cross(ey).normalized()
    out = poly([(-.30, .46), (0, .58), (.32, .46), (.36, .05), (.24, -.40), (0, -.64), (-.22, -.40), (-.33, .05)], 40, 2)
    bend = lambda q: -.75 * q.x * q.x - .10 * q.y * q.y
    cc = sum(out, V((0, 0))) / len(out)
    sc = lambda k: [cc + (p - cc) * k for p in out]
    arm += [plate(out, so, ex, ey, .13, "gold", bev=.10, nr=3, bend=bend),
            plate(sc(.86), so + nn * .055, ex, ey, .11, "basalt", bev=.12, nr=3, bend=bend),
            plate(sc(.50), so + nn * .11, ex, ey, .09, "basalt", DARK, bev=.2, nr=2, bend=bend),
            plate(ell(.09, .15, 1.5, 20, cc.x, cc.y), so + nn * .16, ex, ey, .10, "gold", bev=.3, nr=1, puff=.02, bend=bend)]
    for q in ((-.20, .36), (.21, .36), (.20, -.26), (-.16, -.26)):
        arm.append(lathe(so + ex * q[0] + ey * q[1] + nn * (.10 + bend(V(q))), nn, stud, "gold", n=14, k=0))
    r.pair("arm*", "body", sh, arm, side=1)

    # pillar legs
    hp = V((.34, .04, .82))
    fb = lambda p: (p.x, p.y, max(p.z, -.15))
    ft = Surf((.40, -.06, .17), (.30, .40, .22), .75, .8, fb)
    r.pair("leg*", "root", hp, [
        tube([hp, (.38, .02, .55), (.40, .04, .30)], [.24, .23, .22], "shell", DEEP, n=12, seg=6),
        lathe((.39, .02, .60), (.02, .02, -1), [(0, 0), (.25, 0), (.29, .06), (.31, .26), (.31, .32), (0, .32)], "basalt", n=28),
        torus((.396, .026, .32), (.02, .02, -1), .305, .035, "gold", n=28, m=8),
        lathe((.40, -.22, .54), (0, -1, .15), [(0, 0), (.13, 0), (.13, .07), (.07, .12), (0, .12)], "gold", n=20),
        blob(ft, "basalt", 9, DARK),
        panel(ft, (0, -1, .30), ell(.85, .34, 3, 34), .06, "gold", bev=.14, nr=4)], side=1)
    r.build(.38, floor=True, ao_tint=(.42, .32, .44))


ALL = {"hero": hero, "beetle": beetle, "spitter": spitter, "queen": queen, "brute": brute}
if __name__ == "__main__":
    want = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else list(ALL)
    for k in want:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        ALL[k]()
