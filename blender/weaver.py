"""ROBOLT level 2 creatures: the Weaver (boss), hopper, cocoon -> public/models/*.glb

    blender -b -P blender/weaver.py [-- weaver hopper cocoon]

Same tools and conventions as characters.py: identity rest rotations, node origin = joint, enemies face -Y, colour and AO in COLOR_0.
Leg tips are marked by empties (toe*), so the game can place feet with two-bone IK.
"""
import bpy, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import characters as C
from characters import *

C.MATS.update({
    "silk": ("#FFFFFF", 0, .62, 0, 1),                # colour from the vertices: SILK / SILK_D below
    "lining": ("#2AB5B2", 0, .8, .16, 1),              # the faint light inside a cocoon
})
INK, PL_K, PL_D, PL, PL_L, SILK_D, SILK, SILK_L, MAG = (tuple(lin(h)) for h in (
    "#140A1C", "#28163A", "#4A2C5E", "#6B4288", "#9A70B8", "#9A8FBC", "#D3C7E2", "#EEE6F2", "#FF3DC8"))


class Rig2(Rig):
    def pair(s, name, parent, pivot, parts=None, side=1):
        """like Rig.pair, but the * may stand anywhere in the parent's name"""
        pv = V(pivot)
        for sfx, sg in (("L", side), ("R", -side)):
            s.node(name.replace("*", sfx), parent.replace("*", sfx), (pv.x * sg, pv.y, pv.z), (parts if sg > 0 else mirror(parts)) if parts else None)


def up_(a, b):
    return lambda q: (q.z - a) / (b - a)


def diamond(a, b, r=2):
    return poly([(0, b), (a * .06, b * .92), (a, .04), (a, -.04), (a * .06, -b * .92), (0, -b), (-a * .06, -b * .92), (-a, -.04), (-a, .04), (-a * .06, b * .92)], 32, r)


def big_eye(s, d, a, look=(0, 0), h=.05):
    """round magenta lamp: dark socket, dome, pupil and one glint"""
    lx, ly = look
    return [panel(s, d, ell(a * 1.2, a * 1.2, 2.1, 26), h * .5, "ink", bev=.14, nr=2),
            panel(s, d, ell(a, a, 2, 26), h * .8, "eye", bev=.18, nr=3, dome=h * 1.1),
            panel(s, d, ell(a * .40, a * .54, 2, 20, lx, ly), h * 1.95, "ink", bev=.25, nr=2, dome=h * .2),
            panel(s, d, ell(a * .17, a * .17, 2, 12, lx - a * .22, ly + a * .32), h * 2.45, "soft", bev=.4, nr=1)]


