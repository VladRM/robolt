"""ROBOLT level 2, The Ruins: dead shells and the Weaver's silk -> public/models/ruins.glb, ruins_lo.glb

    blender -b -P blender/ruins.py [-- OUT.glb module module ...]

Scenery is built with the helpers of city.py, everything on or beside the road with those of play.py.
Silk is never transparent: `net` makes thin sheets full of round holes, `rope` tapered strands, `cocoon` a wrapped robot.
Every big module also gets a `_lo` twin, built again with fewer sides rather than decimated, so holes stay clean.
"""
import bpy, math, os, random, sys
from mathutils import Vector as V, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import city as C
from city import X, Y, Z, PI, Part, Rev, arcblock, ball, beam, cyl, flat, housing, plate, rim, rot, rrect, seat, tube, xf

OUT = os.path.join(os.path.dirname(HERE), "public", "models", "ruins.glb")
src = open(os.path.join(HERE, "play.py")).read().split('\nroad("road_slab", False)')[0]  # its helpers, without building play.glb
PL = {"__file__": os.path.join(HERE, "play.py"), "__name__": "play_helpers"}
exec(compile(src, "play.py", "exec"), PL)

SILK = "#DAD0E6"
C.MATS["silk"] = (SILK, 0, .5, 0)
PL["MATS"]["silk"] = (SILK[1:], .5, 0, None, 0)
PL["SHADE"]["silk"] = (.9, 1.0, (.46, .40, .60))
SILKSHADE, STONESHADE = (.50, .44, .64), (.28, .29, .42)
LO = False
_rbox = C.rbox


def rbox(c, size, b, *a, **k):
    return _rbox(c, size, 0 if LO else b, *a, **k)


C.rbox = rbox
AGED = {"shell": (.68, .66, .69), "brass": (.44, .47, 1), "dark": (.75, .86, .95), "glowT": (.8, .86, .8)}


def aged(parts, seed=1, k=1):
    """Ivory gone grey, brass gone dull; blocks differ a little."""
    r = random.Random(seed)
    for p in parts:
        w = k * r.uniform(.88, 1.06)
        fm = {}
        for q, m in zip(p.f, p.fm):
            for i in q:
                fm[i] = m
        p.vt = [tuple(a * b * w for a, b in zip(t, AGED.get(fm.get(i), (1, 1, 1)))) for i, t in enumerate(p.vt)]
    return parts


# ---------------------------------------------------------------- broken stone-like shells
def jag(blocks, lo, hi, seed=1, a0=0, a1=360, eps=1.2):
    """(angle, top) columns of a wall whose crown broke off block by block"""
    r, out = random.Random(seed), []
    for b in range(blocks):
        h, w = r.uniform(lo, hi), (a1 - a0) / blocks
        k = r.uniform(-.12, .12) * (hi - lo)
        out += [(a0 + w * b + eps, h - k), (a0 + w * (b + 1) - eps, h + k)]
    return out


def outward(p):
    """consistent outward faces, whatever order they were built in"""
    bm = PL["bmesh"].new()
    vs = [bm.verts.new(q) for q in p.v]
    fs = [bm.faces.new([vs[i] for i in q]) for q in p.f]
    bm.verts.index_update()
    PL["bmesh"].ops.recalc_face_normals(bm, faces=fs)
    p.f = [tuple(v.index for v in q.verts) for q in fs]
    bm.free()
    return p


def wall(o, prof, cols, th=.5, mat="shell", tint=1, rows=2, b=.10, dark=.4, ring=True):
    """Round wall with a free crown line. prof = [(radius, y)] bottom to top; cols = [(angle, top)]."""
    def R(y):
        for (r0, a), (r1, c) in zip(prof, prof[1:]):
            if y <= c:
                return r0 + (r1 - r0) * max(0, (y - a) / (c - a))
        return prof[-1][0]
    y0, v, f, vt = prof[0][1], [], [], []
    rows = 1 if LO and rows < 3 else rows
    n = rows + 5
    for a, top in cols:
        pts = [(R(y0 + (top - b - y0) * i / rows), y0 + (top - b - y0) * i / rows) for i in range(rows + 1)]
        rt = R(top)
        pts += [(rt - b, top), (rt - th + b * .5, top), (rt - th, top - b), (max(.05, R(y0) - th), y0)]
        for i, (r, y) in enumerate(pts):
            v.append(V(o) + cyl(a, y, max(.03, r)))
            vt.append(C.tup(tint * (dark if i >= n - 2 else 1)))
    m = len(cols)
    for j in range(m if ring else m - 1):
        k = (j + 1) % m
        for i in range(n - 1):
            f.append((j * n + i, k * n + i, k * n + i + 1, j * n + i + 1))
    if not ring:
        f += [tuple(range(n)), tuple((m - 1) * n + i for i in reversed(range(n)))]
    p = Part(v, f, mat, vt, V(o) + Y * y0)
    p.thr = .72
    return outward(p)


def slab(cols, z0, z1, b=.12, mat="shell", tint=1):
    """Block along X with free lower and upper lines: cols = [(x, y_low, y_high)]"""
    v, f = [], []
    for x, lo, hi in cols:
        k = min(b, (hi - lo) * .4)
        v += [(x, lo, z0 + k), (x, lo + k, z0), (x, hi - k, z0), (x, hi, z0 + k), (x, hi, z1 - k), (x, hi - k, z1), (x, lo + k, z1), (x, lo, z1 - k)]
    for i in range(len(cols) - 1):
        for j in range(8):
            k = (j + 1) % 8
            f.append((i * 8 + j, i * 8 + k, i * 8 + 8 + k, i * 8 + 8 + j))
    f += [tuple(range(8)), tuple(reversed(range(len(v) - 8, len(v))))]
    p = Part(v, f, mat, tint)
    p.thr = .72
    return outward(p)


def archwin(w, h, k=4):
    k = 2 if LO else k
    top = [V((-w / 2 * math.cos(PI * i / (2 * k)), h / 2 - w / 2 + w / 2 * math.sin(PI * i / (2 * k)))) for i in range(2 * k + 1)]
    return top, [V((-w / 2 + w * i / (2 * k), -h / 2)) for i in range(2 * k + 1)]


def win(place, w, h, frame="shell"):
    """dark arched window"""
    out = [plate(archwin(w, h), place, .03, "dark", .01, .22, bs=1)]
    if not LO:
        out.append(rim(archwin(w + .34, h + .3), place, .19, .13, frame, .04, 1.08))
    return out


def crack(place, pts, w=.09, h=.022):
    """dark forked line lying on a surface"""
    if LO:
        return []
    out, runs = [], [pts]
    if len(pts) > 3:
        a, b = V(pts[1]), V(pts[2])
        d = (b - a)
        runs.append([tuple(b), tuple(b + V((d.y, -d.x)) * .7 + d * .3), tuple(b + V((d.y, -d.x)) * 1.1 + d * 1.0)])
    for r in runs:
        r = [V(q) for q in r]
        v, f, n = [], [], len(r)
        for i, q in enumerate(r):
            t = (r[min(i + 1, n - 1)] - r[max(i - 1, 0)]).normalized()
            k = w * (1 - (i / (n - 1)) ** 1.5) / 2 + .006
            v += [place(q.x - t.y * k, q.y + t.x * k, h), place(q.x + t.y * k, q.y - t.x * k, h)]
        f = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n - 1)]
        out.append(C.fixdir(Part(v, f, "shell", (.10, .10, .13), orient=False), place))
    return out


def zig(x, y, L, seed=0, n=5, a=-90, amp=.32):
    r, a = random.Random(seed), math.radians(a)
    d, s = V((math.cos(a), math.sin(a))), V((-math.sin(a), math.cos(a)))
    return [tuple(V((x, y)) + d * L * i / (n - 1) + s * (L * amp * r.uniform(.3, 1) * (.5 if i % 2 else -.5) * (0 < i))) for i in range(n)]


def rock(c, s, seed=0, tint=1, mat="shell"):
    """a fallen block"""
    r = random.Random(seed)
    s = (s, s * r.uniform(.6, .95), s * r.uniform(.7, 1.1)) if isinstance(s, (int, float)) else s
    p = [rbox((0, 0, 0), s, min(s) * .14, mat, tint)]
    p = rot(rot(rot(p, Y, r.uniform(0, 90)), X, r.uniform(-28, 28)), Z, r.uniform(-28, 28))
    return [q.map(lambda a: a + V(c)) for q in p]


def post(o, r, h, seed=0, foot=-9, lean=0, la=X):
    """broken round column"""
    p = [wall((0, 0, 0), [(r * 1.12, foot), (r, h * .1), (r * .9, h)], jag(6, h * .84, h, seed), r * .8, dark=.7),
         Rev((0, 0, 0), [(r * 1.0, 0), (r * 1.3, 0, 0, "brass"), (r * 1.3, .34, .07), (r, .4)], n=16, ms=99).part()]
    return [q.map(lambda a: a + V(o)) for q in rot(p, la, lean)]


# ---------------------------------------------------------------- silk
def along(c, t):
    w = max(0, min(1, t)) * (len(c) - 1)
    j = min(int(w), len(c) - 2)
    return V(c[j]).lerp(V(c[j + 1]), w - j)


def ruled(c0, c1, sag=0, pinch=0, smooth=True):
    """surface between two lines, waisted in the middle and hanging"""
    c0, c1 = [C.resample(C.chaikin(c, 2) if smooth and len(c) > 2 else [V(q) for q in c], 13) for c in (c0, c1)]

    def P(u, v):
        s = math.sin(PI * max(0, min(1, v)))
        p = along(c0, u).lerp(along(c1, u), v)
        return p.lerp(along(c0, .5).lerp(along(c1, .5), v), pinch * s) - Y * sag * s
    return P


