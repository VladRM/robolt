"""ROBOLT chapter 4: the Smith (boss) -> public/models/smith.glb

    blender -b -P blender/smith.py [-- OUTDIR]

Same tools and conventions as hornet.py: identity rest rotations, node origin = joint, faces -Y, colour and AO in COLOR_0.
A stag beetle as wide as the road and a master of his trade: ivory tongs for horns, a furnace for a belly, a leather apron,
a hammer for a right hand. Origin = chest.

Damage: plateIntact* / plateGrate are what you see; plateCracked* / plateGrateBroken lie wholly inside them, so nothing has
to be hidden at the start. Hide the intact one to show the damage.
"""
import bpy, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import characters as C
from characters import *
from weaver import Rig2, up_, diamond
from hornet import cross_eye, sickle, PL_K, PL_D, PL, PL_L, IV_D, IV, IV_L, W1, AO

C.MATS.update({"bioGlow": ("#FF2EC0", 0, .3, .95, 1), "fire": ("#FF7A1C", 0, .5, 1.5, 1), "iron": ("#565B74", .35, .36, 0, 1)})
LE_D, LE, LE_L, SOOT, PL_H = (tuple(lin(h)) for h in (
    "#5E3830", "#925C40", "#C08A5C", "#5E4038", "#C79CC0"))
BURNT = (.20, .13, .16)     # tint on brass: metal that lives next to the fire


class Alone(str):
    """name of a node that shades only itself in Rig.build (the rule written there for palm*): damage states share their place"""
    def startswith(s, p, *a):
        return p == "palm" or str.startswith(s, p, *a)


# ---------------------------------------------------------------- tools
def bead(pts, nrm, r, mat, tint=1, m=5, sq=1):
    """closed cord along pts; nrm = matching surface normals"""
    n, v = len(pts), []
    for i in range(n):
        t = (pts[(i + 1) % n] - pts[i - 1]).normalized()
        a = (nrm[i] - t * nrm[i].dot(t)).normalized()
        b = t.cross(a)
        v += [pts[i] + a * (r * sq * math.cos(q)) + b * (r * math.sin(q)) for q in (2 * PI * j / m for j in range(m))]
    f = [(i * m + j, (i + 1) % n * m + j, (i + 1) % n * m + (j + 1) % m, i * m + (j + 1) % m) for i in range(n) for j in range(m)]
    p = Part(v, f, mat, tint)
    q = p.f[0]                                   # a cord is no star around its middle: orient by its own core
    if (p.v[q[1]] - p.v[q[0]]).cross(p.v[q[2]] - p.v[q[0]]).dot(sum((p.v[i] for i in q), V()) / 4 - (pts[0] + pts[1]) / 2) < 0:
        p.flip()
    return p


def around(s, d, out, h, k=1):
    """points and normals of a panel's outline"""
    t, b, d = frame(d)
    out = resample(list(out), seg_(len(out), 12), True)
    c = sum(out, V((0, 0))) / len(out)
    dirs = []
    for q in out:
        q = c + (q - c) * k
        a = max(1e-6, q.length)
        dirs.append(d * math.cos(a) + (t * q.x + b * q.y) * (math.sin(a) / a))
    return [s.at(e, h) for e in dirs], [s.nrm(e) for e in dirs]


def armour(s, d, out, h, stops, lo, hi, trim="gold", tint=1, r=.05, bev=.10, nr=3, dome=.02):
    """painted plate with a rolled edge: the look of everything he wears"""
    return [paint(panel(s, d, out, h, "hide", bev=bev, nr=nr, dome=dome), stops, up_(lo, hi)), bead(*around(s, d, out, h * .72, .985), r, trim, tint, 5 if trim == "gold" else 4)]


def stud(p, n, r, mat="gold", tint=1):
    """rivet: a dome without a bottom, 32 triangles"""
    x, y, n = frame(n)
    row = lambda a, h: [p + (x * math.cos(q) + y * math.sin(q)) * (r * a) + n * (r * h) for q in (2 * PI * i / 8 for i in range(8))]
    return rings([row(1, -.15), row(.78, .5)], mat, tint, tip1=p + n * r * .72, ref=p - n * r)


def studs(s, d, out, h, at_, r, k=.8, mat="gold", tint=1):
    """rivets on a plate, at fractions of its outline"""
    p, n = around(s, d, out, h, k)
    return [stud(p[int(a * len(p)) % len(p)], n[int(a * len(p)) % len(p)], r, mat, tint) for a in at_]


