"""TURBODOR robot city and its overtaken twin -> public/models/city.glb

    blender -b -P blender/city.py [-- OUT.glb module module ...]

Everything is authored in glTF space (Y up, front = +Z, metres) and converted when the mesh is made.
Tools: bevelled lathes that switch material along the profile (Rev), plates wrapped on those lathes (plate/rim),
rounded boxes, tubes, geodesic eggs, and tendrils that crawl over a finished building by ray casting (Crawler).
One module = one node, one primitive per material. AO, edge wear, mauve shade and grime live in COLOR_0.
"""
import bpy, json, math, os, random, struct, sys
from mathutils import Vector as V, Matrix, noise
from mathutils.bvhtree import BVHTree

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "models", "city.glb")
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
PI = math.pi
LOD = 1.0


def nseg(n, lo=5):
    return max(lo, round(n * LOD))


# ---------------------------------------------------------------- materials
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]


MATS = {  # colour, metallic, roughness, emission
    "shell": ("#F4E6CF", 0, .42, 0),
    "brass": ("#D9962E", .5, .30, 0),
    "dark": ("#34384A", .3, .42, 0),
    "glowT": ("#22E3DC", 0, .4, 1.5),
    "glowA": ("#FFC46A", 0, .4, 1.6),
    "glass": ("#35B4BE", .1, .10, .12),
    "bio": ("#8E2BC9", .05, .14, 0),
    "bioDark": ("#5A1C88", .05, .22, 0),
    "bioGlow": ("#FF3DC8", 0, .22, .6),
}
GLOW = ("glowT", "glowA", "bioGlow")
DEADMAP = {"glowT": "dark", "glowA": "dark", "glass": "dark"}
MAUVE = (.42, .33, .49)


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    col, metal, rough, emit = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    c = (*lin(col), 1)
    b.inputs["Base Color"].default_value = c
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = c
        b.inputs["Emission Strength"].default_value = emit
    return m


# ---------------------------------------------------------------- parts
def tup(t):
    return (t, t, t) if isinstance(t, (int, float)) else tuple(t)


class Part:
    """v, f, per-face material, per-vertex tint. flat=True keeps facets."""

    def __init__(s, v, f, mat, tint=1, ref=None, fm=None, orient=True, flat=False):
        s.v = [V(p) for p in v]
        s.f, s.fm = [], []
        for i, q in enumerate(f):  # drop collapsed corners
            k = []
            for a in q:
                if not k or (s.v[a] - s.v[k[-1]]).length > 1e-5:
                    k.append(a)
            if len(k) > 1 and (s.v[k[0]] - s.v[k[-1]]).length <= 1e-5:
                k.pop()
            if len(k) > 2:
                s.f.append(tuple(k))
                s.fm.append(fm[i] if fm else mat)
        s.vt = list(tint) if isinstance(tint, list) else [tup(tint)] * len(s.v)
        s.flat = flat
        if orient:
            ref = V(ref) if ref is not None else sum(s.v, V()) / len(s.v)
            vol = 0
            for q in s.f:
                a = s.v[q[0]] - ref
                for i in range(1, len(q) - 1):
                    vol += a.dot((s.v[q[i]] - ref).cross(s.v[q[i + 1]] - ref))
            if vol < 0:
                s.flip()

    thr = .60  # cosine of the angle above which an edge stays hard

    def flip(s):
        s.f = [tuple(reversed(q)) for q in s.f]

    def map(s, fn, flip=False):
        p = Part.__new__(Part)
        p.v, p.f, p.fm, p.vt, p.flat, p.thr = [V(fn(q)) for q in s.v], list(s.f), list(s.fm), list(s.vt), s.flat, s.thr
        if flip:
            p.flip()
        return p


def xf(parts, m):
    return [p.map(lambda q: m @ q) for p in parts]


def mirror(parts):
    return [p.map(lambda q: V((-q.x, q.y, q.z)), True) for p in parts]


def rot(parts, axis, deg, pivot=(0, 0, 0)):
    o = Matrix.Translation(V(pivot))
    return xf(parts, o @ Matrix.Rotation(math.radians(deg), 4, V(axis)) @ o.inverted())


def kill(parts):
    """Power off: glow becomes dead metal, ivory goes mauve. What grows on it afterwards has full detail."""
    global LOD
    LOD = 1
    for p in parts:
        p.vt = [tuple(a * b for a, b in zip(t, MAUVE)) for t in p.vt]
        p.fm = [DEADMAP.get(m, m) for m in p.fm]
    return parts


def frame(axis, up=None):
    z = V(axis).normalized()
    u = V(up) if up else (Y if abs(z.y) < .9 else Z)
    x = u.cross(z).normalized()
    return x, z.cross(x), z


def chaikin(p, k=2):
    p = [V(q) for q in p]
    for _ in range(k):
        o = [p[0]]
        for a, b in zip(p, p[1:]):
            o += [a * .75 + b * .25, a * .25 + b * .75]
        p = o + [p[-1]]
    return p


def resample(p, n):
    d = [0]
    for a, b in zip(p, p[1:]):
        d.append(d[-1] + (b - a).length)
    out, j = [], 0
    for i in range(n):
        t = d[-1] * i / (n - 1)
        while j < len(p) - 2 and d[j + 1] < t:
            j += 1
        out.append(p[j].lerp(p[j + 1], min(1, (t - d[j]) / max(1e-9, d[j + 1] - d[j]))))
    return out


def pick(rad, t):
    w = t * (len(rad) - 1)
    j = min(int(w), len(rad) - 2)
    return rad[j] + (rad[j + 1] - rad[j]) * (w - j)


def cyl(a, y, r, cz=0, cx=0):
    a = math.radians(a)
    return V((cx + r * math.sin(a), y, cz + r * math.cos(a)))


class Rev:
    """Bevelled revolution. pts = (radius, height[, bevel[, material[, tint]]]); material/tint hold until changed."""

    def __init__(s, o, pts, mat="shell", n=40, axis=Y, ms=1.3, bs=2, tint=1):
        s.o, s.n, s.ax = V(o), nseg(n, 8), frame(axis, Z if abs(V(axis).normalized().y) > .9 else Y)
        q = []
        for p in pts:
            p = tuple(p) + (0, None, None)[len(p) - 2:]
            mat, tint = p[3] or mat, p[4] if p[4] is not None else tint
            q.append((V((p[0], p[1])), p[2], mat, tup(tint)))
        s.p = []
        full = bs
        for i, (c, b, m, t) in enumerate(q):
            bs = full if b >= .10 else 1
            if b and 0 < i < len(q) - 1:
                a, d = q[i - 1][0] - c, q[i + 1][0] - c
                b0, b1 = min(b, a.length * .49), min(b, d.length * .49)
                a, d = c + a.normalized() * b0, c + d.normalized() * b1
                for k in range(bs + 1):
                    w = k / bs
                    s.p.append((a * (1 - w) ** 2 + c * (2 * w * (1 - w)) + d * w * w, m, t))
            else:
                s.p.append((c, m, t))
        o2 = [s.p[0]]
        for a, b in zip(s.p, s.p[1:]):
            k = int((b[0] - a[0]).length / ms)
            o2 += [(a[0].lerp(b[0], i / (k + 1)), a[1], a[2]) for i in range(1, k + 1)] + [b]
        s.p = o2
        s.ang = [2 * PI * i / s.n for i in range(s.n)]
        if abs(s.ax[2].y) > .9 and s.n >= 20:  # nobody sees the back: a third of the sides there
            k, m = round(s.n * .66), max(3, round(s.n * .13))
            s.ang = [math.radians(-120 + 240 * i / k) for i in range(k)] + [math.radians(120 + 120 * i / m) for i in range(m)]
            s.n = k + m

    def part(s, flat=False):
        x, y, z = s.ax
        v, f, fm, vt, rows = [], [], [], [], []
        for q, m, t in s.p:
            if q.x < 1e-4:
                rows.append([len(v)] * s.n)
                v.append(s.o + z * q.y)
                vt.append(t)
            else:
                rows.append(list(range(len(v), len(v) + s.n)))
                for a in s.ang:
                    v.append(s.o + (x * math.sin(a) + y * math.cos(a)) * q.x + z * q.y)
                    vt.append(t)
        for i in range(len(rows) - 1):
            for j in range(s.n):
                k = (j + 1) % s.n
                f.append((rows[i][j], rows[i][k], rows[i + 1][k], rows[i + 1][j]))
                fm.append(s.p[i][1])
        p = Part(v, f, None, vt, s.o + z * ((s.p[0][0].y + s.p[-1][0].y) / 2), fm, flat=flat)
        p.thr = .60 if s.n > 8 else .45
        return p

    def R(s, h):
        best, nr = 0, V((1, 0))
        for (a, _, _), (b, _, _) in zip(s.p, s.p[1:]):
            lo, hi = min(a.y, b.y), max(a.y, b.y)
            if lo - 1e-6 <= h <= hi + 1e-6 and hi - lo > 1e-6:
                r = a.x + (b.x - a.x) * (h - a.y) / (b.y - a.y)
                if r > best:
                    d = (b - a).normalized()
                    best, nr = r, V((abs(d.y), -d.x if d.y > 0 else d.x))
        return best, nr

    def place(s, a, h0):
        """(s, y, h) -> point: arc length s around angle a (deg, 0 = +Z), y above h0, h out of the surface. Y axis only."""
        r0, nr = s.R(h0)
        a = math.radians(a)

        def fn(u, y, h):
            r, n2 = s.R(h0 + y * abs(nr.x))
            n2 = nr if r == 0 else n2
            r = r or r0
            t, e = a + u / r0, r + h * n2.x
            return s.o + V((e * math.sin(t), h0 + y * abs(nr.x) + h * n2.y, e * math.cos(t)))
        return fn


def flat(o, n, up=None):
    x, y, z = frame(n, up)
    o = V(o)
    return lambda u, v, h: o + x * u + y * v + z * h


# ---- plates from two chains of 2D points (upper and lower outline, same count)
def rrect(w, h, r, nc=1, k=2):
    k = min(k, 2) if LOD < .7 else k
    nc = max(1, round(nc * min(1, LOD * 1.1)))
    r = min(r, h * .48, w * .48)
    xs = [(-w / 2 + r - r * math.cos(i / k * PI / 2), h / 2 - r + r * math.sin(i / k * PI / 2)) for i in range(k + 1)]
    mid = [(-w / 2 + r + (w - 2 * r) * i / nc, h / 2) for i in range(1, nc)]
    top = xs + mid + [(-a, b) for a, b in reversed(xs)]
    return [V(p) for p in top], [V((a, -b)) for a, b in top]


def smile(w, h, t, n=8, sg=1):
    """happy closed eye: an arch of thickness t"""
    top, bot = [], []
    for i in range(n + 1):
        a = PI * (1.06 - 1.12 * i / n)
        c, q = math.cos(a), math.sin(a)
        top.append(V((c * w / 2, sg * (q * h - h / 2))))
        bot.append(V((c * (w / 2 - t), sg * (q * (h - t) - h / 2))))
    return (top, bot) if sg > 0 else (bot, top)


def inset(loop, d):
    n, out = len(loop), []
    for i in range(n):
        a, b = loop[i] - loop[i - 1], loop[(i + 1) % n] - loop[i]
        a = a.normalized() if a.length > 1e-7 else b.normalized()
        b = b.normalized() if b.length > 1e-7 else a
        m = V((a.y + b.y, -a.x - b.x))
        m = m.normalized() if m.length > 1e-6 else V((a.y, -a.x))
        out.append(loop[i] + m * d / max(.5, m.dot(V((a.y, -a.x)))))
    return out


def fixdir(p, place):
    """orient an open part so that it faces along +h"""
    up = place(0, 0, 1) - place(0, 0, 0)
    s = 0
    for q in p.f:
        s += (p.v[q[1]] - p.v[q[0]]).cross(p.v[q[2]] - p.v[q[0]]).dot(up)
    if s < 0:
        p.flip()
    return p


def plate(ch, place, h, mat, bev=.05, tint=1, mids=0, sink=.04, bs=2):
    top, bot = ch
    n = len(top)
    loop = top + bot[::-1]
    prof = [(0, -sink), (0, h - bev), (bev * .3, h - bev * .3), (bev, h)] if bs > 1 else [(0, -sink), (0, h - bev), (bev, h)]
    v, f, m = [], [], len(loop)
    for d, hh in prof:
        v += [place(p.x, p.y, hh) for p in (inset(loop, d) if d else loop)]
    for r in range(len(prof) - 1):
        for i in range(m):
            k = (i + 1) % m
            f.append((r * m + k, r * m + i, (r + 1) * m + i, (r + 1) * m + k))
    b, last = (len(prof) - 1) * m, inset(loop, bev)
    rows = [[b + i for i in range(n)]]
    for j in range(1, mids + 1):
        rows.append([len(v) + i for i in range(n)])
        v += [place(*last[i].lerp(last[m - 1 - i], j / (mids + 1)), h) for i in range(n)]
    rows.append([b + m - 1 - i for i in range(n)])
    for a, c in zip(rows, rows[1:]):
        f += [(a[i + 1], a[i], c[i], c[i + 1]) for i in range(n - 1)]
    return fixdir(Part(v, f, mat, tint, orient=False), place)


def rim(ch, place, w, h, mat, bev=.05, tint=1, sink=.04):
    """frame of width w just inside the outline"""
    loop = ch[0] + ch[1][::-1]
    m, v, f = len(loop), [], []
    prof = [(0, -sink), (0, h - bev), (bev, h), (w - bev, h), (w, h - bev), (w, -sink)] if bev else [(0, -sink), (0, h), (w, h), (w, -sink * .5)]
    for d, hh in prof:
        v += [place(p.x, p.y, hh) for p in inset(loop, d)]
    for r in range(len(prof) - 1):
        for i in range(m):
            k = (i + 1) % m
            f.append((r * m + i, r * m + k, (r + 1) * m + k, (r + 1) * m + i))
    p = Part(v, f, mat, tint, orient=False)
    s = 0
    for q in p.f[(2 if bev else 1) * m:(3 if bev else 2) * m]:
        up = place(0, 0, 1) - place(0, 0, 0)
        s += (p.v[q[1]] - p.v[q[0]]).cross(p.v[q[2]] - p.v[q[0]]).dot(up)
    if s < 0:
        p.flip()
    return p