def net(P, nu, nv, hole=.86, th=.07, k=3, seed=0, jit=.26, drop=(), fill=0, scallop=.32, one=False, tint=1, merge=.45):
    """Fused silk: a sheet P(u, v) with a round hole in every cell, so strands are wide where they meet and narrow between.
    Some cells join along v, the way silk stretches."""
    r = random.Random(seed)
    if LO:
        k, th = 2, 0
    q = {(i, j): V((i / nu + (r.uniform(-jit, jit) / nu if 0 < i < nu else 0), j / nv + (r.uniform(-jit, jit) / nv if 0 < j < nv else 0))) for i in range(nu + 1) for j in range(nv + 1)}
    loops = []
    for i in range(nu):
        j = 0
        while j < nv:
            j1 = j + 1
            if (i, j) not in drop:
                while j1 < nv and j1 - j < 3 and (i, j1) not in drop and r.random() < merge:
                    j1 += 1
                loops.append([(i, a) for a in ([j])] + [(i + 1, a) for a in range(j, j1 + 1)] + [(i, a) for a in range(j1, j, -1)])
            j = j1
    edges = {(a, b) for l in loops for a, b in zip(l, l[1:] + l[:1])}
    rimn = {n for a, b in edges if (b, a) not in edges for n in (a, b)}
    v, f, idx = [], [], {}

    def vert(p, t, side):
        side = 1 if LO else side  # far away both faces share their corners
        key = (round(p.x, 5), round(p.y, 5), round(t, 4), side)
        if key not in idx:
            o, e = P(p.x, p.y), .004
            n = (P(p.x + e, p.y) - P(p.x - e, p.y)).cross(P(p.x, p.y + e) - P(p.x, p.y - e))
            n = n.normalized() if n.length > 1e-12 else Y
            idx[key] = len(v)
            v.append(o + n * t * side)
        return idx[key]
    for l in loops:
        c = sum((q[a] for a in l), V((0, 0))) / len(l)
        full = r.random() < fill
        ring, hs, m = [[], [], []], min(.95, hole * r.uniform(.9, 1.06)), len(l)
        for e in range(m):
            a, b = l[e], l[(e + 1) % m]
            corner = a[0] != l[e - 1][0] or b[0] != a[0]
            out = (b, a) not in edges
            for t in range(k):
                w = math.sin(PI * t / k)
                p = q[a].lerp(q[b], t / k)
                if out:
                    p = p.lerp(c, scallop * w)
                t0 = (0 if a in rimn else th * 1.25) if t == 0 else 0 if out else th * (1 - .3 * w)
                z = hs * ((.60 if corner else .9) + (.40 if corner else .1) * w)
                ring[0].append((p, t0))
                ring[1].append((p.lerp(c, (1 - z) / 2), th * .8 if out else max(t0 * .72, th * .5)))
                ring[2].append((p.lerp(c, 1 - z), 0))
        ring = [ring[0], [(c, th * .4)] * len(ring[0])] if full else [ring[0], ring[2]]
        n = len(ring[0])
        for side in ((1,) if one else (1, -1)):
            for a, b in zip(ring, ring[1:]):
                for m in range(n):
                    m2 = (m + 1) % n
                    g = [vert(*a[m], side), vert(*a[m2], side), vert(*b[m2], side), vert(*b[m], side)]
                    f.append(tuple(g if side > 0 else g[::-1]))
    p = Part(v, f, "silk", tint, orient=False)
    p.thr = -2
    return [p]


def rope(a, b, r=.12, sag=1.0, mid=.55, seg=8, n=6, flare=2.4):
    a, b = V(a), V(b)
    seg, n = (5, 5) if LO else (seg, n)
    pts = [a.lerp(b, i / (seg - 1)) - Y * sag * 4 * (i / (seg - 1)) * (1 - i / (seg - 1)) for i in range(seg)]
    return [tube(pts, [r * flare, r * .95, r * mid, r * .95, r * flare], "silk", n=n, k=0, cap=False)]


def tuft(o, d, r, L, n=4, seed=0):
    """silk stuck to a surface: strands fanning out from where a rope lands"""
    rn, out = random.Random(seed), []
    x, y, z = C.frame(d)
    for i in range(2 if LO else n):
        a = 2 * PI * i / n + rn.uniform(-.4, .4)
        e = V(o) + (x * math.cos(a) + y * math.sin(a)) * L * rn.uniform(.6, 1)
        out.append(tube([V(o) + z * r * .7, V(o).lerp(e, .45) + z * r * .3, e], [r * 1.2, r * .6, r * .15], "silk", n=5, seg=4, k=1))
    return out


def wrap(rv, a0, a1, y0, y1, nu, nv, h=.10, seed=0, skew=0, fill=.1, hole=.75, **kw):
    """a net stretched round a tower"""
    def P(u, v):
        y = y0 + (y1 - y0) * v + skew * (u - .5)
        r, _ = rv.R(y)
        return rv.o + cyl(a0 + (a1 - a0) * u, y, (r or 1) + h * (1 + .6 * math.sin(PI * v)))
    return net(P, nu, nv, hole, .07, seed=seed, one=True, fill=fill, **kw)


def cocoon(top, L, s=1, yaw=0, bot=True, seed=0):
    """A robot hung in silk: `top` is where the strand starts, L its length down to the wrap."""
    t = V(top)
    c = t - Y * (L + 1.15 * s)
    prof = [(0, -1.12), (.34, -1.02), (.62, -.66), (.70, -.2), (.60, .28), (.36, .72), (.15, 1.05), (.07, 1.4)]
    rv = Rev(c, [(r * s, y * s) for r, y in prof], "silk", 7 if LO else 13, ms=99, tint=.92)
    out = [rv.part(), tube([t, t.lerp(c, .3), c + Y * 1.3 * s], [.16 * s, .07 * s, .09 * s], "silk", n=5, seg=4, k=1, cap=False)]
    if LO:
        return out
    r = random.Random(seed)
    for i in range(4):  # wound bands
        y0, tilt, a0 = -.72 + .40 * i, r.uniform(-.24, .24), r.uniform(0, 360)
        pts = []
        for j in range(9):
            a = a0 + 360 * j / 8
            y = (y0 + tilt * math.sin(math.radians(a))) * s
            pts.append(c + cyl(a, y, (rv.R(y)[0] or .1) + .015 * s))
        out.append(tube(pts, [.075 * s, .10 * s, .06 * s], "silk", 1.1, n=3, k=0, cap=False))
    if bot:
        B = [ball((0, .02, .40), (.37, .34, .36), "shell", 1.05, n=3), plate(rrect(.46, .24, .11, 2), lambda u, v, h: V((u, .0 + v, .72 + h - 1.1 * u * u)), .05, "dark", .02, .45, bs=1)]
        B += [ball((sx * .11, .0, .765), (.05, .062, .03), "glowT", n=2) for sx in (-1, 1)]
        rimr = [cyl(a, 0, 1) for a in range(0, 361, 40)]
        B.append(tube([V((p.x * .42, .02 + p.z * .40, .52)) for p in rimr], [.085, .085], "silk", 1.05, n=4, k=0, cap=False))
        out += [q.map(lambda p: c + p * s) for q in rot(B, Y, yaw)]
    return out


# ---------------------------------------------------------------- scenery
def leaning_tower():
    """Broken watchtower leaning over its own rubble, held up by silk."""
    S = []
    base = Rev((0, 0, 0), [(3.5, -9, 0, "dark", .6), (3.3, -1.2, 0, None, .9), (3.3, -1.2, 0, "shell", 1), (3.55, -1.1, .12), (3.45, .4, .15), (2.9, .7, .1), (2.55, 5.6), (2.55, 5.6, 0, "brass"), (2.95, 5.8, .08), (2.95, 6.3, .08), (2.45, 6.4, 0, "shell"), (2.3, 10.2)], n=26, ms=3)
    S.append(base.part())
    for a, y in ((-38, 2.9), (24, 3.6), (70, 2.6), (-8, 8.3), (48, 8.5), (-62, 8.2)):
        S += win(base.place(a, y), .95, 1.9)
    for a, y, L, d in ((-6, 5.2, 2.6, -80), (52, 6.2, 0, 0), (0, 1.9, 2.0, -100), (20, 7.4, 1.6, -70), (-36, 7.0, 1.4, 80)):
        if L:
            S += crack(base.place(a, y), zig(0, 0, L, int(a + 90), a=d), .14)
    eye = flat(cyl(8, 6.05, 2.92), cyl(8, 0, 1))
    S += [plate(C.octa(.66), eye, .26, "brass", .08), plate(C.octa(.42), eye, .32, "glowT", .05, bs=1)]
    # arcade with half its columns, broken crown
    S.append(Rev((0, 0, 0), [(2.2, 10.0), (2.75, 10.2, .08, "brass"), (2.75, 10.6, .08), (2.3, 10.7), (0, 10.7, 0, "dark", .4)], n=22, ms=99).part())
    for i in range(10):
        a = 36 * i + 10
        if i not in (3, 4):
            S.append(beam(cyl(a, 10.6, 2.15), cyl(a, 12.9, 2.15), .62, .5, .09, "shell", side=cyl(a, 0, 1)))
    S.append(wall((0, 0, 0), [(2.5, 12.8), (2.6, 13.5), (2.5, 15.6)], jag(11, 13.7, 15.4, 4, -100, 226), .55, rows=1, ring=False))
    S.append(wall((0, 0, 0), [(2.72, 12.6), (2.72, 13.1)], [(a, 13.05) for a in range(-100, 227, 24)], .75, "brass", rows=1, b=.06, dark=.8, ring=False))
    S = rot(S, Z, 13, (0, -2, 0))
    S = aged(S, 3)
    for i, (x, z, s) in enumerate(((3.9, 2.4, 1.6), (2.4, 4.3, 1.25), (-3.6, 3.4, 1.9), (4.8, .6, 1.0), (-1.2, 4.8, .9))):
        S += aged(rock((x, -.7 + .3 * (i % 2), z), s, i + 3), i)
    lean = lambda p: rot([Part([p], [], "silk", orient=False)], Z, 13, (0, -2, 0))[0].v[0]
    top, mid = lean(cyl(70, 11.0, 2.5)), lean(cyl(78, 6.2, 3.0))
    K = net(ruled([lean(cyl(20, 10.4, 2.8)), lean(cyl(60, 9.0, 2.6)), lean(cyl(85, 6.0, 3.0))], [(3.0, -2, 6.2), (5.4, -2, 4.4), (7.6, -2, 1.0)], .4, .42), 4, 5, seed=4, th=.09)
    K += net(ruled([lean(cyl(-70, 10.6, 2.8)), lean(cyl(-60, 8.0, 2.5)), lean(cyl(-80, 5.6, 2.9))], [(-6.4, -2, 4.4), (-7.6, -2, 2.6), (-8.4, -2, -1.0)], .3, .4), 4, 5, seed=9, th=.09)
    P2 = lambda u, v: lean(cyl(-75 + 150 * u, 6.9 + 3.0 * v + 1.6 * (u - .5), 2.62 + .25 * math.sin(PI * u)))
    K += net(P2, 7, 3, .86, .07, seed=3, one=True, fill=.12, scallop=.4)
    K += rope(top, (9.5, 9.5, -2.5), .15, 1.1) + rope(lean(cyl(-80, 13.4, 2.5)), (-10, 7, 1), .15, 1.3)
    K += cocoon(lean(cyl(30, 12.8, 2.7)) + V((.3, 0, .4)), 1.6, 1.0, 10, seed=2)
    return S, K