# ---------------------------------------------------------------- HOPPER
def hopper():
    """tall and wasp-waisted: the folded hind legs make an M that nothing else on the road has"""
    r = Rig2("hopper", .72)
    r.node("root", None, (0, 0, 0))
    ts = Surf((0, .02, 1.00), (.29, .32, .33), .95, .95, lambda p: (p.x * (1 + .5 * p.z), p.y, p.z))
    body = [paint(blob(ts, "hide", 9), [PL_D, PL, PL_L], up_(.7, 1.35)),
            paint(panel(ts, (0, -1, .05), diamond(.42, .62), .035, "hide", bev=.16, nr=2), [SILK_D, SILK], up_(.7, 1.2)),
            panel(ts, (0, -1, .05), diamond(.20, .32), .06, "hide", PL_D, bev=.2, nr=2),
            tube([(0, .20, 1.02), (0, .40, 1.00), (0, .52, 1.06)], [.13, .075, .10], "hide", PL_K, n=10, seg=6)]
    r.node("body", "root", (0, .10, .95), body)

    ab = Surf((0, .98, 1.30), (.27, .56, .27), .95, .95, lambda p: (p.x * (1 - .35 * p.y), p.y, p.z * (1 - .35 * p.y) + .22 * p.y))
    abd = [paint(blob(ab, "hide", 9), [PL_K, PL_D, PL], up_(1.0, 1.6))]
    for y, w in ((-.42, .95), (.02, .85), (.48, .7)):
        abd.append(panel(ab, (0, y, 1), ell(w, .13, 2.6, 26), .035, "hide", SILK, bev=.25, nr=2))
    abd.append(tube([(0, 1.44, 1.46), (0, 1.60, 1.62), (0, 1.62, 1.82)], [.10, .06, .01], "hide", SILK_L, n=9, seg=6))
    r.node("abd", "body", (0, .50, 1.05), abd)

    hs = Surf((0, -.34, 1.50), (.47, .36, .36), .88, .9, lambda p: (p.x * (1 + .35 * p.z), p.y, p.z))
    head = [paint(blob(hs, "hide", 11), [PL_D, PL, PL_L], up_(1.15, 1.85)),
            tube([(0, -.12, 1.30), (0, .0, 1.12)], [.15, .15], "hide", PL_K, n=9, seg=3)]
    for sx in (1, -1):
        head += big_eye(hs, (sx * .50, -1, .12), .44, (-sx * .07, -.05), .045)
        head += [panel(hs, (sx * 1, -.62, .62), ell(.15, .15, 2, 16), .035, "eye", bev=.2, nr=2, dome=.03),
                 paint(panel(hs, (sx * .50, -1, .66), ell(.52, .13, 2.8, 26, rot=sx * 24), .10, "hide", bev=.3, nr=2), [SILK_D, SILK_L], up_(1.6, 1.85)),
                 # mandibles
                 htube([hs.at(V((sx * .26, -1, -.62)).normalized(), 0), (sx * .20, -.70, 1.12), (sx * .07, -.72, 1.00)], [.075, .065, .012], [PL_D, SILK_D, SILK_L], n=9, seg=6)]
    r.node("head", "body", (0, -.14, 1.32), head)
    r.pair("ant*", "head", (.16, -.36, 1.82), [
        htube([(.16, -.36, 1.80), (.26, -.42, 2.12), (.52, -.24, 2.36), (.80, .06, 2.34)], [.045, .036, .026, .02], [PL_D, PL, SILK], n=7, seg=11),
        ball((.82, .08, 2.34), .065, "hide", 4, SILK_L)], side=1)

    hip, knee, toe = V((.24, .20, .98)), V((.78, .62, 1.98)), V((.88, .02, .06))
    th = (knee - hip)
    r.pair("thigh*", "body", hip, [
        htube([hip, hip + th * .28 + V((.03, .02, .02)), hip + th * .7, knee], [.13, .235, .165, .10], [PL_D, PL, PL, PL_L], n=14, seg=12),
        torus(hip + th * .36 + V((.01, .01, 0)), th, .222, .034, "hide", SILK, n=22, m=6), torus(hip + th * .56, th, .192, .030, "hide", SILK, n=20, m=6),
        ball(knee, .145, "hide", 6, SILK_D)], side=1)
    sh = toe - knee
    r.pair("shin*", "thigh*", knee, [
        htube([knee, knee + sh * .5 + V((0, .05, 0)), toe + V((0, .10, .10))], [.095, .065, .05], [PL_L, PL, PL_D], n=9, seg=9),
        htube([toe + V((0, .14, .10)), toe + V((.01, -.08, .03)), toe + V((.03, -.32, .0))], [.055, .07, .02], [PL_D, SILK_D, SILK_L], n=8, seg=6),
        *[tube([knee + sh * u, knee + sh * u + V((0, .15, -.02))], [.04, .006], "hide", SILK, n=6, seg=3) for u in (.28, .45, .62)]], side=1)
    r.pair("toe*", "shin*", toe, None, side=1)
    a0, a1, a2 = V((.24, -.16, 1.06)), V((.58, -.42, .92)), V((.44, -.62, .10))
    r.pair("arm*", "body", a0, [
        htube([a0, a0.lerp(a1, .5) + V((0, 0, .06)), a1], [.085, .085, .065], [PL_D, PL, PL_L], n=9, seg=6), ball(a1, .078, "hide", 4, SILK_D),
        htube([a1, a1.lerp(a2, .5) + V((.05, -.03, 0)), a2, a2 + V((-.02, -.10, -.06))], [.062, .055, .035, .01], [PL_L, PL, SILK], n=8, seg=8)], side=1)
    r.build(.30, floor=True, ao_tint=(.46, .34, .56))


