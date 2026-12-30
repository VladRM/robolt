"""ROBOLT chapter 5, the Hive: the comb where the Swarm keeps the light it stole -> public/models/hive.glb and hive_lo.glb

    blender -b -P blender/hive.py [-- OUT.glb module module ...]

Built with the helpers of city.py and port.py. New: `nectar`, liquid stolen light; its vertex colour is how bright it is (red over blue = amber),
and comb(), hexagon cells laid on any surface. Flesh is one material, `bio`; how dark it is lives in the vertex colours.
Everything over the road stays above 9.5 m, under the ribs above 7 m. `rotor_*` and `bot_*` sockets work as in the other chapters.
"""
import math, os, random, sys
import bpy
from mathutils import Matrix, Vector as V

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import port as P0
from port import C, R, PL
from city import X, Y, Z, PI, Part, Rev, arcblock, ball, beam, cyl, fan, finial, flat, frame, gdome, gear, housing, plate, rim, rot, rrect, seat, torus, tube

OUT = os.path.join(os.path.dirname(HERE), "public", "models", "hive.glb")
C.MATS["nectar"] = ("#22E3DC", 0, .3, 1.0)
C.GLOW = {*C.GLOW, "nectar"}
PL["MATS"]["nectar"] = ("22E3DC", .3, 0, "22E3DC", 1.0)
PL["GLOW"].add("nectar")
PL["SHADE"]["bio"] = (.62, 1.0, (.32, .22, .42))
rbox, shade, _tendril = R.rbox, C.shade, C.tendril


def tendril(pts, rad, seed=0, n=7, mat="bio", lump=.20, k=0, seg=None, tint=1):
    """city.py's, with fewer rings: this chapter has three times as many of them"""
    pts = [V(p) for p in pts]
    if k:
        pts = C.resample(C.chaikin(pts, k), max(5, round((seg or len(pts) * 3) * (.62 if R.LO else .74))))
    elif len(pts) > 8:
        pts = C.resample(pts, round(len(pts) * (.6 if R.LO else .74)))
    return _tendril(pts, rad, seed, min(n, 4 if R.LO else 9) if n < 11 or R.LO else 9, mat, lump * .8, 0, None, tint)


def claw(p0, lean, h, r, a, seed=0, curl=.55, mat="bio", n=8):
    d, p0 = cyl(a, 0, 1), V(p0)
    q = [p0 - Y * .4, p0 + d * lean * .55 + Y * h * .28, p0 + d * lean + Y * h * .60, p0 + d * lean * (1 - curl) + Y * h]
    return shade(C.tube(q, [r, r * 1.02, r * .72, r * .38, .015], mat, n=4 if R.LO else 6, seg=5 if R.LO else 8, k=3, sq=.78, up=d), .55, 1)


C.tendril = tendril          # the crawler's vines too
AMBER = (1, .5, .0)


# ---------------------------------------------------------------- comb
def surf(f, e=.04):
    """(u, v) -> point becomes (u, v, h) -> point h above the surface"""
    def P(u, v, h):
        if not h:
            return f(u, v)
        n = (f(u + e, v) - f(u - e, v)).cross(f(u, v + e) - f(u, v - e))
        return f(u, v) + n.normalized() * h
    return P


HEX = [(0, 2 / 3), (-.5, 1 / 3), (-.5, -1 / 3), (0, -2 / 3), (.5, -1 / 3), (.5, 1 / 3)]


def cells(items, wax=1, seed=1, rich=False):
    """items: (at(t, i, h), corners, kind, size). at: t 0..1 from the middle to corner i, h out of the surface.
    kinds: n = full to the brim, d = light deep inside, h = half full, e = empty, c = sealed with wax, a = amber"""
    rnd, fv, ff, ft, nv, nf, nt = random.Random(seed), [], [], [], [], [], []

    def rings(v, f, t, at, n, prof, mid):
        b = len(v)
        for q, h, k in prof:
            v += [at(q, i, h) for i in range(n)]
            t += [k(i) if callable(k) else (k, k, k) for i in range(n)]
        for r in range(len(prof) - 1):
            f += [(b + r * n + i, b + r * n + (i + 1) % n, b + r * n + n + (i + 1) % n, b + r * n + n + i) for i in range(n)]
        if mid:
            v.append(at(0, 0, mid[0]))
            t.append((mid[1],) * 3)
            l = b + (len(prof) - 1) * n
            f += [(l + i, l + (i + 1) % n, len(v) - 1) for i in range(n)]
    for at, n, k, w in items:
        q = rnd.uniform(.82, 1.12) * wax
        lip = [(1, 0, .62 * q), (.78, 0, .95 * q)] if R.LO else [(1, -.05 * w, .45 * q), (.88, .045 * w, 1.02 * q), (.77, -.05 * w, .62 * q)] if rich else [(1, -.05 * w, .45 * q), (.81, .045 * w, 1.0 * q)]
        if k == "c":
            rings(fv, ff, ft, at, n, lip, (.14 * w, .95 * q))
            continue
        rings(fv, ff, ft, at, n, lip, None)
        g = rnd.uniform(.8, 1.1)
        t0, h0 = lip[-1][0], lip[-1][1]
        if k in "na":
            p, m = [(t0, h0, .22 * g), (.62, h0 + .02 * w, .72 * g)], (.03 * w, 1.0 * g)
            if not rich:
                p, m = [(t0, h0, .36 * g)], (.05 * w, 1.05 * g)
        elif k == "h":
            lit = lambda a, b: (lambda i: (a,) * 3 if at(1, i, 0).y > at(0, 0, 0).y + .01 * w else (b,) * 3)
            p, m = [(t0, h0, lit(.04, .7 * g)), (.62, h0 - .12 * w, lit(.06, 1.0 * g))], (-.12 * w, .85 * g)
        else:
            d = -.62 * w
            a, b, c = (.10, .34, .62) if k == "d" else (.02, .05, .09)
            p, m = [(t0, h0, a * g), (.68, d, b * g)], (d, c * g)
            if R.LO:
                p, m = [(t0, h0, a * 1.6 * g)], (-.2 * w, c * .8 * g)
        s = len(nv)
        rings(nv, nf, nt, at, n, p, m)
        if k == "a":
            nt[s:] = [tuple(x * y for x, y in zip(t, AMBER)) for t in nt[s:]]
    out = []
    for v, f, t, m in ((fv, ff, ft, "bio"), (nv, nf, nt, "nectar")):
        if v:
            p = Part(v, f, m, t, orient=False)
            p.thr, p.keep = .35, True
            out.append(p)
    return out


def comb(P, kinds, w, **k):
    """hexagon grid on surface P(u, v, h): u counts cells, v counts rows, odd rows are shifted by half a cell. kinds: {(i, j): kind}"""
    def one(i, j):
        cu = i + .5 * (j & 1)
        return lambda t, c, h: P(cu + HEX[c][0] * t, j + HEX[c][1] * t, h)
    return cells([(one(i, j), 6, q, w(j) if callable(w) else w) for (i, j), q in kinds.items() if q], **k)


GEO = [C._geodesic(1), C._geodesic(2), C._geodesic(0)]


def combball(c, r, up=Y, cut=-.3, kind=None, seed=0, fine=0, sq=1.0, **k):
    """a round nest of comb; cut = how much of its foot is missing"""
    c, (x, y, z), rnd = V(c), frame(up), random.Random(seed)
    turn, items = Matrix.Rotation(seed * 1.3, 3, "Z"), []
    kind = kind or (lambda d: rnd.choice("nndehcd"))
    if R.LO and r < 1.6:
        fine = 2
    for cc, ring in GEO[fine]:
        if cc.z < cut:
            continue

        def at(t, i, h, cc=cc, ring=ring):
            d = turn @ cc.lerp(ring[i], t).normalized() * (r + h)
            return c + x * d.x + y * d.y + z * d.z * sq
        items.append((at, len(ring), kind(cc), r * (.62, .34, 1.1)[fine]))
    core = ball((0, 0, 0), r * .78, "bio", .3, n=2 if R.LO else 3).map(lambda p: c + x * p.x + y * p.y + z * p.z * sq)
    core.keep = True
    return cells(items, seed=seed, **k) + [core]


# ---------------------------------------------------------------- flesh, veins, sacs, stolen pieces
def vein(pts, r=.3, seg=16, wraps=5, seed=0, lit=.8, k=3, w=.42):
    """a pipe of stolen light: nectar inside, a net of flesh round it"""
    c = C.resample(C.chaikin([V(p) for p in pts], k), 7 if R.LO else seg)
    m = len(c)
    core = tube(c, [r * .82, r * .82], "nectar", lit, n=6, k=0)
    core.keep = True
    out = [core]
    for s in (0,) if R.LO else (0, 1):
        q, N = [], wraps * 5 if not R.LO else wraps * 2
        for i in range(N + 1):
            t = i / N * (m - 1)
            j = min(int(t), m - 2)
            p, d = c[j].lerp(c[j + 1], t - j), (c[j + 1] - c[j]).normalized()
            x, y, _ = frame(d)
            a = 2 * PI * (i / 5 if not R.LO else i / 2.6) * (1 if s else -1) + seed
            q.append(p + (x * math.cos(a) + y * math.sin(a)) * r * .92)
        out.append(tendril(q, [r * w, r * w * .8, r * w], seed + s, 4 if R.LO else 5, lump=.15, tint=.8))
    return out


def sac(top, L, r, seed=0, up=None):
    """a bag of light on a stalk: glowing cells swelling through a dark skin"""
    top = V(top)
    c = top - Y * (L + r * 1.1)
    P = C.egg(c, r, up or (0, -1, 0), big=r > .8, cut=-2, collar=False, seed=seed)
    for p in P:
        if p.fm[0] == "bioGlow":
            p.fm = ["nectar"] * len(p.fm)
            p.vt = [((.16,) * 3 if t[0] < .5 else (.55,) * 3 if t[0] < .9 else (1, 1, 1)) for t in p.vt]
            p.keep = True
        else:
            p.vt = [(.4, .4, .4)] * len(p.v)
    P.append(tendril([top + Y * .3, top - Y * L * .4, c + Y * r * 1.0, c + Y * r * .55], [r * .34, r * .22, r * .3, r * .72], seed, 6, k=1, seg=6, lump=.06))
    if not R.LO:
        for i in range(4):
            a = 90 * i + seed * 40
            P.append(tendril([c + Y * r * 1.15 + cyl(a, 0, r * .3), c + cyl(a + 10, r * .55, r * .98), c + cyl(a + 25, -r * .3, r * 1.02), c + cyl(a + 35, -r * .95, r * .55)], [r * .17, r * .11, r * .08, .01], seed + i, 5, k=2, seg=7, lump=.05))
    return P