def turbine_husk():
    """One of the city's round turbines, stopped for good: blades gone, silk across the mouth."""
    S = []
    t = Rev((0, 0, 0), [(2.6, -9, 0, "dark", .6), (2.4, -.6, 0, None, .9), (2.4, -.6, 0, "shell", 1), (2.75, -.5, .1), (2.65, .6, .14), (2.0, .9, .08), (1.65, 5.2), (1.65, 5.2, 0, "brass"), (1.95, 5.35, .06), (1.95, 5.75, .06), (1.6, 5.8, 0, "shell"), (1.5, 8.2)], n=22, ms=3)
    S.append(t.part())
    for a, y in ((-30, 2.7), (34, 3.5)):
        S += win(t.place(a, y), .7, 1.6)
    S += crack(t.place(4, 4.9), zig(0, 0, 2.6, 5), .13) + crack(t.place(-24, 7.4), zig(0, 0, 1.4, 8, a=-60), .1)
    c = V((0, 11.0, .9))
    H = housing((0, 0, 0), Z, 3.3, 2.4, spokes=False)
    H[0].fm = [{"glowT": "dark"}.get(m, m) for m in H[0].fm]
    H = H[:1] + ([] if LO else H[2:])
    for i in range(0 if LO else 3):
        a = 2 * PI * (i + .1) / 3
        d = V((math.cos(a), math.sin(a), 0))
        H.append(beam(d * .3 - Z * .7, d * 3.25 - Z * .5, .32, .26, .06, "dark", .7, side=Z))
    F = [q for q in C.fan(8, "shell", "brass", gone=(1, 2, 5), bent=(4,))]
    for q in F[:-1]:
        q.vt = [(.95, .95, .95)] * len(q.v)
    H += xf(F, C.Matrix.Translation((0, 0, .12)) @ C.Matrix.Rotation(.3, 4, "Z") @ C.Matrix.Scale(3.0, 4))
    H = rot(rot(H, X, 9), Z, -7)
    S += [q.map(lambda p: p + c) for q in H]
    # broken cap behind, and the lost blade in the ground
    S.append(wall((0, 0, -.7), [(1.9, 7.8), (1.9, 9.5), (1.7, 16)], jag(8, 14.4, 15.8, 6), .5))
    S += rot([beam((3.9, -2, 2.2), (4.7, 3.4, 2.5), 1.25, .22, .08, "shell", .95, .8)], Y, 14, (4, 0, 2))
    S = aged(S, 5)
    for i, (x, z, s) in enumerate(((2.9, 2.8, 1.3), (-2.9, 2.6, 1.6), (-4.0, .8, 1.0))):
        S += aged(rock((x, -.8, z), s, i + 11), i)
    g = lambda a, r, z=1.45: c + V((r * math.sin(math.radians(a)), r * math.cos(math.radians(a)) , z))
    K = net(ruled([g(-150, 3.5), g(-105, 3.6), g(-60, 3.6), g(-20, 3.5)], [g(178, 3.5), g(178, 1.6), g(-10, .3), g(8, 3.5)], -.1, .1), 5, 3, .86, .07, seed=2, scallop=.35)
    K += net(ruled([g(-140, 3.5), g(180, 3.6), g(150, 3.5)], [(-3.8, -1.6, 4.4), (-1.0, -1.6, 5.0), (1.2, -1.6, 4.6)], .2, .5), 3, 5, seed=5, th=.08)
    K += rope(g(-70, 3.9, .3), (-9.5, 7.6, 0), .15, 1.0) + rope(g(65, 3.9, .3), (9.0, 8.4, -1.5), .14, .9) + rope(g(95, 3.8, .6), (6.6, -1.5, 3.6), .13, .3)
    K += cocoon(g(140, 3.4, 1.2), 1.0, .95, 14, seed=5)
    return S, K


AQ = 7.0


def aqueduct(broken=False):
    """14 m of aqueduct along X. Both ends stop at the crown of an arch, so copies join into one long run."""
    S, ro, sp, top = [], 2.55, 4.7, 8.6
    n = 3 if LO else 6

    def low(x):  # underside
        d = abs((x + AQ / 2) % AQ - AQ / 2)
        return sp + math.sqrt(max(0, ro * ro - d * d)) if d < ro else sp - .02
    xs = sorted({round(c + sg * ro * math.sin(PI / 2 * i / n), 4) for c in (-7, 0, 7) for sg in (-1, 1) for i in range(n + 1)} | {-3.5, 3.5})
    xs = [x for x in xs if -7 <= x <= 7]
    r = random.Random(12)
    if not broken:
        S.append(slab([(x, low(x), top) for x in xs], -1.05, 1.05))
    else:
        L = [x for x in xs if x <= -.9]
        S.append(slab([(x, low(x), top if x < -2.4 else top - .5 - .5 * (x + 2.4)) for x in L], -1.05, 1.05))
        R = [x for x in xs if x >= 2.1]
        S.append(slab([(x, low(x), top if x > 3.4 else top - 1.6 + 1.1 * (x - 2.1)) for x in R], -1.05, 1.05))
    gap = (lambda x: -2.6 < x < 3.4) if broken else (lambda x: False)
    for i in range(14):  # channel: ledge and parapet stones
        x = -6.5 + i
        if not gap(x):
            if i % 2 == 0 or gap(x - 1):
                w = 2 if not gap(x + 1) and i % 2 == 0 else 1
                S.append(rbox((x + (w - 1) / 2, top + .16, 0), (w, .34, 2.6), .07, "brass"))
            if r.random() > .2:
                h = r.choice((.75, .95, .75, .5))
                S.append(rbox((x, top + .3 + h / 2, .92), (.94, h, .5), .08, "shell", r.uniform(.88, 1.06)))
    for c in (-7, 0, 7):  # voussoirs
        for i in range(0 if LO else 8):
            a0, a1 = -90 + 22.5 * i, -67.5 + 22.5 * i
            am = math.radians((a0 + a1) / 2)
            x = c + 2.9 * math.sin(am)
            if abs(x) < 7 and not (broken and c == 0 and gap(x)):
                S.append(arcblock(c, sp, ro - .04, ro + .62, a0 + .6, a1 - .6, -1.2, 1.2, .07, "shell", 1.12 if i % 2 else 1.0, 1))
    for x in (-3.5, 3.5):
        S += [rbox((x, 2.4, 0), (1.75, 4.7, 1.85), .12, "shell", .94), rbox((x, sp - .08, 0), (2.2, .5, 2.5), .1, "brass"), rbox((x, -.1, 0), (2.4, 1.0, 2.7), .16, "shell", .9), rbox((x, -5, 0), (2.0, 9, 2.2), .1, "dark", .6)]
        S += crack(flat((x, 0, .925), Z), zig(-.2, 4.3, 2.3, int(x * 2)), .13)
    S += crack(flat((-3.5, 0, 1.05), Z), zig(.3, 8.4, 2.0, 7, a=-70), .13) + crack(flat((3.5, 0, 1.05), Z), zig(-.2, 8.3, 1.7, 3, a=-110), .12)
    if broken:
        S = S + rock((.2, -.6, 1.3), 1.9, 4) + rock((1.7, -.7, .2), 1.4, 8) + rock((-1.4, -.8, -.4), 1.3, 5)
        K = net(ruled([(-1.6, 8.7, 1.2), (-1.2, 7.6, 1.15), (-1.9, 6.2, 1.2)], [(3.6, 9.0, 1.2), (2.6, 7.0, 1.15), (2.4, 5.4, 1.2)], .9, .25), 3, 4, .86, .08, seed=6)
        K += net(ruled([(-3.4, 5.0, 1.35), (-1.6, 6.4, 1.3)], [(-4.4, -1, 3.8), (-1.2, -1, 4.2)], .1, .4), 2, 5, seed=1)
        K += cocoon((.9, 7.6, 1.15), .7, 1.05, 0, seed=3)
    else:
        K = net(ruled([(1.0, 9.1, 1.36), (3.4, 9.2, 1.36), (6.0, 9.1, 1.36)], [(2.0, 1.4, 1.6), (3.4, .2, 1.8), (4.8, 1.4, 1.6)], .0, .35), 3, 5, .86, .06, seed=8, scallop=.35)
        K += rope((-6.2, 9, 1.3), (1.0, 9.0, 1.3), .12, 1.5)
    return aged(S, 7 + broken), K