def horn(pts, rad, stops, n=12, seg=30, ring=7, upto=.6, deep=.09, groove=IV_D, flat=1):
    """ivory with growth rings near the root, smooth and worn towards the tip"""
    N = seg_(seg, 8)
    u = lambda i: i / (N - 1)
    amp = lambda t: max(0, 1 - t / upto) ** .5 if t < upto else 0
    saw = lambda t: (t * ring / upto) % 1                        # each ring swells, then steps back
    p = tube(pts, [(rad[min(int(u(i) * (len(rad) - 1)), len(rad) - 2)] * (1 - (u(i) * (len(rad) - 1)) % 1 if u(i) < 1 else 0)
                    + rad[min(int(u(i) * (len(rad) - 1)) + 1, len(rad) - 1)] * ((u(i) * (len(rad) - 1)) % 1 if u(i) < 1 else 1)) * (1 + deep * amp(u(i)) * (saw(u(i)) * 2 - 1))
                   for i in range(N)], "hide", 1, n, seg, flat)
    m, vt = seg_(n, 6), []
    for i in range(N + 2):
        t = u(min(N - 1, max(0, i - 1)))
        g = amp(t) * max(0, 1 - saw(t) * 2.6)
        c = ramp(stops, t)
        vt += [tuple(a + (b - a) * min(1, g * .8) for a, b in zip(c, groove))] * m
    p.vt = vt + [vt[0], vt[-1]]
    return p


def prism(o, ax, ex, ey, a, b, c, rows, mat, tint=1, cap=(True, True)):
    """chamfered bar along ax; rows = (distance, scale). Every edge is a tight bevel, so the big faces stay flat."""
    cor = [V(q) for q in ((a, -(b - c)), (a, b - c), (a - c, b), (-(a - c), b), (-a, b - c), (-a, -(b - c)), (-(a - c), -b), (a - c, -b))]
    sec = [p for i in range(8) for p in (cor[i].lerp(cor[(i + 1) % 8], .09), cor[i].lerp(cor[(i + 1) % 8], .91))]
    R = [[o + ax * s + ex * (q.x * k) + ey * (q.y * k) for q in sec] for s, k in rows]
    return rings(R, mat, tint, tip0=o + ax * rows[0][0], tip1=o + ax * rows[-1][0], ref=o + ax * ((rows[0][0] + rows[-1][0]) / 2))


def inlay(out, o, ex, ey, h, mat, tint=1, bev=.12):
    """flat boss without a back, for things set into a face"""
    ex, ey = V(ex).normalized(), V(ey).normalized()
    ez, c = ex.cross(ey).normalized(), sum(out, V((0, 0))) / len(out)
    row = lambda k, z: [o + ex * (c.x + (p.x - c.x) * k) + ey * (c.y + (p.y - c.y) * k) + ez * z for p in out]
    return rings([row(1, -.03), row(1, h * .7), row(1 - bev, h)], mat, tint, tip1=o + ex * c.x + ey * c.y + ez * h, ref=o - ez)


def lozenge(a, b):
    return [V((x * a, y * b)) for x, y in ((0, 1), (-.5, .5), (-1, 0), (-.5, -.5), (0, -1), (.5, -.5), (1, 0), (.5, .5))]


def slot(o, ex, ey, a, b, rot, mat="fire", p=4):
    """glowing inlay in a dark bed"""
    return [inlay(ell(a + .05, b + .05, p, 10, rot=rot), o, ex, ey, .025, "ink"), inlay(ell(a, b, p, 10, rot=rot), o, ex, ey, .05, mat)]