def fall(a, L, r=.16, out=Z, seed=0):
    """light running over a lip and down into the dark"""
    a, o = V(a), V(out).normalized()
    c = [a - o * .4 - Y * .12, a - o * .1 + Y * .04, a + o * .16 - Y * .08, a + o * .34 - Y * .5, a + o * .44 - Y * 1.3, a + o * .5 - Y * 3, a + o * .5 - Y * L]
    p = tube(c[::2] if R.LO else c, [r * 1.3, r * 1.5, r * 1.25, r, r * .8, r * .7, r * .9], "nectar", 1, n=4 if R.LO else 6, k=0)
    n = len(p.v)
    p.vt = [(max(.12, 1 - .9 * max(0, (a.y - q.y) / L)),) * 3 for q in p.v]
    p.keep = True
    return p


def drop(c, r):
    p = ball(c, (r, r * 1.35, r), "nectar", 1, n=1 if R.LO else 2)
    p.keep = True
    return p


def worn(parts, k=(.80, .74, .80), lamps=False):
    """city pieces that have hung here for a while: no light, a little plum in the shade"""
    for p in parts:
        p.vt = [tuple(a * b for a, b in zip(t, k)) for t in p.vt]
        if lamps and "glowA" in p.fm:           # somebody is still at home
            p.vt, p.keep = [AMBER] * len(p.v), True
        p.fm = [{"glowT": "dark", "glowA": "nectar" if lamps else "dark", "glass": "dark"}.get(m, m) for m in p.fm]
    return parts


def roots(x, z, r, seed=0, foot=-16, n=3):
    """what it stands on: a few strands twisted together, going down into the dark"""
    out = []
    for i in range(1 if R.LO else n):
        a = 360 * i / n + seed * 50
        out.append(tendril([V((x, 0, z)) + cyl(a + 55 * k, foot * k / 5 + .5, r * (.55 if n > 1 and not R.LO else 0)) for k in range(6)], [r * 1.0, r * .62, r * .55, r * .62, r * .7, r * .9], seed + i, 6 if R.LO else 7, tint=.55, k=1, seg=9))
    return out


def tower(prof, sway=(0, 0), n=11, kind=None, wax=1, seed=1, back=125, thin=1.1):
    """comb wrapped round a turned shape; returns the parts, P(u, v, h) and the radius and centre at a height"""
    pl = C.resample(C.chaikin([V(p) for p in prof], 2), 60)

    def rad(y):
        for a, b in zip(pl, pl[1:]):
            if a.y <= y <= b.y:
                return a.x + (b.x - a.x) * (y - a.y) / max(1e-6, b.y - a.y)
        return pl[0].x if y < pl[0].y else pl[-1].x

    def cen(y):
        t = max(0, y) / 12
        return V((sway[0] * math.sin(t * 3.1) * t, 0, sway[1] * math.sin(t * 2.6 + .6) * t))
    ys = [pl[0].y]
    while ys[-1] < pl[-1].y:
        ys.append(ys[-1] + max(.35, 2 * PI * rad(ys[-1]) / n * .866))

    def hy(v):
        j = max(0, min(len(ys) - 2, int(math.floor(v))))
        return ys[j] + (ys[j + 1] - ys[j]) * (v - j)

    def f(u, v):
        y = hy(v)
        a = 2 * PI * u / n
        return cen(y) + V((math.sin(a) * rad(y), y, math.cos(a) * rad(y)))
    rnd, K = random.Random(seed), {}
    for j in range(len(ys) - 1):
        for i in range(n):
            a = ((i + .5 * (j & 1)) / n * 360 + 180) % 360 - 180
            if abs(a) < back and rad(ys[j]) > thin:
                K[i, j] = kind(i, j, a, ys[j])
    P = comb(surf(f), K, lambda j: 2 * PI * rad(ys[j]) / n, wax=wax, seed=seed)
    core = shade(Rev((0, 0, 0), [(rad(y) * (.74 if rad(y) > thin else 1.0), y, 0, "bio", .3 if rad(y) > thin else 1) for y in ys[:-1]] + [(0, ys[-1])], n=10, ms=99).part().map(lambda p: p + cen(p.y)))
    core.keep = True
    return P + [core], rad, cen


def spiral(rad, cen, y0, y1, a0, a1, r, seed=0, lift=1.05, n=15, **k):
    q = []
    for i in range(n):
        t = i / (n - 1)
        y = y0 + (y1 - y0) * t
        q.append(cen(y) + cyl(a0 + (a1 - a0) * t, y, rad(y) * lift + .1))
    return tendril(q, r, seed, 5 if R.LO else 7, **k)


# ---------------------------------------------------------------- the comb wall
WALL, W = 14.0, 1.75


def alcove(o, r=2.35, d=2.3, seed=0, bars=3):
    """a big cell opened up: a ledge, light behind it, and strands across"""
    o = V(o)
    hexa = lambda k, z, rr=0: [o + V((math.cos(PI / 6 + PI / 3 * i) * k, math.sin(PI / 6 + PI / 3 * i) * k, z)) for i in range(6)]
    v, f, t = [], [], []
    prof = [(r * 1.0, .25, .10), (r * .93, -.5 * d, .26), (r * .84, -d, .40)]
    for k, z, c in prof:
        v += hexa(k, z)
        t += [(c * (.7 if i < 3 else 1.25),) * 3 for i in range(6)]
    for a in range(2):
        f += [(a * 6 + i, a * 6 + (i + 1) % 6, a * 6 + 6 + (i + 1) % 6, a * 6 + 6 + i) for i in range(6)]
    v.append(o - Z * d)
    t.append((.95,) * 3)
    f += [(12 + i, 12 + (i + 1) % 6, 18) for i in range(6)]
    back = Part(v, f, "nectar", t, orient=False)
    back.keep, back.thr = True, .9
    if (back.v[1] - back.v[0]).cross(back.v[6] - back.v[0]).dot(o - back.v[0]) < 0:
        back.flip()
    out = [back]
    ring = hexa(r * 1.10, .30) + hexa(r * 1.10, .30)[:2]
    q = []
    for a, b in zip(ring, ring[1:]):
        q += [a.lerp(b, s) for s in (.12, .5, .88)]
    out.append(tendril(q[:19] + q[:1], [.42, .50, .40, .52, .42], seed, 5 if R.LO else 8, lump=.12, k=1, seg=14 if R.LO else 30))
    out.append(rbox(o + V((0, -r * .80, -d * .45)), (r * 1.5, .34, d * 1.05), .1, "bio", .55))     # the ledge
    for i in range(0 if R.LO else bars):
        x = r * (.62 * (i / max(1, bars - 1) * 2 - 1))
        out.append(tendril([o + V((x * 1.1, r * .98, .28)), o + V((x * .8 + .12, r * .3, .42)), o + V((x * .95 - .1, -r * .3, .40)), o + V((x * 1.15, -r * .96, .30))], [.17, .07, .06, .17], seed + i, 5, lump=.05, k=2, seg=8))
    return out


def comb_wall(dead=False):
    """14 m of comb along X, facing the road: ribs, a cell with captured robots, a stolen turbine, and a vein that carries the light away. Copies join."""
    y0, dy = -3.2, W * .866

    def f(u, v):
        x, y = -7 + u * W, y0 + v * dy
        d = ((x + 7) % 7 - 3.5) / 3.5
        t = max(0, min(1, (y + 3) / 12))
        return V((x, y, 1.35 * (1 - d * d) + 1.0 * math.sin(PI * t) + 1.5 * t ** 3 + .16 * math.sin(2 * PI * x / 7 + y * 1.7)))
    hole = {(2, 4), (1, 4), (3, 4), (1, 3), (2, 3), (1, 5), (2, 5), (6, 4), (5, 4), (7, 4), (5, 3), (6, 3), (5, 5), (6, 5)}
    rnd, K = random.Random(4), {}
    top = {8: "0110011 ", 7: "11111111"}
    for j in range(9):
        for i in range(8):
            if (i, j) in hole or (j in top and top[j][i] != "1"):
                continue
            near = abs(i + .5 * (j & 1) - 2) + abs(j - 4)
            K[i, j] = "c" if j == 0 else rnd.choice("dde") if j < 2 else rnd.choice("nnndhhcde")
    K[4, 3], K[4, 6], K[0, 5], K[7, 2], K[3, 2] = "n", "a", "n", "n", "n"
    P = comb(surf(f), K, W, seed=2, rich=not R.LO)
    P += [rbox((0, 2.6, -2.2), (14, 11.4, 2.6), 0, "bio", .20), rbox((0, 8.9, -1.2), (14, 1.6, 2.6), .5, "bio", .5)]
    o1, o2 = f(2, 4) + Z * .2, f(6, 4) + Z * .1
    P += alcove(o1, seed=1)
    # the stolen turbine in the other bay, still turning for the Swarm
    P += worn(housing(o2 + Z * .35, Z, 1.72, 1.5, spokes=not R.LO), (.92, .88, .90))
    a = [o2 + V((math.cos(t) * 2.35, math.sin(t) * 2.35, .1 + .15 * math.sin(3 * t))) for t in (2 * PI * i / 14 for i in range(15))]
    P.append(tendril(a, [.50, .62, .48, .66, .50], 3, 5 if R.LO else 8, lump=.12))
    for b0, b1, k in ((200, 262, .45), (20, 80, .4)):
        P.append(tendril([o2 + V((math.cos(math.radians(b)) * q, math.sin(math.radians(b)) * q, z)) for b, q, z in ((b0, 2.3, .2), (b0 + 12, 1.75, .75), ((b0 + b1) / 2, 1.35, .85), (b1, 1.8, .75), (b1 + 8, 2.4, .2))], [k, k * .8, k * .55, k * .8, k], int(b0), 7, k=2, seg=11))
    # ribs that grow up the wall and hook over the top, toward the road
    for i, (x, h, z) in enumerate(((-7, 13.4, 5.2), (0, 11.8, 4.4))):
        P.append(tendril([(x, -17, .6), (x, -9, 1.0), (x - .1, -3.5, 1.6), (x + .15, 1, 2.35), (x, 5, 2.75), (x - .1, 8.6, 2.9), (x + .1, h - 1.6, 2.6), (x + .3, h, 3.3), (x + .5, h - .3, z)], [1.3, 1.05, .95, .84, .76, .70, .56, .34, .03], i, 6 if R.LO else 9, lump=.07, k=2, seg=12 if R.LO else 24, tint=.95))
        if not R.LO:
            P.append(tendril([(x + .75 * math.sin(k * 1.15 + i), -4 + 1.35 * k, 2.55 + .16 * k - .02 * k * k + .55 * math.cos(k * 1.15 + i)) for k in range(12)], [.30, .36, .32, .28, .22, .05], i + 5, 6, lump=.2, k=1, seg=22))
            for y in (.2, 3.4, 6.6):
                P.append(claw((x, y, 2.6 + .09 * y), .8, 1.6, .26, 0, i, n=6))
    # the vein, lighter pipes hanging under it
    vy = lambda x: 7.35 + .35 * math.cos(2 * PI * x / 14) + .18 * math.sin(4 * PI * x / 14)
    P += vein([(x, vy(x), 3.45 + .25 * math.sin(2 * PI * x / 14)) for x in (-7, -5.2, -3.5, -1.7, 0, 1.7, 3.5, 5.2, 7)], .36, 26, 9, k=1)
    P += [fall(f(3, 2) + V((0, -.45, .1)), 13, .17), fall(f(7, 2) + V((0, -.45, .1)), 13, .14)]
    for x, r in ((-3.4, .8), (3.6, .9), (-7.1, 1.2))[:1 if R.LO else 3]:
        P += roots(x, .4, r, int(x), n=2)
    # what is left of the street that stood here
    B = [rbox((-.1, .1, 2.5), (2.4, .9, 1.2), .16, "shell", m=Matrix.Rotation(.3, 3, "Z")), beam((4.0, 8.4, .8), (5.4, 11.6, .4), 1.0, 1.0, .14, "shell", w1=.8, d1=.8), beam((4.5, 9.5, .7), (4.72, 10.0, .63), 1.12, 1.12, .08, "brass"), rbox((-4.6, -1.6, 2.9), (1.6, 1.0, 1.0), .16, "shell", m=Matrix.Rotation(-.4, 3, "Z"))]
    if not R.LO:
        B += [gear(flat((-5.6, 7.9, 3.0), (.2, .3, 1)), 1.0, .3, "brass", 10)]
    P += worn(B, (.95, .9, .92))
    return P, [("bot_1", o1 + V((-.72, -1.70, -.55)), -8, 1.55), ("bot_2", o1 + V((.78, -1.70, -.75)), 14, 1.45), ("rotor_1", o2 + Z * .42, 0, 1.55)]