def dome_husk():
    """Collapsed dome: a drum with an arcade, a third of the shell left standing with its ribs."""
    S = []
    d = Rev((0, 0, 0), [(4.9, -9, 0, "dark", .6), (4.7, -.8, 0, None, .9), (4.7, -.8, 0, "shell", 1), (5.1, -.7, .12), (5.0, .5, .14), (4.55, .7, .06), (4.5, 3.4), (4.5, 3.4, 0, "brass"), (4.95, 3.55, .08), (4.95, 4.0, .08), (4.5, 4.1), (3.9, 4.1, 0, "dark", .3), (3.8, 3.0), (0, 3.0)], n=34, ms=4)
    S.append(d.part())
    for i in range(7):
        S += win(d.place(-78 + 26 * i, 2.05), 1.25, 2.1)
    q = [(4.55 * math.cos(PI / 2 * i / 7), 4.0 + 4.9 * math.sin(PI / 2 * i / 7)) for i in range(8)]
    q[-1] = (.25, q[-1][1])
    cols = [(-128, 5.2), (-118, 6.6), (-104, 6.5), (-98, 7.8), (-80, 8.0), (-74, 8.6), (-52, 8.75), (-30, 8.8), (-26, 8.1), (-12, 7.9), (-7, 6.7), (8, 6.5), (12, 5.4), (30, 5.2), (34, 4.7), (52, 4.6)]
    S.append(wall((0, 0, 0), q, cols, .42, rows=6, ring=False, dark=.35))
    pt = lambda a, i, h=.06: V(cyl(a, q[i][1], q[i][0] + h))
    for a, k in ((-100, 6), (-64, 8), (-28, 7), (8, 5), (44, 5), (80, 4)):  # ribs outlive the shell
        S.append(tube([pt(a, i) for i in range(k)], [.17, .12], "brass", n=5, k=0))
    for a, y, L, g in ((-48, 6.4, 2.0, -70), (-84, 6.0, 1.4, -110), (30, 3.0, 1.6, -100)):
        S += crack(d.place(a, 3.9) if y > 4 else d.place(a, y), zig(0, 0, L * .6, int(y * 9), a=g), .12)
    S = rot(S, Z, -5)
    for i, (x, y, z, s) in enumerate(((3.4, -.4, 5.0, 1.9), (5.6, -.6, 3.0, 1.5), (1.4, -.7, 5.8, 1.1), (-4.6, -.7, 4.4, 1.3), (2.5, 3.7, 1.0, 1.8))):
        S += rock((x, y, z), s, i + 21)
    S.append(wall((4.2, -.6, 4.8), [(2.2, 0), (2.0, 1.2), (1.5, 2.2)], [(-60, 1.0), (-30, 1.8), (0, 2.1), (30, 1.5), (60, .8)], .4, ring=False, rows=2))
    S = aged(S, 9)
    a0 = V(cyl(-30, 8.6, .9))
    K = net(ruled([a0 + V((0, .2, 0)), V(cyl(-10, 7.0, 3.3)), V(cyl(6, 6.6, 3.8))], [V(cyl(80, 4.5, 5)), V(cyl(55, 4.5, 5.1)), V(cyl(28, 5.0, 4.9))], .5, .2), 4, 5, .86, .08, seed=7)
    K += net(ruled([V(cyl(-20, 5.6, 4.7)), V(cyl(2, 5.4, 4.8))], [(-1.6, -1.4, 8.2), (2.4, -1.4, 8.6)], .1, .4), 3, 5, seed=3, th=.08)
    K += rope(a0, (-9, 8.4, 1), .15, 1.0) + rope(cyl(76, 5.0, 4.8), (9.2, 6.5, -1), .14, .5) + tuft(a0, Y, .2, 1.4, 5)
    return S, K


def hand(s=1, curl=(.35, .55, .5), spread=8, thumb=-30, grip=0):
    """Giant's right hand, palm down, fingers toward +X, wrist at the origin."""
    S = [rbox((1.25, 0, 0), (2.5, 1.0, 2.7), .42, "shell", bs=2), rbox((1.2, .42, 0), (1.7, .5, 1.9), .2, "shell", 1.06), Rev((0, 0, 0), [(.85, -.5), (1.05, -.45, .05, "brass"), (1.05, .1, .08), (.8, .16), (.7, .3, 0, "dark"), (0, .3)], n=16, axis=X, ms=9).part()]
    for i in range(4):
        z = -1.02 + .68 * i
        p, a = V((2.45, .02, z)), math.radians(-6)
        yaw = math.radians((i - 1.5) * -spread)
        L = (1.05, .85, .72)[0:3] if i in (1, 2) else (.92, .86, .62)
        for j, l in enumerate(L):
            a += curl[j] * (1 + .12 * ((i * 7) % 3 - 1))
            d = V((math.cos(a) * math.cos(yaw), -math.sin(a), -math.cos(a) * math.sin(yaw)))
            if not LO:
                S.append(ball(p, .33 - .03 * j, "dark", .8, n=3))
            S.append(beam(p + d * .12, p + d * (l + .1), .64 - .05 * j, .60 - .05 * j, .19, "shell", 1 + .04 * j, .56 - .05 * j, .52 - .05 * j))
            if j == 0:
                S.append(beam(p + d * (l - .16), p + d * (l + .02), .68, .64, .06, "brass"))
            p = p + d * (l + .06)
    t = math.radians(thumb)
    p = V((.7, -.15, 1.35))
    for j, l in enumerate((1.0, .85)):
        d = V((math.cos(t), -.18 - .25 * j, -math.sin(t))).normalized()
        S.append(beam(p, p + d * l, .68 - .06 * j, .62 - .06 * j, .19, "shell", 1.02, .58, .54))
        p, t = p + d * (l + .04), t + .7
    return [q.map(lambda v: v * s) for q in S]


def giant():
    """A fallen robot of Bolt's own kind. Local +X is toward the road, +Z toward the runner."""
    H, R = [], 4.1
    sph = Rev((0, 0, 0), [(0, -R)] + [(R * math.cos(math.radians(a)), R * math.sin(math.radians(a)) * .94) for a in range(-75, 90, 15)] + [(0, R * .94)], "shell", 34, ms=99)
    H.append(sph.part())

    def on(a0, y0):  # wrap plates on the round head, front = +Z
        def fn(u, v, h):
            a, e = a0 + u / R, y0 + v / R
            return V((math.sin(a) * math.cos(e), math.sin(e) * .94, math.cos(a) * math.cos(e))) * (R + h)
        return fn
    vis = on(0, -.12)
    H += [plate(rrect(5.6, 2.9, 1.2, 7, 3), vis, .06, "dark", .02, .42, mids=3, bs=1)] + [rim(rrect(6.3, 3.6, 1.5, 7, 3), vis, .36, .30, "shell", .1, 1.12), rim(rrect(5.75, 3.05, 1.25, 7, 3), vis, .16, .2, "brass", .05)][:1 if LO else 2]
    for sx in () if LO else (-1, 1):  # closed, dead eyes: the arches Bolt smiles with, turned over
        H.append(plate(C.smile(1.5, .72, .3, 8, -1), on(sx * .36, -.10), .14, "shell", .03, (.34, .42, .50), bs=1))
    H += crack(vis, zig(1.5, 1.3, 2.9, 4, 6, -118), .15, .075) + crack(on(.12, .75), zig(0, 1.2, 3.0, 9, 6, -80), .2) + crack(on(-.8, .7), zig(0, .6, 2.0, 5, 5, -60), .15)
    # crest band over the skull, ear pods, one antenna and the stump of the other
    crest = [V((0, math.sin(a) * .94, math.cos(a))) * (R + .06) for a in [math.radians(38 + 11 * i) for i in range(12)]]
    H.append(tube(crest, [.30, .42, .42, .34], "brass", n=6, k=0, sq=1.5, up=X))
    for sx in (-1, 1):
        ear = Rev((sx * R * .93, 0, 0), [(1.5, -.5), (1.62, -.3, .05, "brass"), (1.62, .25, .1), (1.25, .5, .08), (1.2, .4, 0, "shell"), (.9, .55, .1), (.62, .55, 0, "brass"), (.62, .72, .05), (.44, .72, 0, "dark", .6), (.40, .6), (0, .6)], n=24, axis=X * sx, ms=99)
        H.append(ear.part())
        if sx > 0:
            H += [Rev((sx * R * .93, 0, 0), [(0, .6), (.38, .62), (.3, .72, .04), (0, .74)], "glowT", 12, X * sx, ms=99).part()]
        a, b = V((sx * 4.2, 1.2, -.3)), V((sx * 4.9, 3.0 if sx < 0 else 5.4, -.9))
        H.append(beam(a, a.lerp(b, .98), .72, .62, .16, "brass", 1, .42, .42))
        if sx > 0:
            H.append(ball(b + V((0, .2, 0)), .55, "brass", n=5))
    H = rot(rot(rot(H, X, -6), Z, 17), Y, 20)
    H = [q.map(lambda p: p + V((-1.0, 3.5, -1.6))) for q in H]
    S = H
    # chest and shoulder half under the mist
    S += [ball((-6.2, -1.6, -4.4), (5.4, 4.2, 4.6), "shell", .95, n=5), C.torus((-3.7, .2, -3.2), V((.9, .5, .55)), 2.7, .42, "brass", 1, 26, 6)]
    sh = V((-6.0, .3, 2.6))
    S += [ball(sh, (2.5, 2.3, 2.4), "shell", n=6), C.torus(sh + V((1.0, -.05, .5)), V((1, -.06, .35)), 2.05, .28, "brass", 1, 24, 6)]
    # forearm across the front, hand on the ground beside the road
    el, wr = V((-4.4, -.35, 3.4)), V((2.1, .55, 4.1))
    d = (wr - el).normalized()
    S.append(Rev(el, [(0, -1.2), (1.0, -1.0, .3), (1.55, -.2, .3), (1.75, 1.2, .2), (1.7, 2.3), (1.7, 2.3, 0, "brass"), (1.88, 2.4, .06), (1.88, 2.85, .06), (1.62, 2.9, 0, "shell"), (1.5, 4.7), (1.5, 4.7, 0, "brass"), (1.62, 4.8, .06), (1.62, 5.2, .06), (1.35, 5.25, 0, "shell"), (1.2, 6.3, .12), (.9, 6.5, .1), (.8, 6.7, 0, "dark"), (0, 6.7)], n=24, axis=d, ms=9).part())
    hd = rot(rot(hand(1.18), Z, 2), Y, -6)
    S += [q.map(lambda p: p + wr) for q in hd]
    S += crack(lambda u, v, h: el + d * (2.2 + u) + (Y * math.cos(v / 1.6) + Z * math.sin(v / 1.6)) * (1.76 + h) if u < .2 else el + d * (2.2 + u) + (Y * math.cos(v / 1.6) + Z * math.sin(v / 1.6)) * (1.95 + h), zig(-1.9, .2, 1.7, 3, 5, 25), .14)
    S = aged(S, 2, 1.08)
    for i, (x, y, z, s) in enumerate(((3.0, -.5, 1.0, 1.9), (4.6, -.6, .4, 1.3), (2.9, -.7, -2.6, 2.3), (5.4, -.8, 2.0, .9), (.4, -.8, 6.6, 1.2), (-2.6, -.9, 6.4, 1.7), (4.4, -.6, -3.2, 1.4))):
        S += aged(rock((x, y, z), s, i + 31), i, .85)
    top = V((-3.0, 6.7, -1.2))
    K = net(ruled([(-4.4, 5.4, .8), (-3.2, 6.9, -.6), (-2.2, 6.95, -3.2)], [(-8.4, 1.0, 3.8), (-9.2, 2.2, .4), (-9.6, 1.0, -4.0)], .1, .15), 4, 4, .86, .10, seed=3)
    K += net(ruled([(2.2, 3.4, -.2), (1.9, 5.2, -2.0), (.4, 6.4, -3.4)], [(5.8, -1.2, .6), (6.0, -1.2, -2.6), (5.4, -1.2, -5.6)], .2, .35), 4, 5, .86, .09, seed=5)
    K += net(lambda u, v: el + d * (3.1 + 2.9 * u + .5 * (v - .5)) + (Y * math.cos(-1.0 + 2.6 * v) + Z * math.sin(-1.0 + 2.6 * v)) * (1.92 - .14 * u), 3, 4, .72, .07, seed=8, one=True, fill=.15)
    K += net(ruled([wr + V((.2, .9, .4)), wr + V((1.6, .85, 1.2))], [(1.2, -1.2, 7.4), (4.6, -1.2, 7.0)], .0, .3), 3, 3, .86, .07, seed=1)
    K += rope(top, (-9.5, 11, -5), .2, .7) + rope((1.6, 5.6, -2.2), (3.2, 9.6, -9.5), .16, .9)
    return S, K


