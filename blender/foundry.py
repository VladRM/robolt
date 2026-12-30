"""ROBOLT chapter 4, the Foundry: scenery and the pieces on the road (foundry_road.py) -> public/models/foundry.glb and foundry_lo.glb

    blender -b -P blender/foundry.py [-- OUT.glb module module ...]

Built with the helpers of city.py and port.py, so it shares their shapes, materials and shading. New: `molten`, liquid metal.
Everything over the road stays above 9.5 m. `rotor_*` and `bot_*` sockets work as in the other chapters.
"""
import math, os, random, sys
import bpy
from mathutils import Vector as V

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import port as P0
import foundry_road as F
from port import C, R, PL
from city import X, Y, Z, PI, Rev, ball, beam, cyl, fan, finial, flat, gdome, gear, housing, joint, plate, rim, rot, rrect, seat, tendril, torus, tube, arcblock, lamp

OUT = os.path.join(os.path.dirname(HERE), "public", "models", "foundry.glb")
C.MATS["molten"] = ("#FF7A1C", 0, .5, 1.5)
C.GLOW = {*C.GLOW, "molten"}
rbox = R.rbox


def dummy(o, s=1):
    """an unfinished robot seen from afar: body, neck, head with a dark face"""
    return Rev(o, [(.30 * s, 0, 0, "shell", .95), (.42 * s, .5 * s, .1), (.2 * s, .72 * s, .06), (.5 * s, .9 * s, .1), (.52 * s, 1.0 * s, 0, "dark"), (.52 * s, 1.25 * s, 0, "shell", 1), (.4 * s, 1.5 * s, .1), (0, 1.56 * s)], n=9, ms=99).part()


def nub(c, r, mat="brass", tint=.8):
    """bolt head: 12 triangles are plenty at this size"""
    return ball(c, r * 1.15, mat, tint, n=1)


def robot(o, s=1, yaw=0, cold=True, tint=1):
    """a citizen that is not finished: no lights yet"""
    P, _, arms = C.citizen()
    for _, _, a in arms:
        P += a
    for p in P:
        if cold:
            p.fm = ["dark" if m == "glowT" else m for m in p.fm]
        p.vt = [tuple(c * tint for c in t) for t in p.vt]
    return [q.map(lambda p: p * s + V(o)) for q in rot(P, Y, yaw)]


def window(rv, a, y, w, h, mat="molten"):
    """arched furnace mouth with a brass frame and bars"""
    pl = rv.place(a, y)
    r = min(w, h) * .46
    out = [plate(rrect(w, h, r, 2, 3), pl, .05, mat, .03, bs=1), rim(rrect(w + .42, h + .42, r + .1, 2, 3), pl, .27, .24, "brass", .06)]
    n = max(1, round(w / .55) - 1)
    for i in range(n):
        x = w * ((i + 1) / (n + 1) - .5)
        k = h * .5 * (1 - .35 * abs(2 * x / w))
        out.append(beam(pl(x, -k, .13), pl(x, k, .13), .11, .12, .03, "dark", .8, side=cyl(a, 0, 1)))
    return out


def rivets(rv, y, n, r=.11, a0=0):
    out = []
    for i in range(n):
        a = a0 + 360 * i / n
        if math.cos(math.radians(a)) > -.5 and not R.LO:
            out.append(nub(rv.place(a, y)(0, 0, .02), r))
    return out


def pipe(pts, r=.24, seg=10, flanges=(.25, .75), mat="brass"):
    """bent pipe with bolted flanges"""
    out = [tube(pts, [r, r], mat, n=9, seg=seg)]
    c = C.resample(C.chaikin([V(p) for p in pts], 2), 41)
    for t in () if R.LO else flanges:
        k = min(39, max(1, round(t * 40)))
        d = (c[k + 1] - c[k - 1]).normalized()
        out.append(Rev(c[k] - d * r * .35, [(r * 1.5, 0), (r * 1.5, r * .28, .03), (r * 1.5, r * .42), (r * 1.5, r * .7, .03)], "dark", 12, d, ms=99, tint=1.15).part())
    return out


def deck(rv, y, r, a0, a1, posts=7, brackets=5):
    """walkway round a tower: a brass-edged ring on brackets, with a rail"""
    ro = rv.R(y)[0]
    out = [Rev(rv.o, [(ro - .1, y - .12, 0, "dark", 1.2), (r, y - .12), (r, y - .12, 0, "brass", 1), (r + .1, y - .1, .03), (r + .1, y + .08, .04), (r - .06, y + .1, 0, "dark", 1.35), (ro - .1, y + .1)], n=30, ms=99).part()]
    if R.LO:
        return out
    for i in range(brackets):
        a = a0 + (a1 - a0) * (i + .5) / brackets
        out.append(beam(rv.o + cyl(a, y - 1.0, ro), rv.o + cyl(a, y - .15, r - .15), .16, .22, .04, "brass", .85, side=cyl(a + 90, 0, 1)))
    return out + [q.map(lambda p: p + rv.o) for q in C.railing(r - .05, y + .08, a0, a1, posts, h=.8)]


def dial(place, r, turn=40):
    """pressure gauge: ivory face, red-hot sector, dark needle"""
    o, u, w, n = place(0, 0, 0), place(1, 0, 0) - place(0, 0, 0), place(0, 1, 0) - place(0, 0, 0), (place(0, 0, 1) - place(0, 0, 0)).normalized()
    u, w = u.normalized(), w.normalized()
    out = [Rev(o, [(r * 1.18, -.1), (r * 1.18, .12, .04), (r * .98, .18, .03), (r * .95, .10, 0, "shell", 1.05), (0, .10)], "brass", 20, n, ms=99).part()]
    a = math.radians(turn)
    d = u * math.sin(a) + w * math.cos(a)
    out.append(beam(o + n * .15 - d * r * .22, o + n * .15 + d * r * .74, .10 * r + .02, .03, .01, "dark", .7, w1=.03, side=n))
    out.append(ball(o + n * .15, r * .13, "brass", n=2))
    for i in range(0 if R.LO else 7):
        b = math.radians(-120 + 40 * i)
        e = u * math.sin(b) + w * math.cos(b)
        out.append(beam(o + n * .12 + e * r * .72, o + n * .12 + e * r * .9, .05 * r + .015, .03, 0, "glowA" if i > 4 else "dark", .8, side=n))
    return out