def comb_cap(dead=False):
    """End of a run: the comb cut across, full of light on both faces."""
    P, w, kz = [], 1.42, -.9
    inside = lambda z, y: ((z - kz) / 3.9) ** 4 + abs((y - 2.6) / 7.2) ** 3.2 < 1
    rnd = random.Random(9)
    for sx in (1, -1):
        def f(u, v, sx=sx):
            z, y = kz - sx * u * w, -4 + v * w * .866
            q = max(0, 1 - ((z - kz) / 4.2) ** 2) * max(0, 1 - ((y - 2.6) / 7.6) ** 2)
            return V((sx * (.35 + 1.0 * math.sqrt(q)), y, z))
        K = {}
        for j in range(14):
            for i in range(-4, 5):
                p = f(i + .5 * (j & 1), j)
                if inside(p.z, p.y):
                    d = math.hypot((p.z - kz) / 2.6, (p.y - 3.4) / 4.4)
                    K[i, j] = "n" if d < .55 and rnd.random() < .8 else rnd.choice("nddh") if d < .95 else rnd.choice("dcec")
        P += comb(surf(f), K, w, seed=3 + sx)
    P.append(ball((0, 2.4, kz), (.72, 6.9, 3.7), "bio", .2, n=5))
    rm = [V((0, 2.6 + 7.3 * math.copysign(abs(math.sin(a)) ** .62, math.sin(a)), kz + 4.0 * math.copysign(abs(math.cos(a)) ** .5, math.cos(a)))) for a in (math.radians(-60 + 300 * i / 20) for i in range(21))]
    P.append(tendril(rm, [.95, .82, .72, .80, .74, .84, .98], 2, 6 if R.LO else 9, lump=.10, tint=.95))
    for a, h in ((14, 2.0), (50, 2.6), (88, 3.2), (124, 2.4)):
        i = round((a + 60) / 15)
        o, d = rm[i], (rm[i] - V((0, 2.6, kz))).normalized()
        P.append(shade(tube([o - d * .3, o + d * h * .5, o + d * h * .8 + Z * h * .25, o + d * h * .85 + Z * h * .6], [.48, .4, .22, .015], "bio", n=7, seg=8), .55, 1))
    P += roots(0, .6, 1.25, 3) + roots(0, -3, 1.1, 5, n=2)
    return P, []


# ---------------------------------------------------------------- near row
def comb_tower(dead=False):
    """A tall nest: a bulb full of light on a narrow waist, shelves of comb, a crown of thorns."""
    prof = [(1.5, -4.2), (2.6, -2.2), (3.25, .6), (3.35, 3.0), (2.5, 5.6), (1.75, 7.4), (2.1, 9.4), (2.35, 11.0), (1.5, 13.0), (.5, 14.6), (.1, 15.6)]
    rnd = random.Random(11)

    def kind(i, j, a, y):
        if 1.2 < y < 5.0 and abs(a - 8) < 33 or 6.2 < y < 9.0:
            return None
        g = math.sin(a * .035 + y * .9) + rnd.uniform(-.7, .7)
        return "a" if (i, j) == (8, 4) else "n" if g > .45 else "h" if g > .1 else "d" if g > -.45 else rnd.choice("ce")
    P, rad, cen = tower(prof, (.9, .5), 10, kind=kind, seed=5)
    o = V((.45, 3.0, 2.35))
    # its waist is a tower of the city: ivory drum, brass rings, windows still lit
    c = cen(7.5)
    n = 14 if R.LO else 26
    P += worn([Rev(c, [(1.95, 5.75, 0, "brass", .8), (2.18, 5.85, .05, "brass", .9), (2.18, 6.15, .05, "brass", .9), (1.98, 6.25, 0, "shell"), (1.90, 7.5, 0, "shell"), (2.02, 8.7, 0, "shell"), (2.24, 8.8, .05, "brass", .9), (2.24, 9.1, .05, "brass", .9), (2.0, 9.2, 0, "brass", .8)], n=n, ms=40).part()], (.96, .90, .92))
    for a in (-38, -4, 30):
        w = plate(rrect(.36, .95, .17, 1 if R.LO else 2), flat(c + cyl(a, 7.45, 1.90), cyl(a, 0, 1)), .10, "nectar", .02, bs=1)
        w.vt = [AMBER if a else (0, .9, .9)] * len(w.v)
        w.keep = True
        P.append(w)
    P += [q.map(lambda p: p + o) for q in rot(alcove((0, 0, 0), 1.55, 1.7, 3, 2), Y, 8)]
    # bracket shelves, lit from below
    for a, y, r in ((-62, 5.2, 1.8), (58, 9.7, 1.5), (-24, 11.0, 1.3), (76, 4.4, 1.5)):
        c = cen(y) + cyl(a, y, rad(y) * .9)
        P += [Rev(c, [(r * .5, -.45, 0, "bio", .7), (r, -.12, .1, "bio", .9), (r * .96, .18, .12), (r * .4, .42), (0, .46)], n=12 if R.LO else 20, ms=99).part()]
        P += cells([(lambda t, i, h, c=c + cyl(b, 0, q) - Y * (.40 - .22 * q / r), s=r * .30: c + V((math.sin(PI / 3 * i) * t * s, -h - .02, math.cos(PI / 3 * i) * t * s)), 6, "n", r * .3) for b, q in [(0, 0)] + [(60 * k + 30, r * .55) for k in range(6)]], seed=int(y)) if not R.LO else [Rev(c, [(0, -.47, 0, "nectar", .7), (r * .8, -.30)], n=8, ms=99).part()]
    P += [spiral(rad, cen, -4, 14.4, -150, 210, [.80, .72, .62, .52, .44, .34, .06], 1, n=22, lump=.14)] + ([] if R.LO else [spiral(rad, cen, -4, 9.5, 60, 330, [.70, .62, .5, .4, .06], 2, n=15, lump=.14)])
    if not R.LO:
        P += [spiral(rad, cen, -3, 7, -40, -160, [.5, .42, .34, .06], 3, n=14)]
    for i, (a, y, h) in enumerate(((-50, 12.2, 3.4), (30, 12.6, 3.0), (110, 12.0, 3.2), (-130, 12.4, 2.6))):
        P.append(claw(cen(y) + cyl(a, y, rad(y) * .8), 1.3, h, .42, a, i, curl=.8, n=5 if R.LO else 7))
    P += sac(cen(8) + cyl(66, 9.5, 2.7), 1.6, .55, 4)
    P += [fall(cen(5.6) + cyl(38, 1.0, 3.25), 14, .15, cyl(38, 0, 1))] + roots(0, 0, 1.7, 2, n=4)
    return P, [("bot_1", o + V((.06, -1.05, -.35)), 8, 1.45)]


def comb_tiers(dead=False):
    """Umbrellas of comb on one stalk; their cells look down at the road."""
    P = []
    st = [V((0, -17, 0)), V((.3, -8, .2)), V((-.2, -2, 0)), V((.25, 3, .1)), V((-.1, 7.5, -.1)), V((.2, 11.4, 0)), V((.1, 14.6, 0))]
    P.append(tendril(st, [1.5, 1.15, 1.05, .85, .70, .50, .08], 1, 7 if R.LO else 10, lump=.08, k=2, seg=16 if R.LO else 28, tint=.7))
    rnd = random.Random(3)
    for n, (y, r, tx, tz) in enumerate(((3.0, 3.7, 4, 7), (7.2, 3.0, -6, 8), (10.8, 2.15, 5, 9))):
        o, w = V((.1, y, 0)), .98 if not R.LO else 1.3
        T = Matrix.Rotation(math.radians(tz), 3, "X") @ Matrix.Rotation(math.radians(tx), 3, "Z")
        place = lambda p, o=o, T=T: o + T @ p

        def f(u, v, r=r, w=w, place=place):
            x, z = u * w, v * w * .866
            q = math.hypot(x, z) / r
            return place(V((x, -.75 + .62 * q * q, z)))
        K = {}
        m = int(r / w) + 2
        for j in range(-m, m + 1):
            for i in range(-m, m + 1):
                x, z = (i + .5 * (j & 1)) * w, j * w * .866
                q = math.hypot(x, z)
                if q < r - .42 and z > -r * .75:
                    K[i, j] = None if q < .5 else "n" if rnd.random() < .5 else rnd.choice("ddhn")
        P += comb(surf(f), K, w, seed=n)
        cap = Rev((0, 0, 0), [(r * .86, -.30, 0, "bio", .5), (r, -.12, .10, "bio", 1), (r * 1.02, .14, .12), (r * .82, .52, .2, "bio", .85), (r * .35, .95, .2), (.5, 1.5), (0, 1.6)], n=14 if R.LO else 30, ms=1.4).part()
        P.append(shade(cap.map(lambda p: place(p * 1 + V((0, .10 * math.sin(math.atan2(p.x, p.z) * 5) * (p.x * p.x + p.z * p.z) / r / r, 0)))), .5, 1))
        for k in range(0 if R.LO else 7):         # threads of wax that hold the tiers
            a = 360 * k / 7 + n * 25
            P.append(tendril([place(cyl(a, .35, r * .72)), place(cyl(a + 14, 1.5, r * .42)), place(cyl(a + 24, 2.9, r * .22))], [.20, .13, .22], k, 5, k=2, seg=7))
        for k in range(2 if R.LO else 4):
            a = (-70, 40, 100, -15)[k]
            q = place(cyl(a, -.1, r * .97))
            P += [tendril([q + Y * .1, q - Y * .5, q - Y * (1.0 + .3 * k)], [.20, .10, .13], k, 5, k=1, seg=5)] + ([] if k % 2 else [drop(q - Y * (1.12 + .3 * k), .17)])
    for i, a in enumerate((20, 140, 260)):
        P.append(claw(V((.1, 11.6, 0)) + cyl(a, 0, .35), .9, 3.0, .3, a, i, n=6))
    B = [Rev((0, 0, 0), [(1.6, -.6, 0, "shell"), (1.75, -.4, .1), (1.75, .5, .12), (1.4, .7, 0, "brass"), (1.5, .75, .05), (1.5, 1.05, .05), (1.1, 1.1)], n=12 if R.LO else 24, ms=99).part()]
    P += worn(rot(B, (1, 0, .4), 9), (.95, .9, .92))
    P.append(tendril([cyl(-60 + 40 * i, -1.2 + .32 * i, 1.75 - .05 * i) for i in range(9)], [.44, .5, .4, .3, .1], 3, 6, lump=.15))
    return P, [("bot_1", V((0, 4.02, 0)) + V((.9, .12, 1.7)), 14, 1.4)]