def giant_hand():
    """The other hand of a giant: it rises out of the mist, tied down by silk."""
    A = [Rev((0, 0, 0), [(1.9, -9), (1.75, -2.2), (1.75, -2.2, 0, "brass"), (1.95, -2.1, .06), (1.95, -1.6, .06), (1.65, -1.5, 0, "shell"), (1.35, 1.6), (1.35, 1.6, 0, "brass"), (1.52, 1.7, .06), (1.52, 2.15, .06), (1.1, 2.2, 0, "dark"), (.9, 2.7), (0, 2.7)], n=22, ms=5).part()]
    h = hand(1.35, (.2, .42, .5), 11, -36)
    A += [q.map(lambda p: p + V((0, 2.6, 0))) for q in rot(rot(h, Z, 84), Y, -90)]  # palm to the runner
    A = rot(rot(A, Z, -12), X, 6)
    S = aged(A, 4, 1.05)
    for i, (x, z, s) in enumerate(((2.4, 1.6, 1.7), (-2.2, 1.8, 1.4), (.6, 2.9, 1.0))):
        S += aged(rock((x, -.8, z), s, i + 41), i)
    K = net(ruled([(-.6, 5.0, 1.0), (.8, 6.4, 1.2), (2.4, 5.6, .8)], [(-4.6, -1.4, 3.4), (0, -1.4, 5.0), (4.6, -1.4, 3.6)], .1, .3), 5, 6, .86, .08, seed=4)
    K += rope((1.4, 7.8, .5), (8.5, 6.5, -2), .14, 1.0) + rope((.2, 7.0, 0), (-8, 7.8, -1), .14, .9)
    return S, K


def rubble(which=0):
    """low cluster for the near bank"""
    r = random.Random(50 + which)
    if which == 0:
        S = post((-1.8, 0, .2), .62, 3.6, 3) + post((.5, 0, -.8), .62, 2.0, 5, lean=8) + rot([Rev((2.9, -.1, .9), [(.62, -1.7), (.6, 1.4), (0, 1.4)], n=14, axis=(1, .16, -.35), ms=9).part()], Z, 0)
    else:
        S = [slab([(-3.0, -6, 1.6), (-2.2, -6, 2.4), (-2.1, -6, 3.3), (-.9, -6, 3.5), (-.8, -6, 2.6), (.6, -6, 2.3), (.7, -6, 1.2), (2.4, -6, .9)], -.6, .6)]
        S += [rbox((-1.5, 3.55, 0), (1.5, .3, 1.5), .06, "brass")] + win(flat((-1.5, 1.7, .6), Z), .8, 1.7) + crack(flat((.1, 1.4, .6), Z), zig(0, .7, 1.6, 4), .12)
    for i in range(6):
        S += rock((r.uniform(-3, 3.4), -.5 + r.uniform(-.2, .2), r.uniform(.6, 2.4)), r.uniform(.7, 1.5), i + 60 + 9 * which, r.uniform(.85, 1.05))
    S = aged(S, 11 + which)
    if which == 0:
        K = net(ruled([(-1.9, 3.5, .5), (-1.3, 2.2, .7)], [(.3, 1.9, -.2), (.9, .6, .2)], .5, .2), 2, 3, .86, .06, seed=4) + net(ruled([(-2.4, 3.0, .4), (-1.4, 3.1, .7)], [(-3.8, -.9, 2.4), (-1.0, -.9, 2.8)], 0, .35), 2, 4, seed=6, th=.06)
    else:
        K = net(ruled([(-2.6, 2.4, .7), (-.9, 3.4, .7)], [(-3.6, -.9, 2.8), (.2, -.9, 3.0)], 0, .3), 3, 4, seed=2, th=.06)
    return S, K


def silk_spire():
    """The Weaver's work: a tower no longer seen, only its broken top sticks out of the silk."""
    r = random.Random(3)
    S = [wall((0, 0, 0), [(1.9, 9), (1.8, 14)], jag(8, 13.6, 16.2, 9), .5), Rev((0, 0, 0), [(1.8, 12.2), (2.2, 12.3, .06, "brass"), (2.2, 12.8, .06), (1.8, 12.9)], n=18, ms=99).part()]
    for a in (-30, 25, 70):
        S += win(Rev((0, 0, 0), [(1.87, 9), (1.8, 14)], n=12).place(a, 11.2), .7, 1.4)
    n, m, v, f = (12, 9) if LO else (22, 17), 0, [], []
    n, m = n
    rad = lambda t: 5.2 * (1 - t) ** 2.1 + 2.0 + .35 * math.sin(t * 9)
    for i in range(m + 1):
        t = i / m
        for j in range(n):
            a = 360 * j / n + 34 * t
            fold = 1 + .15 * (abs(math.sin(math.radians(a) * 3.5)) - .5) * (1 - .3 * t)
            v.append(cyl(a, -4 + 15.2 * t + (.9 * math.sin(math.radians(a) * 2) if i == m else 0), rad(t) * fold))
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m) for j in range(n)]
    body = Part(v, f, "silk", .84, V((0, 0, 0)))
    body.thr = .2
    K = [body]
    for k in range(3 if LO else 5):  # cables wound round it
        y0, a0 = r.uniform(-1, 6), r.uniform(0, 360)
        pts = []
        for i in range(12):
            t = i / 11
            y = y0 + 4.5 * t
            pts.append(cyl(a0 + 250 * t, y, rad((y + 4) / 15.2) * 1.09))
        K.append(tube(pts, [.10, .2, .16, .2, .08], "silk", 1.08, n=5, k=0))
    for a, y in ((-34, 2.3), (12, 5.0), (44, 1.4)):  # mouths of the nest
        R0 = rad((y + 4) / 15.2)
        pl = lambda u, v, h, a=a, y=y, R0=R0: cyl(a + math.degrees(u / R0), y + v, R0 * 1.02 + h - .34 * v)
        S.append(plate(rrect(1.5, 2.0, .7, 2, 2), pl, .10, "dark", .02, .12, bs=1))
        K.append(rim(rrect(2.1, 2.6, 1.0, 2, 2), pl, .36, .32, "silk", .12, 1.05))
    S = rot(aged(S, 6), Z, 4)
    K = rot(K, Z, 4)
    K += net(ruled([(-1.4, 9.6, 1.8), (0, 9.8, 2.2), (1.4, 9.4, 1.8)], [(-6.8, -1.5, 6.0), (0, -1.5, 8.4), (6.8, -1.5, 5.6)], .3, .1), 6, 6, .86, .08, seed=5)
    K += rope((1.6, 11.6, .5), (9.5, 10, 0), .17, 1.2) + rope((-1.8, 11.4, .5), (-9.5, 9, 0), .17, 1.1)
    K += cocoon((2.9, 9.7, 1.8), 1.6, 1.05, 10, seed=8) + rope((1.2, 10.8, 1.2), (4.6, 9.5, 2.4), .12, .2) + cocoon((-3.4, 9.2, 2.0), .86, .95, -8, seed=4) + rope((-1.2, 10.8, 1.2), (-4.8, 9.0, 2.6), .12, .2)
    return S, K


def silk_span():
    """A torn sail of silk along the bank, from one tall thing to the next. 20 m along X."""
    K = net(ruled([(-10, 11.5, -1), (0, 7.4, 0), (10, 10.5, .5)], [(-9, 6.4, .6), (0, 4.4, 1.2), (9, 5.6, .8)], 0, 0), 9, 3, .86, .10, seed=12, scallop=.45, drop=((4, 0), (0, 2), (8, 2)))
    K += rope((-10, 11.6, -1), (10, 10.6, .5), .17, 3.3, seg=12)
    K += rope((-3.6, 6.0, .8), (-4.6, -2, 2.4), .13, .1) + rope((3.4, 5.6, 1.0), (4.4, -2, 2.6), .13, .1)
    K += cocoon((-.6, 5.2, 1.0), .5, 1.05, 0, seed=6) + cocoon((5.8, 6.4, .8), .5, .8, 20, seed=9)
    return [], K