def crown(o, r, y, n=10):
    """chimney mouth: flared brass lip, a ring of ivory teeth, hot throat"""
    rv = Rev(o, [(r, y - .5, 0, "brass"), (r * 1.32, y - .1, .08), (r * 1.32, y + .22, .06), (r * 1.05, y + .28, 0, "shell"), (r * 1.05, y + .75, .06), (r * .78, y + .75, .04), (r * .74, y + .2, 0, "molten"), (0, y + .15)], n=12 if R.LO else 24, ms=99)
    out = [rv.part()]
    for i in range(0 if R.LO else n):
        a = 360 * i / n
        out.append(beam(V(o) + cyl(a, y + .15, r * 1.2), V(o) + cyl(a, y + .98, r * 1.12), .34 * r, .2, .05, "shell", w1=.22 * r, side=cyl(a, 0, 1)))
    return out


def furnace(dead=False):
    """The mother furnace: a fat ivory kettle, a round fire window and two chimneys."""
    t = Rev((0, 0, 0), [(3.0, -18, 0, "dark", .8), (3.0, -2.2), (3.0, -2.2, 0, "shell", 1), (4.1, -1.9, .2), (4.2, -.4, .15), (4.2, -.4, 0, "brass"), (4.4, -.35, .06), (4.4, .2, .08), (3.9, .3, 0, "shell"), (4.25, 2.6, .8), (4.25, 6.0, 1.0),
                        (3.55, 8.2, .4), (3.55, 8.2, 0, "brass"), (3.75, 8.3, .06), (3.75, 8.8, .08), (3.3, 8.9, 0, "shell"), (2.4, 10.2, .7), (1.5, 10.8, .2), (1.5, 10.8, 0, "dark", 1.1), (1.35, 12.6), (1.35, 12.6, 0, "brass", 1), (1.75, 12.8, .06), (1.75, 13.3, .08), (1.2, 13.35, 0, "molten"), (0, 13.2)], n=42, ms=2.0)
    P = [t.part()]
    c = V((0, 4.4, 4.15))
    P += [Rev(c, [(2.15, -.9, 0, "shell"), (2.45, .1, .1), (2.45, .1, 0, "brass"), (2.55, .15, .05), (2.5, .5, .1), (1.95, .55, .08), (1.85, .25, 0, "dark", .6), (1.8, .12), (1.8, .12, 0, "molten"), (0, .28)], n=34, axis=Z, ms=99).part()]
    for i in range(3):          # iron bars, bent like a grin
        y = (i - 1) * .95
        w = math.sqrt(max(.1, 1.9 ** 2 - y * y))
        P.append(tube([c + V((-w, y + .10, .42)), c + V((0, y - .16, .62)), c + V((w, y + .10, .42))], [.15, .15], "dark", .9, n=7, seg=7))
    for sx in (-1, 1):
        a = sx * 62
        P += window(t, a, 4.6, 1.0, 2.3)
        o = cyl(sx * 112, 0, 3.6)
        ch = Rev(o, [(.85, 1.0, 0, "shell", .95), (.95, 6.6, .1), (.95, 6.6, 0, "brass", 1), (1.12, 6.7, .05), (1.12, 7.1, .05), (.78, 7.2, 0, "shell"), (.68, 14.6), (0, 14.7)], n=18, ms=3)
        P += [ch.part()] + crown(o, .68, 14.9, 8) + [q for y in (9.2, 11.8) for q in [torus(o + Y * y, Y, .76, .09, "brass", n=18, m=5)]]
        P.append(tube([cyl(sx * 40, 9.4, 2.9), cyl(sx * 58, 10.4, 3.5), cyl(sx * 84, 9.4, 4.3), cyl(sx * 104, 7.4, 4.0)], [.36, .36], "brass", n=9, seg=10))
        P.append(beam(cyl(sx * 34, -1.6, 4.0), cyl(sx * 34, 1.6, 4.15), 1.0, .9, .16, "shell", w1=.7, d1=.5, side=cyl(sx * 34, 0, 1)))
    P += rivets(t, .0, 30) + rivets(t, 8.55, 26)
    # riveted straps down the belly, a hood over the fire, gauges, valves, a gear train and a stair of pipes
    for g in (-142, -96, -30, 30, 96, 142):
        P.append(tube([t.place(g, y)(0, 0, .02) for y in (.5, 1.6, 3.2, 5.0, 6.6, 7.8)], [.17, .17], "brass", .95, n=6, seg=9, sq=.5, up=cyl(g, 0, 1)))
        P += [nub(t.place(g, y)(0, 0, .14), .085) for y in (() if R.LO else (1.2, 2.4, 3.6, 5.2, 6.6))]
    P += [arcblock(0, 4.4, 2.62, 3.15, -72 + 24 * i, -49.5 + 24 * i, 4.35, 5.25, .07, "shell" if i % 2 else "dark", 1, 0) for i in range(6)]
    P += dial(t.place(-31, 7.1), .52, 55) + dial(t.place(31, 7.1), .52, -35)
    if not R.LO:
        for x, y, r, sp in ((2.45, 1.35, .82, 0), (3.55, .85, .55, 12)):
            P += [q for q in rot([gear(flat((x, y, 3.72), Z), r, .24, "brass", 10), Rev((x, y, 3.7), [(.2 * r + .06, 0), (.2 * r + .06, .34, .04), (0, .36)], "dark", 10, Z, ms=99).part()], Z, sp, (x, y, 0))]
        P += pipe([cyl(-34, 1.2, 4.3), cyl(-37, 1.4, 4.9), cyl(-52, 1.5, 5.0), cyl(-70, 1.4, 4.9), cyl(-74, 3.0, 4.75), cyl(-74, 6.6, 4.5), cyl(-80, 7.8, 3.8)], .2, 16, (.15, .4, .7, .9))
    P += pipe([(0, 10.2, 2.2), (0, 11.2, 2.5), (0, 12.0, 2.0), (0, 12.2, 1.2)], .26, 8, (.5,))
    P += [q for a in (-88, -30, 30, 88) for q in C.strip(t, a, -1.2, 1.5, .26, socket=not R.LO)] + [q for a in (-36, 0, 36) for q in C.strip(t, a, 9.55, .95, .26, "glowA", socket=not R.LO)]
    if not R.LO:
        P += C.seams(t, [-92, -42, 42, 92, 140, -140], .5, 8.0) + C.railing(4.25, .2, 48, 130, 6, h=.8) + C.railing(4.25, .2, -130, -48, 6, h=.8)
    if dead:
        return P, [t, c]
    return P, [("bot_1", cyl(24, .2, 4.35), 24, 1.25)]