def sac_tree(dead=False):
    """A stalk that leans over and holds its catch out: three bags of light, one lamp post it has pulled up."""
    P = [tendril([(0, -17, 0), (.3, -8, -.4), (-.2, -1, -.6), (.2, 4.5, -.9), (.1, 8.8, -.2), (0, 11.4, 1.6), (.1, 11.9, 3.8), (0, 10.8, 5.4), (0, 9.4, 5.9)], [1.7, 1.35, 1.25, 1.05, .85, .66, .48, .32, .1], 1, 7 if R.LO else 11, lump=.07, k=2, seg=18 if R.LO else 36, tint=.85)]
    P.append(tendril([V((.1, 0, -.6)) + cyl(80 * k, -3 + 1.35 * k, 1.35 - .07 * k) for k in range(10)], [.5, .46, .40, .32, .08], 2, 5 if R.LO else 7, lump=.15, k=2, seg=14 if R.LO else 30))
    P += sac((0, 10.4, 5.5), .9, 1.35, 1) + sac((-.1, 11.6, 2.6), 1.6, 1.0, 2) + sac((.5, 9.0, .5), 1.2, .72, 5)
    P += vein([(1.0, -3, .4), (1.2, 1, .3), (1.05, 5, -.1), (.8, 8.4, .5), (.5, 10.8, 2.2), (.35, 11.3, 4.0), (.1, 10.6, 5.4)], .22, 24, 9, 1)
    for i, (a, y, h) in enumerate(((180, 6, 3.0), (200, 8.6, 2.6), (150, 3.0, 2.6), (175, 10.6, 2.2))):
        P.append(claw(V((.1, 0, -.6)) + cyl(a, y, .7), 1.0, h, .36, a, i, n=5 if R.LO else 7))
    P += combball((-.4, 1.4, .7), 1.75, (-.1, .25, 1), -.1, seed=3) + combball((1.2, -.6, .6), 1.1, (.5, .1, 1), -.1, seed=5)
    B = [tube([(-1.9, -1.5, 1.4), (-2.2, 2.0, 1.7), (-2.7, 5.2, 1.5)], [.24, .17], "shell", n=9, seg=6), torus((-2.2, 2.0, 1.7), Y, .22, .09, "brass", n=12), Rev((-2.7, 5.1, 1.5), [(.2, 0), (.55, .15, .05), (.55, .3, .05), (.42, .35, 0, "nectar", (.85, .42, 0)), (.42, .95), (.42, .95, 0, "brass", 1), (.6, 1.0, .05), (.3, 1.4, .1), (0, 1.5)], "brass", 12, (-.12, 1, -.05), ms=99).part()]
    P += worn(B, (.95, .9, .92)) + [tendril([(-1.2, -1.2, 1.6), (-1.9, .2, 2.0), (-2.5, 1.6, 1.5), (-2.0, 2.8, 1.3), (-2.4, 3.9, 1.9)], [.42, .34, .26, .2, .04], 7, 6, k=2, seg=13)]
    return P, []


def resin_column(dead=False):
    """Resin poured round a pillar of the city until only pieces of it show; light runs in the grooves."""
    prof = [(2.7, -17), (1.9, -8), (2.0, -2.5), (2.6, -.4), (2.3, 1.2), (1.35, 4.2), (1.15, 7.0), (1.5, 9.4), (2.5, 11.4), (3.1, 12.3), (2.7, 12.9), (0, 13.2)]
    pl = C.resample(C.chaikin([V(p) for p in prof], 2), 18 if R.LO else 28)
    n, v, t = 12 if R.LO else 24, [], []
    cen = lambda y: V((.35 * math.sin(y * .33), 0, .25 * math.sin(y * .27 + 1)))
    for q in pl:
        for j in range(n):
            a = 2 * PI * j / n
            w = math.cos(6 * a + q.y * .42)
            v.append(cen(q.y) + V((math.sin(a), 0, math.cos(a))) * q.x * (1 + .13 * w) + Y * q.y)
            t.append((1, 1, 1) if w > -.3 else (.42, .4, .45))
    m = len(pl)
    P = [shade(Part(v, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)], "bio", t, (0, 0, 0)), .5, .95)]
    for k in range(0, 6, 1 if not R.LO else 2):           # light in the grooves
        q, r = [], []
        for i in range(12):
            y = -2 + 1.15 * i
            a = (PI + 2 * PI * k - y * .42) / 6
            x = next(a0.x + (b.x - a0.x) * (y - a0.y) / (b.y - a0.y) for a0, b in zip(pl, pl[1:]) if a0.y <= y <= b.y)
            q.append(cen(y) + V((math.sin(a), 0, math.cos(a))) * x * .89 + Y * y)
        g = tube(q, [.02, .13, .17, .15, .13, .15, .02], "nectar", .9, n=5, k=0)
        g.keep = True
        P.append(g)
    P += combball(cen(11) + V((-.9, 11.6, 1.6)), 1.35, (-.4, .1, 1), -.2, seed=2) + combball(V((1.6, .2, 1.7)), 1.25, (.5, .5, 1), -.2, seed=6) + combball(V((-1.7, -.6, 1.5)), .9, (-.5, .4, 1), -.2, seed=8)
    # the pillar it ran over: a fluted ivory shaft between two brass rings
    n = 12 if R.LO else 24
    B = [Rev(cen(5.6), [(1.45, 2.5, 0, "brass", .8), (1.78, 2.65, .06, "brass", .9), (1.78, 3.05, .06, "brass", .9), (1.52, 3.2, 0, "shell"), (1.42, 5.4, 0, "shell"), (1.50, 7.9, 0, "shell"), (1.80, 8.05, .06, "brass", .9), (1.80, 8.45, .06, "brass", .9), (1.5, 8.6, 0, "brass", .8)], n=n, ms=40).part()]
    if not R.LO:
        B += [rbox(cen(5.6) + cyl(a, 5.5, 1.44), (.16, 4.2, .16), .05, "shell", .8) for a in range(-100, 101, 25)]
    P += worn(B, (.96, .90, .92))
    P += [tendril([cen(y) + cyl(a0 + s * (y - 1.5) * 27, y, 1.95 - .1) for y in (1.0, 2.6, 4.2, 5.8, 7.4, 9.0, 10.2)], [.55, .46, .36, .32, .36, .42, .3], i, 5 if R.LO else 7, lump=.12, k=2, seg=11 if R.LO else 18) for i, (a0, s) in enumerate(((-120, 1), (95, -1)))]
    for i, a in enumerate((-66, -8, 48, 104)):
        c = cen(12) + cyl(a, 12.1, 2.8)
        P += [tendril([c, c - Y * .8, c - Y * (2.0 + .5 * (i % 2))], [.34, .16, .22], i, 6, k=1, seg=6)] if i % 2 else sac(c, .7, .5 + .1 * i, i)
    for i, a in enumerate((-100, -30, 40, 120, 190)):
        P.append(claw(cen(12.6) + cyl(a, 12.4, 1.9), .7, 2.2 + .4 * (i % 3), .34, a, i, n=5 if R.LO else 6))
    return P, []


def city_core(parts, k, lamps=False):
    """kill the light, tilt it, and return a crawler over the big pieces"""
    worn(parts, k, lamps)
    return C.Crawler([p for p in parts if len(p.v) > 40])


def hive_house(dead=False):
    """A house of the city, tipped over and half swallowed. One window still burns, someone is at home."""
    P, E = C.house(True)
    E = [e for e in E if e[0] == "bot_2"]
    T = Matrix.Rotation(math.radians(-7), 3, "Z") @ Matrix.Rotation(math.radians(4), 3, "X")
    P = [q.map(lambda p: T @ p) for q in P]
    if R.LO:
        P = [p for p in P if len(p.v) > 90 or 'glowA' in p.fm and len(p.v) > 20]
    else:
        P = [p for p in P if len(p.v) > 34 or 'glowA' in p.fm]
    c = city_core(P, (.86, .80, .84), True)
    q, st = (5, dict(step=1.6)) if R.LO else (7, dict(step=.9))
    G = [*c.grow([(-140, -6), (-96, -2.4), (-64, .4), (-48, 2.2), (-62, 4.2), (-34, 5.9), (10, 7.2)], [.90, .84, .72, .62, .50, .40, .10], 1, q, not R.LO, **st),
         *c.grow([(140, -6), (100, -2), (66, .4), (74, 3.0), (46, 5.4), (4, 6.6), (-40, 7.0)], [.86, .78, .66, .54, .44, .34, .10], 2, q, not R.LO, **st),
         *c.grow([(-20, -7), (-14, -2.6), (-30, -.4), (-70, .3)], [.70, .60, .44, .10], 3, q, False, **st)]
    top = T @ V((.9, 6.6, -.9))
    G += combball(top, 2.1, (.35, 1, .55), -.15, seed=4) + combball(T @ V((-3.0, 2.6, 1.0)), 1.5, (-.8, .2, 1), -.1, seed=7) + combball(T @ V((3.4, -.8, 1.5)), 1.35, (.8, -.1, 1), -.1, seed=9)
    for i, (a, h) in enumerate(((-60, 2.6), (30, 3.2), (120, 2.6))):
        G.append(claw(top + cyl(a, .9, 1.4), .9, h, .36, a, i, n=5 if R.LO else 7))
    G += sac(T @ V((-2.6, .4, 3.2)), .8, .62, 3) + [fall(T @ V((3.2, -1.0, 2.6)), 12, .15)] + roots(0, 0, 1.6, 4, n=3)
    return P + G, [("bot_1", T @ E[0][1] + V((0, .02, .1)), 4, 1.25)]