def strip(rv, a, y, w, h, mat="glowT", socket=True, nc=3):
    """glowing slot in a raised dark socket"""
    pl = rv.place(a, y)
    q = min(w, h)
    out = [plate(rrect(w, h, q * .42, nc, 1), pl, .07, mat, .03, bs=1)]
    if socket:
        out.append(rim(rrect(w + .17, h + .17, q * .5, nc, 1), pl, .10, .11, "dark", 0))
    return out


def seams(rv, angles, y0, y1, w=.045, k=2, tint=(.42, .34, .36)):
    """thin dark panel lines hugging a revolution"""
    out = []
    for a in angles:
        v, f = [], []
        ys = [y0] + sorted({round(q.y, 3) for q, _, _ in rv.p if y0 + .05 < q.y < y1 - .05 and abs(q.x - rv.R(q.y)[0]) < .02}) + [y1]
        k = len(ys) - 1
        for y in ys:
            r = rv.R(y)[0] + .016
            for sg in (-1, 1):
                t = math.radians(a) + sg * w / 2 / r
                v.append(rv.o + V((r * math.sin(t), y, r * math.cos(t))))
        for i in range(k):
            f.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        p = Part(v, f, "shell", tint, rv.o + V((0, y0, 0)))
        out.append(p)
    return out


# ---- boxes, tubes, rings, gears
def rbox(c, size, b, mat, tint=1, sub=(0, 0, 0), m=None, bs=1):
    """rounded box; sub = extra cuts per axis; m = 3x3 orientation or a mapping function applied to local points"""
    h = [q / 2 for q in size]
    b = min(b, *[q * .98 for q in h])
    lists = []
    for ax in range(3):
        e = h[ax] - b
        if b == 0:
            lists.append([(-e, -1), (e, 1)])
            continue
        o = [(-e, -1)] + ([(-e, -.42)] if bs > 1 else []) + [(-e, 0)]
        o += [(-e + 2 * e * i / (sub[ax] + 1), 0) for i in range(1, sub[ax] + 1)]
        lists.append(o + [(e, 0)] + ([(e, .42)] if bs > 1 else []) + [(e, 1)])
    idx, v, f = {}, [], []

    def vid(core, off):
        p = V(core) + V(off).normalized() * b
        k = tuple(round(q, 5) for q in p)
        if k not in idx:
            idx[k] = len(v)
            v.append(p)
        return idx[k]
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        for sg in (-1, 1):
            def pt(i, j):
                core, off = [0] * 3, [0] * 3
                core[ax], off[ax] = sg * (h[ax] - b), sg
                (core[u], off[u]), (core[w], off[w]) = lists[u][i], lists[w][j]
                return vid(core, off)
            for i in range(len(lists[u]) - 1):
                for j in range(len(lists[w]) - 1):
                    q = (pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1))
                    f.append(q if sg > 0 else q[::-1])
    c = V(c)
    if m is None:
        v = [c + p for p in v]
    elif callable(m):
        v = [V(m(p)) for p in v]
    else:
        v = [c + m @ p for p in v]
    return Part(v, f, mat, tint)


def beam(a, b, w, d, bev, mat, tint=1, w1=None, d1=None, sub=0, side=Z):
    """box beam from a to b, tapering from (w, d) to (w1, d1); d is measured along side"""
    a, b = V(a), V(b)
    z = (b - a).normalized()
    x = V(side).cross(z).normalized()
    y = z.cross(x)
    l = (b - a).length
    w1, d1 = w1 or w, d1 or d

    def fn(p):
        t = p.z / l + .5
        return a.lerp(b, t) + x * (p.x * (1 + (w1 / w - 1) * t)) + y * (p.y * (1 + (d1 / d - 1) * t))
    return rbox((0, 0, 0), (w, d, l), bev, mat, tint, (0, 0, sub), fn)


def tube(pts, rad, mat, tint=1, n=7, seg=10, k=2, sq=1, up=None, cap=True):
    c = resample(chaikin(pts, k), seg) if k else [V(p) for p in pts]
    n = nseg(n, 5)
    seg, x, rows = len(c), None, []
    for i, p in enumerate(c):
        t = (c[min(i + 1, seg - 1)] - c[max(i - 1, 0)]).normalized()
        x = frame(t, up)[0] if x is None else (x - t * x.dot(t)).normalized()
        y, r = t.cross(x), pick(rad, i / (seg - 1))
        rows.append([p + x * (math.cos(2 * PI * u / n) * r * sq) + y * (math.sin(2 * PI * u / n) * r) for u in range(n)])
    v, f = [p for r in rows for p in r], []
    for i in range(seg - 1):
        for j in range(n):
            q = (j + 1) % n
            f.append((i * n + j, i * n + q, (i + 1) * n + q, (i + 1) * n + j))
    if cap:
        d0, d1 = (c[0] - c[1]).normalized(), (c[-1] - c[-2]).normalized()
        v += [c[0] + d0 * rad[0] * .5, c[-1] + d1 * rad[-1] * .5]
        b = (seg - 1) * n
        f += [(len(v) - 2, (j + 1) % n, j) for j in range(n)] + [(len(v) - 1, b + j, b + (j + 1) % n) for j in range(n)]
    # orientation by winding of the first bay
    p = Part(v, f, mat, tint, orient=False)
    p.thr = -.3
    q = f[0]
    nn = (v[q[1]] - v[q[0]]).cross(v[q[3]] - v[q[0]])
    if nn.dot((v[q[0]] + v[q[1]]) / 2 - c[0]) < 0:
        p.flip()
    return p


def torus(o, axis, R, r, mat, tint=1, n=32, m=6, sq=1):
    n = nseg(n, 10)
    x, y, z = frame(axis)
    v, f = [], []
    for i in range(n):
        a = 2 * PI * i / n
        e = x * math.cos(a) + y * math.sin(a)
        for j in range(m):
            b = 2 * PI * j / m
            v.append(V(o) + e * (R + r * math.cos(b)) + z * (r * sq * math.sin(b)))
    for i in range(n):
        for j in range(m):
            k, l = (i + 1) % n, (j + 1) % m
            f.append((i * m + j, k * m + j, k * m + l, i * m + l))
    return Part(v, f, mat, tint, o)


def ball(c, r, mat, tint=1, n=4, m=None):
    r = V((r, r, r)) if isinstance(r, (int, float)) else V(r)
    idx, v, f = {}, [], []
    g = [math.tan((i / n * 2 - 1) * PI / 4) for i in range(n + 1)]

    def vid(p):
        k = tuple(round(q, 5) for q in p)
        if k not in idx:
            idx[k] = len(v)
            d = V(p).normalized()
            d = V((d.x * r.x, d.y * r.y, d.z * r.z))
            v.append(V(c) + (m @ d if m else d))
        return idx[k]
    for ax in range(3):
        for sg in (-1, 1):
            def pt(i, j):
                p = [0, 0, 0]
                p[ax], p[(ax + 1) % 3], p[(ax + 2) % 3] = sg, g[i], g[j]
                return vid(p)
            for i in range(n):
                for j in range(n):
                    f.append((pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)))
                    if sg < 0:
                        f[-1] = f[-1][::-1]
    p = Part(v, f, mat, tint, c)
    p.thr = -.3
    return p


def gear(place, R, h, mat="brass", teeth=8, hole=.45):
    ro, k = [], 4
    for i in range(teeth):
        for da, r in ((-.32, .80), (-.20, 1), (.20, 1), (.32, .80)):
            a = 2 * PI * (i + da) / teeth
            ro.append(V((math.cos(a) * R * r, math.sin(a) * R * r)))
    ri = [p.normalized() * R * hole for p in ro]
    rows = [[place(p.x, p.y, -.03) for p in ro], [place(p.x, p.y, h * .7) for p in ro],
            [place(p.x * .93, p.y * .93, h) for p in ro], [place(p.x * 1.1, p.y * 1.1, h) for p in ri], [place(p.x, p.y, -.03) for p in ri]]
    m = len(ro)
    v = [p for r in rows for p in r]
    f = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(4) for j in range(m)]
    return fixdir(Part(v, f, mat, orient=False), place)


def octa(R, n=8):
    """octagon as two chains"""
    p = [V((R * math.cos(PI / 8 + i * PI / 4), R * math.sin(PI / 8 + i * PI / 4))) for i in range(8)]
    return [p[3], p[2], p[1], p[0]], [p[4], p[5], p[6], p[7]]


def badge(place, R):
    return [plate(octa(R), place, .16, "brass", .07), plate(octa(R * .78), place, .19, "dark", .02, bs=1), gear(place, R * .60, .30)]


# ---------------------------------------------------------------- shared city pieces
def housing(o, axis, R, depth, spokes=True):
    """round fan housing; blade tips end at .93 R; the rotor hub sits at o"""
    x, y, z = frame(axis)
    rv = Rev(o, [(0, -depth, 0, "shell"), (R * .98, -depth, .1 * R), (R * 1.08, -.30 * R, .05 * R), (R * 1.08, -.12 * R, 0, "brass"),
                 (R * 1.19, -.12 * R, .035 * R), (R * 1.19, .10 * R, .07 * R), (R * 1.09, .17 * R, .04 * R), (R * 1.0, .10 * R, .03 * R),
                 (R * .985, 0, 0, "dark"), (R * .985, -.24 * R, .03 * R), (R * .60, -.24 * R, .02 * R), (R * .57, -.30 * R, .02 * R, None, .7), (0, -.30 * R)],
             axis=axis, n=44 if R > 2 else 30, ms=99)
    out = [rv.part(), torus(V(o) + z * .015 * R, z, R * .985, .022 * R, "glowT", n=44 if R > 2 else 28, m=4)]
    for i in range(10 if R > 1.6 else 6):
        a = 2 * PI * (i + .5) / (10 if R > 1.6 else 6)
        c = V(o) + (x * math.cos(a) + y * math.sin(a)) * R * 1.135 + z * .13 * R
        out.append(Rev(c, [(.045 * R, -.05 * R), (.045 * R, .025 * R, .02 * R), (0, .035 * R)], "brass", 6, z, tint=.75, bs=1).part())
    if spokes:
        for i in range(3):
            a = 2 * PI * (i + .25) / 3
            d = x * math.cos(a) + y * math.sin(a)
            out.append(beam(V(o) + d * .1 * R - z * .22 * R, V(o) + d * R - z * .16 * R, .10 * R, .08 * R, .02 * R, "dark", .75, side=z))
    return out


def fan(blades=8, mat="glowT", hub="brass", gone=(), bent=()):
    """unit turbine, axis +Z"""
    out = []
    for i in range(blades):
        if i in gone:
            continue
        a0 = 2 * PI * i / blades
        rows = []
        lim = .62 if i in bent else 1
        for r, w in ((.17, .055), (.50, .145), (.90, .235), (1.0, .20)):
            r *= lim
            rad, tan = V((math.sin(a0), math.cos(a0), 0)), V((math.cos(a0), -math.sin(a0), 0))
            pitch = V((0, 0, .42 * w))
            bend = Z * (.35 * r * r if i in bent else 0)
            for sg, t in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                rows.append(rad * (r - (.03 if sg < 0 and r > .95 else 0)) + tan * w * sg + pitch * sg + Z * .018 * t + bend)
        f = [(0, 1, 2, 3), (12, 13, 14, 15)]
        for k in range(3):
            f += [(k * 4 + j, k * 4 + (j + 1) % 4, k * 4 + 4 + (j + 1) % 4, k * 4 + 4 + j) for j in range(4)]
        f[0] = f[0][::-1]
        out.append(Part(rows, f, mat, 1, flat=True))
    out.append(Rev((0, 0, 0), [(0, -.08), (.21, -.08), (.23, .06, .03), (.17, .12, .02), (.15, .10, .01), (.11, .10, .01), (.09, .17, .03), (0, .18)], hub, 14, Z, bs=1).part())
    return out


def seat(parts, o, axis, s, spin=0):
    x, y, z = frame(axis)
    m = Matrix((x, y, z)).transposed().to_4x4()
    return xf(parts, Matrix.Translation(V(o)) @ m @ Matrix.Rotation(math.radians(spin), 4, "Z") @ Matrix.Scale(s, 4))


def gdome(o, r, h, nlon, nlat, seed=1, ribs="brass", rr=.05):
    """faceted glass dome with ribs"""
    rnd = random.Random(seed)
    pt = lambda i, j, k=1: V(o) + V((math.sin(2 * PI * j / nlon) * r * math.cos(PI / 2 * i / nlat), h * math.sin(PI / 2 * i / nlat), math.cos(2 * PI * j / nlon) * r * math.cos(PI / 2 * i / nlat))) * 1
    v, f, t = [], [], []
    for i in range(nlat):
        for j in range(nlon):
            q = [pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j)]
            tris = [(0, 1, 2), (0, 2, 3)] if (i + j) % 2 else [(0, 1, 3), (1, 2, 3)]
            for tr in tris:
                c = .42 + .58 * rnd.random() ** 1.3
                f.append((len(v), len(v) + 1, len(v) + 2))
                v += [q[k] for k in tr]
                t += [(c * .9, c, c)] * 3
    out = [Part(v, f, "glass", t, o, flat=True)]
    for j in range(0, nlon, 2):
        out.append(tube([pt(i, j) for i in range(nlat + 1)], [rr, rr * .7], ribs, n=4, k=0, cap=False))
    for i in range(1, nlat, 2):
        a = PI / 2 * i / nlat
        out.append(torus(V(o) + Y * h * math.sin(a), Y, r * math.cos(a), rr * .8, ribs, n=nlon / LOD, m=4))
    return out