def furnace_x():
    """the Swarm has wrapped it and lives off its heat"""
    P, (t, c0) = furnace(True)
    c = C.Crawler([p for p in P if len(p.v) > 40])
    q, st = (5, dict(step=1.7)) if R.LO else (7, dict(step=1.0))
    G = [*c.grow([(-140, -4), (-96, -.6), (-58, 1.6), (-46, 4.2), (-60, 6.8), (-34, 8.6), (10, 9.8), (48, 10.6)], [.86, .80, .70, .62, .54, .46, .34, .10], 1, q, not R.LO, **st),
         *c.grow([(140, -4), (98, -.4), (58, 1.4), (44, 3.4), (62, 6.2), (40, 8.4), (0, 9.2), (-40, 10.2)], [.82, .76, .66, .58, .50, .42, .30, .10], 2, q, not R.LO, **st),
         *c.grow([(-24, -4), (-18, -.4), (-30, 1.2), (-52, 2.0), (-80, 2.4)], [.66, .58, .50, .40, .10], 3, q, False, **st)]
    G += C.web(c0 + Z * .4, Z, 2.3, (150, 98, 38, -18, -75, 212)[::2 if R.LO else 1], (.2, .25), .17, ((0, .5), (1, .6)), 3)
    G += c.egg(-34, 8.7, 1.2, .9, 1, .3, big=False) + c.egg(46, 8.5, .9, .7, 2, .3, big=False) + c.egg(52, 1.6, 1.0, .5, 3, big=False) + c.egg(-56, 5.6, .8, .5, 4, big=False)
    return P + G, []


def ladle(dead=False):
    """Crane arm that tips a glowing ladle beside the road; the metal falls into the depths."""
    b = Rev((0, 0, 0), [(1.75, -18, 0, "dark", .85), (1.75, -1.4), (1.75, -1.4, 0, "shell", 1), (2.3, -1.2, .12), (2.3, .6, .2), (1.8, .75, .05), (1.8, .75, 0, "brass"), (2.0, .8, .06), (1.75, 1.7, .1), (1.5, 1.8), (0, 1.8)], n=28, ms=2.4)
    P = [b.part()] + [q for a in range(-144, 181, 72) for q in C.strip(b, a, -.3, 1.2, .24, socket=not R.LO)]
    e, tip = V((0, 10.6, 0)), V((5.4, 11.6, 0))
    d = (tip - e).normalized()
    P += [beam((0, 1.6, 0), (0, 10.2, 0), 1.75, 1.6, .22, "shell", w1=1.45, d1=1.35), beam((0, 2.4, 0), (0, 8.9, 0), .72, 1.72, .08, "dark", 1.2, w1=.6, d1=1.47), beam((0, 6.8, 0), (0, 7.4, 0), 1.85, 1.75, .12, "brass")]
    P += joint(e, 1.25, 1.95) + joint(tip, .82, 1.4)
    P += [beam(e + d * .6, tip, 1.35, 1.15, .2, "shell", w1=.95, d1=.85), beam(e + d * 1.1, e + d * 1.6, 1.45, 1.26, .1, "brass"), beam(e - d * .4, e - d * 1.9, 1.1, 1.2, .16, "dark", 1.1)]
    # the ladle: a deep pot on a yoke, leaning toward its spout
    c, tilt = V((5.4, 6.4, 0)), 34
    pot = Rev((0, 0, 0), [(0, -1.75, 0, "shell", .95), (1.0, -1.7, .2), (1.45, -1.0, .3), (1.62, .2), (1.62, .2, 0, "brass", 1), (1.78, .25, .05), (1.78, .6, .05), (1.62, .65, 0, "shell"), (1.7, 1.25), (1.7, 1.25, 0, "brass"), (1.86, 1.3, .05), (1.86, 1.6, .06), (1.5, 1.62, 0, "dark", .7), (1.45, 1.2), (1.45, 1.2, 0, "molten"), (0, 1.22)], n=30, ms=99)
    Q = [pot.part(), beam((1.25, 1.35, 0), (2.35, 1.62, 0), 1.1, .34, .08, "brass", side=Y), beam((1.2, 1.55, 0), (2.42, 1.80, 0), .62, .14, .02, "molten", side=Y)]
    P += [q.map(lambda p: p + c) for q in rot(Q, Z, -tilt)]
    for sz in (1, -1):
        P.append(tube([tip + V((0, -.5, sz * .3)), c + V((0, 2.9, sz * 1.7)), c + V((0, 1.4, sz * 2.0)), c + V((0, .1, sz * 1.95))], [.15, .17], "brass", n=7, seg=9))
        P.append(Rev(c + V((0, .1, sz * 1.62)), [(.5, 0), (.5, .42, .08), (.2, .5, 0, "dark"), (0, .5)], "brass", 14, (0, 0, sz), ms=99).part())
    m = Matrix_z(-tilt) @ V((2.45, 1.78, 0)) + c
    P.append(tube([m + V((-.2, .06, 0)), m + V((.28, -.25, 0)), m + V((.46, -1.4, 0)), m + V((.5, -5, 0)), m + V((.5, -16, 0))], [.30, .34, .30, .26, .34], "molten", n=8, seg=14, k=2))
    return [q.map(lambda p: p - Z * 2.4) for q in rot(P, Y, -90)], []   # the falling metal stays well clear of the road


def Matrix_z(deg):
    from mathutils import Matrix
    return Matrix.Rotation(math.radians(deg), 3, "Z")