def hive_turbine(dead=False):
    """A turbine tower of the city, bled dry: the comb has burst out of its side and a vein drinks from the hub."""
    P, E = C.turbine_tower(True)
    P = [p for p in P if len(p.v) > (110 if R.LO else 60)]
    c = city_core(P, (.84, .78, .82))
    c1 = E[0][1]
    q, st = (5, dict(step=1.8)) if R.LO else (7, dict(step=1.05))
    G = [*c.grow([(-140, -6), (-104, .4), (-56, 2.2), (-44, 4.6), (-78, 7.0), (-92, 9.6), (-58, 12.2), (-22, 13.9), (40, 15.0)], [.95, .84, .72, .62, .56, .50, .42, .30, .08], 1, q, not R.LO, **st),
         *c.grow([(150, -6), (112, .8), (70, 2.2), (78, 5.0), (108, 7.4), (84, 10.4), (62, 12.8), (14, 14.6)], [.9, .8, .66, .56, .5, .44, .34, .08], 2, q, not R.LO, **st)]
    G += C.web(c1, Z, 2.95, (150, 98, 38, -18, -75, 212)[::2 if R.LO else 1], (-.10, .10), .19, ((0, .5), (1, .6)), 3)
    G += [p for p in seat(worn(fan(8, gone=(2, 5), bent=(6,)), (.9, .88, .9)), c1, Z, 2.7, 17)]
    G += vein([c1 + V((-.3, .3, .6)), c1 + V((.6, -.9, 2.0)), c1 + V((1.5, -4.2, 2.2)), c1 + V((1.2, -7.4, 1.8)), c1 + V((2.0, -11, 1.2)), c1 + V((2.4, -17, .8))], .42, 22, 9, 2, 1)
    G += combball((-2.4, 4.6, 1.7), 1.9, (-.7, .1, 1), -.1, seed=2) + combball((-1.2, 13.6, 1.4), 1.5, (-.3, .7, 1), -.1, seed=5) + combball((2.9, .4, 1.9), 1.4, (.7, .2, 1), -.1, seed=8) + combball((-3.3, 1.2, 1.4), 1.2, (-.8, 0, 1), -.1, seed=3)
    G += sac(c1 + V((2.9, .4, .2)), 1.4, .7, 2) + sac(c1 + V((-2.6, -1.4, .7)), .8, .55, 6)
    for i, (a, h) in enumerate(((-70, 3.0), (40, 3.4), (130, 2.8))):
        G.append(claw(cyl(a, 14.6, 1.6), 1.0, h, .4, a, i, n=5 if R.LO else 7))
    return P + G + roots(0, -3, 2.6, 4, n=3), []


def light_well(dead=False):
    """The city's fountain, gripped by the Swarm: everything stolen here comes up in it, and runs over."""
    b = Rev((0, 0, 0), [(1.7, -18, 0, "dark", .8), (1.7, -2.6), (1.7, -2.6, 0, "shell", 1), (2.3, -2.2, .15), (3.0, -.6, .3), (3.5, .9, .2), (3.5, .9, 0, "brass"), (3.75, .95, .06), (3.75, 1.35, .08), (3.35, 1.4, 0, "shell"), (3.1, 1.2, .05), (3.05, 1.1, 0, "nectar", .55), (1.0, 1.16, 0, "nectar", 1), (0, 1.18)], n=18 if R.LO else 40, ms=2)
    m = Rev((0, 0, 0), [(.95, 1.1, 0, "shell"), (.62, 1.9, .2), (.55, 3.0), (.55, 3.0, 0, "brass"), (.72, 3.05, .04), (.72, 3.3, .04), (.7, 3.35, 0, "shell"), (1.5, 3.9, .2), (1.75, 4.4, .1), (1.75, 4.4, 0, "brass"), (1.92, 4.45, .05), (1.92, 4.7, .05), (1.6, 4.7, 0, "nectar", .7), (.6, 4.78, 0, "nectar", 1), (0, 4.8)], n=14 if R.LO else 28, ms=99)
    P = [b.part(), m.part()]
    P += [q for a in range(-150, 181, 60) for q in C.strip(b, a, -.1, 1.5, .28, "glowT" if False else "dark", socket=not R.LO)]
    worn(P, (.98, .94, .95))
    P[0].keep = P[1].keep = True
    j = tube([(0, 4.6, 0), (.05, 6.0, 0), (-.05, 7.4, 0), (0, 8.7, 0), (0, 9.3, 0)], [.34, .30, .36, .62, .10], "nectar", 1, n=6 if R.LO else 9, seg=7 if R.LO else 12)
    P.append(j)
    for i in range(4 if R.LO else 7):          # the jet falls back
        a = 360 * i / (4 if R.LO else 7) + 12
        P.append(tube([cyl(a, 8.5, .1), cyl(a, 9.35, .9), cyl(a, 8.6, 1.9), cyl(a, 6.4, 2.45), cyl(a, 1.2, 2.75)], [.22, .24, .17, .13, .20], "nectar", .85, n=5, seg=7 if R.LO else 12))
    for a in (-52, 6, 60):
        P.append(fall(cyl(a, 1.42, 3.6), 14, .26, cyl(a, 0, 1)))
    for i, a in enumerate((-85, -28, 32, 88, 150, 210)):
        d = cyl(a, 0, 1)
        P.append(shade(tube([d * 1.4 - Y * 9, d * 2.6 - Y * 4, d * 4.1 - Y * 1.2, d * 4.7 + Y * 1.2, d * 4.2 + Y * 3.2, d * 3.2 + Y * 3.9], [.9, .8, .72, .56, .34, .02], "bio", n=6 if R.LO else 9, seg=8 if R.LO else 15, k=2), .5, 1))
    P += combball((-3.0, -1.4, 1.7), 1.45, (-.8, .1, 1), -.1, seed=3) + combball((3.2, -1.9, 1.5), 1.2, (.8, 0, 1), -.1, seed=5)
    return P, [("bot_1", cyl(33, 1.42, 3.35), 30, 1.25)]


def great_rib(dead=False):
    """One rib of something enormous: 26 m of bone bending over the abyss, comb hung in its crook. Second row; +Z leans toward the road."""
    A = [V((0, -14, -4)), V((.4, -3, -5.5)), V((-.3, 8, -5.8)), V((.2, 17, -3.6)), V((0, 23, 1.2)), V((.2, 25, 7.0)), V((0, 23, 12.5))]
    P = [tendril(A, [2.6, 2.1, 1.8, 1.5, 1.15, .75, .05], 1, 7 if R.LO else 11, lump=.05, k=2, seg=20 if R.LO else 40, tint=.8)]
    c = C.resample(C.chaikin(A, 2), 41)
    P.append(tendril([c[i] + V((math.sin(i * .5), .4 * math.cos(i * .5), .8 * math.cos(i * .5))) * (1.75 - .035 * i) for i in range(2, 38)], [.8, .66, .5, .34, .05], 2, 5 if R.LO else 7, lump=.15))
    for i in range(8, 36, 4 if not R.LO else 7):
        d = (c[i + 1] - c[i - 1]).normalized()
        o = V((0, d.z, -d.y)) * -1
        o = o if o.dot(c[i] - V((0, 8, 6))) > 0 else -o
        P.append(shade(tube([c[i], c[i] + o * 1.8 + d * .2, c[i] + o * 3.0 + d * 1.6], [.75, .45, .03], "bio", n=5, seg=4), .5, 1))
    P += sac(c[30], 2.2, 1.7, 3) + sac(c[25], 3.4, 1.25, 1) + combball((0, 5, -4.4), 3.0, (0, -.1, 1), -.1, seed=4) + combball((.6, 14.5, -3.2), 2.0, (.2, -.3, 1), -.1, seed=6)
    return P, []


def comb_bridge(dead=False):
    """A bridge of comb between two resin piers, 24 m along X. Second row."""
    def f(u, v):
        x = u * 2.0
        top, bot = 6.8 + .2 * math.sin(x), 6.8 - 1.2 - 4.8 * (abs(x) / 12) ** 2.2
        return V((x, bot + (top - bot) * v / 4, 1.2 + .3 * math.sin(v * .8)))
    rnd = random.Random(2)
    K = {(i, j): rnd.choice("nndhe") for j in range(5) for i in range(-6, 6)}
    P = comb(surf(f), K, 2.0, seed=2)
    P += [beam((-12.4, 7.6, 0), (12.4, 7.6, 0), 1.0, 3.0, .3, "bio", .8, side=Z, sub=0 if R.LO else 5), rbox((0, 5.2, -.1), (22, 2.4, 1.8), 0, "bio", .2)]
    P.append(tendril([(x, 8.2 + .25 * math.sin(x * .9), 1.3) for x in range(-13, 14, 2)], [.5, .62, .5, .6, .5], 1, 5 if R.LO else 7, lump=.15))
    P.append(tendril([(x, 6.0 - 5.0 * (abs(x) / 12) ** 2.2, 1.5) for x in range(-12, 13, 2)], [.8, .55, .42, .55, .8], 2, 5 if R.LO else 7, lump=.12))
    for sx in (-1, 1):
        P.append(tendril([(sx * 12.5, -14, 0), (sx * 12.2, -4, .2), (sx * 12.6, 4, 0), (sx * 12.3, 10, 0), (sx * 12.8, 15, .4)], [2.3, 1.7, 1.45, 1.2, .05], sx + 2, 7 if R.LO else 10, lump=.10, k=2, seg=12 if R.LO else 22, tint=.8))
        P += combball((sx * 11.8, 9.6, 1.0), 1.7, (0, .1, 1), -.1, seed=sx + 4)
    P += [fall((x, f(x / 2, 0).y, 1.6), 16, .22) for x in (-4.6, 2.6, 7.2)]
    if not R.LO:
        B = [q for x in (-6, 0, 6) for q in (rbox((x, 8.7, 0), (.7, 1.2, .7), .12, "shell"), rbox((x, 9.35, 0), (.85, .2, .85), .06, "brass"))]
        P += worn(B, (.9, .86, .9))
    return P, []