# ---------------------------------------------------------------- COCOON
def cocoon():
    """origin = centre of the egg (1.2 m over the road). Four silk leaves around a robot; the light is behind him."""
    r = Rig2("cocoon", .8)
    r.node("root", None, (0, 0, 0))
    TOP = 1.02

    def egg(az, z, k=0.0):   # z in -1..1 along the height
        rr = max(0, 1 - abs(z) ** 2.3) ** .5
        rr *= .60 * (1 - .20 * z)
        neck = max(0, z - .55) / .45
        rr = rr * (1 - .25 * neck) + .05 * neck
        ridge = .5 + .5 * math.sin(z * 21 + math.sin(az * 1 + .6) * 2.6 + az * 2)
        ridge2 = .5 + .5 * math.sin(z * 13 - math.sin(az + 2.1) * 3.1)
        h = (.026 * ridge + .020 * ridge2) * (1 - abs(z) ** 6)
        q = rr + h + k
        return V((math.sin(az) * q, -math.cos(az) * q * .92, (z * .82 if z < 0 else z * TOP) - .02)), max(ridge, ridge2 * .9)

    def gap(z):    # half width (radians) of the hole in front of his face
        t = (z - .10) / .47
        return .98 * max(0, 1 - abs(t) ** 2.4) ** .5 * (1 + .10 * math.sin(z * 9)) if abs(t) < 1 else 0

    def leaf(edge0, edge1, n=10):
        rows, tint = [], []
        zs = sorted([math.sin((i / 20 - .5) * PI * .985) for i in range(21) if abs(math.sin((i / 20 - .5) * PI * .985) - .10) > .44]
                    + [.10 + .4699 * math.sin((i / 18 - .5) * PI) for i in range(19)])   # rows gather where the hole closes
        for z in zs:
            a0, a1 = edge0(z), edge1(z)
            out, inn, ct = [], [], []
            for j in range(n + 1):
                a = a0 + (a1 - a0) * j / n
                roll = .035 * (1 - min(1, min(j, n - j) / 1.5))    # soft rolled border
                p, rd = egg(a, z, -roll * .5)
                out.append(p)
                ct.append(ramp([SILK_D, SILK, SILK_L], rd * .85 + .15 * z))
                inn.append(egg(a, z, -.055)[0])
            rows.append(out + inn[::-1])
            tint.append(ct + [ramp([SILK_D, SILK], .1)] * (n + 1))
        p = rings(rows, "silk", 1, tip0=sum(rows[0], V()) / len(rows[0]), tip1=sum(rows[-1], V()) / len(rows[-1]))
        p.vt = [c for row in tint for c in row] + [SILK_D, SILK]
        return p

    def strand(pts, rad=.016, col=SILK_L):
        return tube(pts, [rad, rad], "silk", col, n=6, seg=max(6, 3 * len(pts)), k=1)

    def around(a0, a1, z0, z1, n=9, k=.012):
        return [egg(a0 + (a1 - a0) * i / (n - 1), z0 + (z1 - z0) * i / (n - 1) + .012 * math.sin(i * 1.1), k)[0] for i in range(n)]
    side = 1.75
    wob = lambda z: .10 * math.sin(z * 7 + 1)
    L = leaf(lambda z: gap(z) - .03, lambda z: side + wob(z))
    R = leaf(lambda z: -side + wob(z + .5), lambda z: -gap(z))
    BL = leaf(lambda z: side + wob(z), lambda z: PI + wob(z * 1.3))
    BR = leaf(lambda z: PI + wob(z * 1.3), lambda z: 2 * PI - side + wob(z + .5))
    # a few loose threads still cross the hole
    r.node("silk1", "root", (.35, -.2, 0), [L, strand(around(1.75, .05, .72, .60)), strand(around(1.75, .3, -.30, -.46)), strand(around(1.75, .1, -.55, -.74)), strand(around(1.75, 1.0, .34, .10, 6), .013)])
    r.node("silk2", "root", (-.35, -.2, 0), [R, strand(around(-1.75, .92, .02, -.33, 13, .02), .018), strand(around(-1.75, -.15, .64, .80)), strand(around(-1.75, -.2, -.42, -.62)), strand(around(-1.75, -.95, .30, .52, 6), .013)])
    r.node("silk3", "root", (.3, .3, 0), [BL, *[strand(around(1.75, PI, a, b), .013) for a, b in ((.66, .50), (.28, .02), (-.30, -.52))]])
    r.node("silk4", "root", (-.3, .3, 0), [BR, *[strand(around(PI, 2 * PI - 1.75, a, b), .013) for a, b in ((.48, .62), (.0, .24), (-.50, -.40))]])
    # the light behind him: a bowl seen only through the hole
    rows = [[egg(PI * .5 + PI * j / 14, z, -.075)[0] for j in range(15)] for z in (-.86, -.7, -.5, -.25, 0, .25, .5, .7, .86)]
    v = [p for q in rows for p in q]
    bowl = Part(v, [(i * 15 + j, i * 15 + j + 1, i * 15 + 16 + j, i * 15 + 15 + j) for i in range(8) for j in range(14)], "lining", 1, V((0, 0, 0)))
    bowl.vt = [ramp([(1, 1, 1), (.75, .8, .85), (.22, .30, .42)], ((p.x / .52) ** 2 + ((p.z - .05) / .72) ** 2) ** .5) for p in bowl.v]
    n0 = (bowl.v[bowl.f[60][1]] - bowl.v[bowl.f[60][0]]).cross(bowl.v[bowl.f[60][2]] - bowl.v[bowl.f[60][0]])
    if n0.y > 0:
        bowl.flip()
    r.node("lining", "root", (0, 0, 0), [bowl])
    r.node("thread", "root", (0, 0, .92), [
        htube([(0, 0, .80), (0, 0, 1.10), (.01, 0, 1.45), (0, 0, 2.2)], [.20, .085, .045, .034], [SILK_D, SILK, SILK], n=9, seg=10, mat="silk"),
        tube([(0, 0, 2.1), (0, 0, 7), (0, 0, 15)], [.034, .028, .012], "silk", SILK, n=6, seg=5, k=0),
        *[strand([(.30 * math.sin(a), -.28 * math.cos(a), .66), (.13 * math.sin(a + .4), -.13 * math.cos(a + .4), .98), (.03 * math.sin(a), -.03 * math.cos(a), 1.5)], .015) for a in (0.3, 1.7, 2.9, 4.1, 5.3)]])

    # the citizen from the city (city.py), folded up small; dimensions follow the original
    K, o = .92, V((0, -.02, -.50))
    at = lambda x, y, z: o + V((x, -z, y)) * K     # city.py axes (y up, z front) -> here
    hs = Surf(at(0, .755, 0), (.335 * K, .29 * K, .27 * K), .76, .76)
    head = [blob(hs, "ivory", 9),
            panel(hs, (0, -1, -.03), ell(.88, .60, 3.2, 34), .022, "visor", bev=.12, nr=3),
            tube([at(0, 1.0, .04), at(.02, 1.09, 0), at(.09, 1.085, -.03)], [.035, .032, .03], "gold", n=7, seg=6)]
    for sx in (1, -1):
        arc = [hs.at(V((sx * .40 + .24 * math.cos(t), -1, -.12 + .26 * math.sin(t))).normalized(), .032) for t in (PI * (.02 + .96 * i / 7) for i in range(8))]
        head += [tube(arc, [.034, .042, .034], "teal", n=7, seg=9, k=1),
                 lathe(at(sx * .30, .75, 0), (sx, 0, 0), [(0, -.02), (.112, -.02), (.112, .055), (.06, .07), (0, .07)], "gold", n=18),
                 lathe(at(sx * .30, .75, 0), (sx, 0, 0), [(0, .06), (.055, .06), (.055, .078), (0, .085)], "teal", n=12)]
    r.node("bot", "root", at(0, .30, 0), [
        ball(at(0, .365, 0), (.185 * K, .155 * K, .185 * K), "ivory", 6), torus(at(0, .50, 0), Z, .10 * K, .035, "gold", n=16, m=6),
        lathe(at(0, .385, .125), (0, -1, 0), [(0, -.02), (.062, -.02), (.055, .03), (0, .036)], "teal", n=14)])
    r.node("head", "bot", at(0, .52, 0), head)
    pv = at(.185, .44, 0)
    r.pair("arm*", "bot", pv, [ball(pv, .056, "ivory", 4), tube([pv, pv + V((.085, -.02, -.12)), pv + V((.18, -.05, -.21))], [.043, .048], "ivory", n=8, seg=5), ball(pv + V((.19, -.05, -.23)), .066, "ivory", 4)], side=1)
    lg = at(.10, .26, 0)
    r.pair("leg*", "bot", lg, [tube([lg, at(.11, .12, 0)], [.055, .05], "joint", n=8, seg=3), ball(at(.115, .065, .03), (.08, .11, .062), "ivory", 4)], side=1)
    r.build(.30, ao_tint=(.52, .48, .66), grad=.9)