def mold_rack(dead=False):
    """A low casting bench: robots fresh from the mould, still without light, and one that already waves."""
    w, d = 9.0, 5.0
    P = [rbox((0, .05, 0), (w, .9, d), .28, "shell", bs=2), rbox((0, .42, 0), (w + .24, .26, d + .24), .09, "brass"), rbox((0, .54, 0), (w - .5, .08, d - .5), 0, "dark", 1.3), rbox((0, -.75, 0), (w - 1.6, .8, d - 1.4), .2, "dark", .9)]
    for sx in (-1, 1):
        P.append(Rev((sx * 2.7, 0, 0), [(1.05, -18, 0, "dark", .85), (1.05, -2.4), (1.05, -2.4, 0, "shell", .95), (1.35, -2.3, .06), (1.5, -1.0, .1), (1.3, -.6)], n=18, ms=99).part())
    face = flat((0, .02, d / 2), Z)
    for x in (-3, 0, 3):
        P.append(plate(rrect(1.6, .2, .08, 1, 1), lambda u, v, h, x=x: face(u + x, v, h), .05, "glowA", .02, bs=1))
    # channel of liquid metal along the back, and a mould under each spout
    P += [rbox((0, 1.15, -1.75), (w - .8, 1.2, 1.0), .16, "dark", 1.1), rbox((0, 1.77, -1.75), (w - 1.3, .06, .56), 0, "molten"), rbox((0, 1.68, -1.24), (w - .7, .2, .14), .05, "brass"), rbox((0, 1.68, -2.26), (w - .7, .2, .14), .05, "brass")]
    for i, x in enumerate((-3.0, -.95, 1.1, 3.1)):
        P.append(Rev((x, .56, .15), [(.98, 0, 0, "shell"), (.98, .30, .08), (.98, .30, 0, "brass"), (.86, .36, .03), (.74, .36, 0, "molten" if i == 0 else "dark", 1), (0, .34)], n=20, ms=99).part())
        if i and R.LO:
            P.append(dummy((x, .9, .15), 1.25))
        elif i:
            P += robot((x, .90, .15), 1.75, (-10, 6, 18)[i - 1], True, (.80, .90, 1)[i - 1])
        else:
            P += [tube([(x, 1.7, -1.3), (x, 1.75, -.7), (x, 1.5, -.1), (x, .9, .1)], [.13, .13], "molten", n=6, seg=7)]
    for sx in (-1, 1):
        P.append(beam((sx * 4.0, .5, -2.1), (sx * 4.0, 4.4, -2.1), .5, .5, .1, "shell"))
    P += [beam((-4.4, 4.5, -2.1), (4.4, 4.5, -2.1), .5, .55, .1, "brass", side=Y)]
    for x in (-2.2, 0, 2.2):     # tongs on the rail
        P += [tube([(x + s * .10, 4.3, -2.0), (x + s * .30, 3.5, -1.95), (x + s * .06, 2.9, -1.95)], [.07, .07], "dark", 1.1, n=5, seg=5) for s in (-1, 1)]
    return P, [("bot_1", V((-1.6, .58, 1.75)), 12, 1.25)]


def stack(dead=False):
    """Main chimney on a round boiler house: walkways, a turbine, a spiral flue, and a thinner neighbour tied to it."""
    t = Rev((-.9, 0, 0), [(2.3, -18, 0, "dark", .8), (2.3, -2.0), (2.3, -2.0, 0, "shell", 1), (3.1, -1.7, .15), (3.1, .1, .1), (3.1, .1, 0, "brass"), (3.28, .14, .05), (3.28, .5, .06), (2.8, .55, 0, "shell"), (2.72, 3.9, .1), (2.72, 3.9, 0, "brass"), (2.95, 4.0, .05), (2.95, 4.35, .06), (2.6, 4.4, 0, "shell"),
                          (1.75, 5.5, .5), (1.55, 6.6), (1.42, 10.2), (1.42, 10.2, 0, "brass"), (1.62, 10.3, .05), (1.62, 10.75, .05), (1.38, 10.8, 0, "shell"), (1.22, 15.4), (0, 15.5)], n=16 if R.LO else 34, ms=99 if R.LO else 2.2)
    P = [t.part()] + crown((-.9, 0, 0), 1.22, 15.7, 11)
    c = t.o + V((0, 7.7, 1.5))
    P += housing(c, Z, 1.45, 1.1, spokes=not R.LO)
    P += window(t, -34, 2.2, 1.0, 1.9) + window(t, 34, 2.2, 1.0, 1.9)
    P += [plate(rrect(1.1, 2.0, .5, 1, 3), t.place(0, 1.65), .08, "dark", .03, .7), rim(rrect(1.5, 2.4, .6, 1, 3), t.place(0, 1.65), .24, .2, "brass", .05)]
    P += [q for a in (-66, -22, 22, 66) for q in C.strip(t, a, -.8, 1.3, .26, socket=not R.LO)] + rivets(t, .32, 24, .08) + rivets(t, 10.52, 14, .08)
    if not R.LO:
        P += deck(t, 4.42, 3.35, -125, 125, 10, 8) + deck(t, 12.6, 2.05, -120, 120, 7, 5)
    # the flue winds up round the shaft
    if not R.LO:
        P += pipe([t.o + cyl(62 + 31 * i, 5.3 + .84 * i, 2.15 - .03 * i) for i in range(8)], .23, 24, (.1, .3, .5, .7, .9))
    q = Rev((2.75, 0, -.9), [(1.0, -18, 0, "dark", .85), (1.0, -1.4), (1.0, -1.4, 0, "shell", 1), (1.4, -1.2, .1), (1.4, .7, .12), (1.1, .8, 0, "brass"), (1.22, .85, .05), (1.22, 1.3, .05), (.95, 1.35, 0, "shell"), (.76, 11.4), (0, 11.5)], n=10 if R.LO else 20, ms=99 if R.LO else 2.6)
    P += [q.part()] + crown(q.o, .78, 11.7, 8) + [torus(q.o + Y * y, Y, .95 - .012 * y, .1, "brass", n=18, m=5) for y in (() if R.LO else (3.6, 6.2, 8.8))] + ([] if R.LO else dial(q.place(4, 4.9), .46, -60))
    P += pipe([(-.2, 9.6, 1.0), (1.0, 10.2, .9), (2.2, 9.6, .2), (2.7, 8.8, -.3)], .27, 10) + [beam((-.4, 5.9, -.3), (2.7, 5.9, -.8), .8, .7, .1, "shell", sub=4, side=Y), beam((1.0, 5.9, -.55), (1.7, 5.9, -.65), .92, .82, .08, "brass", side=Y)]
    if not R.LO:
        P += C.seams(t, [-80, -52, 52, 80, 130, -130], .7, 3.8, k=1) + C.seams(t, [-60, 60, 120, -120], 10.9, 15.2) + C.seams(q, [-50, 50, 130], 1.5, 11)
    return P, [("rotor_1", c, 0, 1.33), ("bot_1", t.o + cyl(16, 4.5, 3.0), 16, 1.0)]