def far_tower(c, r, h, seed):
    n = 7
    p = [Rev(c, [(r * 1.2, -6), (r, h * .3), (r * .92, h * .74), (r * 1.14, h * .75, 0, "brass"), (r * 1.14, h * .79), (r, h * .79, 0, "shell")], n=9, ms=99).part(),
         wall(c, [(r, h * .78), (r * .96, h)], jag(n - 1, h * .86, h * 1.06, seed), r * .3, rows=1, b=.05)]
    for a in (-30, 32):
        p.append(plate((lambda w, q: ([V((-w, q)), V((0, q + w)), V((w, q))], [V((-w, -q)), V((0, -q)), V((w, -q))]))(r * .2, h * .06), lambda u, v, d: V(c) + cyl(a, h * .52, r * .97 + d) + V((u, v, 0)), .04, "dark", 0, .3, bs=1))
    return [C.front(q) for q in p]


def far_arches(x0, x1, y, z, n, seed, gone=()):
    w, cols, out = (x1 - x0) / n, [], []
    for i in range(n):
        if i in gone:
            if cols:
                out.append(slab(cols, z - .7, z + .7, .05)); cols = []
            continue
        for a in (-90, -55, -20, 20, 55, 90):
            a = math.radians(a)
            cols.append((x0 + w * (i + .5) + w * .36 * math.sin(a), y - w * .55 + w * .42 * math.cos(a), y + .5))
    if cols:
        out.append(slab(cols, z - .7, z + .7, .05))
    for i in range(n + 1):
        if not (i in gone and i - 1 in gone):
            out.append(beam((x0 + w * i, -6, z), (x0 + w * i, y - w * .4, z), w * .27, 1.3, 0, "shell", .92))
    return out


def ruin_skyline(which="a"):
    """Far quarter of dead towers, strung together."""
    T = [(-19, 2.4, 13), (-13.5, 1.7, 20), (-9, 2.8, 15), (-2.5, 2.0, 24), (4, 3.0, 14), (10.5, 1.8, 19), (16, 2.6, 23), (21, 1.7, 12)] if which == "a" else \
        [(-20, 2.0, 18), (-14, 3.2, 12), (-6, 1.8, 16), (0, 2.8, 22), (12, 2.0, 26), (18.5, 2.9, 15)]
    S, r = [], random.Random(6 if which == "a" else 8)
    pos = []
    for i, (x, w, h) in enumerate(T):
        c = V((x, 0, r.uniform(-2.5, 2)))
        k = r.uniform(-7, 7)
        S += rot(far_tower(c, w, h, i + 3), Z, k, c)
        pos.append(c + V((-math.sin(math.radians(k)) * h * .8, h * .8, 0)))
    S += far_arches(-20, 2, 7.5, 3, 7, 1, (3,)) if which == "a" else far_arches(-4, 20, 9, 3, 7, 2, (4,))
    S = aged(S, 8 if which == "a" else 9, .95)
    K = []
    for i, (a, b) in enumerate(zip(pos, pos[1:])):
        K += rope(a + Z, b + Z, .26, 1.8, flare=2.2, seg=7, n=5)
    a, b = pos[3], pos[4]
    K += net(ruled([a + Z, a + Z - Y * 7], [b + Z, b + Z - Y * 5], 1.5, .25), 3, 4, .86, .16, k=2, seed=3)
    return S, K


def silk_arch():
    """Gate at a section start: an old arch the Weaver has made her own. Everything over the lanes stays above 4 m."""
    S, sp, n = [], 2.0, 9
    for i in range(n):
        a0, a1 = -90 + 180 * i / n + .8, -90 + 180 * (i + 1) / n - .8
        if i != 6:
            S.append(arcblock(0, sp, 5.6, 6.5, a0, a1, -.55, .55, .12, "shell", 1.1 if i % 2 else .98, 2))
        if i not in (0, 6, 7):
            S.append(arcblock(0, sp, 5.48, 6.66, a0 - 2.6, a0 + 1.4, -.68, .68, .07, "brass", 1, 0))
    for sx in (-1, 1):
        S += [rbox((sx * 6.05, 1.0, 0), (1.2, 2.0, 1.3), .14, "shell"), rbox((sx * 6.05, 1.95, 0), (1.5, .4, 1.6), .1, "brass"), rbox((sx * 6.05, -.2, 0), (1.6, .8, 1.8), .14, "shell", .9), rbox((sx * 6.05, -3, 0), (1.2, 5, 1.3), .1, "dark", .6)]
        S += crack(flat((sx * 6.05, 1.0, .65), Z), zig(.1, .8, 1.5, 5 + sx), .1)
    S += [Rev((0, 8.2, 0), [(.95, -.7, 0, "brass"), (.95, .7, .1), (.66, .86, .05), (.62, .6, 0, "dark"), (0, .6)], n=20, axis=Z, ms=9).part(), Rev((0, 8.2, 0), [(0, .6), (.42, .62), (.36, .86, .05), (0, .76)], "glowT", 14, Z, ms=9).part()]
    S = aged(S, 12, 1.05)
    ap = lambda a, r=6.1, z=.0: V((r * math.sin(math.radians(a)), sp + r * math.cos(math.radians(a)), z))
    K = []
    # sheets from the shoulders down to the ground outside, and up into the dark
    K += net(ruled([ap(-24, 6.5, .2), ap(-48, 6.6, .2), ap(-78, 6.5, .2)], [(-9.6, 5.8, .4), (-10.4, 1.8, 1.0), (-8.8, -2, 1.4)], .5, .2), 4, 5, .86, .08, seed=2)
    K += net(ruled([ap(30, 6.5, .2), ap(52, 6.6, .2), ap(80, 6.5, .2)], [(9.8, 6.8, -.4), (10.8, 2.6, .2), (8.6, -2, 1.4)], .5, .2), 4, 5, .86, .08, seed=7)
    # torn curtain under the crown, wrapped round the broken stone
    K += net(ruled([ap(-34, 5.7, .3), ap(0, 5.75, .45), ap(48, 5.7, .3)], [ap(-52, 5.6, .3), V((-1.2, 5.7, .5)), V((1.6, 5.5, .5)), ap(64, 5.6, .3)], 0, 0), 8, 2, .86, .08, seed=5, scallop=.45)
    K += net(lambda u, v: ap(12 + 40 * u, 6.05 + .72 * math.sin(2 * PI * v * .82 + .4), .72 * math.cos(2 * PI * v * .82 + .4)), 4, 6, .7, .08, seed=4, fill=.3)
    K += rope(ap(-60, 6.6), (-12, 8.6, -2), .16, .9) + rope(ap(20, 6.6), (12, 10.4, -2), .17, 1.4) + rope(ap(-14, 6.7), (-12, 11.4, -1), .16, 1.4)
    for x, L, s, y, sd in ((-3.35, .15, 1.02, 7.0, 1), (-1.35, .1, .72, 7.7, 2), (2.0, .5, 1.05, 7.6, 3), (4.0, .05, .74, 6.6, 4)):
        K += cocoon((x, y, .1), L, s, -x * 3, seed=sd)
    return S, K


def silk_canopy():
    """8 m of silk roof between leaning columns; one after another they make a tunnel."""
    S = []
    for sx in (-1, 1):
        S += [q.map(lambda p: p + V((sx * 6.9, 0, 0))) for q in rot(post((0, 0, 0), .68, 7.6, 4 + sx), Z, -sx * 7 * -1)]
        S.append(rbox((sx * 6.9, .1, 0), (2.0, .7, 2.0), .14, "shell", .92))
    S = aged(S, 14)
    rf = lambda x: 5.35 + .052 * x * x + .000 * x
    line = lambda z, k: [(x, rf(x) + k * math.sin(x * 1.3 + z), z) for x in (-7.8, -5.2, -2.6, 0, 2.6, 5.2, 7.8)]
    K = net(ruled(line(-4, .18), line(4, .18), -.55, 0), 6, 4, .86, .085, seed=11, drop=((2, 1), (4, 2)), fill=.06, scallop=.12, jit=.24)
    for sx in (-1, 1):
        K += net(ruled([(sx * 7.6, 8.2, -2.4), (sx * 7.6, 7.6, 0), (sx * 7.6, 8.2, 2.4)][::sx], [(sx * 9.4, -2, -3.4), (sx * 9.8, -2, 0), (sx * 9.4, -2, 3.4)][::sx], .2, .25), 3, 5, .86, .08, seed=6 + sx)
        if LO:
            continue
        K += rope((sx * 6.6, 7.4, .1), (sx * 4.2, 6.1, 3.7), .12, .3) + rope((sx * 6.6, 7.4, -.1), (sx * 4.2, 6.1, -3.7), .12, .3)
    if not LO:
        K += cocoon((3.0, 6.0, 1.4), .02, .58, 0, seed=3)
    return S, K


# ---------------------------------------------------------------- on and beside the road (play.py's helpers)
def road_r(name, seed):
    """The road itself, worn: same plates, same lane lines. Cracks are hairline dark, never lines you could take for a hazard."""
    P = PL
    L, r = 8.0, random.Random(seed)
    P["extrude_z"]("road", [(-3.8, -.6), (3.8, -.6), (3.8, -.055), (-3.8, -.055)], -L / 2, L / 2, 6, 0, .3)
    for ix, (x0, x1) in enumerate(((-3.52, -1.285), (-1.115, 1.115), (1.285, 3.52))):
        for k in range(3):
            z0 = -L / 2 + L / 3 * k + .018
            z1 = z0 + L / 3 - .036
            sunk = r.choice((0, 0, -.008, -.014))
            P["plate"](x0, x1, z0, z1, r.uniform(.74, 1.0), sunk, cr=r.choice((.09, .16, .26)))
            for x, z in ((x0 + .16, z0 + .16), (x1 - .16, z1 - .16)):
                if r.random() < .6:
                    P["lathe"]("road", [(.055, -.002), (.036, .003)], 6, (x, 0, z), tint=.5, wear=0)
            if r.random() < .5:  # a crack from one edge toward the middle
                sd = r.choice((-1, 1))
                p, d = V(((x0 if sd < 0 else x1), 0, r.uniform(z0 + .6, z1 - .6))), V((-sd, 0, r.uniform(-.7, .7))).normalized()
                pts = [p.copy()]
                for j in range(4):
                    p = p + (d + V((0, 0, r.uniform(-.8, .8)))).normalized() * r.uniform(.24, .4)
                    pts.append(p.copy())
                bm = P["bmesh"].new()
                rows = []
                for j, q in enumerate(pts):
                    w = .032 * (1 - j / 4) + .004
                    rows.append([bm.verts.new((q.x, sunk + .003, q.z - w)), bm.verts.new((q.x, sunk + .003, q.z + w))])
                for a, b in zip(rows, rows[1:]):
                    f = bm.faces.new((a[0], a[1], b[1], b[0]))
                    f.normal_update()
                    if f.normal.y < 0:
                        f.normal_flip()
                P["finish"](bm, "road", .3, True, 0)
    for sx in (-1, 1):
        for k in range(3):
            z0 = -L / 2 + L / 3 * k + .018
            a, b = sorted((sx * 3.56, sx * 3.8))
            P["plate"](a, b, z0, z0 + L / 3 - .036, r.uniform(.55, .75), cr=.03, b=.03, mid=False)
        P["extrude_z"]("glowT", [(sx * 1.2 - .06, -.06), (sx * 1.2 + .06, -.06), (sx * 1.2 + .06, -.012), (sx * 1.2 + .045, -.002),
                                 (sx * 1.2 - .045, -.002), (sx * 1.2 - .06, -.012)], -L / 2, L / 2, 6, 0, caps=False)
    return P["done"](name, False, 1, dist=.12, rays=12)