# ---------------------------------------------------------------- over the road
def rib_gate(dead=False):
    """Two great ribs meet over the road; comb fills the corners, a crushed arch of the city stands in their grip."""
    P = []
    pt = lambda a, k=1, z=0: V((math.sin(math.radians(a)) * 9.0 * k, 1.0 + math.cos(math.radians(a)) * 12.6 * k, z))
    for sx in (1, -1):
        A = [V((sx * 8.4, -17, 0)), V((sx * 9.0, -6, .2))] + [pt(a * sx, 1 + .03 * math.sin(a * .2), .2 * math.sin(a * .1)) for a in (92, 76, 60, 44, 28, 13, 0, -9)]
        P.append(tendril(A, [1.7, 1.45, 1.35, 1.2, 1.08, .98, .86, .7, .5, .04], 2 + sx, 7 if R.LO else 11, lump=.06, k=2, seg=20 if R.LO else 38, tint=.95))
        c = C.resample(C.chaikin(A, 2), 41)
        for s in (0,) if R.LO else (0, 1):
            q = []
            for i in range(10, 39):
                x, y, _ = frame(c[i + 1] - c[i - 1] if i < 40 else c[40] - c[39], Z)
                w = i * .42 + s * PI
                q.append(c[i] + (x * math.cos(w) + y * math.sin(w)) * (1.25 - .02 * i))
            P.append(tendril(q, [.5, .44, .38, .3, .08], s, 5 if R.LO else 6, lump=.18))
        for i, a in enumerate((78, 61, 44, 28, 13)):
            o, d = pt(a * sx, 1.06), V((math.sin(math.radians(a * sx)), math.cos(math.radians(a)), 0))
            h = (2.6, 3.0, 3.2, 3.4, 3.0)[i]
            P.append(shade(tube([o - d * .4, o + d * h * .5, o + d * h * .85 + Z * h * .12 + Y * .2, o + d * h * .95 + Z * h * .4], [.50, .40, .2, .015], "bio", n=5 if R.LO else 7, seg=7), .55, 1))
        # comb in the corner, both faces the same light

        def f(u, v, sx=sx):
            a, r = 80 - u * 8.6, 8.1 - v * .98
            a = math.radians(a)
            q = V((sx * math.sin(a) * (r + .9), 1.0 + math.cos(a) * (r + 4.4), .55 - .05 * v * v))
            return q
        rnd = random.Random(3)
        K = {(i, j): rnd.choice("nnndh") for j in range(3) for i in range(1, 8) if j < 1 or (j < 2 and 1 < i < 7) or 2 < i < 5}
        g = comb(surf(f), K, 1.15, seed=4)
        n0 = (g[0].v[g[0].f[0][1]] - g[0].v[g[0].f[0][0]]).cross(g[0].v[g[0].f[0][2]] - g[0].v[g[0].f[0][0]])
        if n0.z < 0:
            g = comb(surf(lambda u, v, f=f: f(8 - u, v)), {(7 - i if j & 1 else 8 - i, j): k for (i, j), k in K.items()}, 1.15, seed=4)
        P += g
        P += sac(pt(sx * 24, .93), .4, .72, 2) + sac(pt(sx * 40, .92), .3, .5, 5)
        P += combball((sx * 8.3, 2.0, 1.1), 1.35, (-sx * .3, .1, 1), -.1, seed=3 + sx) + (combball((sx * 9.6, 5.6, .9), 1.1, (sx * .3, .1, 1), -.1, seed=6 + sx) if sx > 0 else [])
        B = [rbox((sx * 7.9, .5, 0), (1.9, 1.7, 2.6), .22, "shell", bs=2), rbox((sx * 7.9, 1.4, 0), (2.15, .3, 2.85), .1, "brass"), rbox((sx * 7.9, -4, 0), (1.6, 8, 2.2), .1, "dark", .7)]
        for a, tl in ((70, 4), (52, -5), (33, 3)):     # stones of the arch that stood here, still in line
            c = pt(a * sx, .95, .55)
            B += [q.map(lambda p, c=c: p + c) for q in rot([rbox((0, 0, 0), (1.5, 2.1, 1.5), .18, "shell", bs=1), rbox((0, 1.05, 0), (1.62, .26, 1.62), .08, "brass", bs=1)], Z, -a * sx * .80 + tl)]
        P += worn(B, (.98, .94, .95)) + [plate(rrect(.95, .30, .1, 2), flat((sx * 7.9, .55, 1.31), Z), .06, "nectar", .02, bs=1)]
        P.append(tendril([(sx * 8.9, -2, 1.5), (sx * 7.6, -.3, 1.75), (sx * 6.7, .9, 1.4), (sx * 6.7, 1.9, .2), (sx * 7.4, 2.2, -.9)], [.62, .5, .4, .32, .1], 4, 7, k=2, seg=13))
    P += combball((0, 13.6, .7), 1.5, (0, -.1, 1), -.15, seed=9)
    return P, []


def rib_roof(dead=False):
    """8 m inside the great rib cage: a spine, two pairs of ribs, skins of comb between them. All of it over the lanes stays above 7.6 m."""
    P = []
    pr = lambda sx, a, k=1: V((sx * math.sin(math.radians(a)) * 7.6 * k, 2.2 + math.cos(math.radians(a)) * 9.0 * k, 0))
    for z in (-2, 2):
        for sx in (-1, 1):
            q = [V((sx * 6.9, -17, z)), V((sx * 7.0, -6, z)), V((sx * 7.35, 0, z))] + [pr(sx, a) + Z * z for a in (92, 74, 56, 38, 20, 4)]
            P.append(tendril(q, [1.0, .82, .74, .66, .62, .58, .54, .50, .46], 1 + sx + z, 6 if R.LO else 9, lump=.08, k=2, seg=16 if R.LO else 28))
            if not R.LO:
                P.append(tendril([V((sx * 7.1, -2 + 1.1 * i, z)) + V((.0, 0, 0)) + cyl(95 * i, 0, .72 - .03 * i) for i in range(6)], [.3, .28, .24, .05], z + 3, 5, lump=.15, k=1, seg=14))
            if not R.LO:
                P.append(claw(pr(sx, 62, 1.05) + Z * z, 1.4, 2.4, .34, 90 * sx, 2))
        P.append(Rev((0, 11.25, z), [(0, -.95, 0, "bio", .8), (.62, -.85, .1), (.95, -.4, .15), (1.0, .4, .15), (.6, .85, .1), (0, .95)], n=6 if R.LO else 14, axis=Z, ms=99).part())     # vertebra
        P.append(claw((0, 11.8, z), .1, 2.0, .4, 180, 1, n=5 if R.LO else 7))
    P.append(tube([(0, 11.3, -4), (0, 11.2, 0), (0, 11.3, 4)], [.55, .5, .55], "bio", .5, n=7, seg=5))
    P += vein([(0, 10.15, -4), (.12, 10.0, -2), (-.12, 10.15, 0), (.12, 10.0, 2), (0, 10.15, 4)], .27, 14, 6, 1, 1, k=1)
    # comb between the ribs, seen from inside; holes let the sky in
    for sx in (-1, 1):
        def f(u, v, sx=sx):
            a, z = 14 + v * 11.2, -4 + (u + .25) * 1.6
            return pr(sx, a, 1.05) + Z * z
        g = lambda u, v, sx=sx: f(u if sx > 0 else 4.5 - u, v)
        rnd = random.Random(5 + sx)
        K = {}
        for j in range(6):
            for i in range(5):
                if rnd.random() < (.92, .85, .65, .8, .9, .75)[j]:
                    K[i, j] = rnd.choice("nnddhe") if j else rnd.choice("nnd")
        q = comb(surf(g), K, 1.6, seed=6 + sx)
        p0 = q[0]
        n0 = (p0.v[p0.f[0][1]] - p0.v[p0.f[0][0]]).cross(p0.v[p0.f[0][2]] - p0.v[p0.f[0][0]])
        if n0.dot(V((0, 3, 0)) - p0.v[p0.f[0][0]]) < 0:
            q = comb(surf(lambda u, v, f=f, sx=sx: f(4.5 - u if sx > 0 else u, v)), K, 1.6, seed=6 + sx)
        P += q
        A, Zs = [10 + 9 * i for i in range(8)], (-4, -2, 0, 2, 4)
        hull = Part([pr(sx, a, 1.20 + .02 * math.cos(z * PI / 2)) + Z * z for a in A for z in Zs], [(i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5) for i in range(7) for j in range(4)], "bio", .55, orient=False)
        if (hull.v[1] - hull.v[0]).cross(hull.v[6] - hull.v[0]).y < 0:
            hull.flip()
        hull.keep = True
        P.append(shade(hull, .5, 1))
        if not R.LO:
            P += sac(pr(sx, 27) + Z * 0, .25, .55, 3) if sx > 0 else sac(pr(sx, 36) + Z * 0, .2, .46, 5)
        P += [tendril([pr(sx, a, .98) + Z * -4, pr(sx, a + 3, .96), pr(sx, a, .98) + Z * 4], [.24, .18, .24], int(a), 5, k=2, seg=8) for a in ((80,) if R.LO else (48, 80))]
        P += worn([rbox((sx * 7.1, -.35, 0), (1.3, .9, 1.7), .16, "shell"), rbox((sx * 7.1, .12, 0), (1.45, .2, 1.85), .06, "brass")], (.95, .9, .92))
    return P, []


# ---------------------------------------------------------------- far away
def hive_skyline(dead=False):
    """40 m of what stands behind: nests, umbrellas, ribs, and two towers of the city that drown in it."""
    P, rnd = [], random.Random(6)

    def nest(x, r, h, z=0):
        pl = C.resample(C.chaikin([V(p) for p in ((r * .8, -6), (r * 1.05, h * .14), (r * .62, h * .40), (r * .88, h * .60), (r * .5, h * .84), (.05, h))], 2), 14)
        out = [C.front(shade(Rev((x, 0, z), [(a.x, a.y, 0, "bio", .8) for a in pl], n=9, ms=99).part(), .5, 1))]
        y, k = h * .06, 0
        while y < h * .84:                # big flat cells of light, the front only
            q = next(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y) for a, b in zip(pl, pl[1:]) if a.y <= y <= b.y)
            w = max(.8, q * .80)
            for i in (-1, 0, 1) if k % 2 else (-1.5, -.5, .5, 1.5):
                a = i * w / q
                if rnd.random() < .62 and abs(a) < 1.2:
                    c, s_ = V((x + math.sin(a) * q * 1.05, y, z + math.cos(a) * q * 1.05)), V((math.cos(a), 0, -math.sin(a)))
                    p = Part([c + s_ * (HEX[m][0] * w * .74) + Y * (HEX[m][1] * w * .866 * .74) for m in range(6)], [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 5)], "nectar", rnd.choice((.25, .5, .8, 1.0)), orient=False)
                    p.keep = True
                    out.append(p)
            y, k = y + w * .866, k + 1
        return out

    def tiers(x, h, z=0):
        out = [tube([(x, -6, z), (x + .4, h * .5, z), (x, h, z)], [.9, .6, .2], "bio", .6, n=5, seg=4)]
        for k, r in ((.42, 3.0), (.66, 2.3), (.86, 1.5)):
            out.append(C.front(Rev((x, h * k, z), [(0, -.2, 0, "nectar", .8), (r * .8, -.15, 0, "bio", .8), (r, .15), (r * .6, .7), (0, 1.2)], n=8, ms=99).part()))
        return out
    for x, r, h in ((-19, 2.2, 13), (-10.5, 3.0, 21), (-3.8, 1.8, 12), (4.5, 2.6, 17), (17.5, 2.8, 19), (20.5, 1.6, 11)):
        P += nest(x, r, h, rnd.uniform(-2, 2))
    P += tiers(-15, 17, 1) + tiers(9.5, 21, -1)
    for sx, x, h in ((1, -7, 18), (-1, 14, 23)):
        P.append(shade(tube([(x, -6, 2), (x - sx * 2.5, h * .45, 2), (x - sx * 1.2, h * .85, 2), (x + sx * 3.5, h, 2), (x + sx * 7.5, h * .84, 2)], [1.6, 1.3, 1.0, .7, .03], "bio", n=6, seg=11, k=2, tint=.8), .5, 1))
    P += worn([C.tower_far((.6, 0, -2), 1.9, 16, 1, .9), C.tower_far((12.4, 0, 2), 1.5, 14, 0, .9)], (.75, .7, .78))
    for x0, x1, y in ((-19, -4, 5.4), (4, 19, 4.6)):
        P.append(tube([(x0, y - 1.6, 2.6), ((x0 + x1) / 2, y + 1.2, 2.6), (x1, y - 1.6, 2.6)], [.9, .6, .9], "bio", .75, n=5, seg=8))
        P.append(tube([(x0, y - 2.2, 3.1), ((x0 + x1) / 2, y + .6, 3.1), (x1, y - 2.2, 3.1)], [.22, .22], "nectar", .9, n=4, seg=8))
    return P, []