def gas_dome(dead=False):
    """Low gas holder: a glass dome in a ring of guide rails. Its cool light answers the fire."""
    t = Rev((0, 0, 0), [(1.8, -18, 0, "dark", .8), (1.8, -2.8), (1.8, -2.8, 0, "shell", .95), (2.6, -2.4, .12), (3.3, -1.0, .15, "shell", 1), (3.35, .3, .05), (3.35, .3, 0, "brass"), (3.52, .34, .05), (3.52, .72, .06), (3.1, .78, 0, "shell"), (3.0, 1.9, .06), (3.0, 1.9, 0, "brass"), (3.18, 1.95, .04), (3.18, 2.2, .04), (2.7, 2.25, 0, "dark"), (0, 2.25)], n=36, ms=2.2)
    P = [t.part()] + gdome((0, 2.2, 0), 2.62, 2.5, 8 if R.LO else 16, 3 if R.LO else 5, 4) + [finial((0, 4.65, 0), .8)]
    for i in range(8):
        a = 45 * i + 22.5
        if math.cos(math.radians(a)) < -.75 and R.LO:
            continue
        P += [beam(cyl(a, .6, 3.35), cyl(a, 5.6, 3.35), .24, .34, .05, "shell", side=cyl(a, 0, 1)), ball(cyl(a, 5.75, 3.35), .2, "brass", n=2)]
    P += [torus((0, 5.3, 0), Y, 3.35, .11, "brass", n=36, m=5), torus((0, 3.7, 0), Y, 3.35, .08, "brass", n=36, m=5)]
    P += [q for a in (-66, -22, 22, 66) for q in C.strip(t, a, -.35, 1.3, .24, socket=not R.LO)] + [q for a in (-40, 0, 40) for q in C.strip(t, a, 1.35, 1.0, .4, "glowA", socket=not R.LO)] + rivets(t, .52, 26, .075)
    if not R.LO:
        P += dial(t.place(-20, 1.38), .36, 70) + pipe([cyl(62, 1.2, 3.1), cyl(66, 1.4, 4.0), cyl(72, .4, 4.2), cyl(74, -2.2, 3.4)], .22, 9, (.3, .7))
    return P, [("bot_1", cyl(6, .74, 3.3), 6, 1.05)]


HALL = 14.0


def forge_hall(dead=False):
    """14 m of casting hall along X, open toward the road: two arches full of fire, a saw-tooth roof, and a gutter of metal along the front.
    Both ends stop in the middle of a pier, so copies join into one long run."""
    P, ro, sp, top, n = [], 2.65, 3.5, 7.4, 4 if R.LO else 8

    def low(x):
        d = abs((x + HALL / 2) % 7 - 3.5)
        return sp + math.sqrt(max(0, ro * ro - d * d)) if d < ro else -.4
    xs = sorted({round(c + sg * ro * math.sin(PI / 2 * i / n), 4) for c in (-3.5, 3.5) for sg in (-1, 1) for i in range(n + 1)} | {-7.0, 0, 7.0} | {round(c + sg * (ro + .001), 4) for c in (-3.5, 3.5) for sg in (-1, 1)})
    P.append(R.slab([(x, low(x), top) for x in xs], .7, 1.5))
    P += [rbox((0, 2.9, -4.3), (14, 9.6, .5), 0, "dark", .8), rbox((0, -.35, -1.2), (14, .8, 6.4), .1, "dark", 1.0), rbox((0, 7.1, -1.6), (14, .3, 5.6), 0, "dark", .7)]
    for c in (-3.5, 3.5):
        for i in range(0 if R.LO else 9):
            P.append(arcblock(c, sp, ro - .03, ro + .55, -90 + 20 * i + .8, -70 + 20 * i - .8, .6, 1.72, .07, "brass" if i == 4 else "shell", 1.1 if i % 2 else .96, 0))
    for x in (-7, 0, 7):           # piers (the outer ones are halves shared with the next piece)
        w = 1.7 if x == 0 else .85
        xx = x - math.copysign(.425, x) if x else 0
        P += [rbox((xx, 1.6, 1.15), (w * .82, 4.2, 1.35), .1, "shell", .97), rbox((xx, sp + .15, 1.15), (w, .42, 1.65), .08, "brass"), rbox((xx, -.15, 1.15), (w * 1.06, .9, 1.75), .1, "shell", .9), rbox((xx, -9.5, .6), (w * .9, 18, 1.5), 0, "dark", .75)]
        if x == 0:
            P += [plate(rrect(.34, 2.0, .15, 1, 2), flat((0, 1.6, 1.84), Z), .06, "glowA", .02, bs=1), rim(rrect(.62, 2.28, .25, 1, 2), flat((0, 1.6, 1.84), Z), .13, .12, "brass", .03)] + dial(flat((0, 5.6, 1.5), Z), .62, 30)
    P += [rbox((0, top + .1, 1.0), (14, .42, 1.5), .08, "brass"), rbox((0, top - .75, 1.62), (14, .16, .16), .03, "brass")]
    P += [nub((-6.6 + 1.1 * i, top + .1, 1.76), .09) for i in range(0 if R.LO else 13)]
    # saw-tooth roof with lit skylights
    for k in range(4):
        x = -7 + 3.5 * k
        P.append(beam((x + 1.55, top + .1, -1.5), (x + 1.75, top + 2.2, -1.5), .16, 5.2, .03, "shell", .92, side=Z))
        for z in (-3.0, -1.5, 0):
            P.append(beam((x + .04, top + .25, z), (x + 1.66, top + 2.15, z), .10, 1.34, .02, "glass" if z else "glowA", 1, side=Z))
        P.append(beam((x + 1.72, top + 2.25, -4.1), (x + 1.72, top + 2.25, 1.15), .26, .26, .05, "brass", side=Y))
        if not R.LO:
            P += [beam((x + .02, top + .2, z), (x + 1.68, top + 2.2, z), .16, .12, .03, "brass", side=Z) for z in (-3.75, -2.25, -.75, .75)]
    # inside: a furnace mouth, a gear train, a kettle on chains, finished heads on a shelf
    f = flat((-3.5, 1.9, -4.0), Z)
    P += [plate(rrect(3.0, 3.6, 1.45, 2, 4), f, .06, "molten", .02, bs=1), rim(rrect(3.7, 4.3, 1.8, 2, 4), f, .42, .5, "brass", .08)] + [tube([f(-1.6, y, .3), f(0, y - .12, .5), f(1.6, y, .3)], [.1, .1], "dark", n=6, seg=5) for y in (-.9, 0, .9)]
    P.append(rbox((3.5, 1.1, -3.6), (5.2, .2, .9), .04, "brass"))
    if not R.LO:
        for x, y, r, sp_ in ((2.4, 4.0, 1.25, 0), (4.35, 3.35, .85, 14)):
            P += rot([gear(flat((x, y, -3.95), Z), r, .3, "brass", 12 if r > 1 else 9)], Z, sp_, (x, y, 0))
        P += [dummy((x, 1.2, -3.5), 1.0) for x in (1.7, 2.9, 4.1, 5.3)]
    k = V((3.5, 2.7, -.6))
    P += [Rev(k, [(0, -1.0, 0, "dark", 1.15), (.6, -.95, .15), (.95, -.4, .2), (1.0, .4), (1.0, .4, 0, "brass", 1), (1.12, .45, .04), (1.12, .72, .05), (.9, .75, 0, "molten"), (0, .7)], n=22, ms=99).part()]
    P += [tube([k + V((s * 1.0, .4, 0)), k + V((s * .7, 1.8, 0)), k + V((0, 2.5, 0))], [.08, .08], "brass", n=6, seg=6) for s in (-1, 1)] + [tube([k + V((0, 2.5, 0)), k + V((0, 4.5, 0))], [.07, .07], "dark", n=5, seg=2, k=0)]
    # the gutter
    P += [rbox((0, .28, 2.35), (14, .5, 1.0), .09, "shell", .95), rbox((0, .56, 1.92), (14, .22, .16), .04, "brass"), rbox((0, .56, 2.80), (14, .22, .16), .04, "brass"), rbox((0, .52, 2.36), (14, .1, .74), 0, "molten")]
    P += [rbox((x, .30, 2.36), (.36, .66, 1.16), .06, "brass", .95) for x in (-5.25, -1.75, 1.75, 5.25)]
    return P, [("bot_1", V((-1.6, .08, .2)), -14, 1.3)]


