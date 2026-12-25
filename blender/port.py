"""ROBOLT level 3, Sky Harbor: docks, cranes and airships over the clouds -> public/models/port.glb (healthy, near) and port_lo.glb (light and overgrown versions)

    blender -b -P blender/port.py [-- OUT.glb module module ...]

Built like ruins.py: scenery with the helpers of city.py, everything on or beside the road with those of play.py.
Every big module gets a `_lo` twin, built again with fewer sides. Sockets `rotor_*` carry the game's spinning turbines.
Everything stands on pillars that go down into the clouds (they start at about y = -6).
"""
import json, math, os, random, struct, sys
import bpy
from mathutils import Matrix, Vector as V
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ruins as R
from ruins import C, PL
from city import X, Y, Z, PI, Part, Rev, ball, beam, cyl, fan, finial, flat, frame, housing, joint, plate, rim, rot, rrect, seat, tendril, torus, tube, xf

OUT = os.path.join(os.path.dirname(HERE), "public", "models", "port.glb")
rbox = R.rbox
C.MATS["cargo"] = ("#1F6A6C", .1, .45, 0)
PL["MATS"]["cargo"] = ("1F6A6C", .45, .1, None, 0)
PL["MATS"]["roadLight"] = ("5E5862", .5, .2, None, 0)
PL["SHADE"]["cargo"] = (.88, 1.12, (.30, .36, .46))
C.WEAR["cargo"] = (.9, 1.1)
STONESHADE = (.40, .37, .50)


# ---------------------------------------------------------------- road props (play.py's helpers)
def fan_prop():
    """Floor fan that throws the hero up. `fan_blades` is a child with its pivot on the axis, free to spin about Y."""
    P, T = PL, math.tau
    P["lathe"]("shell", [(.90, 0), (.97, .025), (.97, .15), (.93, .175)], 32, tint=.95)
    P["lathe"]("brass", [(.955, .16), (1.0, .19), (1.0, .27), (.965, .315), (.90, .33), (.835, .315), (.81, .28), (.81, .14)], 32, cap0=False)
    P["lathe"]("dark", [(.82, .13), (.4, .115), (.1, .115)], 24, tint=.55, wear=0)
    for i in range(10):
        a = T * (i + .5) / 10
        with P["group"](Matrix.Rotation(a, 4, "Y")):
            P["box"]("glowT", (0, .088, .967), (.30, .055, .03), .01, 1)
    for i in range(5):  # clamps hold the ring down
        with P["group"](Matrix.Rotation(T * i / 5, 4, "Y")):
            P["box"]("brass", (0, .16, .935), (.17, .30, .13), .03, 2, tint=.95)
    ob = P["done"]("fan", True, .85, (0, .3), dist=.5)
    for i in range(8):
        a0, rows = T * i / 8, []
        for r, w in ((.12, .05), (.34, .125), (.66, .20), (.785, .19)):
            rad, tan = V((math.sin(a0), 0, math.cos(a0))), V((math.cos(a0), 0, -math.sin(a0)))
            rows.append([rad * r + tan * (w * s) + Y * (.05 * s + t) for s, t in ((-1, -.012), (1, -.012), (1, .012), (-1, .012))])
        P["skin"]("glowT", rows, smooth=False)
    P["lathe"]("brass", [(.19, -.05), (.21, .0), (.20, .05), (.14, .085)], 16)
    P["lathe"]("shell", [(.135, .07), (.10, .10), (.03, .115)], 12)
    k = P["done"]("fan_blades", False, 1, dist=.3)
    k.parent, k.location = ob, (0, 0, .225)
    return ob


def container(w, h, d, straps=2, light=True, tint=1):
    """Chunky container standing on y = 0: ribbed teal panels, ivory frame, brass corners and straps."""
    P, f = PL, .20
    P["box"]("cargo", (0, h / 2, 0), (w - .16, h - .16, d - .16), .02, 1, tint=.62 * tint)
    n = 8
    for sz in (1,):  # nobody sees the back
        for i in range(n):
            x = (w - 2 * f - .06) * ((i + .5) / n - .5)
            P["box"]("cargo", (x, h / 2, sz * (d / 2 - .085)), ((w - 2 * f) / n * .66, h - 2 * f + .06, .09), .022, 1, tint=tint)
    for sx in (1, -1):
        for i in range(5):
            z = (d - 2 * f - .04) * ((i + .5) / 5 - .5)
            P["box"]("cargo", (sx * (w / 2 - .085), h / 2, z), (.09, h - 2 * f + .06, (d - 2 * f) / 5 * .66), .022, 1, tint=tint)
    P["box"]("cargo", (0, h - .075, 0), (w - .34, .09, d - .34), .03, 1, tint=.95 * tint)
    for y in (f / 2, h - f / 2):
        for sz in (1, -1):
            P["box"]("shell", (0, y, sz * (d - f) / 2), (w - .06, f, f), .05, 1)
        for sx in (1, -1):
            P["box"]("shell", (sx * (w - f) / 2, y, 0), (f, f, d - .06), .05, 1)
    for sx in (1, -1):
        for sz in (1, -1):
            P["box"]("shell", (sx * (w - f) / 2, h / 2, sz * (d - f) / 2), (f, h - .06, f), .05, 1)
            for y in (.145, h - .145):
                P["box"]("brass", (sx * (w / 2 - .145), y, sz * (d / 2 - .145)), (.31, .30, .31), .06, 2 if sz > 0 else 1)
    for i in range(straps):  # a strap round the middle, with a latch
        x = 0 if straps == 1 else (i - .5) * w * .42
        for sz in (1, -1):
            P["box"]("brass", (x, h / 2, sz * (d / 2 - .02)), (.15, h - .02, .06), .02, 1, tint=.95)
            P["box"]("dark", (x, h * .56, sz * (d / 2 + .012)), (.21, .24, .05), .02, 1)
        P["box"]("brass", (x, h - .005, 0), (.15, .045, d - .03), .015, 1, tint=.95)
    if light:
        P["box"]("glowT", (0, f / 2 + .005, d / 2 + .002), (.36, .065, .02), .008, 1)


def cargo():
    P = PL
    container(2.1, 2.1, 1.5)
    for sx in (1, -1):
        for sz in (1, -1):
            P["box"]("brass", (sx * .78, 2.13, sz * .5), (.16, .12, .16), .03, 1)
            P["tube"]("dark", [(sx * .78, 2.15, sz * .5), (sx * .06, 2.84, sz * .04)], .038, 7, 1)
    P["lathe"]("brass", [(.09, 2.76), (.15, 2.80), (.15, 2.90), (.09, 2.95)], 12)
    ring = [(math.cos(a) * .15, 3.06 + math.sin(a) * .15, 0) for a in [math.tau * i / 12 for i in range(13)]]
    P["tube"]("brass", ring, .042, 7, 1)
    P["tube"]("dark", [(-.06, 3.03, 0), (-.03, 2.965 + .05, 0), (.05, 3.02, 0), (.075, 3.10, 0), (.02, 3.2, 0), (0, 3.28, 0)], [.03, .055, .06, .055, .05, .05], 8, 3)
    P["lathe"]("brass", [(.09, 3.24), (.12, 3.27), (.12, 3.37), (.07, 3.41)], 12)
    return P["done"]("cargo", True, .78, (0, 1.8))


def crate_stack():
    P = PL
    container(2.1, 1.30, 1.5)
    with P["group"](Matrix.Translation((-.10, 1.315, -.02)) @ Matrix.Rotation(math.radians(5), 4, "Y")):
        container(1.72, 1.08, 1.30, 1, False, 1.08)
    return P["done"]("crate_stack", True, .72, (0, 2.0))