G = 30.0          # radius of the Great Turbine's ring; its hub is the origin


def great_turbine(dead=False):
    """The city's Great Turbine without its wheel: ring, struts, hub housing, and the tower it was torn from. Faces +Z, 60 m across."""
    P = [Rev((0, 0, 0), [(G * .93, -4, 0, "shell", .8), (G * 1.12, -4, .8), (G * 1.18, -1.5, .8), (G * 1.18, 1.2, .6), (G * 1.18, 1.2, 0, "brass", 1), (G * 1.22, 1.3), (G * 1.22, 3.0, .4), (G * 1.10, 3.2, 0, "shell", 1), (G * 1.08, 4.4, .6), (G * .99, 4.4, .4), (G * .985, 3.4, 0, "nectar", .8), (G * .955, 3.4, 0, "brass", .9), (G * .93, 3.0), (G * .93, -4)], n=48, axis=Z, ms=99).part()]
    for i in range(24):
        a = 2 * PI * (i + .5) / 24
        d, s = V((math.sin(a), math.cos(a), 0)), V((math.cos(a), -math.sin(a), 0))
        if i in (3, 4, 10, 17):         # blocks it has lost
            P.append(beam(d * G * 1.06 - s * 2.9 + Z * 3.0, d * G * 1.06 + s * 2.9 + Z * 3.0, 3.6, 3.4, 0, "dark", .7, side=Z))
            continue
        P.append(beam(d * G * 1.02 + Z * 3.6, d * G * 1.27 + Z * 3.4, 4.4, 2.2, .5, "shell", .92 + .08 * (i % 2), side=Z, w1=3.4))
        if i % 2:
            P.append(plate(rrect(1.6, 3.4, .7, 1, 2), flat(d * G * 1.13 + Z * 4.7, Z, d), .3, "nectar", .1, .9, bs=1))
        P.append(ball(d * G * 1.13 + s * 3.9 + Z * 3.6, 1.1, "brass", 1, n=1))
    for i in range(5):
        a = 2 * PI * (i + .15) / 5
        d = V((math.sin(a), math.cos(a), 0))
        P.append(beam(d * 5 - Z * 5, d * G - Z * 2.5, 3.4, 3.0, .6, "shell", .62, w1=2.2, side=Z))
        P.append(beam(d * G * .45 - Z * 4, d * G * .55 - Z * 3.7, 3.7, 3.5, .3, "brass", .7, side=Z))
    P.append(Rev((0, 0, 0), [(0, -7, 0, "shell", .8), (7, -7), (7.6, -4, .5), (7.6, -2.4, .4, "brass"), (6.0, -2.2), (0, -2.2)], n=28, axis=Z, ms=99).part())
    # the tower
    P.append(C.front(Rev((0, 0, -11), [(20, -70, 0, "shell", .7), (17, -52), (17, -52, 0, "brass"), (18, -51.6), (18, -49.8, 0, "shell"), (13, -46), (11, -30), (11, -30, 0, "brass"), (12.2, -29.6), (12.2, -28, 0, "shell"), (9, -24), (8, -4), (4, 0), (0, 1)], n=26, ms=99).part()))
    return P, []


def great_rotor(dead=False):
    """Its wheel: ten broad blades of light with brass spars, an ivory nose."""
    P = []
    for i in range(10):
        a0, rows = 2 * PI * i / 10, []
        for r, w, k in ((.20, .06, .55), (.42, .14, .75), (.68, .205, .95), (.86, .225, 1), (.925, .16, 1)):
            rad, tan = V((math.sin(a0), math.cos(a0), 0)), V((math.cos(a0), -math.sin(a0), 0))
            rows.append(([rad * r * G + tan * w * G * s + Z * (.40 * w * G * s) + rad * (s * -.02 * G if r > .9 else 0) for s in (-1, 1)], k))
        v = [p for r, _ in rows for p in r]
        f = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(4)]
        p = Part(v, f, "nectar", [(k * s,) * 3 for _, k in rows for s in (.62, 1)], orient=False)
        if (p.v[1] - p.v[0]).cross(p.v[2] - p.v[0]).z < 0:
            p.flip()
        P.append(p)
        d = V((math.sin(a0), math.cos(a0), 0))
        P.append(beam(d * 5, d * G * .9, 1.3, 1.0, .3, "brass", .95, w1=.6, side=Z))
    P.append(Rev((0, 0, 0), [(0, -2), (6.2, -2, 0, "brass"), (6.6, 1.4, .5), (5.4, 2.4, .4), (5.0, 2.2, 0, "shell"), (4.4, 3.6, .5), (2.6, 4.6, .4), (2.6, 4.6, 0, "nectar", 1), (1.6, 5.4, .4), (0, 5.7)], n=26, axis=Z, ms=99).part())
    for p in P:
        p.keep = True
    return P, []


def great_claws(dead=False):
    """What holds it: claws over the rim, resin poured on its foot, veins that drink from the ring."""
    P = []
    for i, (a, k, r) in enumerate(((-128, 1, 5.2), (-92, .9, 4.4), (-50, .8, 3.6), (-16, .62, 2.6), (24, .7, 3.0), (58, .85, 3.8), (96, .92, 4.6), (132, 1, 5.4))):
        d = V((math.sin(math.radians(a)), math.cos(math.radians(a)), 0))
        s = V((d.y, -d.x, 0)) * (1 if a > 0 else -1)
        q = [d * G * .45 - Z * 17, d * G * .98 - Z * 16, d * G * 1.30 + s * 1.5 - Z * 8, d * G * 1.36 + s * 1 + Z * 4, d * G * (1.10 - .08 * k) - s * 2 + Z * 10, d * G * (.86 - .16 * k) - s * 3.5 + Z * 6]
        P.append(shade(tube(q, [r * 1.2, r * 1.1, r, r * .8, r * .42, .05], "bio", n=7, seg=11, k=2), .5, 1))
        for t, h in ((.50, 7), (.66, 5.5)):
            p, w = C.pick(q, t), C.pick(q, t + .08) - C.pick(q, t)
            P.append(shade(tube([p, p + d * h * .6 + w * .4, p + d * h * .7 + w * 1.6], [r * .5, r * .3, .05], "bio", n=5, seg=4), .5, 1))
    for i in range(9):
        x = -52 + 13 * i
        P.append(shade(tube([(x * 1.25, -62, 6), (x * 1.1, -48 + 3 * (i % 3), 10), (x * .9, -40 + 6 * (i % 2) - abs(x) * .12, 9), (x * .62, -33 - abs(x) * .1, 4)], [7, 6, 5, 3], "bio", n=6, seg=7, k=2, tint=.8), .45, .95))
    for sx in (-1, 1):
        P.append(tube([(sx * 23, -21, 7), (sx * 31, -31, 13), (sx * 34, -44, 14), (sx * 44, -60, 14)], [1.5, 1.6], "nectar", .8, n=7, seg=10))
        P += [p for q in ((sx * 40, -40, 12, 7.5), (sx * 15, -44, 13, 6)) for p in combball(q[:3], q[3], (0, .3, 1), -.1, seed=int(q[3]))]
    for p in P:
        p.keep = True
    return P, []


# ---------------------------------------------------------------- the road
box, ico, lathe, ptube, flesh, extrude_z, group, done, T = (PL[k] for k in "box ico lathe tube flesh extrude_z group done T".split())
TAU = math.tau


def slab_h(name, grown):
    """The robots' causeway: big quiet plates, brass in the joints, ivory beside the lanes. The Swarm shows only at the edges."""
    rng, L = random.Random(31 if grown else 12), 8.0
    PL["rng"] = rng
    extrude_z("road", [(-3.8, -.6), (3.8, -.6), (3.8, -.075), (-3.8, -.075)], -L / 2, L / 2, 4, 0, .3)
    for x0, x1 in ((-2.98, -1.285), (-1.115, 1.115), (1.285, 2.98)):
        for k in range(2):
            z0 = -4 + 4 * k + .03
            PL["plate"](x0, x1, z0, z0 + 3.94, rng.uniform(.88, 1.0))
            box("brass", ((x0 + x1) / 2, -.028, z0 - .03 + .0), (x1 - x0 - .06, .05, .05), 0, tint=.5, bottom=False) if k else None
    for s in (-1, 1):
        for k in range(2):
            a, b = sorted((s * 3.50, s * 3.80))
            PL["plate"](a, b, -4 + 4 * k + .02, 4 * k - .02, .72, cr=.03, b=.03, mid=False)
        a, b = sorted((s * 3.05, s * 3.45))
        for k in range(4):                                                   # the gutter: gunmetal, every other field a slot of light in a dark frame
            z, m = -3 + 2 * k, (a + b) / 2
            if (k + (s > 0) + grown) % 2 == 0:
                box("dark", (m, -.045, z), (b - a, .05, 1.5), .01, 1, tint=1.1, bottom=False)
                box("nectar", (m, -.030, z), (b - a - .14, .03, 1.05), 0, bottom=False)
            else:
                box("road", (m, -.035, z), (b - a, .05, 1.9), .01, 1, tint=.55, bottom=False)
        lane = [(s * 1.2 - .06, -.05), (s * 1.2 - .045, -.002), (s * 1.2 + .045, -.002), (s * 1.2 + .06, -.05)]
        PL["skin"]("glowT", [[(x, y, -4 + 8 * i / 4) for x, y in lane] for i in range(5)], False, False)
    if grown:                                                                # roots creep in from the parapet, never past the gutter's lane
        for s, z, L_ in ((1, -2.2, .95), (-1, 1.6, .8)):
            for i in range(3):
                dz = (i - 1) * .42
                ptube("bio", [(s * 3.85, .02, z + dz * .5), (s * 3.45, .035, z + dz), (s * (3.45 - L_ * .5), .02, z + dz * 1.7 + .1), (s * (3.45 - L_), -.02, z + dz * 2.3)], [.10, .085, .055, .015], 5, 2, tint=.8)
        lathe("road", [(.62, -.003), (.6, .003), (.55, .003)], 6, (0, .001, 2), tint=.58, wear=0)
        lathe("road", [(.535, 0), (.515, .007)], 6, (0, .001, 2), tint=.95, wear=.3)
    return done(name, False, 1, dist=.12, rays=12)