def forge_cap(dead=False):
    """End wall of a run of halls: a tall lit window, a wall fan and a stair of pipes, the same on both faces."""
    P = [rbox((0, 3.4, -1.55), (.5, 8.3, 5.9), .08, "shell", .95), rbox((0, 7.65, -1.5), (.75, .5, 6.3), .08, "brass"), rbox((0, .1, -1.5), (.72, .5, 6.2), .08, "brass"), rbox((0, 3.4, 1.35), (.9, 8.2, .8), .1, "shell"), rbox((0, 3.4, -4.4), (.9, 8.2, .8), .1, "shell", .92)]
    for sx in (-1, 1):
        w = flat((sx * .25, 3.5, -1.5), V((sx, 0, 0)))
        P += [plate(rrect(2.2, 4.4, 1.05, 2, 4), w, .07, "glowA", .02, bs=1), rim(rrect(2.8, 5.0, 1.35, 2, 4), w, .3, .26, "brass", .05)]
        P += [beam(w(0, -2.2, .1), w(0, 2.2, .1), .13, .12, 0, "dark", side=Z)] + [beam(w(-1.1, y, .1), w(1.1, y, .1), .13, .12, 0, "dark", side=Y) for y in (-1.0, .4)]
        if not R.LO:
            P += [nub(w(x, y, .06), .1) for x in (-2.1, 2.1) for y in (-2.6, -1.3, 0, 1.3, 2.6)]
    return P, []


def forge_roof(dead=False):
    """8 m of iron roof over the road: riveted ribs, purlins, panes, lamps and hooks. All of it stays above 7 m."""
    P = []
    for sx in (-1, 1):
        o = V((sx * 6.7, 0, 0))
        r = Rev(o, [(.8, -18, 0, "dark", .85), (.8, -1.2), (.8, -1.2, 0, "shell", 1), (1.15, -1.0, .1), (1.15, .8, .12), (.85, .9, 0, "brass"), (.95, .95, .04), (.95, 1.35, .05), (.62, 1.4, 0, "shell"), (.54, 6.4), (.54, 6.4, 0, "brass"), (.85, 6.7, .06), (.85, 7.05, .05), (.5, 7.1)], n=18, ms=2.6)
        P += [r.part()] + C.strip(r, 0, -.1, .8, .24, "glowA", socket=not R.LO) + rivets(r, 1.15, 10, .07)
        P.append(torus(o + Y * 3.9, Y, .62, .08, "brass", n=16, m=5))
        ch = [V((sx * x, y, 0)) for x, y in ((6.7, 7.0), (5.6, 8.5), (3.9, 9.6), (2.0, 10.2), (0, 10.4))]
        for a, b in zip(ch, ch[1:]):
            d = (b - a).normalized()
            P.append(beam(a - d * .08, b + d * .08, .5, .7, .07, "dark", 1.25, side=Z))
            P.append(beam(a - d * .05 - V((0, .27, 0)), b + d * .05 - V((0, .27, 0)), .12, .86, .03, "brass", side=Z))
            if not R.LO:
                P += [nub(a.lerp(b, k) + Z * .37, .075) for k in (.2, .5, .8)]
        P.append(beam((sx * 6.5, 7.35, 0), (0, 7.75, 0), .22, .3, .04, "dark", 1.2, side=Z))
        for x, y in ((5.3, 8.5), (3.3, 9.6), (1.3, 10.1)):
            P.append(beam((sx * x, 7.45 + (6.5 - x) * .06, 0), (sx * (x + (.9 if x > 2 else .6)), y - .3, 0), .14, .16, .03, "brass", .9, side=Z))
        for x, y in ((5.7, 8.75), (3.9, 9.95), (2.0, 10.55)):       # purlins
            P.append(beam((sx * x, y, -4), (sx * x, y, 4), .2, .26, .04, "dark", 1.15, side=Y))
        P += pipe([(sx * 5.9, 6.75, -4), (sx * 5.9, 6.75, -1.4), (sx * 5.9, 6.75, 1.4), (sx * 5.9, 6.75, 4)], .2, 5, (.25, .75))
        a, b = V((sx * 5.75, 8.9, 0)), V((sx * 3.95, 10.1, 0))
        for z in (-3, -1, 1, 3) if sx > 0 else (-3, 1):                # panes, some of them gone
            P.append(beam(a + Z * z, b + Z * z, .07, 1.7, .02, "glass", side=Z))
        if not R.LO:
            P += [tube([(sx * 3.1, 7.6, 0), (sx * 3.1, 6.9, 0)], [.05, .05], "dark", n=5, seg=2, k=0), torus((sx * 3.1, 6.65, 0), Z, .22, .07, "brass", n=12, m=5)]
    P += [beam((0, 10.7, -4), (0, 10.7, 4), .3, .34, .05, "brass", side=Y), tube([(0, 7.7, 0), (0, 7.45, 0)], [.06, .06], "dark", n=5, seg=2, k=0),
          Rev((0, 6.75, 0), [(0, .1, 0, "glowA"), (.42, .16, .06), (.42, .3), (.42, .3, 0, "brass"), (.78, .28, .03), (.72, .42, .05), (.24, .74, .1), (.1, .8), (0, .8)], n=18, ms=99).part()]
    return P, []