def finial(o, s=1, mat="brass"):
    return Rev(o, [(.34 * s, -.05), (.34 * s, .10 * s, .04 * s), (.14 * s, .22 * s, .05 * s), (.10 * s, .42 * s), (.21 * s, .52 * s, .05 * s), (.19 * s, .66 * s, .06 * s), (.07 * s, .78 * s, .04 * s), (.035 * s, 1.35 * s), (0, 1.42 * s)], mat, 12, bs=1).part()


def lamp(o, s=1):
    o = V(o)
    return [Rev(o, [(.20 * s, 0), (.20 * s, .14 * s, .04 * s), (.08 * s, .22 * s, .03 * s), (.07 * s, .72 * s), (.19 * s, .82 * s, .03 * s), (.19 * s, .88 * s, .02 * s), (0, .88 * s)], "brass", 10, bs=1).part(),
            Rev(o, [(.13 * s, .86 * s), (.20 * s, 1.30 * s), (0, 1.30 * s)], "glowA", 6).part(True),
            Rev(o, [(0, 1.27 * s), (.27 * s, 1.27 * s, .02 * s), (.25 * s, 1.36 * s, .03 * s), (.10 * s, 1.48 * s, .03 * s), (.05 * s, 1.56 * s, .02 * s), (0, 1.60 * s)], "brass", 10, bs=1).part()]


def lantern(o, r, h, n=6):
    """small cupola with lit slots"""
    rv = Rev(o, [(r * 1.15, -.1), (r * 1.15, .18 * h, .06), (r * .92, .22 * h, 0), (r * .92, .66 * h, 0, "brass"), (r * 1.2, .66 * h, .04), (r * 1.2, .74 * h, .05), (r * 1.08, .74 * h, 0, "shell"),
                 (r * .92, .90 * h, .12 * h), (r * .3, h, .1 * h), (0, h)], n=20)
    out = [rv.part(), finial(V(o) + Y * h * .98, r * .55)]
    for i in range(n):
        a = 360 * i / n
        if math.cos(math.radians(a)) > -.6:
            out.append(plate(rrect(r * .55, h * .34, r * .12, 1), rv.place(a, h * .44), .05, "glowT", .03, bs=1))
    return out


def railing(R, y, a0, a1, posts, cz=0, h=.85, skip=()):
    out = []
    angs = [a0 + (a1 - a0) * i / (posts - 1) for i in range(posts)]
    runs, cur = [], []
    for i, a in enumerate(angs):
        cur.append(a)
        if i in skip:
            runs.append(cur)
            cur = []
    runs.append(cur)
    for run in runs:
        if len(run) > 1:
            k = int((run[-1] - run[0]) / 7) + 1
            for hh, rr in ((h, .065), (h * .52, .042)):
                out.append(tube([cyl(run[0] + (run[-1] - run[0]) * i / k, y + hh, R, cz) for i in range(k + 1)], [rr, rr], "brass", n=6, k=0))
    for a in angs:
        out.append(Rev(cyl(a, y, R, cz), [(.12, -.02), (.12, .10, .03), (.06, .14, .02), (.06, h * .92), (.10, h * .97, .03), (.10, h * 1.1, .04), (0, h * 1.16)], "brass", 7, bs=1).part())
    return out


# ---------------------------------------------------------------- modules: healthy city
def house(dead=False):
    base = Rev((0, 0, 0), [(0, -9, 0, "dark", .55), (1.75, -9), (1.55, -4.5, 0, None, .8), (1.55, -4.5, 0, "brass", 1), (1.88, -4.5, .08), (1.88, -4.05, .08), (1.6, -4.05, 0, "shell"),
                           (2.05, -3.45, .25), (2.75, -3.0, .3), (2.92, -2.62, .1), (2.72, -2.55, 0, "dark"), (3.02, -2.2, .12), (3.66, -.95, .15), (3.66, -.64),
                           (3.66, -.64, 0, "brass"), (4.0, -.64, .06), (4.0, -.42, .06), (3.9, -.40, 0, "shell"), (4.02, -.34, .06), (4.02, .68, .17), (3.42, .68, .06), (3.40, .60, 0, "dark"), (0, .60)], n=46, ms=1.8)
    P = [base.part()]
    for a in (-84, -42, 0, 42, 84):
        P += strip(base, a, -1.55, 1.35 if a else 1.0, .26)
    P += strip(base, 63, -1.02, .5, .13, "glowA", False, 2) + strip(base, -21, -1.02, .5, .13, "glowA", False, 2)
    P += seams(base, [a for a in range(-150, 181, 30) if a], -.32, .55, k=1)
    for a in range(-135, 181, 45):  # buttresses under the bowl
        P.append(beam(cyl(a, -8.6, 1.62), cyl(a, -4.4, 1.52), .5, .42, .08, "shell", (.62, .56, .64), sub=1, side=cyl(a, 0, 1)))
        P.append(beam(cyl(a, -4.15, 1.75), cyl(a, -2.75, 2.72), .34, .30, .07, "brass", side=cyl(a, 0, 1)))
    P += badge(base.place(0, .12), .82)
    P += railing(3.72, .66, -128, 128, 13, skip=(8,) if dead else ())
    P += lamp(cyl(-54, .66, 3.70), 1.18) + lamp(cyl(54, .66, 3.70), 1.18)

    cz = -1.0
    b = Rev((0, 0, cz), [(2.62, .5), (2.62, .95, .10), (2.42, 1.02, .05), (2.42, 2.72), (2.42, 2.72, 0, "brass"), (3.12, 2.72, .10), (3.30, 3.02, .10), (3.12, 3.14, 0, "shell"), (3.32, 3.34, .16),
                         (3.42, 4.85, .5), (2.98, 5.62, .45), (2.56, 5.74, .05), (2.5, 5.74, 0, "brass"), (2.68, 5.74, .05), (2.68, 5.98, .06), (2.42, 6.02, 0, "shell"), (2.38, 6.34, .10), (2.1, 6.34), (0, 6.34)], n=40, ms=1.2)
    H = [b.part()]
    hp = b.place(0, 4.12)
    H += [rim(rrect(5.5, 2.12, .72, 10, 3), hp, .30, .24, "brass", .09), plate(rrect(5.0, 1.62, .52, 10, 3), hp, .10, "dark", .04, .42, mids=2)]
    for sx in (-1, 1):
        ep = b.place(sx * 18.5, 4.10)
        H.append(plate(smile(1.25, .66, .25, 8, -1 if dead else 1), ep, .16, "glowT", .04, bs=1))
        # ear turbines and antenna
        e = V((sx * 3.18, 4.12, cz))
        H.append(Rev(e, [(1.0, -.2, 0, "shell"), (1.0, .16, .09), (.86, .22, .03), (.86, .22, 0, "brass"), (.86, .42, .07), (.62, .46, .05), (.58, .34, 0, "dark"), (.38, .34), (.38, .34, 0, "glowT"), (.34, .48, .06), (0, .50)], axis=(sx, 0, 0), n=26).part())
        H.append(tube([e + V((sx * .22, .85, -.1)), e + V((sx * .30, 1.8, -.2)), e + V((sx * .22, 2.7, -.3))], [.09, .05], "brass", n=6, seg=5))
        H.append(ball(e + V((sx * .22, 2.82, -.3)), .17, "glowA", n=3))
        H += seams(b, [sx * 62, sx * 122], 3.4, 5.4, k=3)
        P += [q for a in (sx * 60,) for q in (plate(rrect(.95, 1.1, .3, 2), b.place(a, 1.85), .05, "glowA", .02), rim(rrect(1.2, 1.35, .4, 2), b.place(a, 1.85), .16, .15, "brass", .04),
                                                beam(cyl(a, 1.25, 2.49, cz), cyl(a, 2.45, 2.49, cz), .07, .07, .02, "brass", side=cyl(a, 0, 1)))]
        for a in (sx * 36, sx * 86):
            P.append(beam(cyl(a, .6, 2.55, cz), cyl(a, 2.8, 2.55, cz), .42, .42, .10, "shell", .95, side=cyl(a, 0, 1)))
        P.append(tube([cyl(sx * 112, .4, 2.62, cz), cyl(sx * 112, 1.9, 2.75, cz), cyl(sx * 112, 2.5, 3.1, cz), cyl(sx * 112, 3.0, 3.5, cz), cyl(sx * 112, 4.6, 3.55, cz), cyl(sx * 112, 5.3, 2.9, cz)], [.15, .15], "brass", n=7, seg=14))
    H += [strip(b, a, 3.62, .8, .15)[0] for a in (-66, 66)]
    P += [plate(rrect(2.0, 1.78, .55, 4, 3), b.place(0, 1.72), .05, "dark", .02, .38), rim(rrect(2.36, 2.0, .7, 4, 3), b.place(0, 1.68), .20, .20, "brass", .06), plate(rrect(1.15, .16, .07, 3), b.place(0, 2.16), .15, "glowA", .02, bs=1), plate(rrect(.16, .16, .07, 1), b.place(16, 1.6), .17, "glowT", .02, bs=1), plate(rrect(.05, 1.4, .02, 1), b.place(0, 1.42), .13, "brass", .01, bs=1)]
    H += gdome((0, 6.34, cz), 2.12, 1.28, 14, 4, 3) + [finial((0, 7.55, cz), .62)]
    if dead:
        H = rot(H, (.35, 0, 1), -5, (0, 2.7, cz))
    bots = [("bot_1", cyl(-31, .6, 2.95), -20, 1), ("bot_2", cyl(4, .6, 2.85), 4, 1), ("bot_3", cyl(35, .6, 2.95), 24, 1)]
    return P + H, bots


def turbine_tower(dead=False):
    t = Rev((0, 0, 0), [(0, -4, 0, "dark", .6), (2.9, -4), (3.3, -.2, 0, None, .9), (3.3, -.2, 0, "shell", 1), (3.5, 0, .1), (3.5, 1.15, .22), (3.15, 1.3, .06), (3.05, 1.3, 0, "brass"), (3.2, 1.3, .05), (3.2, 1.58, .06), (2.85, 1.6, 0, "shell"),
                        (2.62, 5.3, .1), (2.62, 5.3, 0, "brass"), (3.1, 5.55, .1), (3.38, 5.85, .08), (3.38, 6.1, .07), (3.2, 6.1, 0, "shell"), (3.2, 6.32, .08), (2.15, 6.45, .05), (2.05, 9.5), (2.2, 13.1, .1),
                        (2.2, 13.1, 0, "brass"), (2.95, 13.5, .08), (2.95, 13.78, .07), (2.72, 13.8, 0, "shell"), (2.62, 14.35, .15), (1.9, 15.15, .4), (1.45, 15.3, .05), (1.4, 15.3, 0, "brass"), (1.55, 15.3, .04), (1.55, 15.5, .05), (1.2, 15.52, 0, "shell"), (.95, 16.0, .25), (0, 16.2)], n=42, ms=1.7)
    P = [t.part(), finial((0, 16.08, 0), .72)]
    c1, c2 = V((0, 10.0, 3.0)), cyl(38, 3.55, 3.18)
    P += housing(c1, Z, 2.95, 2.5) + housing(c2, cyl(38, 0, 1), 1.18, 1.0)
    # yoke that carries the big fan
    for sx in (-1, 1):
        P.append(beam((sx * 2.45, 6.2, 1.0), (sx * 2.95, 8.8, 1.75), .75, 1.3, .16, "shell", sub=1))
        P.append(beam((sx * 1.7, 6.2, 2.3), (sx * 1.95, 7.6, 2.55), .5, .9, .12, "brass"))
        P.append(tube([cyl(sx * 100, 6.2, 2.45), cyl(sx * 100, 9, 2.4), cyl(sx * 100, 12.4, 2.5), cyl(sx * 100, 13.4, 2.6)], [.17, .17], "brass", n=7, seg=8))
        for y in (7.6, 11.6):
            P.append(torus(cyl(sx * 100, y, 2.44), Y, .2, .08, "brass", .85, n=10, m=5))
        P += strip(t, sx * 68, 11.6, .42, 1.9, nc=1) + strip(t, sx * 68, 8.9, .42, 1.9, nc=1)
    P += [q for a in (-60, -20, 20, 60) for q in strip(t, a, 14.02, 1.0, .20, socket=False)]
    P += [q for a in (-88, -44, 0, 44, 88) for q in strip(t, a, .62, 1.3, .26)]
    P += [q for a in (-62, -14, 84) for q in (plate(rrect(.8, 1.55, .38, 1, 3), t.place(a, 3.5), .05, "glowT", .02, bs=1), rim(rrect(1.12, 1.9, .5, 1, 3), t.place(a, 3.5), .2, .18, "brass", .06))]
    P += seams(t, [-105, -82, -38, 10, 62, 105, 150], 1.7, 5.2, k=2) + seams(t, [-120, 120, 160], 6.5, 13.2, k=4) + seams(t, range(-157, 180, 45), .1, .95, k=1)
    # observation turret on the deck, small balcony rail
    P += lantern(cyl(-58, 6.25, 2.75), .78, 2.5) + railing(3.25, 6.28, -160, -84, 4, h=.6) + railing(3.25, 6.28, 58, 150, 5, h=.6, skip=(2,) if dead else ())
    P += badge(t.place(-38, 5.72), .5)
    for a in (-75, 100, 180):  # feet
        P.append(beam(cyl(a, -1.2, 3.3), cyl(a, 2.3, 2.95), .9, .8, .16, "shell", (.9, .86, .9), w1=.55, d1=.5, side=cyl(a, 0, 1)))
    if dead:
        P += seat(fan(8, "dark", "dark", (2,), (5,)), c1, Z, 2.72, 14) + seat(fan(8, "dark", "dark", (0, 4)), c2, cyl(38, 0, 1), 1.09)
    return P, [("rotor_1", c1, 0, 2.72), ("rotor_2", c2, 38, 1.09)]