def road_p(name, hatch):
    """The city's road, polished: same plates and lane lines in a lighter metal."""
    PL["road"](name, hatch)
    ob = bpy.data.objects[name]
    m = bpy.data.materials.get("roadLight") or PL["mat"]("roadLight")
    for i, q in enumerate(ob.data.materials):
        if q.name == "road":
            ob.data.materials[i] = m
    return ob


def road_edge_p():
    """Ivory parapet, taller coping than the city's, brass clamps, no lights on top."""
    P, L = PL, 8.0
    pr = [(-.24, -1.2), (.24, -1.2), (.34, -.75), (.34, .02), (.30, .05), (.30, .19), (.34, .22), (.34, .32),
          (-.34, .32), (-.34, .22), (-.30, .19), (-.30, .05), (-.34, .02), (-.34, -.75)]
    P["extrude_z"]("dark", pr, -L / 2, L / 2, 4, 0, 1.25)
    cop = [(-.33, .27), (.33, .27), (.38, .32), (.38, .47), (.34, .54), (.27, .575), (-.27, .575), (-.34, .54), (-.38, .47), (-.38, .32)]
    for z0, z1 in ((-4, 0), (0, 4)):
        P["extrude_z"]("shell", cop, z0 + .012, z1 - .012, 2, .022, 1.04)
    for sx in (-1, 1):
        for z0, z1 in ((-3.0, -1.0), (1.0, 3.0)):
            q = [(sx * .29, .065), (sx * .32, .075), (sx * .32, .165), (sx * .29, .175)]
            P["extrude_z"]("glowT", q, z0, z1, 1, 0)
    br = [(-.37, -.10), (.37, -.10), (.42, -.04), (.43, .46), (.40, .56), (.30, .62), (-.30, .62), (-.40, .56), (-.43, .46), (-.42, -.04)]
    P["extrude_z"]("brass", br, -.34, .34, 1, .045)
    return P["done"]("road_edge_p", False, .55, (-1.2, .1), dist=.5)


def port_creep():
    """The Swarm on the parapet, right-hand side, with a small paper comb on top."""
    P = PL
    t = [([(1.1, -1.5, -1.4), (.62, -.2, -1.2), (.42, .52, -.9), (0, .66, -.5), (-.30, .60, .1), (-.42, .3, .4), (-.38, .02, .5)], [.24, .22, .20, .21, .19, .17, .15]),
         ([(1.2, -1.5, .9), (.60, -.1, .8), (.36, .60, .7), (-.05, .66, .2), (-.36, .54, -.4), (-.40, .22, -.6)], [.26, .22, .20, .20, .18, .16]),
         ([(.1, .46, -2.1), (.05, .60, -1.2), (.0, .64, 0), (.1, .60, 1.2), (.15, .46, 2.1)], [.12, .19, .26, .20, .12]),
         ([(.9, -1.2, .1), (.58, .1, .0), (.36, .62, .0)], [.16, .15, .16])]
    P["flesh"]("bio", t, [((.05, .64, .05), (.36, .20, .75))], voxel=.055, tris=900, smooth=3, clip=lambda c: setattr(c, "x", max(-.52, c.x)))
    P["lathe"]("shell", [(.12, .70), (.27, .78), (.24, .84), (.33, .92), (.30, .99), (.32, 1.06), (.23, 1.14), (.19, 1.20), (.06, 1.25)], 12, (.08, 0, .05), tint=.80, wear=.4)
    for x, y, z in ((-.05, .96, .345), (.20, .98, .33), (.08, 1.12, .275), (.09, .84, .315)):
        P["lathe"]("dark", [(.066, 0), (.05, .02)], 6, (x, y, z), (math.pi / 2 - .15, 0, 0), tint=.45, wear=0)
    P["ico"]("bioGlow", (.16, .66, -.62), (.17, .17, .19), 2)
    P["ico"]("bioGlow", (-.08, .66, .74), (.12, .12, .14), 1)
    return P["done"]("port_creep", False, .7, (-.6, .8))