def press_gate(dead=False):
    """The great press over the road: four fat guide columns, a crown with flywheels, and the ram that hangs from it."""
    P = []
    for sx in (-1, 1):
        o = V((sx * 6.6, 0, 0))
        r = Rev(o, [(1.3, -18, 0, "dark", .85), (1.3, -1.2), (1.3, -1.2, 0, "shell", 1), (1.8, -1.05, .12), (1.8, .9, .2), (1.35, 1.0, .05), (1.35, 1.0, 0, "brass"), (1.5, 1.05, .05), (1.5, 1.6, .06), (1.15, 1.65, 0, "shell"), (1.05, 10.2),
                    (1.05, 10.2, 0, "brass"), (1.45, 10.5, .08), (1.45, 11.0, .06), (1.2, 11.05, 0, "shell"), (1.2, 14.6, .1), (1.2, 14.6, 0, "brass"), (1.4, 14.7, .05), (1.4, 15.1, .06), (1.1, 15.2, 0, "shell"), (.7, 15.9, .3), (0, 16.1)], n=26, ms=2.4)
        P += [r.part(), finial(o + Y * 16.0, .7)] + window(r, 0, 5.4, .7, 3.0) + C.strip(r, 0, -.1, 1.1, .24, "glowA", socket=not R.LO) + rivets(r, 10.75, 14, .1)
        c = V((sx * 4.1, 13.0, 1.35))
        P += [Rev(c, [(1.55, -.35, 0, "brass"), (1.55, .1, .06), (1.2, .12, .03), (1.15, -.05, 0, "dark"), (.5, -.05), (.5, -.05, 0, "brass"), (.45, .3, .08), (0, .34)], n=26, axis=Z, ms=99).part()]
        P += [beam(c + V((math.cos(a) * .4, math.sin(a) * .4, .04)), c + V((math.cos(a) * 1.3, math.sin(a) * 1.3, .04)), .26, .16, .04, "brass", .85) for a in (2 * PI * i / 5 + .3 for i in range(5))]
    P += [rbox((0, 13.0, 0), (11.4, 2.3, 1.9), .3, "shell", bs=2), rbox((0, 14.1, 0), (11.6, .34, 2.1), .1, "brass"), rbox((0, 11.9, 0), (11.6, .34, 2.1), .1, "brass")]
    f = flat((0, 13.0, .95), Z)
    P += [plate(rrect(2.3, .9, .3, 2, 2), f, .06, "molten", .03, bs=1), rim(rrect(2.7, 1.3, .42, 2, 2), f, .26, .24, "brass", .06)]
    # ram: always above 9.6 m here, in the fight it comes down
    for sx in (-1, 1):
        P.append(Rev((sx * 1.7, 0, 0), [(.42, 10.6, 0, "brass"), (.42, 12.0)], n=14, ms=99).part())
    P += [rbox((0, 10.55, 0), (6.2, 1.1, 2.4), .22, "dark", 1.15, bs=2), rbox((0, 9.95, 0), (6.6, .3, 2.7), .1, "brass")]
    g = flat((0, 10.62, 1.2), Z)
    for i in range(7):           # hazard slashes in brass
        x = (i - 3) * .8
        P.append(beam(g(x - .2, -.32, .02), g(x + .2, .32, .02), .26, .08, .02, "brass", side=Z))
    return P, []


def press_deck(dead=False):
    """The ram the Smith stands on, hung from four chains; its underside is the hot plate. Top at y = 0."""
    P = [rbox((0, -.45, 0), (9.6, .9, 4.6), .24, "shell", bs=2), rbox((0, -.10, 0), (9.9, .28, 4.9), .1, "brass"), rbox((0, .02, 0), (9.0, .08, 4.1), 0, "dark", 1.3), rbox((0, -1.15, 0), (8.4, .7, 3.8), .16, "dark", 1.1), rbox((0, -1.55, 0), (7.6, .16, 3.2), .05, "molten")]
    f = flat((0, -.52, 2.3), Z)
    for i in range(9):
        x = (i - 4) * 1.0
        P.append(beam(f(x - .22, -.26, .02), f(x + .22, .26, .02), .30, .08, .02, "brass", side=Z))
    for sx in (-1, 1):
        P.append(Rev((sx * 4.3, 0, 0), [(.75, -1.3, 0, "brass"), (.85, -1.2, .06), (.85, .5, .1), (.5, .6), (.42, .6, 0, "shell"), (.42, 18)], n=18, ms=99).part())
        P.append(torus((sx * 4.3, 2.4, 0), Y, .46, .12, "brass", n=18))
        P.append(torus((sx * 4.3, 6.4, 0), Y, .46, .12, "brass", n=18))
    # his anvil, with something still hot on it
    P += [q.map(lambda p: p + V((-2.9, 0, 1.35))) for q in (Rev((0, 0, 0), [(.75, 0, 0, "dark", 1.1), (.75, .2, .05), (.42, .4, .1), (.42, .75, .1), (.6, .95)], n=16, ms=99).part(), rbox((0, 1.15, 0), (2.0, .5, .95), .12, "dark", 1.2), rbox((.1, 1.45, 0), (1.0, .14, .4), .04, "molten"))]
    return P, []