# ---------------------------------------------------------------- THE WEAVER
def weaver():
    """11 m from foot to foot. Origin = waist; abdomen above, face below and in front, so both are seen from the road."""
    r = Rig2("weaver", .64)
    r.node("root", None, (0, 0, 0))
    ts = Surf((0, -.15, -.35), (1.05, 1.0, .72), .9, .9)
    r.node("body", "root", (0, 0, 0), [
        paint(blob(ts, "hide", 10), [PL_K, PL_D, PL], up_(-1.1, .4)),
        tube([(0, .10, -.1), (0, .30, .45)], [.55, .48], "hide", PL_K, n=14, seg=4),
        *[ball((sx * x, y, -.38), .34, "hide", 6, PL_D) for sx in (1, -1) for x, y in ((.86, -.72), (1.02, -.22), (1.0, .28), (.80, .66))]])

    # abdomen: a great egg, silk diamond on the side that faces the road
    ab = Surf((0, .55, 2.15), (1.78, 1.55, 1.95), .97, .97, lambda p: (p.x * (1 - .13 * p.z), p.y * (1 - .10 * p.z), p.z))
    F = V((0, -1, .06))
    abd = [paint(blob(ab, "hide", 13), [PL_K, PL_D, PL, PL], up_(.2, 4.1)),
           paint(panel(ab, F, diamond(.66, .92), .05, "hide", bev=.07, nr=4), [SILK_D, SILK, SILK_L], up_(.7, 3.6)),
           panel(ab, F, diamond(.52, .74), .075, "hide", PL_K, bev=.08, nr=3),
           paint(panel(ab, F, diamond(.36, .52), .10, "hide", bev=.1, nr=3), [SILK_D, SILK, SILK_L], up_(1.2, 3.1)),
           panel(ab, F, diamond(.20, .30), .16, "bioGlow", bev=.22, nr=2, dome=.07)]
    for sx in (1, -1):
        for x, z, a, b, rt in ((.86, .62, .30, .075, 48), (.98, -.42, .30, .075, -46), (1.65, .75, .26, .06, 56), (1.75, .1, .30, .06, 86), (1.65, -.55, .24, .06, -58)):
            abd.append(paint(panel(ab, (sx * x, -1, z), ell(a, b, 2.4, 22, rot=sx * -rt), .045, "hide", bev=.3, nr=2), [SILK_D, SILK], up_(.8, 3.4)))
        for y in (.1, .8):
            abd.append(panel(ab, (sx, y, 0), ell(.17, .17, 2, 18), .05, "hide", SILK_D, bev=.3, nr=2))
    top = V((0, .55, 4.02))
    abd += [htube([top + V((0, 0, -.12)), top + V((0, 0, .18)), top + V((0, 0, .5))], [.46, .30, .12], [PL, SILK_D, SILK], n=14, seg=6),
            torus(top + V((0, 0, .10)), Z, .36, .07, "gold", n=24, m=7)]
    r.node("abdomen", "body", (0, .30, .45), abd)
    r.node("thread", "root", top + V((0, 0, .35)), [
        htube([top + V((0, 0, .2)), top + V((0, 0, .8)), top + V((0, 0, 2))], [.13, .085, .07], [SILK_L, SILK, SILK], n=9, seg=6, mat="silk"),
        tube([top + V((0, 0, 1.9)), top + V((0, 0, 10)), top + V((0, 0, 22))], [.07, .06, .035], "silk", SILK, n=7, seg=6, k=0)])

    # head: wide friendly-wicked mask, two lamps for eyes and four little ones
    hc = V((0, -1.35, -.62))
    hs = Surf(hc, (1.36, 1.02, 1.02), .9, .9, lambda p: (p.x * (1 + .16 * p.z), p.y, p.z))
    head = [paint(blob(hs, "hide", 14), [PL_D, PL, PL_L], up_(-1.6, .5)),
            tube([(0, -.9, -.45), (0, -.3, -.3)], [.72, .68], "hide", PL_K, n=14, seg=3),
            # silk mask line down the brow, throat
            paint(panel(hs, (0, -1, .62), diamond(.15, .42), .05, "hide", bev=.2, nr=2), [SILK_D, SILK_L], up_(-.4, .4)),
            panel(hs, (0, -1, -.78), ell(.40, .20, 2.3, 26), .02, "ink", bev=.12, nr=2)]
    for sx in (1, -1):
        head += big_eye(hs, (sx * .47, -1, .02), .37, (-sx * .06, -.06), .11)
        for d, a in (((sx * 1.22, -1, .40), .125), ((sx * 1.42, -1, -.12), .095), ((sx * .98, -1, .92), .09)):
            head += [panel(hs, d, ell(a * 1.3, a * 1.3, 2, 18), .03, "ink", bev=.15, nr=1), panel(hs, d, ell(a, a, 2, 18), .06, "eye", bev=.2, nr=2, dome=.05)]
        head += [paint(panel(hs, (sx * .80, -1, -.55), ell(.26, .07, 2.4, 20, rot=sx * 34), .045, "hide", bev=.3, nr=2), [SILK_D, SILK], up_(-1.3, -.7))]
    # little brass crown, worn a bit back
    cc = V((0, -1.18, .30))
    cr = [lathe(cc, (0, -.12, 1), [(.50, -.02), (.62, 0), (.64, .16), (.60, .20), (.50, .16)], "gold", n=30)]
    cr[0] = torus(cc + V((0, 0, .09)), (0, -.12, 1), .60, .085, "gold", n=30, m=8, sq=1.3)
    for i in range(7):
        a = 2 * PI * i / 7
        e = V((math.sin(a), -math.cos(a), 0))
        h = .72 if i == 0 else .50
        p0 = cc + e * .60 + V((0, 0, .10 - .07 * e.y * 0))
        cr += [htube([p0, p0 + e * .08 + V((0, 0, h * .5)), p0 + e * .12 + V((0, 0, h))], [.13, .10, .02], [(1, 1, 1), (1, 1, 1)], n=9, seg=6, mat="gold"), ball(p0 + e * .13 + V((0, 0, h + .02)), .07, "gold", 4)]
    cr.append(ball(cc + V((0, -.70, .14)), (.12, .08, .15), "bioGlow", 5))
    r.node("head", "body", (0, -.75, -.42), head)
    r.node("crown", "head", cc, cr)
    # brows: the whole expression
    for sfx, sx in (("L", 1), ("R", -1)):
        c0 = hs.at(V((sx * .48, -1, .52)).normalized(), .08)
        b = [hs.at(V((sx * u, -1, z)).normalized(), h) for u, z, h in ((.10, .24, .14), (.34, .46, .20), (.66, .66, .20), (1.02, .74, .10))]
        r.node("brow" + sfx, "head", c0, [htube(b, [.09, .17, .15, .03], [PL_K, PL_D, PL], n=11, seg=11)])
    # chelicerae: two plump jaws with ivory fangs
    j0 = V((.30, -2.02, -1.22))
    r.pair("jaw*", "head", j0, [
        htube([j0 + V((0, .10, .12)), j0 + V((.10, -.16, -.10)), j0 + V((.10, -.20, -.44))], [.25, .30, .21], [PL_D, PL, PL_L], n=13, seg=8),
        torus(j0 + V((.10, -.20, -.40)), (0, .1, 1), .21, .05, "hide", SILK, n=20, m=6),
        htube([j0 + V((.10, -.20, -.46)), j0 + V((.08, -.26, -.80)), j0 + V((-.14, -.24, -1.06))], [.15, .12, .012], [SILK_D, SILK_L, SILK_L], n=11, seg=8)], side=1)
    m = V((0, -2.35, -1.45))
    r.node("muzzle", "head", m)
    r.node("spit", "head", m, [ball(m, .34, "bioGlow", 7)])       # grows while she charges

    # legs: hip -> knee -> toe; thick thighs, silk cuffs, long needles
    LEGS = [  # hip, knee, toe
        ((.98, -.24, -.30), (3.05, -.95, 1.75), (5.30, -1.30, -4.70)),
        ((.98, .26, -.30), (3.35, .55, 2.15), (5.75, .70, -4.90)),
        ((.78, .64, -.28), (2.75, 1.75, 2.35), (5.05, 2.70, -4.60))]
    for i, (h, k, t) in enumerate(LEGS, 2):
        h, k, t = V(h), V(k), V(t)
        d, s = k - h, t - k
        r.pair(f"leg*{i}", "body", h, [
            htube([h, h + d * .35 + V((0, 0, .14)), h + d * .75 + V((0, 0, .08)), k], [.34, .46, .37, .30], [PL_K, PL_D, PL, PL], n=12, seg=12),
            torus(h + d * .40 + V((0, 0, .10)), d, .445, .065, "hide", SILK, n=20, m=6), torus(h + d * .74 + V((0, 0, .06)), d, .375, .06, "hide", SILK, n=18, m=6),
            ball(k, .40, "hide", 6, PL_K), tube([k + V((0, .05, .2)), k + V((.10, .12, .95))], [.17, .01], "hide", SILK_D, n=8, seg=4)], side=1)
        r.pair(f"shin*{i}", f"leg*{i}", k, [
            htube([k, k + s * .22 + V((.22, 0, .1)), k + s * .60 + V((.16, 0, 0)), t], [.33, .34, .24, .035], [PL, PL, PL_D, SILK_D, SILK_L], n=11, seg=16),
            *[tube([k + s * u + V((.20, 0, .05)), k + s * (u - .035) + V((.62 - .25 * u, 0, .10))], [.13, .008], "hide", SILK, n=7, seg=3) for u in (.30, .50, .66)],
            torus(k + s * .20 + V((.19, 0, .08)), s, .335, .06, "hide", SILK, n=18, m=6), torus(k + s * .42 + V((.20, 0, .03)), s, .295, .055, "hide", SILK, n=16, m=6)], side=1)
        r.pair(f"toe*{i}", f"shin*{i}", t, None, side=1)
    # arms (first pair): stout, ending in a three-fingered claw
    h, k, t = V((.82, -.70, -.30)), V((2.35, -1.55, .75)), V((2.75, -3.05, -1.05))
    d, s = k - h, t - k
    r.pair("leg*1", "body", h, [
        htube([h, h + d * .4 + V((0, 0, .12)), k], [.28, .34, .26], [PL_K, PL_D, PL], n=12, seg=9),
        torus(h + d * .55 + V((0, 0, .09)), d, .325, .055, "hide", SILK, n=20, m=6), ball(k, .31, "hide", 6, PL_K)], side=1)
    r.pair("shin*1", "leg*1", k, [
        htube([k, k + s * .5 + V((.10, 0, .10)), t], [.26, .30, .30], [PL, PL_D, PL], n=12, seg=9),
        torus(k + s * .62 + V((.08, 0, .08)), s, .31, .055, "hide", SILK, n=20, m=6), ball(t, .36, "hide", 7, PL_K)], side=1)
    r.pair("toe*1", "shin*1", t, None, side=1)
    TL = [PL_D, PL_L, SILK, SILK_L]
    r.pair("fing*", "shin*1", t, [
        htube([t + V((x * .5, -.10, z * .5)), t + V((x, -.62, z)), t + V((x * .75, -1.10, z * .4 - .10)), t + V((x * .2, -1.32, -.42))], [.20, .21, .14, .012], TL, n=11, seg=11) for x, z in ((-.34, .28), (.34, .28))], side=1)
    r.pair("thumb*", "shin*1", t, [htube([t + V((0, -.08, -.20)), t + V((.02, -.45, -.62)), t + V((0, -.95, -.78)), t + V((0, -1.18, -.48))], [.20, .20, .13, .012], TL, n=11, seg=11)], side=1)
    r.build(.75, ao_tint=(.46, .34, .56), grad=.86)


ALL2 = {"weaver": weaver, "hopper": hopper, "cocoon": cocoon}
if __name__ == "__main__":
    want = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else list(ALL2)
    for k in want:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        ALL2[k]()