def road_edge_h(lo=False):
    """Parapet: ivory coping, brass clamps, turquoise slots inside; outside (+X) a vein of the Swarm has settled along it."""
    L = 8.0
    pr = [(-.24, -1.2), (.24, -1.2), (.34, -.75), (.34, .30), (-.34, .30), (-.34, .23), (-.295, .20), (-.295, .05), (-.34, .02), (-.34, -.75)]
    extrude_z("dark", pr, -L / 2, L / 2, 4, 0, 1.15)
    cop = [(-.36, .29), (.34, .29), (.38, .35), (.38, .45), (.33, .52), (.26, .55), (-.27, .55), (-.34, .52), (-.38, .45), (-.38, .34)]
    for z0, z1 in ((-4, -2), (-2, 2), (2, 4)) if lo else ((-4, -2), (-2, 0), (0, 2), (2, 4)):
        extrude_z("shell", cop, z0 + .012, z1 - .012, 1, .024, 1.0)
    for z0, z1 in ((-3.6, -2.5), (-1.5, -.2), (.2, 1.5), (2.5, 3.6)):
        PL["skin"]("glowT", [[(-.29, .07, z), (-.318, .085, z), (-.318, .165, z), (-.29, .18, z)] for z in (z0, z1)])
    br = [(-.42, -.10), (-.37, -.16), (.37, -.16), (.42, -.10), (.43, .46), (.40, .56), (.30, .60), (-.30, .60), (-.395, .565), (-.43, .47)]
    for z in (-2, 2):
        extrude_z("brass", br, z - .26, z + .26, 1, .04)
    # the vein: light between rings of flesh
    q = lambda z: V((.50 + .05 * math.sin(TAU * z / 8), .16 + .10 * math.sin(TAU * z / 4 + 1), z))
    n, st = (4, 2) if lo else (6, 1)
    PL["skin"]("nectar", [[q(z) + V((math.cos(TAU * j / n) * .115, math.sin(TAU * j / n) * .115, 0)) for j in range(n)] for z in range(-4, 5, st)], False, False)
    for ph, w, t in ((.4, [.075, .10, .08, .10, .075], .95), (3.4, [.06, .075, .06], .75)):
        ptube("bio", [q(z) + V((math.cos(z * 2.356 + ph) * .13, math.sin(z * 2.356 + ph) * .13, 0)) for z in (-4 + (.8 if lo else .5) * i for i in range(11 if lo else 17))], w, 3 if lo else 5, 0 if lo else 1, tint=t)
    return done("road_edge_h_lo" if lo else "road_edge_h", False, .55, (-1.2, .1), dist=.5)


def hive_creep():
    """Resin over the parapet, right-hand side, with a few cells of light. One small egg: the only magenta."""
    t = [([(1.1, -1.5, -1.5), (.62, -.2, -1.2), (.42, .52, -.9), (0, .66, -.5), (-.30, .60, .1), (-.42, .3, .4), (-.38, .02, .5)], [.25, .23, .21, .22, .19, .17, .15]),
         ([(1.2, -1.5, .9), (.60, -.1, .8), (.36, .60, .7), (-.05, .66, .2), (-.36, .54, -.4), (-.40, .22, -.6)], [.27, .22, .20, .20, .18, .16]),
         ([(.1, .46, -2.2), (.05, .60, -1.2), (.0, .64, 0), (.1, .60, 1.2), (.15, .46, 2.2)], [.12, .19, .26, .20, .12])]
    flesh("bio", t, [((.08, .70, .05), (.40, .30, .80))], voxel=.055, tris=800, smooth=3, clip=lambda c: setattr(c, "x", max(-.52, c.x)))
    for x, z, y, r in ((.02, -.36, .955, .20), (.10, .02, 1.02, .22), (-.02, .40, .96, .19), (-.20, .06, .90, .15), (.34, -.20, .90, .17)):
        with group(T(x, y, z) @ PL["rot"](.0, .3, -x * .9)):
            lathe("bio", [(r * 1.0, -.16), (r * 1.08, .0), (r * .94, .05), (r * .80, .03)], 6, tint=1.0, wear=.3)
            lathe("nectar", [(r * .80, .032), (r * .40, .07)], 6)
    ico("bioGlow", (.20, .62, .98), (.13, .13, .15), 1)
    ico("bioGlow", (.06, .60, 1.22), (.09, .09, .10), 1)
    return done("hive_creep", False, .7, (-.6, .8))


def cell_lamp():
    """The robots' own lamp: one cell of light won back, in a brass cage."""
    lathe("shell", [(.285, 0), (.30, .03), (.30, .17), (.25, .23)], 12)
    lathe("brass", [(.21, .22), (.215, .30), (.13, .38)], 10)
    lathe("dark", [(.11, .36), (.10, .52), (.14, .58)], 8, tint=1.2)
    lathe("brass", [(.16, .56), (.30, .62), (.31, .68), (.24, .71)], 6)
    lathe("nectar", [(.215, .70), (.225, .80), (.225, 1.06), (.215, 1.14)], 6, smooth=False)
    for i in range(6):
        a = TAU * (i + .5) / 6
        with group(PL["rot"](0, a, 0)):
            box("brass", (.245, .92, 0), (.05, .50, .05), .012, 1)
    lathe("brass", [(.24, 1.12), (.32, 1.15), (.31, 1.22), (.17, 1.33), (.07, 1.37), (.06, 1.46), (.02, 1.52)], 6)
    return done("cell_lamp", True, .9)


def taken_post():
    """A lamp post the Swarm got to first: bent, wrapped, a drop of light hanging from it."""
    lathe("shell", [(.285, 0), (.30, .03), (.30, .17), (.25, .23)], 12, tint=.85)
    lathe("brass", [(.21, .22), (.215, .30), (.13, .38)], 10, tint=.8)
    ptube("dark", [(0, .3, 0), (.02, .8, .02), (.10, 1.22, .04), (.34, 1.42, .05)], [.10, .085, .08, .07], 7, 3, tint=1.2)
    ptube("bio", [(.26, -.1, .22), (.20, .28, .20), (-.12, .50, .13), (-.08, .78, -.13), (.13, .98, -.06), (.12, 1.22, .14), (.30, 1.46, .10), (.46, 1.40, .0)], [.12, .11, .09, .085, .08, .08, .08, .03], 6, 3)
    ico("nectar", (.42, 1.13, .05), (.15, .20, .15), 1)
    ptube("bio", [(.36, 1.45, .05), (.41, 1.38, .05), (.42, 1.30, .05)], [.05, .06, .10], 6, 1)
    return done("taken_post", True, .9)


def slab_lo(name):
    """the same plate from 50 m away: flat, with its lines of light"""
    box("road", (0, -.31, 0), (7.6, .58, 8), 0, tint=.92, bottom=False)
    box("brass", (0, -.022, 0), (5.9, .02, .05), 0, tint=.5, bottom=False)
    for s in (-1, 1):
        x = s * 1.2
        PL["skin"]("glowT", [[(x - .06, -.02, z), (x - .045, -.002, z), (x + .045, -.002, z), (x + .06, -.02, z)] for z in (-4, 4)], False, False)
        for k in range(4):
            if (k + (s > 0) + (name[-1] == "2")) % 2 == 0:
                box("nectar", (s * 3.25, -.025, -3 + 2 * k), (.26, .03, 1.05), 0, bottom=False)
    return done(name + "_lo", False, 1, dist=.12, rays=12)


ROAD = {"road_slab_h_lo": lambda: slab_lo("road_slab_h"), "road_slab_h2_lo": lambda: slab_lo("road_slab_h2"), "road_slab_h": lambda: slab_h("road_slab_h", False), "road_slab_h2": lambda: slab_h("road_slab_h2", True), "road_edge_h": road_edge_h, "road_edge_h_lo": lambda: road_edge_h(True), "hive_creep": hive_creep, "cell_lamp": cell_lamp, "taken_post": taken_post}
SCENE = {"comb_wall": comb_wall, "comb_cap": comb_cap, "comb_tower": comb_tower, "comb_tiers": comb_tiers, "sac_tree": sac_tree, "resin_column": resin_column, "hive_house": hive_house, "hive_turbine": hive_turbine, "light_well": light_well,
         "great_rib": great_rib, "comb_bridge": comb_bridge, "rib_gate": rib_gate, "rib_roof": rib_roof, "hive_skyline": hive_skyline, "great_turbine": great_turbine, "great_rotor": great_rotor, "great_claws": great_claws}
FAR = ("great_rib", "comb_bridge")       # they only ever stand in the far row: the light version is all there is
P0.SCENE.update(SCENE)
P0.SIDES.update({k: .7 for k in SCENE}, hive_house=.33, hive_turbine=.31, light_well=.54, rib_gate=.6, comb_tower=.62, great_rib=.6, great_turbine=.8, great_rotor=.8, great_claws=1)
P0.NOLO.update(("hive_skyline", "great_turbine", "great_rotor", "great_claws"))
P0.DIST.update(comb_wall=2.4, comb_cap=2.4, hive_skyline=4, great_turbine=9, great_rotor=6, great_claws=9, great_rib=3)
if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = a.pop(0) if a and a[0].endswith(".glb") else OUT
    for nm in a or [*ROAD, *SCENE]:
        if nm in ROAD:
            ob = ROAD[nm]()
            P0.COUNT[nm] = [(R.tris(ob), len(ob.data.materials))]
        else:
            if nm not in FAR:
                P0.scenery(nm, False)
            if nm not in P0.NOLO:
                P0.scenery(nm, True)
    if "shell" in bpy.data.materials:
        bpy.data.materials["shell"].name = "ivory"  # the harbour's brighter ivory (assets.ts)
    if "bio" in bpy.data.materials:
        bpy.data.materials["bio"].name = "plum"     # its own flesh, veined with stolen light (render/hive.ts)
    for path, lo in ((out, False), (out.replace(".glb", "_lo.glb"), True)):
        for o in bpy.data.objects:
            n = (o.parent or o).name
            o.select_set((n.endswith("_lo") or n in P0.NOLO) == lo)  # what is only seen from afar travels in the second file, for size
        if any(o.select_get() for o in bpy.data.objects):
            bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format="GLB", export_yup=True, export_apply=False, export_animations=False, export_skins=False, export_morph=False,
                                      export_texcoords=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_cameras=False, export_lights=False)
            P0.unshare(path)
            R.pack(path)
    for nm, c in P0.COUNT.items():
        print(f"== {nm}: {' / lo '.join(f'{t} tris {m} mats' for t, m in c)}")
    print("== total", sum(t for c in P0.COUNT.values() for t, _ in c))