def dome_lab(dead=False):
    d = Rev((0, 0, 0), [(0, -4, 0, "dark", .6), (2.7, -4), (3.1, -.1, 0, None, .9), (3.1, -.1, 0, "shell", 1), (3.42, .05, .1), (3.42, .85, .18), (3.12, 1.0, .06), (3.05, 1.0, 0, "dark"), (3.05, 1.42), (3.05, 1.42, 0, "brass"),
                        (3.42, 1.48, .06), (3.42, 1.80, .08), (3.15, 1.84, 0, "shell"), (3.1, 2.15, .12), (2.8, 2.2), (0, 2.2)], n=44)
    P = [d.part()] + gdome((0, 2.18, 0), 2.86, 2.75, 16, 5, 7, rr=.065)
    P += [Rev((0, 4.86, 0), [(.8, -.12), (.8, .10, .06), (.5, .22, .06), (.42, .45, .06), (0, .45)], "brass", 18).part(), finial((0, 5.25, 0), .55)]
    P += [q for a in (-100, -64, -32, 32, 64, 100) for q in strip(d, a, 1.21, 1.1, .20, socket=False)]
    P += seams(d, range(-165, 180, 30), .15, .72, k=1)
    # porch
    o = V((0, 0, 3.15))
    P += [rbox(o + V((0, .85, 0)), (2.1, 2.1, 1.0), .28, "shell", bs=2), rbox(o + V((0, 1.98, .02)), (2.3, .22, 1.2), .09, "brass"),
          plate(rrect(1.2, 1.45, .45, 2, 3), flat(o + V((0, .85, .5)), Z), .05, "dark", .03, .5), rim(rrect(1.5, 1.7, .55, 2, 3), flat(o + V((0, .85, .5)), Z), .18, .15, "brass", .05),
          plate(rrect(.8, .14, .06), flat(o + V((0, 1.35, .55)), Z), .05, "glowA", .02, bs=1)]
    # side tank with small dome, pipes
    for sx, r, h in ((1, .95, 2.5), (-1, .72, 3.3)):
        c = cyl(sx * 66, 0, 3.05)
        k = Rev(c, [(r * .9, -4, 0, "dark", .6), (r * .95, -.1, 0, None, .9), (r * .95, -.1, 0, "shell", 1), (r, 0, .05), (r, h * .62, .05), (r, h * .62, 0, "brass"), (r * 1.14, h * .62, .04), (r * 1.14, h * .72, .05), (r, h * .72, 0, "shell"), (r * .95, h * .85, .2), (r * .4, h, .15), (0, h)], n=22)
        P += [k.part(), finial(c + Y * h * .97, .36)] + strip(k, sx * 40, h * .36, r * .9, .2) + strip(k, sx * 95, h * .36, r * .9, .2)
        P.append(tube([c + V((0, h * .8, -.2)), c + V((sx * .1, h * 1.18, -.7)), cyl(sx * 80, h * 1.12, 2.6), cyl(sx * 88, 2.3, 2.6)], [.15, .15], "brass", n=7, seg=10))
        P.append(tube([cyl(sx * 24, .25, 3.45), cyl(sx * 36, .28, 3.62), cyl(sx * 48, .3, 3.5)], [.12, .12], "brass", n=6, seg=5))
    P += lamp(cyl(27, .95, 3.25), .9) + lamp(cyl(-27, .95, 3.25), .9)
    if not dead:  # dish
        P += [tube([(-.9, 4.6, -.9), (-1.0, 5.3, -1.0)], [.08, .08], "brass", n=6, seg=3)]
    return P, []


def spire(dead=False):
    s = Rev((0, 0, 0), [(0, -4, 0, "dark", .6), (1.5, -4), (1.6, -.1, 0, None, .9), (1.6, -.1, 0, "shell", 1), (1.75, 0, .08), (1.75, .9, .2), (1.4, 1.1, .06), (1.35, 1.1, 0, "brass"), (1.5, 1.1, .04), (1.5, 1.32, .05), (1.2, 1.35, 0, "shell"),
                        (1.02, 5.2, .05), (1.02, 5.2, 0, "brass"), (1.5, 5.7, .15), (1.72, 5.78, .06), (1.72, 6.0, .06), (1.6, 6.0, 0, "shell"), (1.6, 6.2, .06), (1.0, 6.25, .04), (.92, 6.3, 0, "dark"), (.92, 7.15), (1.1, 7.15, 0, "brass"), (1.32, 7.2, .05), (1.32, 7.42, .05), (1.1, 7.42, 0, "shell"),
                        (.86, 7.75, .1), (.72, 10.4, .05), (.72, 10.4, 0, "brass"), (1.12, 10.75, .1), (1.12, 10.95, .05), (1.0, 10.95, 0, "shell"), (1.02, 11.15, .05), (.62, 11.2, 0, "dark"), (.62, 11.85), (.72, 11.85, 0, "brass"), (.92, 11.9, .04), (.92, 12.05, .04), (.78, 12.05, 0, "shell"), (.72, 12.5, .2), (.25, 13.1, .2), (0, 13.15)], n=28, ms=1.6)
    P = [s.part(), finial((0, 13.0, 0), 1.35)]
    for a in range(-150, 181, 60):
        P.append(plate(rrect(.62, .55, .12, 1), s.place(a, 6.72), .07, "glowT", .03, bs=1))
        P.append(plate(rrect(.40, .42, .10, 1), s.place(a, 11.52), .06, "glowT", .03, bs=1))
    for a in (-70, 0, 70):
        P += strip(s, a, 3.4, .24, 2.2, nc=1) + strip(s, a, 9.1, .18, 1.5, nc=1)
    P += [q for a in (-80, -27, 27, 80) for q in strip(s, a, .48, .85, .2, nc=2)] + seams(s, [-125, -35, 35, 125], 1.45, 5.1) + seams(s, [-35, 35, 125], 7.8, 10.3)
    P += railing(1.55, 6.15, -120, 120, 7, h=.5)
    for a in range(0, 360, 90):
        P.append(beam(cyl(a + 45, .1, 1.6), cyl(a + 45, 2.6, 1.25), .42, .45, .1, "shell", (.9, .86, .9), w1=.26, d1=.3, side=cyl(a + 45, 0, 1)))
        P.append(tube([cyl(a + 45, 4.5, 1.0), cyl(a + 45, 5.0, 1.35), cyl(a + 45, 5.7, 1.6)], [.09, .07], "brass", n=5, seg=5))
    return P, []


def joint(c, r, w):
    """crane knuckle, lit on both faces"""
    out = []
    for sg in (-1, 1):
        out.append(Rev(c, [(r, -.02), (r, w * .36, .06, "brass"), (r * .82, w * .5, .05), (r * .60, w * .5, .03), (r * .56, w * .40, 0, "dark"), (r * .44, w * .40), (r * .44, w * .40, 0, "glowT"), (r * .36, w * .54, .05), (0, w * .56)], "brass", 24, (0, 0, sg)).part())
    return out


def crane(dead=False):
    b = Rev((0, 0, 0), [(0, -4, 0, "dark", .6), (1.3, -4), (1.45, -.1, 0, None, .9), (1.45, -.1, 0, "shell", 1), (1.7, 0, .08), (1.7, .7, .18), (1.35, .85, .05), (1.35, .85, 0, "brass"), (1.48, .85, .05), (1.48, 1.1, .06), (1.2, 1.12, 0, "dark"), (1.2, 1.35), (1.2, 1.35, 0, "shell"), (1.42, 1.4, .06), (1.42, 1.85, .14), (.95, 2.1, .1), (0, 2.1)], n=34)
    P = [b.part()] + [q for a in range(-144, 181, 72) for q in strip(b, a, .38, .9, .2, nc=2)]
    e, h = V((-.55, 5.9, 0)), V((3.5, 7.9, 0))
    d = (h - e).normalized()
    P += [beam((0, 1.8, 0), e, 1.15, 1.0, .20, "shell", w1=.85, d1=.8, sub=3), beam((.02, 1.9, 0), (-.42, 5.0, 0), .5, 1.12, .08, "dark", w1=.36, d1=.92, sub=2),
          beam((0, 1.95, 0), (-.08, 2.5, 0), 1.3, 1.16, .12, "brass"), beam((-.38, 4.4, 0), (-.46, 4.8, 0), 1.08, 1.02, .10, "brass")]
    P += joint(e, .86, 1.35) + joint(h, .66, 1.1)
    P += [beam(e + d * .5, h, 1.0, .82, .18, "shell", w1=.66, d1=.62, sub=3), beam(e + d * 1.3, h - d * 1.0, .42, .96, .07, "dark", w1=.28, d1=.76, sub=2),
          beam(e + d * .75, e + d * 1.15, 1.08, .95, .10, "brass"), beam(h - d * .95, h - d * .65, .84, .78, .08, "brass")]
    P += [tube([(1.02, 2.0, 0), (.55, 4.0, 0)], [.17, .17], "dark", n=8, seg=3), tube([(.6, 3.8, 0), e + d * 1.6 + V((0, -.42, 0))], [.10, .10], "brass", n=8, seg=3), ball(e + d * 1.6 + V((0, -.42, 0)), .2, "brass", n=3), ball((1.02, 2.0, 0), .26, "brass", n=3)]
    P.append(tube([e + V((.1, .8, 0)), e + d * 1.8 + V((-.25, .95, 0)), h + V((-.5, .75, 0)), h + V((-.1, .5, 0))], [.07, .07], "brass", n=6, seg=9))
    # hanging claw
    for sx in (-.22, .22):
        P.append(tube([h + V((sx, -.3, 0)), h + V((sx, -1.75, 0))], [.055, .055], "dark", n=6, seg=3))
    c = h + V((0, -1.75, 0))
    P.append(Rev(c, [(0, .22), (.42, .22, .06), (.42, 0, .06), (.24, -.08, .04), (.22, -.30, 0, "dark"), (.22, -.5, 0, "brass"), (.46, -.52, .06), (.50, -.82, .12), (.22, -1.0, .08), (0, -1.0)], "brass", 18).part())
    for a in (90, 210, 330):
        q = lambda r, y: c + cyl(a, y, r)
        P.append(tube([q(.34, -.72), q(.92, -.88), q(1.02, -1.42), q(.72, -1.9), q(.30, -2.1)], [.17, .19, .17, .13, .05], "brass", n=6, seg=9, sq=.8))
        P.append(ball(q(.92, -.98), .21, "brass", .85, n=2))
    return P, []


def tower_far(c, r, h, kind, tint=1):
    """distant tower: a dozen rings, few sides"""
    c = V(c)
    p = [(r * 1.25, -6, 0, "shell", tup(tint)), (r * 1.2, h * .10), (r, h * .13), (r * .88, h * .50), (r * 1.18, h * .54, 0, "brass"), (r * 1.18, h * .57), (r * .8, h * .58, 0, "glowT"), (r * .8, h * .62, 0, "shell"), (r * .95, h * .63)]
    if kind == 0:
        p += [(r * .85, h * .80), (r * 1.0, h * .82, 0, "brass"), (r * 1.0, h * .84, 0, "shell"), (r * .55, h * .92), (r * .08, h * .95, 0, "brass"), (0, h * 1.05)]
    elif kind == 1:
        p += [(r * .95, h * .72), (r * 1.1, h * .73, 0, "brass"), (r * 1.1, h * .76, 0, "glass"), (r * .85, h * .86), (r * .45, h * .93), (r * .08, h * .95, 0, "brass"), (0, h * 1.04)]
    else:
        p += [(r * .6, h * .78), (r * .8, h * .79, 0, "brass"), (r * .8, h * .81, 0, "glowT"), (r * .6, h * .83, 0, "shell"), (r * .35, h * .92), (0, h * 1.05)]
    return front(Rev(c, p, n=9, ms=99).part())


def front(p):
    """far things lose their backs"""
    keep = [i for i, q in enumerate(p.f) if (p.v[q[1]] - p.v[q[0]]).cross(p.v[q[2]] - p.v[q[0]]).normalized().z > -.45]
    p.f, p.fm = [p.f[i] for i in keep], [p.fm[i] for i in keep]
    return p


def far_house(o, axis, R):
    return [Rev(o, [(R, -R * .8), (R, 0, 0, "brass"), (R * 1.15, 0), (R * 1.15, R * .15), (R * .95, R * .15, 0, "dark"), (R * .95, 0), (0, 0)], "shell", 14, axis, ms=99).part()]


def viaduct(x0, x1, y, z, arches):
    out = [beam((x0, y, z), (x1, y, z), 1.0, 1.4, 0, "shell", .92), beam((x0, y + .6, z), (x1, y + .6, z), .25, 1.7, 0, "brass")]
    for i in range(arches + 1):
        x = x0 + (x1 - x0) * i / arches
        out.append(beam((x, -6, z), (x, y, z), .8, 1.0, 0, "shell", .8))
    return out


def skyline(which):
    T = [(-20, 1.7, 13, 0), (-16, 2.6, 19, 1), (-11.5, 1.6, 15, 2), (-6.5, 3.0, 22.8, 0), (-1.2, 1.8, 14, 1), (3.5, 2.3, 18, 2), (9.5, 3.1, 17, 1), (14.5, 1.6, 20, 2), (19.2, 2.1, 12, 1)] if which == "a" else \
        [(-19.6, 2.3, 15, 1), (-14.4, 1.5, 21, 2), (-9.4, 2.9, 14, 1), (-4.0, 1.7, 17.5, 0), (1.6, 2.4, 12, 1), (6.6, 3.0, 20.5, 0), (11.6, 1.6, 23, 2), (16.0, 2.5, 13, 1), (20.6, 1.5, 17, 0)]
    P, rnd = [], random.Random(5 if which == "a" else 9)
    for x, r, h, k in T:
        P.append(tower_far((x, 0, rnd.uniform(-2.5, 2.5)), r, h, k, .86 + .14 * rnd.random()))
    P += viaduct(-20, -8, 6.2, 2.2, 4) + viaduct(4, 20, 5.2, 2.4, 5) if which == "a" else viaduct(-14, 6, 6.6, 2.2, 6)
    E = []
    for i, (x, y, z, R) in enumerate(((-6.5, 16.6, 3.3, 2.7), (9.5, 9.2, 3.6, 2.2)) if which == "a" else ((6.6, 14.6, 3.4, 2.7), (-9.4, 7.8, 3.5, 2.1))):
        P += far_house((x, y, z), Z, R)
        E.append((f"rotor_{i + 1}", V((x, y, z + .08)), 0, R * .9))
    for x, r, h, k in T[1::2]:  # low domes between the towers
        x += 2.6
        P.append(front(Rev((x, 0, 3), [(2.4, -6), (2.4, 3.0), (2.4, 3.0, 0, "brass"), (2.6, 3.0), (2.6, 3.4, 0, "glass"), (2.0, 4.6), (1.0, 5.3), (0, 5.5)], "shell", 9, ms=99, tint=.9).part()))
    return P, E