def road_edge_r():
    P, L = PL, 8.0
    pr = [(-.24, -1.2), (.24, -1.2), (.34, -.75), (.34, .07), (.29, .1), (.29, .24), (.34, .27), (.34, .4),
          (-.34, .4), (-.34, .27), (-.29, .24), (-.29, .1), (-.34, .07), (-.34, -.75)]
    P["extrude_z"]("dark", pr, -L / 2, L / 2, 6, 0, .95)
    cop = [(-.3, .34), (.3, .34), (.36, .39), (.36, .47), (.335, .52), (.28, .545), (-.28, .545), (-.335, .52), (-.36, .47), (-.36, .39)]
    for z0, z1, t in ((-4, -2.0, .56), (-2, -.62, .62), (.1, 2, .52), (2, 3.05, .6), (3.4, 4, .5)):
        P["extrude_z"]("shell", cop, z0 + .012, z1 - .012, 2, .03, t)
    for c, s, a in (((.05, .43, -.3), (.42, .14, .3), .4), ((-.12, .43, 3.22), (.3, .12, .2), -.3)):  # what is left of the missing stones
        P["box"]("shell", c, s, .03, 1, (.1, a, .12), .5)
    for sx in (-1, 1):  # the light strip only lives in places
        q = [(sx * .28, .115), (sx * .31, .125), (sx * .31, .215), (sx * .28, .225)]
        P["extrude_z"]("glowT", q, -1.5, -.4, 1, 0, .7)
    br = [(-.35, .02), (.35, .02), (.385, .06), (.4, .42), (.385, .5), (.3, .56), (-.3, .56), (-.385, .5), (-.4, .42), (-.385, .06)]
    for z in (-2, 2):
        P["extrude_z"]("brass", br, z - .27, z + .27, 1, .035, .5)
    P["box"]("glowT", (0, .563, -2), (.36, .02, .28), .008, 1, tint=.8, bottom=False)
    return P["done"]("road_edge_r", False, .55, (-1.2, .1), dist=.5)


def silk_edge():
    """Silk thrown over the parapet, right-hand side; it ends on the parapet's own face, never over the lanes."""
    sec = [(1.5, -1.6), (.62, -.2), (.44, .42), (.30, .60), (-.10, .62), (-.38, .56), (-.44, .30), (-.47, -.02)]
    P = lambda u, v: V((*(along([(*p, 0) for p in sec], v).xy + V((0, 0))), 3.5 - 7 * u + .5 * math.sin(v * 5 + 1)))
    return [], net(P, 7, 4, .88, .035, seed=3, scallop=.42, merge=.3)