# ---------------------------------------------------------------- hulls: ships are lofts along Z, nose toward +Z
class Hull:
    """rows = (z, centre y, half width, height above, depth below), nose first; t runs 0..1 along them, a = degrees from the top toward +X"""

    def __init__(s, rows, n=40, k=2):
        for _ in range(1 if R.LO else k):
            o = [rows[0]]
            for a, b in zip(rows, rows[1:]):
                o += [tuple(p * .75 + q * .25 for p, q in zip(a, b)), tuple(p * .25 + q * .75 for p, q in zip(a, b))]
            rows = o + [rows[-1]]
        s.r, s.n = rows, max(12, round(n * C.LOD / 4) * 4)
        d = [0]
        for a, b in zip(rows, rows[1:]):
            d.append(d[-1] + math.hypot(a[0] - b[0], a[1] - b[1], (a[2] - b[2]) * .8))
        s.d = [q / d[-1] for q in d]

    def row(s, t):
        t = max(0, min(1, t))
        j = next((i for i in range(len(s.d) - 1) if s.d[i + 1] >= t), len(s.d) - 2)
        w = (t - s.d[j]) / max(1e-9, s.d[j + 1] - s.d[j])
        return [a + (b - a) * w for a, b in zip(s.r[j], s.r[j + 1])]

    def at(s, t, a, h=0):
        def P(t, a):
            z, c, w, u, d = s.row(t)
            a = math.radians(a)
            return V((w * math.sin(a), c + (u if math.cos(a) > 0 else d) * math.cos(a), z))
        p = P(t, a)
        if h == 0:
            return p
        return p + s.nrm(t, a) * h

    def nrm(s, t, a):
        t = max(.012, min(.985, t))
        e = .01
        P = s.at
        n = (P(t, a + 2) - P(t, a - 2)).cross(P(t + e, a) - P(t - e, a))
        z, c, *_ = s.row(t)
        o = P(t, a) - V((0, c, z))
        n = n.normalized() if n.length > 1e-9 else Z
        return n if n.dot(o) > 0 else -n

    def skin(s, tint=lambda t, a: 1, pleat=0, mat="shell"):
        v, vt, f, n = [], [], [], s.n
        for t, (z, c, w, u, d) in zip(s.d, s.r):
            for i in range(n):
                a = 360 * i / n
                p = s.at(t, a)
                g = 0
                if pleat and 112 < a < 248 and .10 < t < .58 and i % 2:
                    g = pleat * min(1, (.58 - t) * 6, (t - .10) * 12)
                    p = V((0, c, z)) + (p - V((0, c, z))) * (1 - .035 * g)
                v.append(p)
                vt.append(tuple(q * (1 - .42 * g) for q in C.tup(tint(t, a))))
        m = len(s.r)
        f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)]
        f += [tuple(range(n)), tuple((m - 1) * n + j for j in range(n))]
        p = Part(v, f, mat, vt, (0, s.row(.4)[1], s.row(.4)[0]))
        p.thr = .2
        return R.outward(p)

    def ribbon(s, path, w, h=.07, mat="brass", tint=1, seg=None, k=2):
        """strap lying on the hull along (t, a) points"""
        q = [V((t * 10, a / 30)) for t, a in path]
        q = C.chaikin(q, k) if k else q
        ln = sum((b - a).length for a, b in zip(q, q[1:]))
        q = C.resample(q, max(3, round((seg or ln * 3) * (.45 if R.LO else .75))))
        q = [(p.x / 10, p.y * 30) for p in q]
        pts, nn = [s.at(t, a) for t, a in q], [s.nrm(t, a) for t, a in q]
        v, f, m = [], [], len(q)
        prof = ((-.5, -.05), (-.5, h * .6), (-.36, h), (.36, h), (.5, h * .6), (.5, -.05)) if not R.LO else ((-.5, -.05), (-.4, h), (.4, h), (.5, -.05))
        c = len(prof)
        for i in range(m):
            d = (pts[min(i + 1, m - 1)] - pts[max(i - 1, 0)]).normalized()
            sd = d.cross(nn[i]).normalized()
            v += [pts[i] + sd * w * x + nn[i] * y for x, y in prof]
        for i in range(m - 1):
            f += [(i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j) for j in range(c - 1)]
        p = Part(v, f, mat, tint, orient=False)
        g = f[c // 2 - 1]
        if (v[g[1]] - v[g[0]]).cross(v[g[2]] - v[g[0]]).dot(nn[0]) < 0:
            p.flip()
        return p

    def hoop(s, t, w, h=.09, mat="brass", a0=0, a1=360, tint=1):
        return s.ribbon([(t, a0 + (a1 - a0) * i / 12) for i in range(13)], w, h, mat, tint, seg=30, k=0)

    def lines(s, t0, t1, angles, hoops=(), a0=0, a1=360):
        """thin dark panel lines"""
        if R.LO:
            return []
        out = [s.ribbon([(t0, a), ((t0 + t1) / 2, a), (t1, a)], .045, .012, "shell", (.46, .40, .42), seg=9) for a in angles]
        return out + [s.ribbon([(t, a0 + (a1 - a0) * i / 8) for i in range(9)], .045, .012, "shell", (.46, .40, .42), seg=20, k=0) for t in hoops]

    def vine(s, path, r, seed=0, n=8, sink=.35):
        q = C.resample(C.chaikin([V((t * 10, a / 30)) for t, a in path], 2), 9 if R.LO else 15)
        m = len(q)
        return tendril([s.at(p.x / 10, p.y * 30, C.pick(r, i / (m - 1)) * sink) for i, p in enumerate(q)], r, seed, n)


def comb(top, s=1, face=(.3, -.35, 1), seed=0, stalk=.5):
    """Paper-wasp nest: grey-ivory paper in folds, hanging from a dark stalk, its cells open toward `face`."""
    r, c = random.Random(seed), V(top) - Y * (stalk + 1.05 * s)
    PAPER = (.86, .76, .70)
    prof = [(0, 1.05), (.30, .98), (.46, .80), (.60, .72), (.62, .60), (.78, .48), (.78, .32), (.88, .16), (.84, 0), (.84, -.16), (.70, -.34), (.68, -.48), (.46, -.70), (.30, -.86), (0, -.92)]
    if R.LO:
        prof = prof[::2]
    p = Rev(c, [(a * s, b * s) for a, b in prof[::-1]], "shell", 14, ms=99, tint=PAPER).part()
    p = p.map(lambda q: q + V((math.sin(q.y * 5 / s + seed), 0, math.cos(q.y * 4 / s + seed))) * .05 * s)
    for i, q in enumerate(p.v):  # folds: every second ring darker
        k = .80 + .20 * math.cos((q.y - c.y) / s * 19)
        p.vt[i] = tuple(a * k for a in PAPER)
    out = [p, tendril([V(top) + Y * .25, V(top) - Y * stalk * .5, c + Y * .95 * s], [.24 * s, .13 * s, .20 * s], seed, 6)]
    f = V(face).normalized()
    x, y, z = frame(f)
    for i, (u, v) in enumerate(((0, 0), (.36, .08), (-.35, .10), (.18, -.32), (-.18, -.31), (.02, .36), (.40, -.24))[:3 if R.LO else 6]):
        d = (z + x * u + y * v).normalized()
        o = c + V((d.x * .84, d.y * .90, d.z * .84)) * s
        if not R.LO:
            out.append(torus(o, d, .145 * s, .05 * s, "shell", .92, n=8, m=3))
        out.append(Rev(o, [(.14 * s, -.12 * s), (.14 * s, .035 * s), (0, .02 * s)], "dark", 8, d, ms=99, tint=.35).part())
    return out


def cratebox(o, w, h, d, yaw=0, tint=1):
    """a container far enough away to be simple"""
    if R.LO:
        P = [rbox((0, h / 2, 0), (w, h, d), 0, "cargo", tint), rbox((0, h - .12, 0), (w + .04, .24, d + .04), 0, "shell"), rbox((0, .12, 0), (w + .04, .24, d + .04), 0, "shell")]
    else:
        P = [rbox((0, h / 2, 0), (w - .1, h - .1, d - .1), 0, "cargo", .9 * tint)]
        P += [rbox((0, y, 0), (w, .24, d), .05, "shell") for y in (.12, h - .12)]
        P += [rbox((w * .22 * sx, h / 2, 0), (.16, h + .04, d + .05), .03, "brass") for sx in (-1, 1)]
        P += [rbox((sx * (w / 2 - .1), h / 2, sz * (d / 2 - .1)), (.23, h - .1, .23), .04, "shell") for sx in (-1, 1) for sz in (-1, 1)]
        P += [rbox((x, h / 2, d / 2 - .04), (.07, h - .5, .07), 0, "cargo", 1.05) for x in (-w * .36, -w * .08, w * .08, w * .36)]
    return [q.map(lambda p: p + V(o)) for q in rot(P, Y, yaw)]


def pad(r, y=.5, pillar=2.0, strips=9, n=40):
    """round dock on a pillar in the clouds"""
    t = Rev((0, 0, 0), [(pillar, -18, 0, "dark", .8), (pillar, -3.3), (pillar, -3.3, 0, "shell", .92), (pillar + .5, -3.1, .1), (pillar + .6, -2.2, .1), (r * .72, y - 1.6, .2), (r * .94, y - 1.15, .1, "shell", 1), (r * .97, y - .35, .05),
                        (r * .97, y - .35, 0, "brass"), (r * 1.02, y - .32, .05), (r * 1.02, y - .02, .06), (r * .95, y, .03), (r * .93, y, 0, "shell", .93), (r * .55, y + .02), (r * .53, y + .02, 0, "dark", 1.3), (0, y + .02)], n=n, ms=2.2)
    P = [t.part()]
    for i in range(strips):
        a = 360 * i / strips + 12
        if math.cos(math.radians(a)) > -.6:
            P += C.strip(t, a, y - .75, r * .22, .20, socket=not R.LO)
    if not R.LO:
        P += C.seams(t, range(-165, 180, 30), y - 1.12, y - .4, k=1)
        for a in range(0, 360, 72):
            P.append(beam(cyl(a, -17, pillar + .05), cyl(a, -3.2, pillar + .1), .5, .3, .06, "shell", .85, side=cyl(a, 0, 1)))
    return P, t


# ---------------------------------------------------------------- the whale
WHALE = [(6.9, -.35, .05, .05, .05), (6.86, -.32, 1.15, .95, 1.05), (6.55, -.25, 1.95, 1.65, 1.75), (5.7, -.1, 2.65, 2.25, 2.35), (4.2, 0, 3.15, 2.75, 2.80), (2.2, .05, 3.35, 3.0, 2.95), (0, .1, 3.15, 2.85, 2.75),
         (-2.0, .35, 2.45, 2.25, 2.15), (-3.8, .95, 1.55, 1.45, 1.40), (-5.2, 1.9, .85, .85, .85), (-6.1, 3.0, .52, .55, .55), (-6.5, 3.9, .42, .40, .40)]


def leaf(o, d, up, L, w, th, tint=1, bend=0):
    """flipper or fluke: a soft blade from o along d"""
    x, d = V(up).cross(V(d)).normalized(), V(d).normalized()
    u = d.cross(x)
    b = ball((0, 0, 0), 1, "shell", tint, n=3 if R.LO else 5)

    def fn(p):
        s = (p.z + 1) / 2                      # 0 at the root
        k = .30 + 1.05 * math.sin(PI * min(1, .06 + s * .94) ** 1.15) * (1 - .35 * s)
        return V(o) + d * (s * L) + x * (p.x * w * k) + u * (p.y * th * (1.15 - .75 * s) + bend * s * s)
    q = b.map(fn)
    q.thr = -.3
    return R.outward(q)


def whale_ship(dead=False):
    H = Hull([(z, c + 4.75, w, u, d) for z, c, w, u, d in WHALE], 44)
    warm = lambda t, a: (.95, .92, .91) if 105 < a < 255 else (1, 1, 1)
    S = [H.skin(warm, 1)]
    S += H.lines(.10, .92, (28, -28, 62, -62)) + H.lines(.1, .9, (0,)) + H.lines(0, 0, (), (.22, .52, .74), -100, 100)
    S += [H.hoop(.395, .46), H.hoop(.66, .30)]
    # the smile: a brass band round the jaw, rising toward the eyes
    jaw = [(.215, -84), (.20, -98), (.15, -107), (.085, -112), (.05, -135), (.042, 180 - 360)]
    S.append(H.ribbon(jaw + [(t, -360 - a) for t, a in jaw[-2::-1]], .20, .08, seg=36))
    for sx in (1, -1):
        S.append(H.ribbon([(.395, sx * 40), (.30, sx * 30), (.17, sx * 22), (.09, sx * 0)], .24, .07, seg=12))
        o, n = H.at(.225, sx * 71), H.nrm(.225, sx * 71)            # eye
        S.append(Rev(o, [(.48, -.2), (.48, .05, .05), (.36, .10, .04), (.34, .02)], "brass", 18, n, ms=99).part())
        x, y, z = frame(n)
        S.append(ball(o + n * .03, .35, "dark", .35, n=3 if R.LO else 4))
        S.append(ball(o + n * .31 + y * .13 + x * .07, .085, "glowT", n=2))
        o, n = H.at(.395, sx * 88), H.nrm(.395, sx * 88)            # porthole on the harness
        S.append(Rev(o, [(.86, -.3), (.86, .16, .08), (.66, .26, .07), (.60, .12, 0, "dark"), (.52, .12), (.50, .12, 0, "glowT"), (.42, .24, .05), (0, .30)], "brass", 24, n, ms=99).part())
        S.append(leaf(H.at(.44, sx * 116), (sx * .86, -.42, -.55), (0, 1, 0), 3.0, .95, .26, bend=.25))
        S.append(leaf(H.at(.985, sx * 60) - V((0, .35, 0)), (sx * .72, .68, -.45), (0, .45, 1), 3.1, 1.15, .28, bend=.55))
        for t, a in ((.53, 84), (.60, 84)):
            S.append(H.ribbon([(t - .022, sx * a), (t + .022, sx * a)], .22, .06, "glowT", seg=3, k=0))
    o = H.at(.36, 0)
    S += [Rev(o, [(.62, -.2), (.62, .12, .05), (.42, .22, .06), (.40, .40, 0, "shell"), (.30, .52, .08), (0, .55)], "brass", 16, ms=99).part(), finial(o + Y * .45, .42)]
    return S, H


def whale(dead=False):
    """An airship shaped like a whale, asleep on its dock."""
    S, t = pad(5.3)
    W, H = whale_ship()
    S += W
    for z in (3.2, -.8):  # cradle
        for sx in (1, -1):
            S.append(tube([(sx * 1.9, .45, z), (sx * 2.0, 1.1, z), (sx * 1.35, 2.15, z)], [.20, .15, .19], "brass", n=6, seg=5))
            S.append(rbox((sx * 1.9, .58, z), (.6, .22, .7), .06, "brass"))
    E = []
    if not R.LO:
        for sx in (1, -1):  # mooring lines
            for t0, a, zz, an in ((.30, 100, 3.6, 38), (.52, 100, -2.2, 128)):
                p, q = H.at(t0, sx * a, .1), cyl(sx * an, .75, 4.75)
                S.append(tube([p, p.lerp(q, .5) - Y * .55, q], [.06, .06], "brass", .55, n=5, seg=8))
                S.append(Rev(cyl(sx * an, .5, 4.75), [(.2, 0), (.13, .08, .03), (.13, .26), (.22, .32, .04), (.16, .40, .04), (0, .42)], "brass", 9, bs=1, ms=99).part())
    if not dead:
        S += cratebox((3.9, .5, -2.3), 1.5, 1.15, 1.1, 25) + cratebox((-4.1, .5, -1.4), 1.3, 1.0, 1.0, -70)
        E = [("bot_1", cyl(24, .5, 4.7), 30, 1.25), ("bot_2", cyl(-33, .5, 4.6), -40, 1.25)]
    return S, E


def whale_x():
    """The same ship, taken: webbed in plum flesh, wasp combs hanging from it."""
    S, _ = whale(True)
    for p in S:
        p.fm = [("dark" if m == "glowT" and k % 3 else m) for k, m in enumerate(p.fm)] if len(p.v) < 60 else p.fm
        p.vt = [tuple(a * b for a, b in zip(q, (.80, .74, .80))) for q in p.vt]
    H = Hull([(z, c + 4.75, w, u, d) for z, c, w, u, d in WHALE], 44)
    G = []
    for i, (path, r) in enumerate((
            ([(.86, 150), (.72, 110), (.60, 70), (.50, 30), (.42, -10), (.30, -45), (.22, -80), (.24, -112), (.33, -150)], [.20, .42, .52, .56, .52, .44, .36, .30, .12]),
            ([(.90, -160), (.74, -110), (.62, -70), (.52, -40), (.44, 5), (.33, 36), (.24, 56), (.12, 48), (.07, 20)], [.18, .40, .50, .50, .48, .42, .34, .24, .07]),
            ([(.62, 72), (.55, 98), (.49, 120), (.47, 160), (.50, 200)], [.40, .40, .36, .34, .20]),
            ([(.60, -72), (.52, -100), (.50, -125), (.46, -165)], [.40, .40, .36, .20]),
            ([(.34, 34), (.33, 70), (.34, 105), (.31, 135), (.28, 170)], [.34, .34, .32, .28, .14]),
            ([(.50, 28), (.62, 10), (.74, -5), (.86, 20), (.95, 60)], [.36, .34, .30, .24, .10]))):
        G.append(H.vine(path, r, i, 8 if i < 2 else 7, .3))
    for t, a, r, sd in ((.52, 58, 1.05, 1), (.50, -62, 1.0, 2), (.60, 86, .62, 3), (.58, -92, .6, 4), (.42, 14, .72, 5)):
        G += C.egg(H.at(t, a, r * .05), r, H.nrm(t, a), seed=sd, big=False if R.LO or r < 1.02 else None)
    for i, (t, a, l) in enumerate(((.33, 118, 1.6), (.47, -116, 1.9), (.56, 122, 1.3), (.27, -122, 1.1))):
        p = H.at(t, a)
        G.append(tendril([p + Y * .5, p - Y * .1, p - Y * l * .5, p - Y * l], [.34, .30, .13, .19], i, 6, lump=.05, k=2, seg=7))
    G += comb(H.at(.335, 96, .55), 1.12, (.8, -.25, .75), 1, .35) + comb(H.at(.345, -98, .55), 1.0, (-.75, -.25, .8), 2, .5) + comb(H.at(.13, 38, .7) + Y * .2, .62, (.3, -.2, 1), 3, .1)
    for a, r in ((20, .5), (-52, .45), (75, .4)):  # flesh on the dock itself
        G += [tendril([cyl(a, -2.6, 3.4), cyl(a + 5, -.6, 5.2), cyl(a + 12, .55, 5.35), cyl(a + 22, .72, 4.2), cyl(a + 40, .6, 3.0)], [r, r, r * .8, r * .7, .1], int(a) % 7, 7, k=2, seg=10)]
    return S + G, []


# ---------------------------------------------------------------- cigar airship, always in the air
def ship_hull(y):
    Q = [(6.4, .05, .05), (6.3, .75, .75), (5.6, 1.45, 1.45), (4.0, 2.05, 2.05), (1.5, 2.4, 2.4), (-1.5, 2.25, 2.25), (-4.0, 1.6, 1.6), (-5.8, .8, .8), (-6.5, .25, .25)]
    return Hull([(z, y, w, u, u) for z, w, u in Q], 32)


def airship(dead=False):
    y = 14.0
    H = ship_hull(y)
    S = [H.skin(lambda t, a: (.93, .90, .90) if 120 < a < 240 else 1)] + [H.hoop(t, .26) for t in ((.10, .38, .66) if R.LO else (.10, .27, .47, .67, .84))]
    S += H.lines(.1, .9, (35, -35, 70, -70, 0)) + [Rev((0, y, 6.2), [(.85, -.25), (.80, .10, .08), (.35, .45, .1), (.12, .6), (0, .95)], "brass", 14, Z, ms=99).part()]
    for a in (0, 90, 180, 270):  # tail fins
        d = V((math.sin(math.radians(a)), math.cos(math.radians(a)), 0))
        o = V((0, y, -4.6)) + d * .9
        S.append(beam(o, o + d * 2.0 - Z * 1.2, 2.3, .22, .06, "shell", .95, w1=1.4, d1=.14, side=d.cross(Z)))
        S.append(beam(o + d * 1.95 - Z * 1.17, o + d * 2.12 - Z * 1.27, 1.6, .24, .05, "brass", side=d.cross(Z)))
    # gondola
    g = V((0, y - 3.35, .8))
    gx = Hull([(q[0] * 2.5, 0, q[1] * 1.0, q[1] * .62, q[1] * .75) for q in ((1.0, .05), (.98, .5), (.8, .85), (.3, 1), (-.4, 1), (-.85, .8), (-1.0, .45), (-1.02, .05))], 20)
    S += [q.map(lambda p: p + g) for q in [gx.skin(lambda t, a: .92), gx.hoop(.5, .1)] + [gx.ribbon([(.13, sx * 88), (.35, sx * 88), (.65, sx * 88), (.87, sx * 88)], .30, .05, "glowT", seg=8) for sx in (1, -1)]
          + [gx.ribbon([(.06, sx * 100), (.35, sx * 104), (.65, sx * 104), (.95, sx * 100)], .16, .10, "brass", seg=8) for sx in (1, -1)]]
    for z in (1.6, -.9):
        for sx in (1, -1):
            S.append(tube([(sx * .55, y - 2.95, g.z + z * .8), (sx * .9, y - 2.0, g.z + z)], [.07, .07], "brass", n=5, seg=2, k=0))
    for sx in (1, -1):  # side engines
        o = V((sx * 2.75, y - .9, -1.6))
        S += [beam(o - X * sx * .9, o, .3, .25, .05, "brass"), Rev(o, [(0, -.9), (.45, -.8), (.62, -.2, .1), (.62, .35, 0, "brass"), (.74, .35, .04), (.74, .62, .05), (.6, .64, 0, "glowT"), (0, .5)], "shell", 14, Z, ms=99).part()]
    if dead:
        for p in S:
            p.vt = [tuple(a * b for a, b in zip(q, (.80, .74, .80))) for q in p.vt]
        for i, (path, r) in enumerate((([(.84, 170), (.68, 110), (.52, 60), (.40, 20), (.30, -30), (.22, -80), (.20, -130)], [.12, .36, .44, .44, .36, .28, .08]),
                                       ([(.88, -150), (.70, -100), (.55, -60), (.44, -20), (.34, 30), (.26, 80), (.30, 130)], [.12, .34, .42, .42, .36, .30, .10]),
                                       ([(.56, -62), (.50, -100), (.46, -150)], [.34, .32, .12]), ([(.50, 58), (.47, 100), (.45, 145)], [.34, .32, .12]))):
            S.append(H.vine(path, r, i, 7, .3))
        S += C.egg(H.at(.47, 40), .85, H.nrm(.47, 40), seed=2, big=False) + C.egg(H.at(.47, -45), .8, H.nrm(.47, -45), seed=4, big=False)
        S += comb(H.at(.36, 95, .3), .95, (.8, -.3, .7), 5, .4) + comb(H.at(.40, -97, .3), .85, (-.8, -.3, .7), 6, .5)
    return S, []


# ---------------------------------------------------------------- docks, towers, cranes
def dock_tower(dead=False):
    """Tall docking tower: one clean column, one big brass-ringed turbine."""
    t = Rev((0, 0, 0), [(2.7, -18, 0, "dark", .85), (2.7, -1.6), (2.7, -1.6, 0, "shell", 1), (3.5, -1.4, .15), (3.5, .5, .2), (3.0, .7, .05), (3.0, .7, 0, "brass"), (3.2, .75, .06), (3.2, 1.25, .08), (2.65, 1.35, 0, "shell"), (2.5, 4.6),
                        (2.5, 4.6, 0, "brass"), (2.78, 4.7, .06), (2.78, 5.1, .06), (2.5, 5.2, 0, "shell"), (2.42, 11.6), (2.42, 11.6, 0, "brass"), (3.1, 12.1, .12), (3.1, 12.4, .06), (2.9, 12.45, 0, "shell"), (2.85, 12.65, .06), (2.05, 12.7, .04),
                        (1.95, 15.3), (1.95, 15.3, 0, "brass"), (2.25, 15.45, .06), (2.25, 15.75, .06), (2.0, 15.8, 0, "shell"), (1.75, 16.7, .4), (.8, 17.4, .3), (0, 17.5)], n=36, ms=2.4)
    P = [t.part(), finial((0, 17.4, 0), .9)]
    c = V((0, 8.3, 2.35))
    P += housing(c, Z, 2.25, 1.6)
    P += [q for a in (-66, -22, 22, 66) for q in C.strip(t, a, -.45, 1.5, .28, socket=not R.LO)] + [q for a in (-55, 0, 55) for q in C.strip(t, a, 13.9, .95, .26, socket=not R.LO)]
    P += [q for a in (-60, 60) for q in C.strip(t, a, 3.0, .30, 1.8, nc=1, socket=not R.LO)]
    if not R.LO:
        P += C.seams(t, [-100, -62, -20, 20, 62, 100], 5.3, 11.4) + C.seams(t, [-105, -30, 30, 105], 1.4, 4.5) + C.seams(t, range(-150, 180, 60), -1.2, .3, k=1)
        P += C.railing(2.98, 12.5, -120, 120, 7, h=.75)
    for a in (-90, 90):  # docking arm sockets
        P.append(beam(cyl(a, 6.6, 2.2), cyl(a, 6.6, 4.0), .9, .9, .12, "shell", side=Y))
        P.append(Rev(cyl(a, 6.6, 3.9), [(.62, -.1), (.62, .25, .06), (.40, .30, 0, "dark"), (0, .22)], "brass", 14, cyl(a, 0, 1), ms=99).part())
    if dead:
        C.kill(P)
        P += seat(fan(8, "dark", "dark", (2,), (5,)), c, Z, 2.07, 10)
        return P, [c]
    return P, [("rotor_1", c, 0, 2.07)]


def dock_tower_x():
    P, (c0,) = dock_tower(True)
    c = C.Crawler([p for p in P if len(p.v) > 40])
    q = 7 if not R.LO else 5
    st = dict(step=1.0 if not R.LO else 1.7)
    G = [*c.grow([(-130, -3), (-96, 0), (-52, 2.4), (-44, 4.8), (-74, 7.0), (-80, 9.8), (-48, 12.2), (-10, 13.4), (36, 15.6)], [.70, .64, .56, .50, .46, .42, .36, .26, .08], 1, q, not R.LO, **st),
         *c.grow([(140, -3), (100, .4), (62, 2.2), (66, 4.8), (92, 7.2), (72, 10.4), (46, 12.6), (8, 15.0), (-40, 16.6)], [.66, .60, .52, .46, .42, .38, .30, .22, .08], 2, q, not R.LO, **st),
         *c.grow([(-20, -3), (-14, .4), (4, 2.6), (22, 4.9), (50, 5.6), (84, 5.4)], [.52, .46, .40, .32, .26, .08], 3, q, False, **st)]
    x, y, z = frame(Z)
    ring = lambda a, k, h: c0 + (x * math.cos(math.radians(a)) + y * math.sin(math.radians(a))) * 2.25 * k + z * h
    G.append(tendril([ring(200 - 17 * i, 1.14 + .05 * math.sin(i * 1.3), .22) for i in range(12)], [.24, .36, .34, .28, .1], 8, q))
    G += C.web(c0, Z, 2.25, (150, 98, 38, -18, -75, 212)[::2 if R.LO else 1], (-.16, .20), .15, ((0, .5), (1, .6)), 3)
    G += C.egg(c0 + V((-.4, .5, .65)), .45, (0, .3, 1), seed=11, collar=False, big=False) + c.egg(30, 12.9, .85, .8, 1, .3, big=False) + c.egg(-58, 5.6, .7, .5, 3, .1, big=False) + c.egg(12, .9, .6, .5, 6, big=False)
    G += comb(cyl(-46, 11.7, 3.1), 1.0, (-.5, -.3, 1), 3, .4) + comb(cyl(58, 11.8, 3.05), .78, (.5, -.3, 1), 4, .5) + comb(cyl(20, 4.5, 2.95), .6, (.4, -.3, 1), 5, .2)
    return P + G, []


def port_crane(load=False):
    """Big jointed arm beside the road (front = toward the road). Whatever reaches over the road stays above 9 m."""
    top, tip = (13.4, V((7.0, 14.1, 0))) if load else (11.0, V((6.6, 11.9, 0)))
    b = Rev((0, 0, 0), [(1.75, -18, 0, "dark", .85), (1.75, -1.4), (1.75, -1.4, 0, "shell", 1), (2.3, -1.2, .12), (2.3, .6, .2), (1.8, .75, .05), (1.8, .75, 0, "brass"), (2.0, .8, .06), (1.75, 1.7, .1), (1.5, 1.8), (0, 1.8)], n=28, ms=2.4)
    P = [b.part()] + [q for a in range(-144, 181, 72) for q in C.strip(b, a, -.3, 1.2, .24, socket=not R.LO)] + [q for a in (-90, 90, 0, 180) for q in C.strip(b, a, -3.0, 1.3, .26, socket=False)]
    e = V((0, top, 0))
    d = (tip - e).normalized()
    P += [beam((0, 1.6, 0), (0, top - .4, 0), 1.75, 1.6, .22, "shell", w1=1.45, d1=1.35), beam((0, 2.4, 0), (0, top - 1.7, 0), .72, 1.72, .08, "dark", 1.2, w1=.6, d1=1.47)]
    P += [beam((0, top * .66, 0), (0, top * .66 + .55, 0), 1.85, 1.75, .12, "brass"), beam((0, 1.7, 0), (0, 2.4, 0), 2.0, 1.85, .14, "brass")]
    P += joint(e, 1.25, 1.95) + joint(tip, .82, 1.4)
    P += [beam(e + d * .6, tip, 1.35, 1.15, .2, "shell", w1=.95, d1=.85), beam(e + d * 1.9, tip - d * 1.2, .55, 1.27, .07, "dark", 1.2, w1=.4, d1=1.0), beam(e + d * 1.15, e + d * 1.6, 1.45, 1.26, .1, "brass"), beam(tip - d * 1.15, tip - d * .75, 1.08, .97, .08, "brass")]
    P += [tube([(.8, top * .60, 0), e + d * 2.2 - Y * .5], [.15, .15], "brass", n=7, seg=3), beam(e - d * .4, e - d * 1.9, 1.0, 1.1, .16, "dark", 1.1)]
    h = tip - Y * .7
    P.append(Rev(h, [(0, -.75), (.22, -.7), (.26, -.42, .06), (.42, -.36, .05), (.42, 0, .06), (.3, .1)], "brass", 12, ms=99).part())
    if load:
        k, H = h - Y * 1.15, 2.0
        y = 9.35
        P.append(tube([h, k], [.07, .07], "dark", n=5, seg=2, k=0))
        P.append(ball(k, .22, "brass", n=2))
        for sx in (1, -1):
            for sz in (1, -1):
                P.append(tube([k, (tip.x + sx * 1.0, y + H, sz * .6)], [.05, .05], "dark", n=4, seg=2, k=0))
        P += cratebox((tip.x, y, 0), 2.7, H, 1.7, 0)
    elif not R.LO:
        P.append(torus(h - Y * 1.0, X, .30, .085, "brass", n=14, m=5))
    return rot(P, Y, -90), []


def control_house(dead=False):
    """Little round harbour office."""
    b = Rev((0, 0, 0), [(1.7, -18, 0, "dark", .85), (1.7, -2.6), (1.7, -2.6, 0, "shell", .95), (2.4, -2.2, .1), (3.3, -.9, .15, "shell", 1), (3.35, .1, .05), (3.35, .1, 0, "brass"), (3.5, .12, .05), (3.5, .42, .06), (3.2, .45, 0, "shell"), (2.25, .47, .04), (2.15, 2.0),
                        (2.15, 2.0, 0, "brass"), (2.32, 2.05, .04), (2.32, 2.25, .04), (2.05, 2.3, 0, "dark"), (2.05, 3.35), (2.05, 3.35, 0, "brass"), (2.55, 3.45, .06), (2.55, 3.72, .06), (2.3, 3.78, 0, "shell"), (2.0, 4.5, .35), (1.0, 5.05, .25), (0, 5.15)], n=36, ms=2.2)
    P = [b.part(), finial((0, 5.1, 0), .85)]
    for i in range(10):
        a = 36 * i
        if math.cos(math.radians(a)) > -.6:
            P.append(plate(rrect(.92, .74, .14, 1), b.place(a, 2.82), .06, "glowT", .03, bs=1))
    P += [q for a in (-70, -24, 24, 70) for q in C.strip(b, a, -.35, 1.3, .22, socket=not R.LO)]
    P += [plate(rrect(.9, 1.1, .4, 1, 3), b.place(8, 1.24), .06, "dark", .03, .5), rim(rrect(1.18, 1.36, .5, 1, 3), b.place(8, 1.24), .18, .14, "brass", .05)]
    if not R.LO:
        P += C.railing(3.3, .42, -150, -8, 7, h=.75) + C.railing(3.3, .42, 30, 150, 6, h=.75) + C.seams(b, (-150, -90, -45, 50, 100, 150), .55, 1.95, k=1)
        P += [tube([(-1.1, 4.7, -.5), (-1.15, 6.6, -.55)], [.06, .04], "brass", n=5, seg=2, k=0), ball((-1.15, 6.65, -.55), .13, "brass", n=2)]
    if dead:
        C.kill(P)
        return P, []
    return P, [("bot_1", cyl(-30, .45, 2.8), -20, 1.1)]


def control_house_x():
    P, _ = control_house(True)
    c = C.Crawler([p for p in P if len(p.v) > 40])
    q, st = (5, dict(step=1.6)) if R.LO else (7, dict(step=.8))
    G = [*c.grow([(-140, -4), (-90, -.8), (-40, .8), (-28, 2.4), (-50, 3.9), (-10, 4.9), (60, 4.6)], [.56, .52, .44, .38, .32, .26, .07], 1, q, not R.LO, **st),
         *c.grow([(130, -4), (88, -.6), (46, 1.0), (52, 2.8), (26, 4.0), (-60, 4.9)], [.52, .48, .40, .34, .28, .07], 2, q, not R.LO, **st)]
    G += c.egg(-8, 4.5, .9, 1.4, 1, .1, big=False) + c.egg(36, .8, .62, .7, 2, big=False) + comb(cyl(-58, 3.6, 2.6), .85, (-.5, -.3, 1), 6, .15) + comb(cyl(66, 3.5, 2.5), .62, (.6, -.3, 1), 7, .2)
    return P + G, []


def quay(dead=False):
    """Low cargo platform: keeps the view open."""
    w, d = 9.0, 5.4
    P = [rbox((0, .05, 0), (w, .9, d), .28, "shell", bs=2), rbox((0, .42, 0), (w + .24, .26, d + .24), .09, "brass"), rbox((0, .54, 0), (w - .5, .08, d - .5), 0, "dark", 1.3), rbox((0, -.75, 0), (w - 1.6, .8, d - 1.4), .2, "dark", .9)]
    for sx in (-1, 1):
        P.append(Rev((sx * 2.7, 0, 0), [(1.05, -18, 0, "dark", .85), (1.05, -2.4), (1.05, -2.4, 0, "shell", .95), (1.35, -2.3, .06), (1.5, -1.0, .1), (1.3, -.6)], n=18, ms=99).part())
    face = flat((0, .02, d / 2), Z)
    for x in (-3, 0, 3):
        P.append(plate(rrect(1.6, .2, .08, 1, 1), lambda u, v, h, x=x: face(u + x, v, h), .05, "glowT", .02, bs=1))
    P += cratebox((-2.6, .58, -.6), 2.6, 1.6, 1.7, 4) + cratebox((-2.2, 2.18, -.7), 2.2, 1.3, 1.5, -6, .92) + cratebox((.6, .58, -1.1), 2.2, 1.5, 1.6, -8) + cratebox((2.9, .58, .9), 1.5, 1.1, 1.2, 28, .92)
    if dead:
        C.kill(P)
        G = []
        for i, (pts, r) in enumerate(((((-4.6, -2.5, 1.0), (-4.7, .2, 1.4), (-4.0, 1.9, .6), (-2.6, 3.7, .1), (-1.0, 3.3, -.2), (.4, 2.3, .1), (1.6, 1.2, .8)), (.34, .40, .36, .34, .28, .22, .07)),
                                      (((4.2, -2.6, 2.4), (4.4, .2, 2.7), (3.4, .85, 2.2), (1.6, .8, 1.4), (.2, .8, 1.5), (-1.4, .8, 2.2), (-1.8, -.4, 2.8), (-1.6, -1.5, 2.8)), (.36, .38, .34, .30, .28, .26, .22, .10)),
                                      (((-2.9, 3.6, .1), (-3.1, 2.2, .4), (-2.4, .9, .9), (-.8, .75, 1.3)), (.24, .22, .26, .12)))):
            G.append(tendril(pts, list(r), i, 5 if R.LO else 7, k=2, seg=8 if R.LO else 15))
        G += C.egg((-2.2, 3.75, -.6), .75, (.1, 1, .2), seed=3, big=False) + C.egg((1.2, 2.3, -.9), .6, (.2, 1, .3), seed=4, big=False) + C.egg((-.6, .85, 1.4), .5, (0, 1, .4), seed=5, big=False)
        G += comb((3.0, 3.15, .9), .8, (0, -.1, 1), 8, .0)
        return P + G, []
    return P, [("bot_1", V((1.2, .58, 1.6)), 10, 1.2), ("bot_2", V((-.9, .58, 1.5)), -15, 1.2)]


def port_arch():
    """Gate of a harbour section: everything over the road is above 9.5 m."""
    P = []
    for sx in (-1, 1):
        o = V((sx * 6.2, 0, 0))
        r = Rev(o, [(1.05, -18, 0, "dark", .85), (1.05, -1.2), (1.05, -1.2, 0, "shell", 1), (1.4, -1.05, .1), (1.4, .7, .15), (1.1, .8, .04), (1.1, .8, 0, "brass"), (1.2, .85, .04), (1.2, 1.2, .05), (.92, 1.25, 0, "shell"), (.78, 8.6),
                    (.78, 8.6, 0, "brass"), (1.1, 8.9, .08), (1.1, 9.3, .06), (.95, 9.35, 0, "shell"), (.95, 11.3, .1), (.95, 11.3, 0, "brass"), (1.1, 11.35, .05), (1.1, 11.65, .05), (.9, 11.7, 0, "shell"), (.6, 12.3, .25), (0, 12.5)], n=22, ms=2.4)
        P += [r.part(), finial(o + Y * 12.4, .6)] + C.strip(r, 0, 5.0, .26, 3.0, nc=1, socket=not R.LO) + C.strip(r, 0, -.2, .9, .22, socket=not R.LO) + C.strip(r, 0, 10.3, .5, .24, socket=False)
        P.append(beam((sx * 5.4, 10.35, 0), (sx * 2.0, 11.0, 0), 1.05, 1.0, .14, "shell", side=Z))
        P.append(beam((sx * 5.0, 10.43, .02), (sx * 2.6, 10.89, .02), .36, 1.1, .05, "dark", 1.2, side=Z))
        P.append(beam((sx * 2.9, 10.83, 0), (sx * 2.45, 10.91, 0), 1.18, 1.14, .08, "brass", side=Z))
    c = V((0, 11.6, .5))
    P += housing(c, Z, 1.65, 1.2)
    P.append(finial((0, 13.5, 0), .7))
    return P, [("rotor_1", c, 0, 1.5)]


# ---------------------------------------------------------------- far away
def isle(o, r, h, seed, towers):
    """A floating rock with a small harbour town. No green."""
    rn, n, o = random.Random(seed), 12, V(o)
    rows = [(0, -h), (r * .22, -h * .78), (r * .42, -h * .5), (r * .74, -h * .24), (r * .98, -h * .06), (r, 0), (r * .92, h * .05), (0, h * .06)]
    v, f, vt = [], [], []
    for i, (q, y) in enumerate(rows):
        for j in range(n):
            k = 1 if i in (0, 7) else 1 + rn.uniform(-.13, .13) * (1 if i < 4 else .4)
            v.append(o + cyl(360 * j / n, y + (rn.uniform(-.06, .06) * h if 0 < i < 4 else 0), max(.02, q * k)))
            vt.append((.60, .50, .52) if i < 4 else (.78, .68, .64) if i == 4 else (.95, .90, .86))
    for i in range(len(rows) - 1):
        f += [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for j in range(n)]
    p = Part(v, f, "shell", vt, o - Y * h * .2)
    p.thr = .82
    P = [C.front(R.outward(p))]
    P.append(C.front(Rev(o, [(r * 1.0, -.1), (r * 1.05, h * .03), (r * 1.05, h * .08), (r * .95, h * .09)], "brass", 14, ms=99).part()))
    for x, z, tr, th, kd in towers:
        P.append(C.tower_far(o + V((x * r, h * .04 + 1, z * r)), tr, th, kd, .95).map(lambda q: V((q.x, max(q.y, o.y + h * .03), q.z))))
    return P


def isles():
    big = [(0, 0, 2.0, 15, 0), (-.45, .2, 1.4, 8, 1), (.48, .15, 1.5, 9.5, 1), (.78, .2, .8, 5.5, 2), (-.78, .3, .8, 5, 2), (.2, .55, 1.0, 5.5, 1)]
    return isle((0, 34, 0), 11, 12, 1, big) + isle((21, 22, -8), 6, 7, 2, [(0, .1, 1.5, 9, 1), (.55, .2, .9, 6, 2), (-.5, .3, .9, 5.5, 1)]), []


def port_skyline():
    """Harbour towers rising out of the clouds, low enough to leave the sky alone."""
    T = [(-17, 1.8, 11, 1), (-11, 2.6, 16, 0), (-3, 1.7, 9, 2), (4.5, 2.9, 13, 1), (12, 1.6, 18, 2), (18, 2.2, 10, 1)]
    P, rnd = [], random.Random(5)
    for x, r, h, k in T:
        P.append(C.tower_far((x, 3, rnd.uniform(-2.5, 2.5)), r, h, k, .88 + .12 * rnd.random()))
    P += C.viaduct(-19, 0, 7.0, 2.2, 5) + C.viaduct(4, 21, 6.2, 2.4, 4) + C.far_house((4.5, 11.5, 3.0), Z, 2.3)
    return P, [("rotor_1", V((4.5, 11.5, 3.1)), 0, 2.05)]


# ---------------------------------------------------------------- output
ROAD = {"fan": fan_prop, "cargo": cargo, "crate_stack": crate_stack, "road_slab_p": lambda: road_p("road_slab_p", False), "road_slab_p2": lambda: road_p("road_slab_p2", True), "road_edge_p": road_edge_p, "port_creep": port_creep}
SCENE = {"whale": whale, "whale_x": whale_x, "airship": airship, "airship_x": lambda: airship(True), "dock_tower": dock_tower, "dock_tower_x": dock_tower_x, "port_crane": port_crane, "crane_load": lambda: port_crane(True),
         "control_house": control_house, "control_house_x": control_house_x, "quay": quay, "quay_x": lambda: quay(True), "port_arch": port_arch, "isles": isles,
         "port_skyline": port_skyline}
SIDES = {"whale": .66, "whale_x": .46, "airship": .62, "airship_x": .44, "dock_tower": .66, "dock_tower_x": .44, "control_house": .62, "control_house_x": .44, "quay_x": .48, "port_crane": .62, "crane_load": .62, "port_arch": .6}
NOLO = {"isles", "port_skyline"}
DIST = {"whale": 2.4, "whale_x": 2.4, "isles": 4, "port_skyline": 4}
R.FLAT["cargo"] = (.02, .19, .25)
COUNT = {}


def scenery(name, lo):
    R.LO, C.LOD, C.AOTINT = lo, SIDES.get(name, .8) * (.36 if lo else 1), STONESHADE
    random.seed(3)
    parts, empt = SCENE[name]()
    FL = {**R.FLAT}
    if not (lo or name in NOLO):  # near by, brass and cargo keep their own shine; dark metal is only a colour
        FL = {"dark": FL["dark"]}
    if name in NOLO:
        FL["glass"] = (.13, .42, .52)
    R.FLAT, old = FL, R.FLAT
    R.plain(parts)
    R.FLAT = old
    v, f = [], []
    for p in parts:
        b = len(v)
        v += p.v
        f += [tuple(i + b for i in q) for q in p.f]
    ob = bpy.data.objects.new(name + ("_lo" if lo else ""), None)
    link = bpy.context.scene.collection.objects.link
    link(ob)
    k = bpy.data.objects.new(ob.name + "_stone", C.mesh(ob.name, parts, BVHTree.FromPolygons(v, f), DIST.get(name, 1.8)))
    k.parent = ob
    link(k)
    for nm, p, yaw, s in [] if lo else empt:
        e = bpy.data.objects.new(nm, None)
        e.parent, e.location, e.rotation_euler, e.scale = ob, C.tob(p), (0, 0, math.radians(yaw)), (s, s, s)
        link(e)
    R.LO = False
    COUNT.setdefault(name, []).append((R.tris(ob), len(k.data.materials)))


def unshare(path):
    """The exporter lets twins share accessors; ruins.pack rewrites them one primitive at a time, so give each its own."""
    d = open(path, "rb").read()
    n = struct.unpack("<I", d[12:16])[0]
    g, rest, seen = json.loads(d[20:20 + n]), d[20 + n:], set()

    def own(i):
        if i in seen:
            g["accessors"].append(dict(g["accessors"][i]))
            i = len(g["accessors"]) - 1
        seen.add(i)
        return i
    for m in g["meshes"]:
        for p in m["primitives"]:
            p["indices"] = own(p["indices"])
            p["attributes"] = {k: own(i) for k, i in p["attributes"].items()}
    j = json.dumps(g, separators=(",", ":")).encode()
    j += b" " * (-len(j) % 4)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<4sII", b"glTF", 2, 20 + len(j) + len(rest)) + struct.pack("<I4s", len(j), b"JSON") + j + rest)


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = a.pop(0) if a and a[0].endswith(".glb") else OUT
    names = a or [*ROAD, *SCENE]
    for nm in names:
        if nm in ROAD:
            ob = ROAD[nm]()
            COUNT[nm] = [(R.tris(ob), len(ob.data.materials))]
    for nm in names:
        if nm in SCENE:
            scenery(nm, False)
            if nm not in NOLO:
                scenery(nm, True)
    bpy.data.materials["shell"].name = "ivory"  # its own, brighter ivory (assets.ts)
    for path, lo in ((out, False), (out.replace(".glb", "_lo.glb"), True)):
        for o in bpy.data.objects:
            o.select_set((o.parent or o).name.endswith(("_lo", "_x")) == lo)  # the overgrown twins travel in the second file, for size
        if any(o.select_get() for o in bpy.data.objects):
            bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format="GLB", export_yup=True, export_apply=False, export_animations=False, export_skins=False, export_morph=False,
                                      export_texcoords=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_cameras=False, export_lights=False)
            unshare(path)
            R.pack(path)
    for nm, c in COUNT.items():
        print(f"== {nm}: {' / lo '.join(f'{t} tris {m} mats' for t, m in c)}")
    print("== total", sum(t for c in COUNT.values() for t, _ in c))