def polar(cx, cy, z, sg=1):
    """placement on the face of an arch: s = arc length at R0, v = radius offset"""
    return lambda R0, a: (lambda u, v, h: V((cx + (R0 + v) * math.sin(a + u / R0), cy + (R0 + v) * math.cos(a + u / R0), z + sg * h)))


def arcblock(cx, cy, r0, r1, a0, a1, z0, z1, b, mat, tint=1, sub=1, jit=0):
    """bent rounded block of an arch; angles in degrees from the crown, + toward +X"""
    rm, w = (r0 + r1) / 2, math.radians(a1 - a0)
    am = math.radians((a0 + a1) / 2)

    def fn(p):
        a, r = am + p.x / rm, rm + p.y
        return (cx + r * math.sin(a), cy + r * math.cos(a), (z0 + z1) / 2 + p.z)
    return rbox((0, 0, 0), (rm * w, r1 - r0, z1 - z0), b, mat, tint, (sub, 0, 0), fn)


def city_gate(dead=False):
    P, cy = [], 3.3
    n = 11
    for i in range(n):
        a0, a1 = -90 + 180 * i / n + .7, -90 + 180 * (i + 1) / n - .7
        P.append(arcblock(0, cy, 6.35, 8.7, a0, a1, -1.6, 1.6, .16, "shell", .97 if i % 2 else 1, 1))
        if i != n // 2:
            pl = polar(0, cy, 1.6)(7.5, math.radians((a0 + a1) / 2))
            P += [plate(rrect(1.45, .42, .18, 3), pl, .08, "glowT", .04, bs=1), rim(rrect(1.75, .72, .3, 3), pl, .16, .12, "brass", .04)]
    P.append(arcblock(0, cy, 6.55, 8.5, -90, 90, -1.45, 1.45, .05, "dark", .7, 16))
    for r0, r1, z, m in ((6.15, 6.5, 1.85, "brass"), (8.6, 8.98, 1.85, "brass")):
        P.append(arcblock(0, cy, r0, r1, -90, 90, -z, z, .08, m, 1, 20))
    # turbine crown
    c = V((0, 12.55, 1.85))
    P += housing(c, Z, 1.85, 1.9)
    crown = Rev((0, 0, -1.0), [(2.2, 9.6), (2.2, 13.2), (2.2, 13.2, 0, "brass"), (2.5, 13.3, .05), (2.5, 13.55, .06), (2.2, 13.6, 0, "shell"), (1.9, 14.3, .3), (1.0, 14.9, .2), (.95, 14.9, 0, "brass"), (.95, 15.1, .04), (0, 15.15)], n=30, ms=2)
    P += [crown.part(), finial((0, 15.05, -1.0), .78)]
    for sx in (-1, 1):
        S = []
        S += [rbox((7.55, 1.6, 0), (2.5, 3.4, 3.5), .28, "shell", bs=2), rbox((7.55, 3.3, 0), (2.85, .42, 3.8), .14, "brass"), rbox((7.55, .1, 0), (2.9, .7, 3.9), .18, "shell", .9), rbox((7.55, -2.2, 0), (2.5, 4.4, 3.4), .1, "dark", .6)]
        pl = flat((7.55, 1.75, 1.75), Z)
        S += [plate(rrect(1.0, 1.7, .3, 2), pl, .08, "glowT", .04, bs=1), rim(rrect(1.35, 2.05, .42, 2), pl, .18, .14, "brass", .05)]
        t = Rev((10.6, 0, 0), [(0, -4, 0, "dark", .6), (2.1, -4), (2.2, 0, 0, None, .9), (2.2, 0, 0, "shell", 1), (2.35, .1, .1), (2.35, 1.2, .2), (2.05, 1.4, .06), (1.95, 6.6), (1.95, 6.6, 0, "brass"), (2.35, 6.9, .08), (2.35, 7.2, .07), (2.1, 7.2, 0, "shell"), (2.1, 7.5, .06), (1.65, 7.55, .04), (1.6, 9.7), (1.6, 9.7, 0, "brass"), (1.92, 9.85, .06), (1.92, 10.1, .06),
                              (1.7, 10.1, 0, "shell"), (1.6, 10.7, .3), (.8, 11.5, .3), (0, 11.7)], n=28, ms=1.9)
        S += [t.part(), finial((10.6, 11.5, 0), .95)]
        for a in (-50, 0, 50):
            S += strip(t, a, 4.2, .4, 3.0, nc=1) + strip(t, a, 8.6, .34, 1.3, nc=1)
        S += [q for a in (-60, 0, 60) for q in strip(t, a, .65, 1.2, .24)]
        S += [arcblock(0, cy, 8.4, 8.4 + 2.2, 62, 74, -.9, .9, .12, "shell", .92)]
        S += lantern(V((5.9, 9.9, 0)), .85, 2.9) + [Rev((5.9, 0, 0), [(1.0, 8.6), (1.12, 9.8, .05), (0, 9.8)], n=20, tint=.95).part()]
        S += lamp((8.35, 3.5, 1.35), 1.2)
        P += S if sx > 0 else mirror(S)
    P += badge(flat((0, 10.45, 1.8), Z), .55)
    return P, [("rotor_1", c, 0, 1.7)]


def rotor():
    return fan(8), []


def citizen():
    global LOD
    head = ball((0, 0, 0), 1, "shell", n=5)

    def hs(p, k=0):
        d = V(p).normalized()
        q = 2.6
        f = (abs(d.x) ** q + abs(d.y) ** q + abs(d.z) ** q) ** (-1 / q)
        d = d * f
        return V((d.x * (.335 + k), .755 + d.y * (.27 + k), d.z * (.29 + k)))
    P = [head.map(hs)]

    def face(u, v, h):
        x, y = u, v
        lx, ly = min(.99, abs(x) / .335), min(.99, abs(y) / .27)
        z = .29 * max(.05, 1 - lx ** 2.6 - ly ** 2.6) ** (1 / 2.6)
        return V((x, .745 + y, z + h))
    P += [plate(rrect(.50, .31, .13, 2), face, .018, "dark", .012, .32, mids=1, bs=1)]
    for sx in (-1, 1):
        P.append(plate(smile(.145, .085, .036, 5), lambda u, v, h, sx=sx: face(u + sx * .115, v + .005, h), .030, "glowT", .005, bs=1))
        P.append(Rev((sx * .31, .75, 0), [(.115, -.03), (.115, .05, .02), (.07, .065, .01), (.07, .065, 0, "glowT"), (0, .075)], "brass", 12, (sx, 0, 0), bs=1).part())
        P.append(tube([(sx * .10, .26, 0), (sx * .11, .12, 0)], [.06, .055], "dark", n=6, seg=2, k=0))
        P.append(ball((sx * .115, .065, .03), (.085, .068, .12), "shell", n=2))
    P.append(tube([(0, 1.0, .04), (.02, 1.09, .0), (.09, 1.085, -.03)], [.035, .032, .03], "brass", n=5, seg=5))
    P.append(ball((0, .365, 0), (.185, .185, .155), "shell", n=4))
    P.append(torus((0, .50, 0), Y, .10, .035, "brass", n=10, m=4))
    P.append(Rev((0, .385, .125), [(.062, -.02), (.055, .035, .01), (0, .04)], "glowT", 9, Z, bs=1).part())
    arms = []
    for nm, sx in (("armL", 1), ("armR", -1)):
        pv = V((sx * .185, .44, 0))
        arms.append((nm, pv, [ball(pv, .058, "shell", n=2), tube([pv, pv + V((sx * .09, -.13, .02)), pv + V((sx * .20, -.23, .05))], [.045, .05], "shell", n=6, seg=4), ball(pv + V((sx * .21, -.25, .055)), .068, "shell", n=2)]))
    return P, [], arms


# ---------------------------------------------------------------- swarm
def shade(p, lo=.36, hi=.92, k=(.95, .82, 1.0)):
    """fake sheen: tops lighter, undersides deep violet"""
    ns = [V() for _ in p.v]
    for q in p.f:
        n = (p.v[q[1]] - p.v[q[0]]).cross(p.v[q[2]] - p.v[q[0]])
        for i in q:
            ns[i] += n
    for i, n in enumerate(ns):
        n = n.normalized() if n.length > 1e-9 else Y
        w = lo + (hi - lo) * (.5 + .5 * n.y) ** 1.1
        p.vt[i] = tuple(min(1, a * w * c) for a, c in zip(p.vt[i], k))
    return p