# ---------------------------------------------------------------- THE SMITH
def smith():
    r = Rig2("smith", .625)
    r.node("root", None, (0, 0, 0))
    ts = Surf((0, .10, 0), (1.95, 1.45, 1.55), .82, .86, lambda p: (p.x * (1 + .13 * p.z), p.y, p.z))
    body = [paint(blob(ts, "hide", 13), [PL_K, PL_K, PL_D, PL], up_(-1.6, 1.5))]
    # flanks: three overlapping shells a side, each with a pale lip
    for sx in (1, -1):
        for z, hh, k in ((-.42, .07, .9), (.22, .12, 1)):
            body += armour(ts, (sx * 1, -.12, z), ell(.62 * k, .36, 2.4, 36, rot=sx * 6), hh, [PL_D, PL, PL_L], z * 1.5 - .55, z * 1.5 + .45, "hide", PL_H, .036, nr=2)

    # apron: a leather bib round the furnace, straps over the shoulders
    n = V((0, -1, -.20)).normalized()
    c = ts.at(n)
    x, y, _ = frame(n)
    bib = poly([(-.50, .86), (.50, .86), (.80, .42), (.86, -.12), (.74, -.62), (.40, -.80), (-.40, -.80), (-.74, -.62), (-.86, -.12), (-.80, .42)], 44, 2)
    body += [paint(panel(ts, n, bib, .10, "hide", bev=.08, nr=2), [LE_D, LE, LE_L], up_(-1.3, 1.1)), bead(*around(ts, n, bib, .08), .05, "gold", .9)]
    for sx in (1, -1):
        st = [ts.at(V((sx * a, -b, z)), h) for a, b, z, h in ((.62, 1, .50, .05), (.74, .85, .86, .10), (.72, .45, 1.2, .10), (.66, -.1, 1.3, .06))]
        body += [htube(st, [.17, .17], [LE_D, LE, LE_L, LE], n=8, seg=9, sq=1, up=X), stud(ts.at(V((sx * .66, -1, .62)), .19), V((sx * .5, -.8, .5)), .12)]

    # the furnace: brass collar burnt towards the fire, iron lip, hinges on one side and a latch on the other
    q_ = lambda a, R, h: c + (x * math.cos(a) + y * math.sin(a)) * R + n * h
    rad = lambda p: ((p - c) - n * (p - c).dot(n)).length
    collar = lathe(c - n * .25, n, [(0, 0), (1.08, 0), (1.17, .22), (1.17, .36), (1.10, .46), (.98, .49), (.90, .43), (.88, .20), (0, .20)], "gold", n=32)
    body += [paint(collar, [BURNT, BURNT, (.62, .42, .32), W1, W1], lambda p: (rad(p) - .84) / .32),
             torus(c + n * .225, n, .90, .05, "iron", .55, n=30, m=5),
             lathe(c - n * .02, n, [(0, 0), (.90, 0), (.86, .08), (.62, .17), (.30, .21), (0, .22)], "fire", n=24, k=0)]
    body += [stud(q_(2 * PI * (i + .5) / 12, 1.055, .26), n, .06, "gold", .85) for i in range(12)]
    for a in (-.42, .42):       # hinges, his left
        o = q_(a, 1.18, .16)
        e = (x * math.cos(a) + y * math.sin(a))
        body += [lathe(o - y * .17, y, [(0, 0), (.10, 0), (.10, .34), (0, .34)], "iron", n=12, k=0),
                 inlay(ell(.27, .10, 3, 14), o + e * .16 - n * .04, e, n.cross(e), .05, "iron", .8, .2), stud(o + e * .28, n, .05)]
    o = q_(PI, 1.13, .22)
    body += [inlay(ell(.20, .13, 3, 14), o, x, y, .07, "iron", .8, .2), tube([o + n * .06, o + n * .15 - y * .06, o + n * .16 - y * .30], [.045, .055], "gold", n=7, seg=5)]

    # pipes: from the collar over the shoulders to the chimneys, and a pair round the waist
    for sx in (1, -1):
        pp = [q_(PI / 2 - sx * .80, 1.02, .10), ts.at(V((sx * .86, -1, .58)), .20), ts.at(V((sx * .95, -.35, 1.05)), .20), V((sx * 1.30, .62, 1.52)), V((sx * 1.42, .92, 1.36))]
        body += [tube(pp, [.125, .125], "gold", .82, n=9, seg=14), torus(pp[1] + (pp[2] - pp[1]) * .12, pp[2] - pp[0], .135, .045, "iron", n=16, m=6)]
        pp = [q_(PI / 2 - sx * 1.92, 1.02, .06), ts.at(V((sx * 1.0, -.95, -.62)), .16), ts.at(V((sx * 1, -.1, -.55)), .16), ts.at(V((sx * .9, .8, -.3)), .10)]
        body.append(tube(pp, [.085, .085], "iron", .9, n=8, seg=12))

        # chimneys: iron stacks with brass feet and crowns; they stand clear of the horns
        o, d = V((sx * 1.36, .92, 1.0)), V((sx * .46, .12, 1)).normalized()
        cap = lathe(o + d * 1.50, d, [(.33, -.06), (.46, .02), (.48, .24), (.40, .30), (.31, .26), (.29, .10)], "gold", n=20)
        body += [lathe(o, d, [(0, 0), (.46, 0), (.46, .42), (.37, .50), (.33, .56), (0, .56)], "gold", .8, n=20),
                 lathe(o, d, [(0, .4), (.33, .4), *[(.33 - .03 * i / 5, .5 + i * .2) for i in range(6)], (0, 1.55)], "iron", n=18, k=0),
                 torus(o + d * 1.02, d, .32, .045, "gold", n=20, m=6),
                 paint(cap, [BURNT, (.7, .5, .4), W1], lambda p, o=o, d=d: (((p - o) - d * (p - o).dot(d)).length - .28) / .16), lathe(o + d * 1.50, d, [(0, 0), (.32, 0), (.30, .13), (0, .17)], "fire", n=16)]
        # wing cases, folded
        bs = Surf((0, .55, .25), (1.85, 1.45, 1.55), .9, .9)
        case = [V((p.x * -sx, p.y)) for p in poly([(-.50, .80), (.20, .92), (.62, .50), (.66, -.10), (.10, -.86), (-.42, -1.10), (-.52, -.60)], 28, 2)]
        body.append(paint(panel(bs, (sx * .60, .85, .40), case, .14, "hide", bev=.10, nr=2), [PL_K, PL_D, PL], up_(-.9, 1.7)))
        for k in (.42, .80):
            body.append(htube([bs.at(V((sx * (k + .10 * (z - .2)), .85, z)), .15) for z in (1.15, .5, -.1, -.55)], [.02, .045, .045, .02], [PL_L, PL_L, PL], n=6, seg=7))

    body.append(crest(bs, -28, 78, lambda t: .20, .09, "gold", .8, n=14))      # the seam between the wing cases
    # belt
    body += [band(ts, -58, -42, .09, "hide", LE_D, 34), band(ts, -43, -40, .12, "gold", .9, 30), band(ts, -60, -57, .12, "gold", .75, 30)]
    r.node("body", "root", (0, 0, 0), body)
    for sfx, sx in (("L", 1), ("R", -1)):
        r.node("smoke" + sfx, "body", V((sx * 1.36, .92, 1.0)) + V((sx * .46, .12, 1)).normalized() * 1.80)
    r.node("muzzle", "body", c + n * .50)

    # the grille is a node of its own: whole, or burst in the middle
    def bars(rr, cut=0):
        res = []
        for i in (-1, 0, 1):
            w = math.sqrt(.92 ** 2 - (i * .42) ** 2)
            a, m_, b = c + x * -w + y * (i * .42) + n * .22, c + n * .46 + y * (i * .42 - .16), c + x * w + y * (i * .42) + n * .22
            full = resample(chaikin([a, m_, b], 2), 21)
            if cut:
                k0, k1 = ((7, 15), (5, 13), (8, 17))[i + 1]
                res += [tube(q, [rr, rr, rr * .6], "iron", .8, n=6, seg=4, k=0) for q in (full[:k0], full[k1:][::-1])]
            else:
                res += [tube(full, [rr, rr], "iron", n=8, seg=10, k=0), stud(full[1] + n * .05, n, .09), stud(full[-2] + n * .05, n, .09)]
        return res
    r.node("plateGrate", "body", (0, 0, 0), bars(.075))
    r.node(Alone("plateGrateBroken"), "body", (0, 0, 0), bars(.055, 1))

    # apron flap and two tassets: they hang from the belt and may swing
    ap = V((0, -1.10, -1.16))
    ez = V((0, .10, 1)).normalized()
    fl = poly([(-.46, .06), (.46, .06), (.52, -.55), (.34, -.98), (0, -1.22), (-.34, -.98), (-.52, -.55)], 34, 1)
    at = lambda p, h: ap + X * p.x + ez * p.y - V((0, 1, 0)) * h
    flap = [paint(plate(fl, ap, X, ez, .11, "hide", bev=.08, nr=3, puff=.03), [LE_D, LE, LE_L], up_(-2.4, -1.1)), bead([at(p * .97, 0) for p in fl], [-Y] * 34, .05, "gold", .95, sq=1.3),
            inlay(lozenge(.23, .37), at(V((0, -.54)), .07), X, ez, .04, "ink"), inlay(lozenge(.14, .25), at(V((0, -.54)), .07), X, ez, .08, "bioGlow", bev=.3)]
    for sx in (1, -1):
        o, ex = V((sx * .74, -.98, -1.18)), V((1, sx * .45, sx * .06)).normalized()
        ts_ = poly([(-.27, .05), (.27, .05), (.27, -.50), (0, -.76), (-.27, -.50)], 26, 1)
        ey = ez - ex * ez.dot(ex)
        flap += [paint(plate(ts_, o, ex, ey, .09, "hide", bev=.1, nr=2, puff=.03), [PL_D, PL, PL_L], up_(-1.95, -1.15)),
                 bead([o + ex * p.x * .97 + ey * p.y * .97 for p in ts_], [ex.cross(ey)] * 26, .04, "gold", .8, sq=1.3), stud(o + ey * -.12 + V((0, -.05, 0)), -Y, .07)]
    r.node("apron", "body", ap, flap)

    # ------------------------------------------------ head: low between the shoulders, a helm of ivory over a scowl
    hc = V((0, -1.28, 1.42))
    hs = Surf(hc, (1.12, .86, .78), .86, .9, lambda p: (p.x * (1 + .14 * p.z), p.y, p.z))
    helm = poly([(-1.02, .02), (-.80, .44), (0, .56), (.80, .44), (1.02, .02), (.56, -.10), (.16, -.40), (0, -.46), (-.16, -.40), (-.56, -.10)], 48, 2)
    head = [paint(blob(hs, "hide", 13), [PL_K, PL_D, PL], up_(.7, 2.2)), tube([(0, -.4, 1.0), (0, -1.0, 1.25)], [.8, .7], "hide", PL_K, n=14, seg=4),
            torus((0, -.72, 1.06), (0, -.55, .45), .86, .11, "gold", .8, n=30, m=7),
            *armour(hs, (0, -1, .98), helm, .12, [IV_D, IV, IV_L], 1.55, 2.25, "gold", 1, .045, nr=4),
            # brass keel down the forehead, ending as a nose
            crest(hs, 96, 176, lambda t: .15 + .10 * math.sin(PI * min(1, t * 1.1)), .115, "gold", n=18),
            panel(hs, (0, -1, -.46), ell(.70, .24, 2.6, 34), .02, "ink", bev=.1, nr=2)]
    for sx in (1, -1):
        eye = cross_eye(hs, sx, (.47, -1, .06), .45, .31, 20, .085)
        eye[-1].mat, eye[-1].tint = "hide", (1, .93, 1)          # the glint without an eighth material
        eye[2] = panel(hs, (sx * .47, -1, .06), ell(.078, .20, 2, 16, -sx * .05, .02), .15, "ink", bev=.25, nr=1, dome=.013)     # a wider slit: it has to survive the bloom
        head += eye
        head += armour(hs, (sx * 1.7, -1, -.32), ell(.22, .32, 2.6, 24, rot=sx * 14), .08, [PL_D, PL_L], .9, 1.6, "hide", PL_H, .03, nr=2)
        head += studs(hs, (0, -1, .98), helm, .13, (.12,) if sx > 0 else (.40,), .06, .84)
    r.node("head", "body", (0, -.75, 1.1), head)
    for sfx, sx in (("L", 1), ("R", -1)):     # brows: the whole expression
        c0 = hs.at(V((sx * .5, -1, .42)).normalized(), .08)
        b = [hs.at(V((sx * u, -1, z)).normalized(), h) for u, z, h in ((.05, .0, .10), (.24, .27, .22), (.60, .54, .25), (1.02, .72, .17), (1.50, .82, .02))]
        r.node("brow" + sfx, "head", c0, [htube(b, [.08, .17, .19, .13, .02], [PL_K, PL_D, PL, PL_L], n=11, seg=13)])
    # underbite: a heavy iron jaw that opens, tusks standing up from it
    j0 = V((0, -.95, 1.02))
    js = Surf((0, -1.38, .77), (.98, .74, .33), .8, .85, lambda p: (p.x, p.y, p.z + .10 * abs(p.x) ** 2))
    jo = poly([(-.92, .20), (-.45, .13), (0, .10), (.45, .13), (.92, .20), (.80, -.16), (.36, -.30), (-.36, -.30), (-.80, -.16)], 40, 2)
    jaw = [blob(js, "hide", 7, PL_K), panel(js, (0, -1, .02), jo, .10, "iron", bev=.12, nr=3), bead(*around(js, (0, -1, .02), jo, .075), .042, "gold")]
    jaw += [stud(js.at(V((u, -1, -.05)), .11), V((u, -1, 0)), .062) for u in (-.75, -.25, .25, .75)]
    for sx in (1, -1):
        for u, L, rr in ((1.02, .56, .15), (.30, .17, .10)):
            p = js.at(V((sx * u, -1, .20)).normalized(), .02)
            jaw.append(horn([p - Z * .10, p + V((sx * L * .22, -.12, L * .45)), p + V((sx * L * .16, -.06, L))], [rr, rr * .95, .012], [IV_D, IV, IV_L, IV_L], n=10, seg=9, ring=1, deep=0))
    r.node("jaw", "head", j0, jaw)

    # stag horns, shaped like a pair of smith's tongs: they close over his head
    r.pair("horn*", "head", (.72, -1.30, 1.98), [
        ball((.74, -1.30, 1.95), .34, "hide", 6, PL_D), torus((.86, -1.32, 2.06), (.8, 0, .6), .30, .075, "gold", n=24, m=7),
        horn([(.74, -1.30, 1.95), (1.42, -1.38, 2.30), (1.86, -1.50, 2.95), (1.62, -1.62, 3.62), (.92, -1.72, 3.98), (.40, -1.78, 3.86)], [.29, .32, .30, .25, .17, .03], [LE, IV_D, IV, IV, IV_L, IV_L, IV_L], n=14, seg=48, ring=5, upto=.62, groove=LE_D, deep=.12),
        horn([(1.74, -1.48, 3.02), (1.30, -1.56, 3.02), (.96, -1.62, 3.26)], [.18, .14, .012], [IV, IV_L, IV_L], n=10, seg=9, ring=1, deep=0),
        horn([(1.62, -1.60, 3.46), (1.92, -1.62, 3.80), (1.92, -1.64, 4.16)], [.17, .12, .012], [IV, IV_L, IV_L], n=10, seg=8, ring=1, deep=0)], side=1)

    # ------------------------------------------------ shoulders and arms
    s0, e = V((1.95, -.10, .72)), V((3.05, -.45, -.55))
    da = (e - s0).normalized()
    ps = Surf(s0 + V((.20, -.02, .12)), (.88, .92, .74), .85, .9)
    p2 = Surf(s0 + V((.38, -.08, -.10)), (.74, .82, .72), .9, .9)
    arm = [ball(s0, .62, "hide", 6, PL_D),
           htube([s0 + V((.1, 0, -.05)), s0 + V((.75, -.10, -.45)), e], [.46, .50, .38], [PL_K, PL_D, PL], n=13, seg=8), ball(e, .44, "hide", 7, PL_K),
           *armour(p2, (.85, -.55, .22), ell(.98, .80, 3, 32), .09, [PL_D, PL, PL_L], .0, 1.0, "hide", PL_H, .045, nr=2),
           # elbow cop
           lathe(e + V((.22, -.12, -.10)), (.8, -.5, -.35), [(0, 0), (.34, 0), (.32, .14), (.20, .24), (0, .26)], "iron", n=18), stud(e + V((.22, -.12, -.10)) + V((.8, -.5, -.35)).normalized() * .25, V((.8, -.5, -.35)), .11)]
    r.pair("arm*", "body", s0, arm, side=1)
    pd, po = (.50, -.30, 1), ell(1.14, 1.02, 2.8, 40)
    r.pair("plateIntact*", "arm*", s0, [
        *armour(ps, pd, po, .17, [IV_D, IV, IV_L], .6, 1.7, "gold", 1, .075, nr=4), *studs(ps, pd, po, .185, [(i + .5) / 9 for i in range(9)], .07, .84),
        horn([ps.at(V((.95, -.30, .72)), .08), ps.at(V((1.0, -.32, .85)), .42), ps.at(V((.86, -.34, 1.0)), .86)], [.20, .17, .015], [IV_D, IV, IV_L], n=10, seg=9, ring=1, deep=0),
        torus(ps.at(V((.95, -.30, .72)), .19), ps.nrm(V((.95, -.30, .72))), .20, .05, "gold", n=18, m=6)], side=1)
    # split in three with a bite out of the front edge; the swarm's light shows in the gaps
    def shard(pts):
        return paint(panel(ps, pd, poly(pts, 24, 1), .125, "hide", bev=.08, nr=2), [IV_D, IV, IV_L], up_(.6, 1.7))
    crk = [shard([(-1.0, .70), (-.30, .92), (-.16, .42), (-.34, .10), (-.12, -.25), (-.40, -.62), (-1.0, -.62)]),
           shard([(-.14, .94), (.70, .90), (1.0, .55), (.98, .16), (.45, .22), (.02, .02), (-.18, .16), (.0, .46)]),
           shard([(.12, -.10), (.50, .06), (1.0, -.02), (.86, -.52), (.55, -.40), (.36, -.66), (.0, -.42)]),
           panel(ps, pd, ell(.92, .78, 2.8, 30), .035, "bioGlow", bev=.1, nr=3)]
    for sfx, sg in (("L", 1), ("R", -1)):
        r.node(Alone("plateCracked" + sfx), "arm" + sfx, (s0.x * sg, s0.y, s0.z), crk if sg > 0 else mirror(crk))

    def forearm(a, w):
        """plum forearm in a flared ivory gauntlet"""
        d = (w - a).normalized()
        L = (w - a).length
        g = lathe(a + d * .28, d, [(.36, 0), (.47, .02), (.52, L * .30), (.60, L * .52), (.62, L * .60), (.50, L * .62), (.44, L * .5)], "hide", n=20)
        return [htube([a + d * .1, a + d * .6, w], [.40, .44, .40], [PL_D, PL_D, PL_K], n=12, seg=6), paint(g, [IV_D, IV, IV_L], lambda p: (p - a).dot(d) / L + .25 * (p - a).z),
                torus(a + d * .30, d, .46, .085, "gold", n=24, m=7), torus(a + d * (.28 + L * .60), d, .59, .075, "gold", n=26, m=7),
                *[stud(a + d * (.28 + L * .42) + (frame(d)[0] * math.cos(t) + frame(d)[1] * math.sin(t)) * .57, frame(d)[0] * math.cos(t) + frame(d)[1] * math.sin(t), .06) for t in (2 * PI * (i + .5) / 8 for i in range(8))]]

    # his right (screen left): a hammer the size of a door
    er, w0 = V((-e.x, e.y, e.z)), V((-3.10, -1.55, -.10))
    d = (w0 - er).normalized()
    r.node("foreR", "armR", er, [*forearm(er, w0), ball(w0 + d * .06, .42, "hide", 7, PL_D)])
    g = w0 + d * .30
    up = V((-.10, -.06, 1)).normalized()
    hx = V((1, -.12, .08)).normalized()
    hz = hx.cross(up).normalized()        # towards the road
    hy = hz.cross(hx)
    top = g + up * 2.25
    ham = [tube([g - up * 1.15, g + up * 1.7], [.17, .17], "iron", n=10, seg=16, k=0), lathe(g - up * 1.42, up, [(0, 0), (.20, .02), (.29, .16), (.24, .32), (.17, .36), (0, .36)], "gold", n=16),
           htube([g - up * .82, g + up * .82], [.205, .205], [LE_D, LE, LE_D], n=10, seg=9, k=0),
           *[torus(g + up * k, up, .205, .06, "gold", n=18, m=6) for k in (-.86, .86)], torus(g + up * 1.18, up, .18, .05, "gold", .8, n=16, m=6)]
    ham.append(lathe(top - up * .98, up, [(0, 0), (.24, 0), (.36, .20), (.36, .30), (0, .30)], "gold", .9, n=16))
    A = .80
    hd = lambda rows, m, t=1: prism(top, hx, hz, hy, A, A, A * .586, rows, m, t)     # a regular octagon
    ham += [hd([(-1.20 + 2.40 * i / 8, .90) for i in range(9)], "iron", .85),
            hd([(-.36, .88), (-.36, 1.0), (-.31, 1.05), (0, 1.05), (.31, 1.05), (.36, 1.0), (.36, .88)], "gold")]
    for s in (-1, 1):
        ax = [(1.10, .88), (1.10, 1.06), (1.16, 1.12), (1.30, 1.12), (1.44, 1.12), (1.50, 1.06), (1.50, .90)]
        ham += [hd([(s * u, k) for u, k in ax], "gold"), hd([(s * u, k) for u, k in ((1.46, .98), (1.60, .98), (1.70, .94), (1.78, .82))], "iron", 1),
                hd([(s * u, k) for u, k in ((1.74, .60), (1.795, .60))], "fire"), hd([(s * u, k) for u, k in ((1.76, .40), (1.81, .40), (1.83, .34))], "iron", .8)]
        # runes on the face he shows with the hammer at rest and on the one he shows with it raised; the front one strikes and has two plain bars
        for ez_ in ((hz + hy).normalized(), -hy):
            ey_ = ez_.cross(hx)
            o = top + ez_ * (A * .90) + hx * (s * .73)
            q = o - hx * (s * .05)
            ham += [*slot(q + ey_ * .13, hx, ey_, .22, .06, s * 36), *slot(q - ey_ * .13, hx, ey_, .22, .06, -s * 36), *slot(o + hx * (s * .25), hx, ey_, .055, .24, 0)]
    for ez_ in ((hz + hy).normalized(), -hy):
        o, ey_ = top + ez_ * (A * 1.05), ez_.cross(hx)
        ham += [inlay(lozenge(.27, .33), o, hx, ey_, .03, "ink"), inlay(lozenge(.18, .23), o, hx, ey_, .07, "fire", bev=.3)]
    for s in (-1, 1):
        ham += slot(top + hz * (A * .90) + hx * (s * .73), hx, hy, .26, .07, 0)
    # the fist turns with the haft
    sd = up.cross(d).normalized() * -1
    dd = up.cross(sd).normalized()
    if dd.dot(d) < 0:
        dd = -dd
    ring_ = lambda k, t, R: g + up * k + (sd * math.cos(t) + dd * math.sin(t)) * R
    for k in (-.33, 0, .33):
        ham += [htube([ring_(k, math.radians(a), R) for a, R in ((205, .42), (160, .42), (110, .37), (60, .34), (10, .33), (-30, .30))], [.13, .165, .16, .15, .13, .10], [PL_D, PL, PL_L, PL, PL_D], n=9, seg=9),
                stud(ring_(k, math.radians(150), .53), ring_(k, math.radians(150), 1) - ring_(k, 0, 0), .10)]
    ham.append(htube([ring_(.18, math.radians(-60), .40), ring_(.40, math.radians(-10), .40), ring_(.52, math.radians(50), .36)], [.17, .165, .10], [PL_D, PL, PL_L], n=10, seg=7))
    r.node("hammer", "foreR", w0, ham)
    r.node("anvilHit", "hammer", top + hz * (A * 1.10))
    r.node("hammerFace", "hammer", top + hx * 1.84)

    # his left (screen right): tongs
    wl = V((3.35, -1.60, -.65))
    d = (wl - e).normalized()
    o = wl + d * .25
    r.node("foreL", "armL", e, [*forearm(e, wl), ball(wl + d * .10, .40, "hide", 7, PL_K),
                                lathe(o, d, [(0, 0), (.27, 0), (.27, .36), (.20, .44), (0, .44)], "gold", n=16), stud(o + d * .43, d, .15, "iron")])
    for sfx, s in (("A", 1), ("B", -1)):
        P = [o + X * s * .22, o + V((s * .82, -.40, .16)), o + V((s * .98, -.95, .55)), o + V((s * .56, -1.42, 1.00)), o + V((s * .12, -1.60, 1.16))]
        teeth = [sickle([o + V((s * a, b, z)), o + V((s * (a - .16), b - .06, z + .03)), o + V((s * (a - .30), b - .10, z + .10))], .10, 5) for a, b, z in ((.72, -.86, .50), (.56, -1.14, .78))]
        r.node("tong" + sfx, "foreL", o, [ball(o + X * s * .22, .34, "hide", 6, PL_D), torus(o + V((s * .44, -.13, .04)), P[1] - P[0], .29, .065, "gold", n=20, m=6),
                                          horn(P, [.28, .32, .28, .18, .03], [LE, IV_D, IV, IV_L, IV_L, SOOT], n=12, seg=36, ring=4, upto=.62, groove=LE_D, deep=.13), *teeth])
    r.node("grip", "foreL", o + V((0, -1.45, 1.02)))

    # ------------------------------------------------ short bowed legs in greaves, hooked toes
    for i, (h, k, t) in enumerate((((1.15, -.50, -1.15), (2.05, -.95, -1.45), (1.75, -1.15, -2.75)), ((1.35, .55, -1.10), (2.45, .55, -1.35), (2.45, .45, -2.75))), 1):
        h, k, t = V(h), V(k), V(t)
        s = t - k
        leg = [htube([h, (h + k) / 2 + Z * .12, k], [.40, .42, .32], [PL_K, PL_D, PL], n=12, seg=8), ball(k, .38, "hide", 6, PL_K),
               htube([k + s * .1, (k + t) / 2 + V((.06, 0, 0)), t], [.31, .38, .36], [PL_D, PL_D, PL_K], n=12, seg=7),
               torus(t - s * .10, s, .38, .08, "gold", .9, n=22, m=6), ball(t + V((0, -.02, .02)), (.40, .40, .22), "hide", 6, PL_K)]
        gs = Surf(k + s * .50 + V((.05, -.02, 0)), (.44, .44, .72), .9, .95)
        out = poly([(-.66, .66), (0, 1.06), (.66, .66), (.62, -.10), (.36, -.86), (-.36, -.86), (-.62, -.10)], 32, 1)
        kd = V((.35, -1, .25)).normalized()
        if i == 1:
            leg += armour(gs, (.12, -1, .0), out, .08, [IV_D, IV, IV_L], -2.7, -1.6, "gold", 1, .045, nr=3)
            leg += [htube([gs.at(V((.12, -1, z)), h) for z, h in ((1.0, .10), (.35, .15), (-.35, .15), (-1.0, .09))], [.03, .06, .06, .03], [IV_L, IV_L, IV], n=6, seg=7)]
        if i == 1:
            leg += [lathe(k + kd * .18, kd, [(0, 0), (.33, 0), (.31, .16), (.18, .26), (0, .28)], "iron", n=18), torus(k + kd * .22, kd, .32, .05, "gold", n=20, m=6), stud(k + kd * .45, kd, .10)]
        leg += [horn([t + V((q * .26, -.14, .06)), t + V((q * .38, -.50, .08)), t + V((q * .42, -.80, -.20))], [.17, .16, .012], [LE, IV_D, IV, IV_L], n=9, seg=8, ring=1, deep=0) for q in (-1, 0, 1)]
        r.pair(f"leg*{i}", "body", h, leg, side=1)
    # tools on the belt: a small hammer on one hip, chisels on the other
    th = V((-1.20, -1.02, -1.02))
    r.node("tools", "body", (0, -.8, -1.0), [
        *[tube([th + V((q * .19, -.05, .10)), th + V((q * .21, -.12, -.52))], [.055, .05], "iron", 1, n=7, seg=4, k=0) for q in (-1, 0)], *[lathe(th + V((q * .19, -.05, .10)), Z, [(0, 0), (.08, 0), (.10, .16), (0, .22)], "gold", n=9) for q in (-1, 0)],
        plate(ell(.27, .13, 3.5, 20), th + V((-.10, -.10, -.08)), (1, -.4, 0), Z, .20, "hide", LE, bev=.2, nr=1),
        tube([(1.22, -1.12, -.78), (1.28, -1.22, -1.52)], [.055, .06], "hide", LE_L, n=7, seg=4, k=0), plate(ell(.27, .13, 5, 20), V((1.22, -1.14, -.78)), (1, .4, 0), Z, .24, "iron", 1, bev=.2, nr=1),
        torus((1.24, -1.14, -1.02), Z, .13, .045, "gold", n=14, m=5)])
    r.build(.70, ao_tint=AO, grad=.86)


if __name__ == "__main__":
    if "--" in sys.argv:
        C.OUT = os.path.abspath(sys.argv[sys.argv.index("--") + 1])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    smith()