def web_pillar():
    """Stands where `pillar` stands in level 1: a broken column, tied up. Same footprint and height."""
    P = PL
    P["box"]("shell", (0, .15, 0), (1.86, .3, 1.36), .08, 3, tint=.62)
    P["box"]("brass", (0, .36, 0), (1.62, .16, 1.24), .05, 2, tint=.55)
    # a fat fluted drum, sheared off on a slant, with its darker core showing
    n, rings = 24, []
    for y, k in ((.4, 1.0), (.55, .94), (1.5, .90), (2.2, .89)):
        rings.append([(math.cos(math.tau * i / n) * .82 * k * (1 if i % 2 else .94), y, math.sin(math.tau * i / n) * .62 * k * (1 if i % 2 else .94)) for i in range(n)])
    r = random.Random(4)
    jagged = [2.62 + .30 * math.cos(math.tau * i / n - .6) + .13 * (1 if (i // 3) % 2 else -1) for i in range(n)]
    rings.append([(p[0] * .985, jagged[i] - .05, p[2] * .985) for i, p in enumerate(rings[-1])])
    rings.append([(p[0] * .93, jagged[i], p[2] * .93) for i, p in enumerate(rings[-2])])
    rings.append([(p[0] * .7, jagged[i] - .02, p[2] * .7) for i, p in enumerate(rings[-3])])
    rings.append([(p[0] * .66, 2.25, p[2] * .66) for i, p in enumerate(rings[-4])])
    P["skin"]("shell", rings, tint=.74)
    P["lathe"]("dark", [(.5, 2.2), (.5, 2.42), (.3, 2.5)], 10, tint=.7)
    M = PL["group"](PL["Matrix"].Diagonal((1, 1, .76, 1)))
    with M:
        P["lathe"]("brass", [(.80, 1.9), (.87, 1.93), (.87, 2.1), (.80, 2.13)], 20, tint=.6)
    e = lambda a, y, k=1.0: (math.sin(math.radians(a)) * .82 * k, y, math.cos(math.radians(a)) * .62 * k)
    band = lambda y0, y1, a0, a1, r0, k=.98: ([e(a0 + (a1 - a0) * i / 8, y0 + (y1 - y0) * i / 8, k) for i in range(9)], [r0 * .8, r0, r0 * 1.1, r0, r0 * .8])
    t = [band(.75, 1.35, -190, 190, .12), band(1.75, 1.05, -190, 190, .10), band(1.45, 2.35, -190, 190, .10), band(.5, .95, -200, 200, .09)]
    for a, y, x, z in ((-70, 1.7, -.9, .1), (-28, 1.35, -.62, .66), (24, 1.7, .5, .68), (74, 1.3, .9, .2), (150, 1.5, .6, -.6), (210, 1.5, -.6, -.6)):
        t.append(([e(a, y), e(a, y * .55, 1.10), (x, .03, z)], [.05, .085, .15]))
    t.append(([e(-30, 2.62), e(-22, 2.1, 1.05), e(-5, 1.55, 1.04)], [.12, .06, .12]))
    t.append(([e(40, 2.7), e(34, 2.1, 1.05), e(20, 1.6, 1.04)], [.12, .06, .12]))
    P["flesh"]("silk", t, [((.0, 1.32, .56), (.36, .30, .12))], voxel=.036, tris=1450, smooth=3,
               clip=lambda c: (setattr(c, "y", max(0, c.y)), setattr(c, "x", max(-.98, min(.98, c.x))), setattr(c, "z", max(-.74, min(.77, c.z)))))

    def lean(p):
        return V((p.x + .022 * p.y * p.y * .5, p.y, p.z))
    return P["done"]("web_pillar", True, .72, (0, 2.6), lean)


def web_wall():
    """One lane of the Weaver's curtain; strands meet the seams at fixed heights, so three in a row close the road."""
    P, W = PL, 1.24
    P["rng"] = random.Random(41)
    c = (0, 1.42, .16)
    t = []
    for y0, my, r in ((.12, .12, .2), (1.0, .95, .10), (1.9, 1.95, .10), (2.72, 2.5, .17)):  # through strands
        t.append(([(-W, y0, 0), (-.6, my, .06), (0, my * .98, .08), (.6, my, .06), (W, y0, 0)], [r, r * .85, r * .8, r * .85, r]))
    for x, y in ((-W, 1.42), (W, 1.42), (-.95, .1), (.95, .1), (-.95, 2.66), (.95, 2.66), (0, .08), (0, 2.6)):  # spokes
        t.append(([(x, y, .0), ((x + c[0]) / 2, (y + c[1]) / 2, .16), c], [.17, .085, .15]))
    for k in (.62, .98):  # rings of the web, sagging between the spokes
        q = [(-1.24 * k, 1.42), (-.95 * k, 1.42 + 1.24 * k), (0, 1.42 + 1.18 * k), (.95 * k, 1.42 + 1.24 * k), (1.24 * k, 1.42), (.95 * k, 1.42 - 1.30 * k), (0, 1.42 - 1.3 * k), (-.95 * k, 1.42 - 1.30 * k)]
        for (x0, y0), (x1, y1) in zip(q, q[1:] + q[:1]):
            mx, my = (x0 + x1) / 2 * .84, 1.42 + ((y0 + y1) / 2 - 1.42) * .84
            t.append(([(x0, y0, .12), (mx, my, .13), (x1, y1, .12)], [.075, .055, .075]))
    for sx in (-1, 1):  # feet on the road
        t.append(([(sx * .95, 1.0, .1), (sx * .85, .4, .32), (sx * .7, .03, .66)], [.08, .1, .17]))
    P["flesh"]("silk", t, [], voxel=.045, tris=2400, smooth=3, clip=lambda q: (setattr(q, "y", max(0, q.y)), setattr(q, "z", min(.74, q.z)), setattr(q, "x", max(-W, min(W, q.x)))))
    # dark sheet behind the strands: no way through
    P["poly"]("bioDark", [(-W, .0), (W, .0), (W, 2.74), (.6, 2.46), (0, 2.58), (-.6, 2.46), (-W, 2.74)], -.02, .14, .03, 1, .5)
    P["egg"](c, (.46, .52, .32), sub=2)                       # aim here
    bm = P["bmesh"].new()
    bm.from_mesh(P["parts"][-1].data)
    P["bmesh"].ops.delete(bm, geom=[q for q in bm.verts if q.co.y > -.10], context="VERTS")
    bm.to_mesh(P["parts"][-1].data)
    for x, y, s in ((-.72, 2.0, .15), (.78, .86, .16), (.62, 2.08, .11), (-.74, .72, .12)):
        P["ico"]("bioGlow", (x, y, .12), (s, s * 1.15, s), 1)
    for sx in (-1, 1):  # her claws hold the heart
        for y, dy in ((1.95, .55), (.9, -.5)):
            P["spike"]((sx * .80, y + dy * .55, .16), (-sx, -dy * 1.1, .9), .62, .11, (-sx * .05, -dy * .28, -.30))
    for x, L, b in ((-.98, .5, -.12), (-.34, .62, -.06), (.36, .66, .08), (.98, .5, .12)):
        P["spike"]((x, 2.42, -.04), (x * .2, 1, .1), L, .13, (b, .03, .2), .9)
    return P["done"]("web_wall", True, .62, (0, 2.5))


# ---------------------------------------------------------------- output
ROAD = {"road_slab_r": lambda: road_r("road_slab_r", 11), "road_slab_r2": lambda: road_r("road_slab_r2", 29), "road_edge_r": road_edge_r, "web_pillar": web_pillar, "web_wall": web_wall}
SCENE = {"giant": giant, "giant_hand": giant_hand, "leaning_tower": leaning_tower, "turbine_husk": turbine_husk, "aqueduct": aqueduct, "aqueduct_x": lambda: aqueduct(True), "dome_husk": dome_husk,
         "silk_edge": silk_edge, "rubble_a": lambda: rubble(0), "rubble_b": lambda: rubble(1), "silk_spire": silk_spire, "silk_span": silk_span, "ruin_skyline_a": ruin_skyline, "ruin_skyline_b": lambda: ruin_skyline("b"), "silk_arch": silk_arch, "silk_canopy": silk_canopy}
SIDES = {"giant": .54, "giant_hand": .55, "leaning_tower": .56, "turbine_husk": .5, "aqueduct": .6, "aqueduct_x": .6, "dome_husk": .52, "silk_spire": .5, "rubble_a": .6, "rubble_b": .6, "ruin_skyline_a": .6, "ruin_skyline_b": .6, "silk_arch": .5, "silk_canopy": .7}
NOLO = {"silk_edge", "rubble_a", "rubble_b", "ruin_skyline_a", "ruin_skyline_b"}
DIST = {"ruin_skyline_a": 4, "ruin_skyline_b": 4, "giant": 2.6}
COUNT = {}
tris = lambda o: sum(len(p.vertices) - 2 for m in [o, *o.children_recursive] if m.type == "MESH" for p in m.data.polygons)


FLAT = {"brass": (.36, .24, .10), "dark": (.05, .06, .13)}


def plain(parts):
    """far away brass and dark metal are only a colour: fewer draw calls"""
    for p in parts:
        if any(m in FLAT for m in p.fm):
            k = next(FLAT[m] for m in p.fm if m in FLAT) if all(m in FLAT for m in p.fm) else None
            if k is None:  # mixed part: split its vertices by material
                v, f, vt = [], [], []
                for q, m in zip(p.f, p.fm):
                    t = FLAT.get(m, (1, 1, 1))
                    key = {}
                    f.append(tuple(len(v) + i for i in range(len(q))))
                    for i in q:
                        v.append(p.v[i])
                        vt.append(tuple(a * b for a, b in zip(p.vt[i], t)))
                seen, vs, ts, to = {}, [], [], []
                for a, t in zip(v, vt):
                    key = (*(round(c, 5) for c in a), *(round(c, 4) for c in t))
                    if key not in seen:
                        seen[key] = len(vs)
                        vs.append(a)
                        ts.append(t)
                    to.append(seen[key])
                p.v, p.vt, p.f = vs, ts, [tuple(to[i] for i in q) for q in f]
            else:
                p.vt = [tuple(a * b for a, b in zip(t, k)) for t in p.vt]
            p.fm = ["shell" if m in FLAT else m for m in p.fm]
    return parts


def scenery(name, lo):
    global LO
    LO, C.LOD = lo, SIDES.get(name, 1) * (.36 if lo else 1)
    random.seed(3)
    S, K = SCENE[name]()
    S, K = S + [p for p in K if p.fm[0] != "silk"], [p for p in K if p.fm[0] == "silk"]
    if lo:
        S = plain(S)
    v, f = [], []
    for p in S + K:
        b = len(v)
        v += p.v
        f += [tuple(i + b for i in q) for q in p.f]
    tree, d = BVHTree.FromPolygons(v, f), DIST.get(name, 1.8)
    ob = bpy.data.objects.new(name + ("_lo" if lo else ""), None)
    bpy.context.scene.collection.objects.link(ob)
    for nm, parts, shade in (("stone", S, STONESHADE), ("web", K, SILKSHADE)):
        if parts:
            C.AOTINT = shade
            k = bpy.data.objects.new(f"{ob.name}_{nm}", C.mesh(nm, parts, tree, d))
            k.parent = ob
            bpy.context.scene.collection.objects.link(k)
    LO = False
    COUNT.setdefault(name, []).append(tris(ob))


def pack(path):
    """city.finish, then normals as bytes and positions as shorts: half the file, no visible change."""
    import json, struct
    C.finish(path)
    d = open(path, "rb").read()
    jl = struct.unpack("<I", d[12:16])[0]
    g, bin_ = json.loads(d[20:20 + jl]), d[28 + jl:]
    nor = {p["attributes"]["NORMAL"] for m in g["meshes"] for p in m["primitives"]}
    small = {}
    for n in g["nodes"]:
        if "mesh" in n and n["name"].endswith(("_stone", "_web")):
            ps = [g["accessors"][p["attributes"]["POSITION"]] for p in g["meshes"][n["mesh"]]["primitives"]]
            lo, hi = [min(a["min"][k] for a in ps) for k in range(3)], [max(a["max"][k] for a in ps) for k in range(3)]
            mid, k = [(x + y) / 2 for x, y in zip(lo, hi)], max(y - x for x, y in zip(lo, hi)) / 2
            n.update(translation=mid, scale=[k] * 3)
            for p in g["meshes"][n["mesh"]]["primitives"]:
                small[p["attributes"]["POSITION"]] = (mid, k)
    out, raws = b"", {}
    for i, a in enumerate(g["accessors"]):
        bv = g["bufferViews"][a["bufferView"]]
        raw = bin_[bv["byteOffset"]:bv["byteOffset"] + bv["byteLength"]]
        if i in nor:
            q = struct.unpack(f"<{a['count'] * 3}f", raw)
            raw = b"".join(struct.pack("<4b", *(max(-127, min(127, round(c * 31) * 4)) for c in q[k:k + 3]), 0) for k in range(0, len(q), 3))
            a.update(componentType=5120, normalized=True)
            a.pop("min", None), a.pop("max", None)
            bv["byteStride"] = 4
        if i in small:
            mid, k = small[i]
            q = struct.unpack(f"<{a['count'] * 3}f", raw)
            w = [max(-32767, min(32767, round((c - mid[j % 3]) / k * 32767))) for j, c in enumerate(q)]
            raw = b"".join(struct.pack("<4h", *w[j:j + 3], 0) for j in range(0, len(w), 3))
            a.update(componentType=5122, normalized=True, min=[min(w[j::3]) for j in range(3)], max=[max(w[j::3]) for j in range(3)])
            bv["byteStride"] = 8
        raws[i] = raw
    for m in g["meshes"]:  # corners that became equal share one vertex
        for p in m["primitives"]:
            at = [p["attributes"][k] for k in ("POSITION", "NORMAL", "COLOR_0")]
            n = g["accessors"][at[0]]["count"]
            w = [len(raws[k]) // n for k in at]
            ia = g["accessors"][p["indices"]]
            ix = struct.unpack(f"<{ia['count']}{'I' if ia['componentType'] == 5125 else 'H'}", raws[p["indices"]])
            seen, order, to = {}, [], []
            for v in range(n):
                key = tuple(raws[k][v * b:v * b + b] for k, b in zip(at, w))
                if key not in seen:
                    seen[key] = len(order)
                    order.append(v)
                to.append(seen[key])
            for k, b in zip(at, w):
                raws[k] = b"".join(raws[k][v * b:v * b + b] for v in order)
                g["accessors"][k]["count"] = len(order)
            ia["componentType"] = 5123 if len(order) < 65535 else 5125
            raws[p["indices"]] = struct.pack(f"<{len(ix)}{'H' if len(order) < 65535 else 'I'}", *(to[v] for v in ix))
    for i, a in enumerate(g["accessors"]):
        out += b"\0" * (-len(out) % 4)
        g["bufferViews"][a["bufferView"]].update(byteOffset=len(out), byteLength=len(raws[i]))
        out += raws[i]
    out += b"\0" * (-len(out) % 4)
    g["buffers"] = [{"byteLength": len(out)}]
    g["extensionsUsed"] = g["extensionsRequired"] = ["KHR_mesh_quantization"]
    j = json.dumps(g, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(out)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(out), b"BIN\0") + out)
    print(f"== packed {path}: {os.path.getsize(path) / 1e6:.2f} MB")


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = a.pop(0) if a and a[0].endswith(".glb") else OUT
    names = a or [*ROAD, *SCENE]
    for nm in names:
        if nm in ROAD:
            COUNT[nm] = [tris(ROAD[nm]())]
    for nm in names:
        if nm in SCENE:
            scenery(nm, False)
            if nm not in NOLO:
                scenery(nm, True)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    for path, lo in ((out, False), (out.replace(".glb", "_lo.glb"), True)):
        for o in bpy.data.objects:
            o.select_set((o.parent or o).name.endswith("_lo") == lo)
        if any(o.select_get() for o in bpy.data.objects):
            bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format="GLB", export_yup=True, export_apply=False, export_animations=False, export_skins=False, export_morph=False,
                                      export_texcoords=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_cameras=False, export_lights=False)
            pack(path)
    for nm, c in COUNT.items():
        print(f"== {nm}: {' / lo '.join(map(str, c))} tris")
    print("== total", sum(sum(c) for c in COUNT.values()))