def _geodesic(f):
    g = (1 + 5 ** .5) / 2
    vs = [V(p).normalized() for p in ((-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1))]
    fs = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(f):
        mid, nf = {}, []

        def md(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                mid[k] = len(vs)
                vs.append((vs[a] + vs[b]).normalized())
            return mid[k]
        for a, b, c in fs:
            d, e, h = md(a, b), md(b, c), md(c, a)
            nf += [(a, d, h), (b, e, d), (c, h, e), (d, e, h)]
        fs = nf
    cells = []
    for i, c in enumerate(vs):
        x, y, z = frame(c)
        ring = [sum((vs[k] for k in t), V()).normalized() for t in fs if i in t]
        cells.append((c, sorted(ring, key=lambda p: math.atan2(p.dot(y), p.dot(x)))))
    return cells


CELLS = [_geodesic(0), _geodesic(1)]
_R = Matrix.Rotation(.5, 3, V((1, .3, .7)))


def egg(c, r, up=Y, big=None, cut=-.45, collar=True, seed=0, skin="bio"):
    """glowing cells swelling through a dark membrane, in a fleshy collar"""
    big = r > .75 if big is None else big
    c, (x, y, z) = V(c), frame(up)
    turn = Matrix.Rotation(seed * 1.7, 3, "Z")

    def at(d, k):
        d = turn @ d
        w = 1 - .16 * d.z
        return c + (x * d.x * w + y * d.y * w + z * d.z * 1.28) * r * k
    v, f, tint = [], [], []
    for cc, ring in CELLS[1 if big else 0]:
        cc = _R @ cc
        if cc.z < cut:
            continue
        ring = [_R @ p for p in ring]
        b, m = len(v), len(ring)
        rich = r > .85
        v += [at(cc.lerp(p, .88).normalized(), .975 if rich else 1.0) for p in ring] + ([at(cc.lerp(p, .66).normalized(), 1.04) for p in ring] if rich else []) + [at(cc, 1.075)]
        tint += [(.42, .22, .75)] * m + ([(.85, .8, .95)] * m if rich else []) + [(1, 1, 1)]
        for i in range(m):
            k = (i + 1) % m
            f += [(b + i, b + k, b + m + k, b + m + i), (b + m + i, b + m + k, b + 2 * m)] if rich else [(b + i, b + k, b + m)]
    out = [Part(v, f, "bioGlow", tint, c)]
    core = ball((0, 0, 0), 1, skin, .5, n=4 if r > .7 else 3).map(lambda p: at(p.normalized(), .985 if r > .85 else .955))
    core.keep = True
    out.append(core)
    if collar:
        rnd, m = random.Random(seed), 12 if big else 9
        ring = []
        for i in range(m):
            a = 2 * PI * i / m
            q = r * (.98 + .10 * rnd.random())
            ring.append(c + (x * math.cos(a) + y * math.sin(a)) * q + z * r * (-.42 + .16 * rnd.random()))
        n, v, f = 6, [], []
        for i in range(m):
            t = (ring[(i + 1) % m] - ring[i - 1]).normalized()
            o = (ring[i] - c - z * (ring[i] - c).dot(z)).normalized()
            w, rr = t.cross(o), r * (.24 + .10 * rnd.random())
            v += [ring[i] + o * math.cos(2 * PI * j / n) * rr + w * math.sin(2 * PI * j / n) * rr for j in range(n)]
        for i in range(m):
            for j in range(n):
                k, l = (i + 1) % m, (j + 1) % n
                f.append((i * n + j, k * n + j, k * n + l, i * n + l))
        out.append(shade(Part(v, f, "bio", 1, c)))
    return out


def tendril(pts, rad, seed=0, n=7, mat="bio", lump=.20, k=0, seg=None, tint=1):
    """fleshy tube with swelling knots"""
    if k:
        pts = resample(chaikin(pts, k), seg)
    m = len(pts)
    rr = [pick(rad, i / (m - 1)) * (1 + lump * math.sin(i * 1.35 + seed * 2.1) + lump * .6 * math.sin(i * .57 + seed)) for i in range(m)]
    return shade(tube(pts, rr, mat, tint, n=n, k=0))


def crack(pts, r, seed=0):
    """jagged glowing vein"""
    rnd = random.Random(seed)
    q = [V(p) for p in pts]
    q = resample(q, len(q) * 2)
    q = [p + V((rnd.uniform(-1, 1), rnd.uniform(-.5, .5), 0)) * r * (1.6 if 0 < i < len(q) - 1 else 0) for i, p in enumerate(q)]
    return tube(q, [r * .3, r, r * .8, r * 1.1, r * .2], "bioGlow", (1, .85, 1), n=4, k=0)


class Crawler:
    """Lays tendrils on a finished building: (angle, height) paths are ray cast onto it, then lifted over the gaps."""

    def __init__(s, parts, cz=0, far=14):
        v, f = [], []
        for p in parts:
            b = len(v)
            v += p.v
            f += [tuple(i + b for i in q) for q in p.f]
        s.t, s.cz, s.far = BVHTree.FromPolygons(v, f), cz, far

    def hit(s, a, y, pad=0):
        d = cyl(a, 0, 1)
        o = V((0, y, s.cz)) + d * s.far
        h = s.t.ray_cast(o, -d, s.far)
        return (s.far - h[3] if h[0] is not None else .15) + pad

    def path(s, ctrl, r, step=.72, bridge=6, lift=.40):
        q = chaikin([V((a, y)) for a, y in ctrl], 3)
        w = [V((math.radians(p.x) * 3.0, p.y)) for p in q]   # metric for even sampling
        m = max(5, int(sum((b - a).length for a, b in zip(w, w[1:])) / step))
        w = resample(w, m)
        ang, ys = [math.degrees(p.x / 3.0) for p in w], [p.y for p in w]
        R = [s.hit(a, y) for a, y in zip(ang, ys)]
        base = list(R)
        for _ in range(bridge):
            R = [max(R[i], (R[max(i - 1, 0)] + R[min(i + 1, m - 1)]) / 2 - .015) for i in range(m)]
        for _ in range(2):
            R = [max(base[i], (R[max(i - 1, 0)] + R[i] * 2 + R[min(i + 1, m - 1)]) / 4) for i in range(m)]
        return [cyl(a, y, e + pick(r, i / (m - 1)) * lift, s.cz) for i, (a, y, e) in enumerate(zip(ang, ys, R))]

    def grow(s, ctrl, r, seed=0, n=7, twin=True, **k):
        """main vein plus a thinner one winding round it"""
        q = s.path(ctrl, r, **k)
        out = [tendril(q, r, seed, n)]
        if twin:
            w = []
            for i, p in enumerate(q):
                t = (q[min(i + 1, len(q) - 1)] - q[max(i - 1, 0)]).normalized()
                o = V((p.x, 0, p.z - s.cz)).normalized()
                a = i * .62 + seed
                w.append(p + (t.cross(o) * math.cos(a) * 1.25 + o * (.35 + .75 * math.sin(a))) * pick(r, i / (len(q) - 1)) * 1.02)
            out.append(tendril(w[1:], [r[0] * .08] + [e * .44 for e in r], seed + 5, 5, lump=.25))
        return out

    def egg(s, a, y, r, up=.35, seed=0, sink=.25, **k):
        p = cyl(a, y, s.hit(a, y) + r * sink, s.cz)
        return egg(p, r, cyl(a, up, 1), seed=seed, **k)

    def drip(s, a, y, l, r, seed=0):
        """slime hanging off a ledge"""
        o = cyl(a, y, s.hit(a, y), s.cz)
        out = cyl(a, 0, 1)
        pts = [o - out * .3 + Y * .08, o + out * r * .5, o + out * r * .7 - Y * l * .5, o + out * r * .5 - Y * l]
        return tendril(pts, [r, r * .95, r * .45, r * .62], seed, 6, lump=.05, k=2, seg=7)


def web(o, axis, R, angles, knot=(-.2, .15), r=.16, links=((0, .55), (2, .62), (3, .45)), seed=0):
    """flesh stretched over a fan housing: strands run from the rim to an off-centre knot, tied by sagging links"""
    x, y, zz = frame(axis)
    P = lambda u, v, h: V(o) + (x * u + y * v + zz * h) * R
    c, out, mid = P(*knot, .22), [], []
    for i, t in enumerate(angles):
        ca, sa = math.cos(math.radians(t)), math.sin(math.radians(t))
        e, q = P(1.13 * ca, 1.13 * sa, .24), P(1.27 * ca, 1.27 * sa, -.05)
        m = e.lerp(c, .5) - Y * .05 * R
        mid.append((e, m))
        out.append(tendril([q, e, e.lerp(m, .6), m, m.lerp(c, .6), c], [r * 1.7, r * 1.6, r * .75, r * .55, r * .7, r * 1.25], seed + i, 6, lump=.08, k=2, seg=11))
    for i, w in links:
        (e0, m0), (e1, m1) = mid[i], mid[(i + 1) % len(mid)]
        a, b = e0.lerp(m0, w * 1.6), e1.lerp(m1, w * 1.6)
        out.append(tendril([a, a.lerp(b, .5).lerp(c, .22), b], [r * .8, r * .36, r * .8], seed + i, 5, lump=.05, k=2, seg=7))
    out.append(shade(ball(c, (r * 1.9, r * 1.7, r * 1.4), "bio", n=3)))
    return out


def house_x():
    P, E = house(True)
    kill(P)
    c = Crawler([p for p in P if len(p.v) > 40], cz=-.6)
    G = [*c.grow([(-150, -7), (-120, -3.4), (-88, -.6), (-60, 2.0), (-46, 4.6), (-20, 6.1), (25, 6.9), (80, 6.6)], [.62, .55, .50, .42, .34, .24, .08], 1, 8),
         *c.grow([(95, -8), (70, -4.2), (52, -1.6), (64, 1.0), (84, 3.2), (66, 5.4), (30, 6.0), (-10, 7.2)], [.60, .52, .50, .44, .36, .28, .08], 2, 8),
         *c.grow([(-52, -7.5), (-38, -3.6), (-22, -1.4), (-30, .6), (-62, .9), (-96, 1.4)], [.50, .44, .40, .36, .28, .10], 3),
         *c.grow([(38, -8.5), (20, -5), (30, -2.6), (12, -.9), (22, .72), (52, 1.0)], [.46, .42, .36, .34, .26, .08], 4),
         *c.grow([(66, 2.6), (44, 3.0), (18, 3.25), (-10, 2.95), (-34, 3.1), (-58, 2.8)], [.34, .28, .24, .20, .20, .07], 5),
         *c.grow([(-52, 5.5), (-30, 5.05), (-14, 4.4), (2, 3.6), (10, 3.0)], [.30, .22, .17, .15, .06], 6, 6),
         *c.grow([(60, 5.6), (38, 4.9), (28, 4.2), (32, 3.3)], [.30, .22, .16, .05], 7, 6),
         *c.grow([(120, -1.5), (104, 1.4), (118, 3.6), (100, 5.6), (60, 6.7)], [.42, .38, .32, .26, .08], 8, 6, twin=False),
         *c.grow([(-130, 0), (-104, 2.6), (-112, 4.6), (-86, 5.8), (-40, 7.0)], [.44, .36, .32, .26, .08], 9, 6, twin=False)]
    # free loops
    G += [tendril([cyl(70, -.2, 4.1), cyl(74, 1.6, 5.0), cyl(66, 3.8, 4.4, -.6), cyl(60, 4.9, 3.0, -.8)], [.40, .30, .24, .28], 11, 7, k=3, seg=12),
          tendril([cyl(-74, .2, 3.9), cyl(-70, 2.3, 4.7), cyl(-76, 4.6, 4.0, -.8), cyl(-60, 5.9, 2.4, -.8)], [.42, .30, .24, .26], 12, 7, k=3, seg=12)]
    for i, (a, y, l, r) in enumerate(((-68, .5, 2.4, .26), (-14, .55, 1.5, .19), (34, .5, 2.7, .25), (58, .5, 1.3, .17), (-40, .5, 1.1, .15), (92, .5, 2.0, .22))):
        G.append(c.drip(a, y, l, r, i))
    vis = Rev((0, 0, -1.0), [(3.34, 3), (3.44, 5.4)], n=60)
    for i, q in enumerate(([(-2.1, .55), (-1.2, .10), (-.5, .25), (.2, -.35), (1.0, -.10)], [(-.5, .25), (-.1, .72)], [(.2, -.35), (.35, -.72)])):
        G += rot([crack([vis.place(0, 4.12)(u, v, .13) for u, v in q], .05, i)], (.35, 0, 1), -5, (0, 2.7, -1.0))
    G += c.egg(48, 5.75, .95, .8, 1, .3) + c.egg(-34, 6.0, .72, .9, 2, .35, big=True) + c.egg(74, 1.5, .60, .6, 3) + c.egg(-82, 1.3, .78, .5, 4) + c.egg(-54, -1.7, .55, .2, 5) + c.egg(16, -2.1, .46, .1, 6)
    G += egg((1.25, .95, 2.75), .52, (.1, 1, .2), seed=7) + egg((.55, .85, 3.05), .34, (0, 1, .3), seed=8) + egg((-1.6, .9, 2.6), .38, (-.2, 1, .2), seed=9)
    return P + G, []


def turbine_tower_x():
    P, E = turbine_tower(True)
    kill(P)
    c = Crawler([p for p in P if len(p.v) > 40])
    c1, c2, ax2 = E[0][1], E[1][1], cyl(38, 0, 1)
    G = [*c.grow([(-140, -3), (-104, .4), (-56, 2.2), (-44, 4.6), (-78, 7.0), (-92, 9.6), (-58, 12.2), (-22, 13.9), (40, 15.0)], [.78, .70, .60, .54, .50, .44, .38, .28, .08], 1, 8),
         *c.grow([(150, -3), (112, .8), (70, 2.2), (78, 5.0), (108, 7.4), (84, 10.4), (62, 12.8), (14, 14.6), (-40, 15.4)], [.74, .66, .58, .50, .46, .40, .32, .24, .08], 2, 8),
         *c.grow([(-30, -3), (-22, .6), (-8, 2.6), (-24, 4.8), (4, 6.3), (30, 6.5), (62, 7.4)], [.62, .54, .46, .42, .38, .30, .10], 3, 8),
         *c.grow([(60, -3), (52, .4), (70, 1.9), (66, 4.8), (44, 5.8), (14, 5.5), (-20, 5.9)], [.56, .50, .42, .38, .32, .26, .08], 4),
         *c.grow([(-150, 2), (-118, 5), (-108, 8.5), (-124, 11.5), (-90, 14)], [.55, .50, .44, .36, .10], 5, 6, twin=False),
         *c.grow([(150, 3), (120, 6.2), (112, 9.4), (126, 12), (96, 14.4)], [.52, .46, .40, .34, .10], 6, 6, twin=False),
         *c.grow([(-95, 1.5), (-50, 1.2), (-10, .9), (30, 1.1), (75, .8)], [.42, .34, .30, .28, .08], 7)]
    # flesh hugging the ring itself
    x, y, z = frame(Z)
    ring = lambda a, k, h: c1 + (x * math.cos(math.radians(a)) + y * math.sin(math.radians(a))) * 2.95 * k + z * h
    G.append(tendril([ring(200 - 14 * i, 1.16 + .05 * math.sin(i * 1.3), .28 + .12 * math.sin(i * .9)) for i in range(15)], [.30, .46, .42, .34, .12], 8, 8))
    G.append(tendril([ring(250 + 13 * i, 1.16 + .05 * math.sin(i * 1.1), .26 + .1 * math.cos(i)) for i in range(10)], [.14, .36, .42, .16], 9, 7))
    G += web(c1, Z, 2.95, (150, 98, 38, -18, -75, 212), (-.16, .20), .17, ((0, .5), (1, .6), (2, .42), (4, .55)), 3) + egg(c1 + V((-.47, .59, .75)), .5, (0, .3, 1), seed=11, collar=False)
    G += web(c2, ax2, 1.18, (140, 70, 5, -70, 215), (.15, .1), .105, ((0, .5), (2, .5)), 9)
    G += [tendril([cyl(-72, 5.9, 3.3), cyl(-60, 8.4, 5.0), cyl(-48, 11.5, 4.6), cyl(-32, 12.6, 3.3)], [.46, .34, .28, .34], 12, 8, k=3, seg=14),
          tendril([cyl(80, 13.6, 2.8), cyl(74, 14.4, 4.2), cyl(66, 11.6, 4.9), cyl(56, 8.6, 4.2), cyl(60, 6.2, 3.2)], [.36, .28, .26, .30, .36], 13, 8, k=3, seg=14)]
    for i, (a, yy, l, r) in enumerate(((-50, 5.95, 2.0, .24), (18, 5.95, 1.6, .20), (100, 5.95, 2.4, .26), (-20, 13.62, 1.0, .18))):
        G.append(c.drip(a, yy, l, r, i))
    G += c.egg(26, 14.5, 1.15, .9, 1, .3) + c.egg(-50, 14.2, .78, .8, 2, .3) + c.egg(-64, 7.0, .85, .5, 3, .1) + c.egg(62, 6.75, .72, .6, 4, .2) + c.egg(-34, 2.2, .82, .4, 5) + c.egg(8, 1.6, .56, .5, 6) + c.egg(78, 2.6, .60, .4, 7)
    G += egg(ring(-48, 1.12, .35), .52, (.5, .2, 1), seed=8) + egg(ring(212, 1.14, .35), .44, (-.5, .1, 1), seed=9)
    return P + G, []


def dome_lab_x():
    P, E = dome_lab(True)
    kill(P)
    c = Crawler([p for p in P if len(p.v) > 40])
    G = [*c.grow([(-130, -3), (-98, .4), (-66, 1.6), (-44, 3.0), (-20, 4.1), (30, 4.7)], [.62, .55, .46, .38, .28, .08], 1, 8),
         *c.grow([(120, -3), (92, .6), (60, 1.9), (40, 3.2), (6, 3.9), (-50, 4.6)], [.62, .54, .46, .36, .28, .08], 2, 8),
         *c.grow([(-60, -3), (-40, .2), (-22, 1.5), (-30, 2.5), (-4, 3.0), (30, 2.5), (52, 1.4)], [.52, .46, .38, .34, .28, .24, .08], 3),
         *c.grow([(44, -3), (32, .2), (18, 1.7), (20, 2.9), (-10, 4.6)], [.50, .42, .34, .28, .08], 4),
         *c.grow([(-160, .5), (-120, 2.4), (-86, 3.4), (-60, 4.5)], [.48, .40, .30, .08], 5, 6, twin=False),
         *c.grow([(165, .5), (128, 2.2), (92, 3.0), (66, 4.4)], [.46, .38, .30, .08], 6, 6, twin=False),
         tendril([cyl(-60, .4, 4.0), cyl(-58, 3.2, 4.9), cyl(-40, 4.9, 3.4), cyl(-16, 5.0, 1.2)], [.42, .30, .26, .30], 7, 8, k=3, seg=13),
         tendril([cyl(84, .4, 3.9), cyl(78, 2.6, 4.7), cyl(60, 4.2, 3.3), cyl(40, 4.6, 1.6)], [.38, .28, .22, .26], 8, 7, k=3, seg=12)]
    for i, (a, y, l, r) in enumerate(((-34, 1.66, 1.4, .20), (38, 1.66, 1.2, .18), (74, 1.66, 1.5, .2))):
        G.append(c.drip(a, y, l, r, i))
    G += c.egg(16, 4.35, .92, 1.1, 1, .25) + c.egg(-52, 3.2, .66, .7, 2, .2) + c.egg(56, 2.6, .58, .6, 3) + c.egg(-24, .6, .62, .5, 4) + c.egg(94, 1.2, .72, .4, 5) + c.egg(30, .5, .46, .5, 6)
    return P + G, []


def claw(p0, lean, h, r, a, seed=0, curl=.55, mat="bio", n=8):
    """thorn that leans out along angle a and curls back in"""
    d = cyl(a, 0, 1)
    p0 = V(p0)
    pts = [p0 - Y * .4, p0 + d * lean * .55 + Y * h * .28, p0 + d * lean + Y * h * .60, p0 + d * lean * (1 - curl) + Y * h]
    return shade(tube(pts, [r, r * 1.02, r * .72, r * .38, .015], mat, n=n, seg=11, k=3, sq=.78, up=d), .55, 1)


def hive_spire():
    P, rows, n, m = [], [], 30, 26
    prof = [(3.3, -1.5), (2.9, 0), (2.35, 1.6), (2.15, 3.6), (2.1, 5.4), (1.6, 7.6), (1.22, 9.6), (.92, 11.4), (.55, 13.4), (.20, 15.0), (.03, 16.1)]
    pl = resample(chaikin([V(p) for p in prof], 2), m)

    def cen(y):  # the shaft sways, then hooks over at the tip
        t = max(0, y) / 16
        return V((.9 * math.sin(t * 5.2) * t + 1.9 * max(0, t - .55) ** 1.6 * 2.2, y, .35 * math.sin(t * 4 + 1) * t + .9 * max(0, t - .6)))
    for q in pl:
        t = max(0, q.y) / 16
        c = cen(q.y)
        row = []
        for j in range(n):
            a = 2 * PI * j / n
            w = math.cos(5 * a - t * 9.5)
            row.append(c + V((math.sin(a), 0, math.cos(a))) * q.x * (1 + .20 * w * (1 if w > 0 else .6)))
        rows.append(row)
    v = [p for r in rows for p in r]
    tint = [(1, 1, 1) if math.cos(5 * 2 * PI * j / n - max(0, pl[i].y) / 16 * 9.5) > -.2 else (.55, .5, .6) for i in range(m) for j in range(n)]
    P.append(shade(Part(v, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)], "bioDark", tint, (0, 6, 0)), .6, 1))
    # ropes twisting up along the flutes
    for k in range(5):
        pts, rr = [], []
        for i in range(24):
            y = 14.2 * i / 23
            t = y / 16
            r = next(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y) for a, b in zip(pl, pl[1:]) if a.y <= y <= b.y)
            a = 2 * PI * k / 5 + t * 9.5 / 5
            c = cen(y)
            pts.append(c + V((math.sin(a), 0, math.cos(a))) * r * 1.16)
        P.append(tendril(pts, [.55, .46, .40, .30, .20, .05], k, 7, lump=.12))
    cr = Crawler(P)
    # crown of thorns
    for a, y, r0, le, h, r in ((-34, .4, 2.3, 1.9, 7.2, .82), (40, .3, 2.4, 2.1, 6.0, .80), (-80, .2, 2.5, 2.7, 6.0, .86), (86, .2, 2.4, 2.8, 7.4, .88), (-128, .2, 2.4, 1.6, 6.0, .70), (134, .2, 2.4, 1.7, 5.0, .66),
                               (180, .2, 2.4, 1.6, 6.2, .7), (-60, 5.4, 1.3, 2.3, 5.4, .60), (66, 6.0, 1.2, 2.5, 5.0, .58), (160, 5.8, 1.2, 1.5, 4.5, .44), (-96, 8.8, .8, 1.9, 4.0, .44), (12, 9.4, .7, 1.3, 3.4, .36), (104, 9.6, .7, 1.8, 3.6, .40)):
        P.append(claw(cyl(a, y, r0), le, h, r, a, curl=.75))
    # low thorns and roots
    for i, a in enumerate((-54, 8, 60, 108, -104, 156, -160)):
        P.append(claw(cyl(a, -.1, 3.0), 1.4, 2.4 + .5 * (i % 3), .46, a, curl=.5, n=6))
        P.append(tendril([cyl(a + 18, .9, 2.5), cyl(a + 22, .35, 3.4), cyl(a + 34, .12, 4.4), cyl(a + 30, -.15, 5.3)], [.5, .40, .28, .08], i, 7, k=2, seg=9))
    # core in fleshy lips
    core = V((0, 3.9, 1.75))
    P += egg(core, 1.42, (0, 1, .12), cut=-.95, collar=False, seed=2, skin="bioDark")
    for sx in (-1, 1):
        P.append(tendril([core + V(p) for p in ((sx * .2, -2.5, .75), (sx * 1.2, -1.75, .75), (sx * 1.72, -.2, .55), (sx * 1.35, 1.5, .25), (sx * .35, 2.6, .0), (-sx * .25, 3.7, -.35))], [.42, .52, .46, .42, .34, .10], 4 + sx, 8, k=3, seg=17))
    P.append(tendril([core + V((-1.6, -.9, .7)), core + V((-.6, -1.15, 1.35)), core + V((.7, -1.0, 1.35)), core + V((1.6, -1.2, .7))], [.26, .15, .14, .26], 8, 6, k=3, seg=11))
    # glowing cracks up the shaft
    for i, w in enumerate(([(12, 6.4), (2, 7.6), (16, 8.8), (4, 10.2), (10, 11.6)], [(2, 7.6), (-20, 8.5), (-24, 9.8)], [(16, 8.8), (36, 9.6), (34, 11)], [(-52, 4.4), (-46, 5.8), (-58, 7.4)], [(58, 3.4), (50, 5.2), (62, 6.8), (52, 8.0)], [(10, 11.8), (-4, 12.8), (4, 13.8)], [(-70, 1.4), (-62, 2.6), (-72, 3.8)], [(90, 5.6), (82, 7.2), (94, 8.6)])):
        w = resample([V(p) for p in w], 7)
        P.append(crack([cyl(p.x, p.y, cr.hit(p.x, p.y) + .02) for p in w], .125 if i else .16, i))
    P += egg(cyl(-46, .5, 3.4), .66, (-.4, 1, .4), seed=4) + egg(cyl(48, .45, 3.5), .82, (.3, 1, .4), seed=5) + egg(cyl(100, .4, 3.3), .56, (.6, 1, 0), seed=6) + egg(cyl(-96, .4, 3.4), .60, (-.6, 1, 0), seed=7)
    return P, []