def foundry_skyline():
    P, rnd = [], random.Random(8)
    for x, r, h, k in ((-19, 1.9, 12, 1), (-13.5, 1.2, 21, 2), (-10.6, 1.0, 17, 2), (-5, 3.0, 13, 1), (1.5, 1.3, 23, 2), (4.4, 1.0, 18, 2), (9.8, 2.8, 14, 0), (15.5, 1.2, 20, 2), (19, 2.1, 11, 1)):
        o = V((x, 0, rnd.uniform(-2.5, 2.5)))
        if k == 2:               # chimney with a glowing throat
            q = Rev(o, [(r * 1.4, -6, 0, "shell", .88), (r * 1.15, h * .2), (r * .95, h * .6, 0, "brass"), (r * 1.15, h * .61), (r * 1.15, h * .64, 0, "shell"), (r * .8, h * .93, 0, "brass"), (r * 1.15, h * .95), (r * 1.15, h, 0, "molten"), (0, h)], n=9, ms=99).part()
            P.append(C.front(q))
        else:
            P.append(C.tower_far(o, r, h, k, .9))
            for p in P[-1:]:
                p.fm = ["molten" if m in ("glowT", "glass") else m for m in p.fm]
    P += C.viaduct(-18, -4, 6.4, 2.2, 5) + C.viaduct(3, 19, 5.2, 2.4, 5)
    return P, []


def great_forge(dead=False):
    """What waits at the end of the road: a mountain of a furnace. 60 m wide, seen only from far away."""
    m = lambda x, r, h, k=1: C.front(Rev((x, 0, -abs(x) * .25), [(r * 1.25, -8, 0, "shell", .9), (r * 1.1, h * .3), (r * 1.1, h * .3, 0, "brass"), (r * 1.2, h * .31), (r * 1.2, h * .35, 0, "shell"), (r * .9, h * .7), (r * .8, h * .92, 0, "brass"), (r * 1.15, h * .95), (r * 1.15, h, 0, "molten"), (0, h)], n=12, ms=99).part())
    body = Rev((0, 0, 0), [(17, -8, 0, "shell", .9), (16, 3), (16, 3, 0, "brass"), (17, 3.3), (17, 4.6, 0, "shell"), (15.5, 5), (15, 14), (12.5, 20), (12.5, 20, 0, "brass"), (13.2, 20.3), (13.2, 21.6, 0, "shell"), (9, 23), (6.5, 28), (6.5, 28, 0, "brass"), (7.4, 28.4), (7.4, 29.6, 0, "shell"), (4.2, 30.5), (3.8, 36), (5, 37, 0, "brass"), (5, 38, 0, "molten"), (0, 38)], n=30, ms=99).part()
    P = [C.front(body)] + [m(x, r, h) for x, r, h in ((-26, 3.0, 30), (-20.5, 2.2, 22), (20.5, 2.4, 25), (26.5, 3.2, 33), (-33, 2.4, 17), (33, 2.2, 19))]
    f = flat((0, 11, 16.2), Z)
    P += [plate(rrect(13, 13, 6.4, 3, 5), f, .1, "molten", .05, bs=1), rim(rrect(15.6, 15.6, 7.7, 3, 5), f, 1.3, 1.2, "brass", .2)]
    P += [tube([f(-6.2, y, 1.0), f(0, y - 1.3, 1.6), f(6.2, y, 1.0)], [.45, .45], "dark", n=6, seg=7) for y in (-2.6, .6, 3.6)]
    for sx in (-1, 1):
        P += [tube([(sx * 12, 19, 6), (sx * 18, 23, 4), (sx * 22, 20, 0), (sx * 24, 12, -4)], [1.3, 1.1], "brass", n=8, seg=9), plate(rrect(2.4, 4.4, 1.1, 2, 3), flat((sx * 11.8, 11, 10.8), V((sx * .72, 0, .7))), .1, "molten", .05, bs=1)]
    P += C.viaduct(-46, -17, 7, 4, 7) + C.viaduct(17, 46, 7, 4, 7)
    return P, []


ROAD = F.ROAD
SCENE = {"forge_cap": forge_cap, "gas_dome": gas_dome, "forge_hall": forge_hall, "forge_roof": forge_roof, "great_forge": great_forge, "furnace": furnace, "furnace_x": furnace_x, "ladle": ladle, "mold_rack": mold_rack, "stack": stack, "press_gate": press_gate, "press_deck": press_deck, "foundry_skyline": foundry_skyline}
P0.SCENE.update(SCENE)
P0.SIDES.update(furnace=.66, furnace_x=.46, ladle=.62, mold_rack=.6, stack=.6, gas_dome=.62, forge_hall=.62, forge_cap=.6, forge_roof=.6, press_gate=.62)
P0.NOLO.update(("foundry_skyline", "press_deck", "great_forge"))
P0.DIST.update(furnace=2.4, furnace_x=2.4, foundry_skyline=4, great_forge=8)

if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = a.pop(0) if a and a[0].endswith(".glb") else OUT
    for nm in a or [*ROAD, *SCENE]:
        if nm in ROAD:
            ob = ROAD[nm]()
            P0.COUNT[nm] = [(R.tris(ob), len(ob.data.materials))]
        else:
            P0.scenery(nm, False)
            if nm not in P0.NOLO:
                P0.scenery(nm, True)
    bpy.data.materials["shell"].name = "ivory"  # the harbour's brighter ivory (assets.ts)
    for path, lo in ((out, False), (out.replace(".glb", "_lo.glb"), True)):
        for o in bpy.data.objects:
            n = (o.parent or o).name
            o.select_set((n.endswith(("_lo", "_x")) or n in P0.NOLO) == lo)  # the overgrown twin and what is only seen from afar travel in the second file, for size
        if any(o.select_get() for o in bpy.data.objects):
            bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format="GLB", export_yup=True, export_apply=False, export_animations=False, export_skins=False, export_morph=False,
                                      export_texcoords=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_cameras=False, export_lights=False)
            P0.unshare(path)
            R.pack(path)
    for nm, c in P0.COUNT.items():
        print(f"== {nm}: {' / lo '.join(f'{t} tris {m} mats' for t, m in c)}")