def hive_arch():
    P = []
    pt = lambda a, k=1, z=0: V((math.sin(math.radians(a)) * 9.3 * k, max(-1, math.cos(math.radians(a)) * 11.7 * k), z))
    A = [pt(-96 + 192 * i / 32) + V((0, 0, .35 * math.sin(i * .5))) for i in range(33)]
    P.append(tendril(A, [1.35, 1.12, .92, .80, .72, .80, .92, 1.12, 1.35], 1, 10, "bioDark", .07, tint=1))
    for k in range(3):  # three ropes braided round the bone
        q = []
        for i, p in enumerate(A):
            t = (A[min(i + 1, 32)] - A[max(i - 1, 0)]).normalized()
            x, y, _ = frame(t, Z)
            w = 2 * PI * k / 3 + i * .33
            r = pick([1.2, .95, .74, .66, .74, .95, 1.2], i / 32)
            q.append(p + (x * math.cos(w) + y * math.sin(w)) * r)
        P.append(tendril(q, [.58, .50, .40, .34, .40, .50, .58], k, 7, lump=.20))
    for a, h, r in ((-74, 2.6, .42), (-52, 3.2, .42), (-31, 2.9, .38), (-11, 3.4, .38), (12, 3.0, .36), (32, 3.3, .38), (53, 2.8, .40), (75, 2.4, .40)):
        o, d = pt(a), V((math.sin(math.radians(a)), math.cos(math.radians(a)), 0))
        side = V((d.y, -d.x, 0)) * (1 if a > 0 else -1)
        P.append(shade(tube([o, o + d * h * .45 + side * .1, o + d * h * .85 + side * h * .22, o + d * h + side * h * .6], [r, r * .8, r * .42, .015], "bio", n=7, seg=8, k=2), .55, 1))
    for i, (a, r) in enumerate(((-60, .62), (-22, .55), (24, .68), (62, .52), (3, .42))):
        d = V((math.sin(math.radians(a)), math.cos(math.radians(a)), .9))
        P += egg(pt(a) + d.normalized() * .75, r, d, seed=i)
    for i, (a, l) in enumerate(((-38, 1.0), (-16, .7), (18, .8), (40, 1.1))):  # drips stay above 9 m near the crown
        o = pt(a, .95)
        P.append(tendril([o, o - Y * l * .5, o - Y * l], [.24, .10, .14], i, 6, k=1, seg=6, lump=.03))
    for sx in (-1, 1):
        S = [claw((9.2 + math.sin(math.radians(a)) * 1.0, 0, math.cos(math.radians(a)) * 1.0), 1.0, h, .42, a, n=7) for a, h in ((20, 2.8), (80, 3.4), (150, 2.6))]
        for i, a in enumerate((0, 45, 100, 170, 235, 300)):
            c = V((9.2, 0, 0))
            S.append(tendril([c + cyl(a, 1.3, .5), c + cyl(a, .5, 1.3), c + cyl(a + 12, .12, 2.1), c + cyl(a + 22, -.2, 2.8)], [.5, .42, .28, .08], i, 7, k=2, seg=8))
        S += egg((8.6, .5, 1.5), .62, (-.2, 1, .5), seed=3) + egg((10.3, .4, 1.2), .46, (.3, 1, .4), seed=4)
        P += S if sx > 0 else mirror(S)
    return P, []


def puddle(R, seed=0, y=.10, rows=None, tint=1):
    rnd, n = random.Random(seed), 26
    w = [1 + .16 * math.sin(3 * i * 2 * PI / n + seed) + .10 * math.sin(5 * i * 2 * PI / n + 2 * seed) for i in range(n)]
    rows = rows or [(1.0, -.05), (.97, y * .5), (.86, y), (.45, y * 1.25)]
    v = [cyl(360 * i / n, h, R * k * w[i]) for k, h in rows for i in range(n)] + [V((0, y * 1.3, 0))]
    f = [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for r in range(len(rows) - 1) for i in range(n)] + [((len(rows) - 1) * n + i, (len(rows) - 1) * n + (i + 1) % n, len(rows) * n) for i in range(n)]
    return Part(v, f, "bioDark", tint, (0, -1, 0))


def eggs():
    P = [puddle(1.5, 2)]
    for i, (x, z, r, u) in enumerate(((-.12, -.15, .80, (0, 1, .05)), (.82, .22, .52, (.35, 1, .2)), (-.85, .30, .50, (-.4, 1, .25)), (.18, .82, .40, (.1, 1, .5)), (-.55, -.85, .42, (-.3, 1, -.4)), (.72, -.72, .40, (.4, 1, -.4)))):
        P += egg((x, r * .75, z), r, u, big=i < 3, seed=i)
    for i, a in enumerate((10, 65, 125, 190, 245, 305)):
        P.append(tendril([cyl(a, .55, .75), cyl(a + 12, .34, 1.15), cyl(a + 34, .15, 1.45), cyl(a + 62, .02, 1.60)], [.20, .17, .12, .04], i, 7, k=2, seg=9))
    P.append(tendril([(-1.2, .1, -.1), (-1.0, 1.0, -.25), (-.35, 1.55, -.55), (.5, 1.15, -.65), (.95, .2, -.6)], [.17, .13, .10, .12, .17], 7, 7, k=3, seg=14))
    for a, h in ((-150, 1.5), (160, 1.2), (100, 1.0), (-80, .9)):
        P.append(claw(cyl(a, .05, 1.15), .35, h, .17, a, n=6))
    return P, []


def ruin():
    P, cy = [], 1.1
    n = 11
    rnd = random.Random(4)
    for i in range(n):  # broken ring of voussoirs
        a0, a1 = -100 + 200 * i / n + .8, -100 + 200 * (i + 1) / n - .8
        if i in (7, 8):
            continue
        q = [arcblock(0, cy, 2.75, 4.25, a0, a1, -1.1, 1.1, .13, "shell", .92 + .08 * rnd.random(), 1)]
        if i in (6, 9):  # snapped neighbours: chewed ends
            q = rot(q, (0, .2, 1), -5 if i == 6 else 7, (math.sin(math.radians(a0)) * 3.5, cy + math.cos(math.radians(a0)) * 3.5, 0))
        P += q
        if i in (1, 3, 5, 9):
            pl = polar(0, cy, 1.1)(3.5, math.radians((a0 + a1) / 2))
            P += [plate(rrect(.8, .24, .1, 2), pl, .06, "dark", .02, .6, bs=1), rim(rrect(1.0, .44, .2, 2), pl, .12, .10, "brass", .03, .8)]
    P += [arcblock(0, cy, 2.55, 2.9, -100, 26, -1.25, 1.25, .07, "brass", .8, 14), arcblock(0, cy, 2.55, 2.9, 66, 100, -1.25, 1.25, .07, "brass", .8, 4)]
    P.append(arcblock(0, cy, 2.85, 4.0, -100, 32, -.85, .85, .05, "dark", .8, 14))
    P.append(Rev((0, cy, -1.5), [(0, -.2), (3.3, -.2), (3.3, .5), (2.9, .5), (2.7, .1), (0, .1)], "dark", 24, Z, tint=.7).part())
    # wall stump to the left, fallen blocks to the right
    for x, y, z, sx, sy, sz, r in ((-4.0, .55, -.2, 1.5, 1.5, 1.9, 0), (-4.1, 1.75, -.35, 1.2, 1.0, 1.5, 6), (3.2, .35, 1.75, 1.5, .75, 1.0, 14), (4.1, .4, .6, 1.2, .9, 1.3, -20), (1.7, .22, 2.4, .8, .5, .6, 30), (-2.6, .25, 1.9, .9, .55, .7, -24)):
        P.append(rbox((x, y, z), (sx, sy, sz), .13, "shell", .9, m=Matrix.Rotation(math.radians(r), 3, "Z") @ Matrix.Rotation(math.radians(r * 1.7), 3, "Y"), bs=2))
    P.append(rbox((-4.0, 1.27, -.2), (1.65, .2, 2.05), .07, "brass", .8))
    kill(P)
    for p in P:  # ruins stay a little paler than the living shells
        p.vt = [tuple(min(1, a * 1.25) for a in t) for t in p.vt]
    P = [p.map(lambda q: V((q.x, max(q.y, -.4), q.z))) for p in P]
    mound = puddle(5.0, 3, .10, [(.25, -3.2), (.62, -2.3), (.90, -1.2), (1.03, -.5), (1.0, -.12), (.88, .06), (.45, .12)], .6).map(lambda q: V((q.x, q.y, q.z * .64 + .4)))
    ring = lambda a, k, z: V((math.sin(math.radians(a)) * 3.5 * k, cy + math.cos(math.radians(a)) * 3.5 * k, z))
    G = [tendril([ring(-118 + 11.5 * i, 1.24 + .05 * math.sin(i * 1.7), .55 * math.sin(i * .62)) for i in range(17)], [.52, .46, .40, .34, .28, .08], 1, 8),
         tendril([(-5.2, -.2, .8), (-4.6, 1.6, 1.2), (-3.6, 2.6, 1.4), (-2.2, 2.4, 1.35), (-1.7, 3.6, 1.35), (-.6, 4.7, 1.2), (.2, 5.4, .2), (.6, 5.1, -1.2)], [.50, .44, .38, .32, .30, .28, .10], 2, 8, k=3, seg=22),
         tendril([(4.7, -.2, 1.0), (4.2, 1.2, 1.3), (3.5, 2.2, 1.35), (2.9, 1.2, 1.4), (2.4, .3, 1.9), (1.4, .05, 2.6)], [.46, .40, .32, .30, .28, .08], 3, 8, k=3, seg=17),
         tendril([ring(24, 1.15, .2), ring(38, 1.28, .5), ring(56, 1.22, .3), ring(74, 1.16, .5), (4.2, .6, .6)], [.34, .24, .20, .28, .36], 4, 7, k=3, seg=13),
         tendril([ring(-60, .92, 1.25), (-1.6, 1.6, 1.3), (-.6, .5, 1.6), (.3, .1, 2.3), (.2, -.1, 3.0)], [.34, .24, .28, .24, .08], 5, 7, k=3, seg=13),
         tendril([ring(20, .80, .7), ring(16, .62, .8), ring(15, .42, .8)], [.22, .10, .14], 6, 6, k=1, seg=6, lump=.03),
         tendril([ring(-14, .80, .7), ring(-14, .64, .8), ring(-14, .52, .8)], [.18, .08, .11], 7, 6, k=1, seg=6, lump=.03),
         tendril([(3.8, 1.0, -.6), (4.9, 2.6, -.5), (4.6, 4.0, -.3), (3.6, 4.4, -.2)], [.44, .32, .2, .02], 8, 7, k=3, seg=11)]
    G += egg((.2, .45, .1), .85, (0, 1, .3), seed=1) + egg((1.35, .35, .55), .55, (.3, 1, .4), seed=2) + egg((-1.1, .3, .7), .45, (-.3, 1, .4), seed=3)
    G += egg(ring(-34, 1.28, .45), .66, (-.5, 1, .5), seed=4) + egg((-4.1, 2.5, .1), .62, (-.1, 1, .3), seed=5) + egg((3.7, .85, 1.7), .46, (.3, 1, .5), seed=6)
    return P + G + [mound], []


ALL = {"house": house, "turbine_tower": turbine_tower, "dome_lab": dome_lab, "spire": spire, "crane": crane, "skyline_a": lambda: skyline("a"), "skyline_b": lambda: skyline("b"),
       "city_gate": city_gate, "rotor": rotor, "citizen": citizen, "house_x": house_x, "turbine_tower_x": turbine_tower_x, "dome_lab_x": dome_lab_x, "hive_spire": hive_spire, "hive_arch": hive_arch, "eggs": eggs, "ruin": ruin}
AO = {"citizen": .22, "rotor": .2, "eggs": .7, "skyline_a": 4, "skyline_b": 4, "city_gate": 2.4, "turbine_tower": 2.2, "turbine_tower_x": 2.2}
LODS = {"house_x": .52, "turbine_tower_x": .5, "dome_lab_x": .62, "ruin": .8, "house": .82, "turbine_tower": .84, "city_gate": .72, "spire": .8, "dome_lab": .9}


# ---------------------------------------------------------------- baking and meshes
RAYS = []
for _i in range(22):
    _u, _a = (_i + .5) / 22, _i * 2.39996
    RAYS.append((math.sqrt(_u) * math.cos(_a), math.sqrt(_u) * math.sin(_a), math.sqrt(1 - _u)))
AOTINT = (.34, .27, .42)      # cool mauve shade
WEAR = {"shell": (.86, 1.0), "brass": (.88, 1.0), "dark": (.80, 1.25), "bio": (.92, 1.0), "bioDark": (.92, 1.1), "glass": (1, 1)}


def tob(p):
    return V((p[0], -p[2], p[1]))


def mesh(name, parts, tree, dist, pivot=V()):
    v, f, fm, col, nor = [], [], [], [], []
    for p in parts:
        fn, area = [], []
        at = [[] for _ in p.v]
        for i, q in enumerate(p.f):
            n = V()
            for k in range(1, len(q) - 1):
                n += (p.v[q[k]] - p.v[q[0]]).cross(p.v[q[k + 1]] - p.v[q[0]])
            area.append(n.length)
            fn.append(n.normalized())
            for k in q:
                at[k].append(i)
        nb = [set() for _ in p.v]
        for q in p.f:
            for a, b in zip(q, q[1:] + q[:1]):
                nb[a].add(b)
                nb[b].add(a)
        vm = [None] * len(p.v)
        for q, m in zip(p.f, p.fm):
            for k in q:
                vm[k] = m
        base, hide, keep = len(v), [], getattr(p, "keep", False)
        for i, co in enumerate(p.v):
            v.append(tob(co - pivot))
            t, m = p.vt[i], vm[i]
            if m is None or m in GLOW:
                col.append(p.vt[i] if m == "bioGlow" else (1, 1, 1))
                hide.append(False)
                continue
            n = sum((fn[k] * area[k] for k in at[i]), V())
            n = n.normalized() if n.length > 1e-12 else Y
            a, b, c = frame(n)
            o, hit, near = co + n * dist * .012, 0, 0
            for r in RAYS:
                h = tree.ray_cast(o, a * r[0] + b * r[1] + c * r[2], dist)
                if h[0] is not None:
                    hit += 1 - .55 * h[3] / dist
                    near += 1
            hide.append(not keep and near > 3 and all(tree.ray_cast(o, a * r[0] + b * r[1] + c * r[2], 40)[0] is not None for r in RAYS))
            ao = max(0, 1 - 1.1 * hit / len(RAYS))
            cv = sum((n.dot((co - p.v[k]).normalized()) for k in nb[i]), 0) / max(1, len(nb[i]))
            lo, hi = WEAR.get(m, (1, 1))
            w = lo + (hi - lo) * max(0, min(1, (cv - .08) / .22)) if not p.flat else 1
            if cv < -.08:
                w *= max(.7, 1 + cv)
            if m == "shell":
                w *= 1 + .05 * noise.noise(co * .9)
            if co.y < -1 and m not in ("bio", "bioDark"):
                w *= max(.5, 1 + (co.y + 1) * .06)
            col.append(tuple(max(0, min(1, t[k] * w * (AOTINT[k] + (1 - AOTINT[k]) * ao))) for k in range(3)))
        for i, q in enumerate(p.f):
            if all(hide[k] for k in q):  # buried inside other parts?
                a, b, c = frame(fn[i]) if fn[i].length > .5 else frame(Y)
                mid = sum((p.v[k] for k in q), V()) / len(q)
                if all(tree.ray_cast(o + c * dist * .012, a * r[0] + b * r[1] + c * r[2], 40)[0] is not None
                       for o in [mid] + [(p.v[k] + p.v[l]) / 2 for k, l in zip(q, q[1:] + q[:1])] for r in RAYS):
                    continue
            f.append([k + base for k in q])
            fm.append(p.fm[i])
            for k in q:
                if p.flat:
                    n = fn[i]
                else:  # weighted normal: big faces win, hard breaks stay hard
                    n = sum((fn[j] * area[j] for j in at[k] if fn[j].dot(fn[i]) > p.thr), V())
                    n = n.normalized() if n.length > 1e-12 else fn[i]
                nor.append(tob(n))
    used = sorted({k for q in f for k in q})
    new = {k: i for i, k in enumerate(used)}
    v, col, f = [v[k] for k in used], [col[k] for k in used], [[new[k] for k in q] for q in f]
    mats = [m for m in MATS if m in fm]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    for m in mats:
        me.materials.append(material(m))
    me.polygons.foreach_set("material_index", [mats.index(m) for m in fm])
    me.polygons.foreach_set("use_smooth", [True] * len(f))
    c = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    c.data.foreach_set("color", [q for t in col for q in (*t, 1)])
    me.color_attributes.active_color = c
    me.color_attributes.render_color_index = 0
    me.update()
    me.normals_split_custom_set(nor)
    return me


def module(name):
    global LOD
    random.seed(3)
    LOD = LODS.get(name, 1)
    res = ALL[name]()
    parts, empt, kids = res[0], res[1], res[2] if len(res) > 2 else []
    v, f = [], []
    for p in parts + [q for k in kids for q in k[2]]:
        b = len(v)
        v += p.v
        f += [tuple(i + b for i in q) for q in p.f]
    tree, d = BVHTree.FromPolygons(v, f), AO.get(name, 1.6)
    link = bpy.context.scene.collection.objects.link
    ob = bpy.data.objects.new(name, mesh(name, parts, tree, d))
    link(ob)
    for nm, pv, q in kids:
        k = bpy.data.objects.new(nm, mesh(nm, q, tree, d, pv))
        k.parent, k.location = ob, tob(pv)
        link(k)
    for nm, p, yaw, s in empt:
        e = bpy.data.objects.new(nm, None)
        e.parent, e.location, e.rotation_euler, e.scale = ob, tob(p), (0, 0, math.radians(yaw)), (s, s, s)
        link(e)
    tris = sum(len(q) - 2 for p in parts for q in p.f)
    print(f"== {name}: {tris} tris, {len({m for p in parts for m in p.fm})} materials", flush=True)


# ---------------------------------------------------------------- export
def finish(path):
    """Strip Blender's .001 suffixes and store colours as normalized bytes."""
    d = open(path, "rb").read()
    jl = struct.unpack("<I", d[12:16])[0]
    g, bin_ = json.loads(d[20:20 + jl]), d[28 + jl:]
    for n in g["nodes"]:
        h = n["name"].split(".")
        if len(h) == 2 and h[1].isdigit():
            n["name"] = h[0]
    cols = {p["attributes"]["COLOR_0"] for m in g["meshes"] for p in m["primitives"] if "COLOR_0" in p["attributes"]}
    views, out = {}, b""
    for i, a in enumerate(g["accessors"]):
        bv = g["bufferViews"][a["bufferView"]]
        o = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        if i in cols and a["componentType"] in (5123, 5126):
            k = {"VEC3": 3, "VEC4": 4}[a["type"]]
            fmt, div = ("H", 65535) if a["componentType"] == 5123 else ("f", 1)
            raw = struct.unpack_from(f"<{a['count'] * k}{fmt}", bin_, o)
            px = bytearray()
            for j in range(a["count"]):
                px += bytes(min(255, max(0, round(raw[j * k + c] / div * 255))) for c in range(3)) + b"\xff"
            a.update(componentType=5121, normalized=True, type="VEC4")
            a.pop("min", None), a.pop("max", None)
            views[i] = (bytes(px), bv.get("target"))
        else:
            views[i] = (bin_[o:bv.get("byteOffset", 0) + bv["byteLength"]], bv.get("target"))
    g["bufferViews"] = []
    for i, a in enumerate(g["accessors"]):
        raw, tg = views[i]
        out += b"\0" * (-len(out) % 4)
        g["bufferViews"].append({"buffer": 0, "byteOffset": len(out), "byteLength": len(raw), **({"target": tg} if tg else {})})
        a["bufferView"] = i
        a.pop("byteOffset", None)
        out += raw
    out += b"\0" * (-len(out) % 4)
    g["buffers"] = [{"byteLength": len(out)}]
    j = json.dumps(g, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(out)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(out), b"BIN\0") + out)
    print(f"== {path}: {(28 + len(j) + len(out)) / 1e6:.2f} MB")


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = a.pop(0) if a and a[0].endswith(".glb") else OUT
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for nm in a or ALL:
        module(nm)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=False, export_animations=False, export_skins=False, export_morph=False,
                              export_texcoords=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_cameras=False, export_lights=False)
    finish(out)
