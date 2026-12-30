"""ROBOLT chapter 4, the Foundry: everything on and beside the road. Exported by foundry.py, together with the scenery.

Each object takes the place, the footprint and the child names of an older one, because the hitboxes and the animations stay:
ingot_stack (crate_stack), hot_ladle (cargo), slag_gate (maw), steam_fan (fan), brazier and gauge_post (beacon), road_slab_f, road_slab_f2, road_edge_f.
"""
import math, os, random, sys
import bpy
from mathutils import Matrix, Vector as V

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import port as P0
from port import R, PL

PL["MATS"]["molten"] = ("FF7A1C", .5, 0, "FF7A1C", 1.5)
PL["GLOW"].add("molten")
PI, TAU = math.pi, math.tau
box, ico, poly, skin, lathe, tube, flesh, arc, rrect, extrude_z, fang, group, done, child, T, rot = (
    PL[k] for k in "box ico poly skin lathe tube flesh arc rrect extrude_z fang group done child T rot".split())
FRONT, RIGHT, LEFT, UP = (PI / 2, 0, 0), (0, 0, -PI / 2), (0, 0, PI / 2), (0, 0, 0)
turn = lambda a: Matrix.Rotation(a, 4, "Y")


def rivet(x, y, z, d=FRONT, r=.045, n=7, m="brass"):
    lathe(m, [(r, 0), (r * .8, r * .5), (r * .35, r * .72)], n, (x, y, z), d)


def bolt(x, y, z, d=FRONT, r=.075, m="dark"):
    """hexagon head on a washer"""
    lathe("brass", [(r * 1.35, 0), (r * 1.25, r * .3)], 10, (x, y, z), d)
    lathe(m, [(r, r * .2), (r, r * .85), (r * .75, r * 1.05)], 6, (x, y, z), d, tint=1.25, smooth=False)


def frame(m, outer, inner, z, depth, bv=.04, tint=1.0):
    """A thick frame facing +Z. `outer` and `inner` are outlines with the same number of points."""
    def grow(p, k):
        cx, cy = (sum(q[i] for q in p) / len(p) for i in (0, 1))
        return [(x + math.copysign(k, x - cx), y + math.copysign(k, y - cy)) for x, y in p]
    rows = ((outer, z - depth), (outer, z - bv), (grow(outer, -bv * .3), z - bv * .3), (grow(outer, -bv), z),
            (grow(inner, bv), z), (grow(inner, bv * .3), z - bv * .3), (inner, z - bv), (inner, z - depth))
    skin(m, [[(x, y, q) for x, y in p] for p, q in rows], closed=True, tint=tint)


def ingot(m, x, y, z, w=.46, h=.26, d=1.0, tint=1.0, bv=.035):
    """cast bar, its end toward the player; (x, y) is the middle of its foot, z its front"""
    poly(m, [(x - w / 2, y), (x + w / 2, y), (x + w * .36, y + h), (x - w * .36, y + h)], z, d, bv, 2, tint)


def drip(pts, r):
    """hot metal running down, with a fat drop at the end"""
    n = len(pts)
    tube("molten", pts, [r * (1.0 - .35 * math.sin(PI * i / (n - 1))) for i in range(n - 1)] + [r * 1.35], 7, 3)
    ico("molten", pts[-1], (r * 1.35, r * 1.6, r * 1.2), 1)


# ---------------------------------------------------------------- go round: tall and solid
def ingot_stack():
    # plinth
    box("shell", (0, .16, 0), (2.02, .32, 1.48), .07, 2, tint=.94)
    for sx in (-1, 1):
        for sz in (-1, 1):
            box("brass", (sx * .905, .175, sz * .605), (.31, .35, .31), .055, 2 if sz > 0 else 1)
        rivet(sx * .90, .19, .758, r=.05)
    box("dark", (0, .335, 0), (1.84, .10, 1.36), .03, 1, tint=1.1)
    box("brass", (0, .165, .74), (.62, .19, .06), .03, 1)
    for x in (-.15, .15):
        box("glowT", (x, .165, .772), (.20, .07, .015), 0)
    # the mould: two ivory halves with an iron heart between them, clamped together
    box("shell", (0, .84, -.30), (1.86, .92, .80), .10, 2, tint=.92)
    box("dark", (0, .84, .14), (1.76, .84, .12), .02, 1, tint=.8)
    trap = lambda w, k, y0, y1: [(-w, y0), (w, y0), (w * (1 + k) / 2, (y0 + y1) / 2), (w * k, y1), (-w * k, y1), (-w * (1 + k) / 2, (y0 + y1) / 2)]
    frame("shell", [(-.95, .38), (.95, .38), (.95, .84), (.88, 1.32), (-.88, 1.32), (-.95, .84)], trap(.72, .80, .52, 1.14), .65, .46, .06)
    frame("brass", trap(.80, .80, .46, 1.20), trap(.66, .80, .575, 1.085), .70, .14, .035)
    box("dark", (0, .83, .30), (1.44, .70, .04), 0, tint=.42)
    poly("molten", trap(.575, .82, .62, 1.045), .68, .36, .06, 2)                # one great ingot, still white-hot
    for sx in (-1, 1):
        x = sx * .27
        box("dark", (x, .83, .715), (.15, .84, .08), .03, 1, tint=1.5)          # iron straps hold it in
        bolt(x, 1.20, .745, r=.05, m="brass")
        bolt(x, .46, .745, r=.05, m="brass")
        box("brass", (sx * .70, 1.33, .18), (.21, .13, .96), .04, 1)              # clamps over the parting line
        box("brass", (sx * .70, 1.27, .64), (.21, .25, .10), .035, 1)
        for y in (.62, 1.04):
            box("brass", (sx * .955, y, .16), (.15, .19, .50), .04, 1)
            bolt(sx * .995, y, .28, RIGHT if sx > 0 else LEFT, .045)
        for z in (-.52, -.12):
            box("dark", (sx * .925, .84, z), (.08, .74, .15), .03, 1, tint=1.15)
    # upstairs: a crucible that leans to the player over its cradle, and bars that have cooled
    box("dark", (0, 1.36, -.08), (1.70, .12, 1.18), .04, 1, tint=1.25)
    with group(T(-.33, 1.38, -.21) @ rot(.42, 0, .12)):
        k = 20
        lathe("dark", [(.26, .0), (.38, .04), (.52, .20), (.575, .40)], k, tint=1.3)
        lathe("brass", [(.57, .38), (.62, .40), (.62, .49), (.57, .51)], k)
        lathe("shell", [(.57, .50), (.565, .62), (.53, .74)], k)
        lathe("brass", [(.53, .72), (.61, .75), (.63, .79), (.63, .86), (.59, .90), (.52, .90), (.49, .87), (.485, .80)], k)
        lathe("molten", [(.495, .835), (.25, .85)], k)
        for d in range(-90, 91, 30):
            with group(turn(math.radians(d))):
                rivet(0, .445, .615, r=.034, n=6)
        box("brass", (0, .84, .60), (.30, .14, .14), .04, 1)                      # pouring lip
        box("molten", (0, .905, .565), (.17, .03, .24), .01, 1)
    drip([(-.41, 2.00, .655), (-.42, 1.90, .68), (-.42, 1.72, .67), (-.41, 1.54, .675)], .055)
    for sx in (-1, 1):
        box("dark", (-.33 + sx * .44, 1.54, .02), (.20, .30, .74), .05, 1, r=(0, 0, -sx * .35), tint=1.35)
    for i, (x, w, z, d) in enumerate(((.65, .56, .52, 1.06), (.67, .50, .44, .94), (.65, .44, .36, .80))):
        ingot("dark", x, 1.42 + i * .255, z, w, .25, d, 1.45 + .1 * i)
    box("brass", (.66, 1.80, -.06), (.62, .78, .13), .04, 1)
    rivet(.66, 2.19, -.06, UP, .045)
    return done("ingot_stack", True, .74, (0, 1.9))


def hot_ladle():
    n, sq = 24, Matrix.Diagonal((1, 1, .80, 1))
    with group(sq):
        lathe("dark", [(.52, 0), (.57, .035), (.57, .15), (.50, .20)], n, tint=1.05)
        lathe("dark", [(.46, .15), (.66, .29), (.79, .50), (.845, .76)], n, tint=1.2)
        lathe("brass", [(.84, .74), (.895, .77), (.905, .80), (.905, .94), (.895, .97), (.84, 1.0)], n)
        lathe("shell", [(.84, .98), (.86, 1.2), (.85, 1.5), (.81, 1.74)], n)
        lathe("brass", [(.80, 1.72), (.87, 1.755), (.885, 1.80), (.885, 1.94), (.85, 2.0), (.785, 2.0), (.755, 1.96), (.75, 1.85)], n)
        lathe("molten", [(.758, 1.93), (.4, 1.955)], n)
    P = lambda a, y, r: (math.sin(a) * r, y, math.cos(a) * r * .80)
    face = lambda a: math.atan2(math.sin(a) * .80, math.cos(a))          # which way the oval looks there
    for i in range(-5, 6):
        a = TAU * i / 16
        with group(T(*P(a, .87, .898)) @ turn(face(a))):
            rivet(0, 0, 0, r=.044, n=6)
    for d in (-78, -52, 52, 78, 128, -128, 180):                                # iron ribs up the ivory
        a = math.radians(d)
        with group(T(*P(a, 1.36, .85)) @ turn(face(a))):
            box("dark", (0, 0, 0), (.13, .76, .08), .03, 1, tint=1.3)
    for d in (-40, 0, 40):                                                       # heat slots in the bowl
        a = math.radians(d)
        with group(T(*P(a, .50, .785)) @ turn(face(a)) @ rot(.42, 0, 0)):
            box("brass", (0, 0, 0), (.30, .16, .07), .045, 1)
            box("molten", (0, 0, .032), (.19, .07, .02), .0)
    # sight glass: how full it is
    a = math.radians(20)
    with group(T(*P(a, 1.36, .85)) @ turn(face(a))):
        frame("brass", rrect(-.17, .17, -.31, .31, .11), rrect(-.085, .085, -.225, .225, .07), .06, .12, .03)
        box("dark", (0, .10, .0), (.18, .26, .04), 0, tint=.4)
        box("molten", (0, -.09, .005), (.18, .28, .04), 0)
        for x, y in ((0, .27), (0, -.27)):
            rivet(x, y, .055, r=.028, n=6)
    # drip lip
    a = math.radians(-22)
    with group(T(*P(a, 1.93, .82)) @ turn(face(a))):
        poly("brass", [(-.25, .13), (-.17, -.13), (.17, -.13), (.25, .13), (.15, .13), (.10, .0), (-.10, .0), (-.15, .13)], .105, .24, .03, 1)
        poly("molten", [(-.14, .10), (-.10, .0), (.10, .0), (.14, .10)], .10, .24, .0)
    q = P(a, 0, .82)
    drip([(q[0] - .02, 1.93, q[2] + .085), (q[0] - .03, 1.80, q[2] + .112), (q[0] - .03, 1.60, q[2] + .085), (q[0] - .03, 1.40, q[2] + .075)], .062)
    # yoke, hinges, hook
    out = [(1.055, 1.02), (1.055, 2.02), (.95, 2.34), (.68, 2.57), (.28, 2.72)]
    inn = [(.905, 1.02), (.905, 1.98), (.80, 2.19), (.56, 2.35), (.22, 2.44)]
    poly("brass", out + [(-x, y) for x, y in out[::-1]] + [(-x, y) for x, y in inn] + inn[::-1], .15, .30, .04, 1)
    for sx in (-1, 1):
        d = RIGHT if sx > 0 else LEFT
        lathe("shell", [(.26, -.10), (.28, -.07), (.28, .035), (.24, .07)], 16, (sx * .955, 1.10, 0), d)
        lathe("dark", [(.13, .05), (.13, .085), (.09, .10)], 6, (sx * .955, 1.10, 0), d, tint=1.2, smooth=False)
        for y in (1.62, 1.92):
            rivet(sx * .99, y, .145, r=.04, n=6)
        rivet(sx * .73, 2.37, .145, r=.04, n=6)
    box("shell", (0, 2.58, 0), (.50, .36, .42), .09, 2)
    lathe("dark", [(.09, .0), (.09, .035), (.06, .05)], 6, (0, 2.58, .20), FRONT, tint=1.2, smooth=False)
    loop = lambda m, y, r, w: skin(m, [[V((math.cos(TAU * i / 12) * (r + math.cos(TAU * j / 7) * w), y + math.sin(TAU * i / 12) * (r + math.cos(TAU * j / 7) * w), math.sin(TAU * j / 7) * w)) for j in range(7)] for i in range(12)], closed=True)
    loop("brass", 2.86, .15, .05)
    tube("dark", [(-.13, 2.93, 0), (-.10, 2.80, 0), (.02, 2.765, 0), (.13, 2.86, 0), (.11, 3.0, 0), (.0, 3.10, 0), (0, 3.22, 0)], [.022, .05, .065, .065, .06, .055, .055], 8, 3, 1.3)
    lathe("brass", [(.085, 3.15), (.13, 3.19), (.13, 3.32), (.075, 3.41)], 12)
    return done("hot_ladle", True, .80, (0, 1.6))


# ---------------------------------------------------------------- slide under
def slag_gate():
    """A shutter press in the grip of the Swarm. Nodes as in play.py's maw: slag_gate > jaw, tendL, tendR.
    Under y = 1.12 there are only the two posts, outside x = .96."""
    W = 1.24
    for s in (-1, 1):
        box("dark", (s * 1.10, .10, -.02), (.28, .20, .92), .05, 1, tint=1.2)
        box("shell", (s * 1.105, 1.28, -.08), (.25, 2.24, .52), .06, 1)
        box("brass", (s * 1.10, .30, -.08), (.28, .20, .60), .045, 1)
        box("brass", (s * 1.10, 1.17, -.08), (.275, .14, .57), .04, 1)
        rivet(s * 1.10, .30, .215, r=.045, n=6)
        rivet(s * 1.10, 1.17, .20, r=.04, n=6)
        box("brass", (s * 1.09, 2.03, .32), (.18, .15, .34), .04, 1)            # bracket for the chain
        box("brass", (s * .935, 1.72, -.08), (.07, 1.0, .20), .02, 1, tint=.9)   # rail the ram slides on
    box("shell", (0, 2.45, -.14), (2.46, .36, .60), .08, 1)
    box("brass", (0, 2.265, -.14), (2.30, .10, .64), .035, 1)
    for s in (-1, 1):                                                            # flywheels
        c = (s * .70, 2.47, .13)
        lathe("brass", [(.235, 0), (.265, .05), (.225, .115), (.18, .06)], 14, c, FRONT)
        lathe("dark", [(.175, .05), (.16, .062)], 10, c, FRONT, tint=.6)
        for q in range(2):
            box("brass", (c[0], c[1], c[2] + .075), (.34, .045, .03), 0, r=(0, 0, PI / 2 * q + .4 * s))
        lathe("brass", [(.07, .05), (.07, .12), (.04, .145)], 7, c, FRONT)

    def keep(c):
        c.y, c.z = max(0, c.y), max(-.60, min(.70, c.z))
        if c.y < 1.25:
            c.x = math.copysign(max(.965, abs(c.x)), c.x)
        c.x = max(-W, min(W, c.x))
    # the Swarm holds it: a heavy knot on each shoulder, roots that wind down the posts and leave the ivory to be seen
    limbs = [([(-1.10, 2.68, -.2), (-.62, 2.73, -.05), (-.2, 2.67, .10), (.2, 2.69, .10), (.62, 2.74, -.05), (1.10, 2.68, -.2)], [.16, .09, .075, .10, .08, .16]),
             ([(-.95, 2.66, .05), (-.40, 2.62, .20), (0, 2.42, .19), (.32, 2.60, .20), (.95, 2.68, .02)], [.12, .06, .045, .055, .12]),
             ([(-1.12, 2.62, .0), (-1.20, 2.30, .22), (-1.02, 2.12, .24), (-1.19, 1.72, .22), (-1.23, 1.35, .02), (-1.10, .98, .22), (-1.22, .60, .20), (-1.08, .22, .33), (-1.14, .03, .58)], [.17, .13, .08, .10, .06, .09, .07, .10, .07]),
             ([(1.12, 2.62, .0), (1.02, 2.34, .22), (1.20, 2.10, .22), (1.04, 1.74, .22), (1.20, 1.44, .20), (1.24, 1.05, .0)], [.17, .12, .09, .07, .05, .03]),
             ([(1.12, .02, .62), (1.10, .16, .38), (1.20, .46, .22), (1.08, .78, .21), (1.20, 1.02, .12)], [.07, .11, .09, .07, .03]),
             ([(1.2, .02, -.45), (1.22, .3, -.2), (1.20, .55, .1)], [.12, .08, .05]), ([(-1.2, .02, -.45), (-1.22, .3, -.2), (-1.20, .55, .1)], [.12, .08, .05])]
    flesh("bio", limbs, [((s * 1.05, 2.62, -.02), (.19, .15, .24)) for s in (-1, 1)], voxel=.040, tris=680, smooth=3, clip=keep)
    for x, L, b in ((-1.04, .46, .12), (-.78, .26, -.08), (.78, .26, .08), (1.04, .46, -.12)):
        fang("bio", (x, 2.62, -.02), (x * .4, 1, .12), L * .96, .12, (b, -.20, .12), 7, .62)
    for x, y, L in ((-1.13, .98, .24), (1.12, .74, .24), (-1.12, 1.72, .20)):
        fang("bio", (x, y, .24), (0, .35, 1), L, .07, (0, .12, 0), 6, .62)
    body = done("slag_gate", True, .66, (0, 2.2))

    # the ram
    box("dark", (0, 1.76, -.02), (1.72, .56, .54), .06, 1, tint=1.0)
    box("dark", (0, 2.035, -.02), (1.76, .11, .60), .04, 1, tint=1.7)
    box("dark", (0, 1.48, -.02), (1.76, .13, .62), .045, 1, tint=1.7)
    for s in (-1, 1):
        lathe("dark", [(.085, 2.0), (.085, 2.45)], 10, (s * .42, 0, -.12), tint=1.8)
        for i in range(3):                                                       # warning slashes, leaning to the middle
            x = s * (.30 + i * .215)
            poly("glowA", [(x - .055 - s * .075, 1.575), (x + .055 - s * .075, 1.575), (x + .055 + s * .075, 1.945), (x - .055 + s * .075, 1.945)], .268, .04, 0)
    for i in range(7):
        x, w = (i - 3) * .245, .20
        L = .02 if i % 2 else 0
        poly("dark", [(x - w / 2, 1.45), (x + w / 2, 1.45), (x + w * .37, 1.29 + L), (x - w * .37, 1.29 + L)], .26, .50, .02, 1, 1.2)
        poly("molten", [(x - w * .35, 1.31 + L), (x + w * .35, 1.31 + L), (x + w * .13, 1.17 + L), (x - w * .13, 1.17 + L)], .235, .44, 0)
    # its rider: a knot of flesh that holds the ram down
    flesh("bio", [([(-.80, 2.08, .10), (-.45, 2.12, .24), (0, 2.12, .30), (.45, 2.12, .24), (.80, 2.08, .10)], [.05, .10, .14, .10, .05]),
                  ([(-.28, 2.12, .26), (-.42, 1.96, .34), (-.52, 1.70, .32), (-.44, 1.50, .33), (-.47, 1.38, .30)], [.12, .09, .07, .06, .04]),
                  ([(.28, 2.12, .26), (.40, 1.98, .34), (.36, 1.72, .32), (.46, 1.52, .33), (.42, 1.40, .30)], [.12, .09, .07, .06, .04]),
                  ([(-.72, 2.08, .16), (-.80, 1.90, .28), (-.76, 1.62, .29), (-.82, 1.46, .31)], [.07, .065, .05, .035]),
                  ([(.72, 2.08, .16), (.79, 1.86, .28), (.82, 1.60, .29), (.77, 1.47, .31)], [.07, .065, .05, .035]),
                  ([(0, 1.9, .34), (.03, 1.62, .33), (-.04, 1.42, .32)], [.12, .07, .04]),
                  # a scowl: two heavy lids that meet over the nose
                  ([(-.34, 2.21, .34), (-.17, 2.13, .47), (0, 2.03, .48), (.17, 2.13, .47), (.34, 2.21, .34)], [.05, .055, .05, .055, .05])],
          [((0, 2.02, .22), (.36, .27, .25))], voxel=.036, tris=640, smooth=3)
    for x, y, z, r, tilt in ((-.165, 2.02, .435, .115, -.5), (.165, 2.02, .435, .115, .5), (0, 2.215, .39, .05, 0)):
        with group(T(x, y, z) @ rot(-.12, x * 1.2, 0) @ Matrix.Rotation(tilt, 4, "Z") @ Matrix.Diagonal((1.25, .78, 1, 1))):
            lathe("bioGlow", [(r, -.03), (r * .92, r * .4), (r * .6, r * .75), (r * .1, r * .9)], 9, UP, FRONT)
            ico("dark", (0, 0, r * .72), (r * .17, r * .8, r * .26), 1, tint=.3)
    child(done("jaw", False, .8, (1.4, 2.2), dist=.5), body, (0, 2.3, -.3))

    for s, name in ((-1, "tendL"), (1, "tendR")):                               # chains with a claw at the end
        o = V((s * 1.09, 1.98, .43))
        for i in range(3):
            c, h, w, t = o - V((0, .085 + i * .17, 0)), .066, .052, .025
            rows = []
            for j in range(6):
                a = TAU * (j + .5) / 6
                d = V((math.cos(a), math.sin(a), 0))
                p = V((d.x * w, d.y * w + math.copysign(h, d.y) * (abs(d.y) > .1), 0))
                rows.append([(lambda q: c + (V((0, q.y, q.x)) if i % 2 else q))(p + d * (math.cos(TAU * k / 4) * t) + V((0, 0, math.sin(TAU * k / 4) * t))) for k in range(4)])
            skin("brass", rows, closed=True)
        lathe("dark", [(.02, -.10), (.07, -.04), (.08, .02), (.03, .07)], 7, o - V((0, .67, 0)), tint=1.2)
        child(done(name, False, .85, dist=.2), body, o)
    return body


# ---------------------------------------------------------------- friendly
def steam_fan():
    """port.py's fan in iron and brass; `fan_blades` spins about Y."""
    n = 32
    lathe("dark", [(.90, 0), (.98, .025), (.98, .13), (.94, .165)], n, tint=1.25)
    lathe("brass", [(.955, .15), (1.0, .185), (1.0, .265), (.965, .31), (.905, .32), (.88, .30), (.88, .14)], n)
    skin("glowA", [[V((math.sin(TAU * i / n) * r, y, math.cos(TAU * i / n) * r)) for r, y in ((.89, .285), (.875, .305), (.82, .29), (.81, .25))] for i in range(n)], closed=True)
    skin("dark", [[V((math.sin(TAU * i / n) * r, y, math.cos(TAU * i / n) * r)) for i in range(n)] for r, y in ((.815, .27), (.80, .15), (.45, .125), (.1, .125))], cap0=False, tint=.7, wear=0)
    for i in range(6):
        with group(turn(TAU * (i + .5) / 6)):
            box("brass", (0, .165, .925), (.21, .31, .14), .035, 2)
            box("shell", (0, .10, .990), (.13, .11, .025), .01, 1)
            rivet(0, .315, .925, UP, .038, 6)
    for i in range(6):
        with group(turn(TAU * i / 6)):
            box("glowA", (0, .085, .972), (.24, .05, .025), 0)
    ob = done("steam_fan", True, .85, (0, .3), dist=.5)
    for i in range(7):                                                           # swept blades, brass with an ivory tip edge
        a0, rows, tip = TAU * i / 7, [], []
        for j, (r, w, sweep, h) in enumerate(((.12, .06, 0, .02), (.32, .13, .06, .035), (.55, .19, .17, .05), (.70, .205, .28, .055), (.785, .15, .36, .05))):
            a = a0 + sweep
            rad, tan = V((math.sin(a), 0, math.cos(a))), V((math.cos(a), 0, -math.sin(a)))
            row = [rad * r + tan * (w * s) + V((0, h * s + t, 0)) for s, t in ((-1, -.012), (1, -.012), (1, .012), (-1, .012))]
            rows.append(row)
        skin("brass", rows, tint=1.05)
    lathe("dark", [(.20, -.05), (.225, 0), (.215, .05), (.15, .08)], 16, tint=1.2)
    lathe("shell", [(.14, .07), (.11, .10), (.03, .115)], 14)
    k = done("fan_blades", False, 1, dist=.3)
    k.parent, k.location = ob, (0, 0, .225)
    return ob


# ---------------------------------------------------------------- on the parapet
def foot():
    lathe("shell", [(.285, 0), (.30, .03), (.30, .17), (.25, .23)], 12)
    lathe("brass", [(.21, .22), (.215, .30), (.13, .38)], 10)


def brazier():
    foot()
    lathe("dark", [(.105, .38), (.095, .60), (.12, .78)], 8, tint=1.2)
    for i in range(3):                                                           # three legs that grow into the bowl
        with group(turn(TAU * i / 3 + PI)):
            tube("brass", [(0, .30, .19), (0, .50, .15), (0, .68, .19), (0, .88, .285)], [.04, .035, .035, .045], 4, 2)
    lathe("dark", [(.10, .74), (.20, .79), (.265, .88), (.285, .98)], 12, tint=1.2)
    lathe("brass", [(.28, .96), (.305, .985), (.305, 1.05), (.28, 1.075), (.235, 1.07), (.22, 1.03)], 12)
    lathe("molten", [(.225, 1.04), (.15, 1.085)], 9)
    for m, x, z, h, r, b in (("molten", 0, -.03, .47, .13, .05), ("molten", -.12, .04, .30, .08, -.06), ("molten", .12, .03, .26, .075, .07), ("glowA", .01, .10, .25, .07, -.03)):
        tube(m, [(x, 1.03, z), (x + b * .1, 1.03 + h * .28, z), (x + b * 1.1, 1.03 + h * .62, z), (x + b * .5, 1.03 + h, z)], [r * .7, r, r * .5, .006], 5, 1)
    return done("brazier", True, .9)


def gauge_post():
    foot()
    lathe("dark", [(.115, .33), (.105, .84)], 8, tint=1.2)
    with group(T(0, .56, .17) @ rot(PI / 2, 0, 0)):                              # valve wheel
        skin("brass", [[V((math.cos(TAU * i / 10) * (.165 + dx), dy, math.sin(TAU * i / 10) * (.165 + dx))) for dx, dy in ((-.028, 0), (0, -.028), (.028, 0), (0, .028))] for i in range(10)], closed=True)
        for i in range(2):
            with group(turn(PI / 2 * i + PI / 4)):
                box("brass", (0, 0, 0), (.32, .03, .045), 0)
        lathe("dark", [(.05, -.09), (.05, .025), (.03, .04)], 8, tint=1.3)
    with group(T(0, 1.10, .02) @ rot(PI / 2 - .10, 0, 0)):                       # dial, local y is its axis
        n = 16
        lathe("brass", [(.13, -.12), (.24, -.09), (.295, -.05), (.30, .05), (.275, .085), (.235, .085), (.225, .05)], n)
        lathe("shell", [(.23, .052), (.225, .056)], n, wear=0)
    with group(T(0, 1.10, .02) @ rot(-.10, 0, 0)):
        arc("glowA", [(.145, .055), (.195, .055), (.195, .066), (.145, .066)], (0, 0, 0), -.25 * PI, .28 * PI, 4, 0)
        for i in range(5):
            a = PI * (1.25 - i * .235)
            with group(Matrix.Rotation(a, 4, "Z")):
                box("dark", (.17, 0, .06), (.055, .02, .01), 0, tint=.5)
        with group(Matrix.Rotation(.22 * PI, 4, "Z")):
            poly("dark", [(-.05, -.022), (-.05, .022), (.185, .004), (.185, -.004)], .082, .012, 0, tint=.45)
        lathe("brass", [(.035, .06), (.035, .09), (.02, .10)], 8, UP, FRONT)
    return done("gauge_post", True, .9)


# ---------------------------------------------------------------- the road
def slab(name, hatch):
    """Forged plates, dark and calm in the middle; brass lies in the joints and heat shows only by the parapets."""
    rng, L = random.Random(29 if hatch else 11), 8.0
    PL["rng"] = rng
    extrude_z("road", [(-3.8, -.6), (3.8, -.6), (3.8, -.095), (-3.8, -.095)], -L / 2, L / 2, 4, 0, .3)

    def forged(x0, x1, z0, z1, tint, corner=0.0, b=.03):
        """plate with a soft edge, cut in the middle for the bend; `corner` cuts the corners"""
        zm, bm = (z0 + z1) / 2, PL["bmesh"].new()

        def o(i):
            a, c, d, e, q = x0 + i, x1 - i, z0 + i, z1 - i, corner - i * .4
            return [(a + q, d), (c - q, d), (c, d + q), (c, zm), (c, e - q), (c - q, e), (a + q, e), (a, e - q), (a, zm), (a, d + q)] if corner else [(a, d), (c, d), (c, zm), (c, e), (a, e), (a, zm)]
        rows = [[bm.verts.new((x, y, z)) for x, z in o(i)] for i, y in (((0, -.07), (b * .3, -b * .3), (b, 0)) if corner else ((0, -.05), (b, 0)))]
        n, t = len(rows[0]), rows[-1]
        for p, q in zip(rows, rows[1:]):
            for i in range(n):
                bm.faces.new((p[i], q[i], q[(i + 1) % n], p[(i + 1) % n]))
        bm.faces.new((t[:4] + t[8:])[::-1] if corner else (t[5], t[2], t[1], t[0]))
        bm.faces.new(t[3:9][::-1] if corner else (t[5], t[4], t[3], t[2]))
        PL["finish"](bm, "road", tint, True, .8)

    def stud(x, z, m="road", r=.05, tint=1.0):
        lathe(m, [(r, -.004), (r * .62, .012)], 6, (x, 0, z), tint=tint, wear=.5)
    for x0, x1 in ((-2.98, -1.285), (-1.115, 1.115), (1.285, 2.98)):
        for z0, z1 in ((-3.94, -.06), (.06, 3.94)):
            forged(x0, x1, z0, z1, rng.uniform(.88, 1.0), .11, .035)
        for z in (-4, 0):                                                        # expansion joints
            skin("brass", [[(x, y, max(-3.999, z + q)) for q, y in ((-.038, -.04), (-.028, -.005), (.028, -.005), (.038, -.04))] for x in (x0 + .02, x1 - .02)], False, False, tint=.55, wear=0)
    for s in (-1, 1):
        for z0, z1 in ((-3.98, -.02), (.02, 3.98)):
            a, b = sorted((s * 3.50, s * 3.80))
            forged(a, b, z0, z1, .74)
        # the gutter: iron covers, and two grates over the heat
        a, b = sorted((s * 3.03, s * 3.46))
        for z0, z1 in ((-3.98, -2.62), (-1.38, 1.38), (2.62, 3.98)):
            forged(a, b, z0, z1, .62)
        for z in (-2.0, 2.0):
            box("molten", ((a + b) / 2, -.062, z), (b - a, .03, 1.24), 0, bottom=False)
            for i in range(3):                                                   # bars run along the road, so the heat shows between them
                x = a + (b - a) * (i + .5) / 3
                skin("road", [[(x - .042, -.05, q), (x - .032, -.004, q), (x + .032, -.004, q), (x + .042, -.05, q)] for q in (z - .62, z + .62)], False, False, tint=.8)
            for q in (z - .30, z + .30):
                box("road", ((a + b) / 2, -.027, q), (b - a, .05, .07), 0, tint=.7, bottom=False)
    for s in (-1, 1):                                                            # riveted seams, away from the middle of the lanes
        for x in ((1.41, 2.85) if not hatch else (2.85,)):
            for z in ((-3.80, -.20, .20, 3.80) if not hatch else (-3.80, 3.80)):
                stud(s * x, z, tint=.75)
        lane = [(s * 1.2 - .06, -.05), (s * 1.2 - .045, -.002), (s * 1.2 + .045, -.002), (s * 1.2 + .06, -.05)]
        skin("glowT", [[(x, y, -4 + 8 * i / 4) for x, y in lane] for i in range(5)], False, False)
    if hatch:                                                                    # a round inspection plate, almost flush
        lathe("road", [(.64, -.003), (.62, .003), (.57, .003)], 16, (0, .001, -2), tint=.58, wear=0)
        lathe("road", [(.555, 0), (.53, .008)], 16, (0, .001, -2), tint=.95, wear=.3)
        for i in range(4):
            a = TAU * (i + .5) / 4
            stud(math.cos(a) * .42, -2 + math.sin(a) * .42, tint=.75, r=.045)
    return done(name, False, 1, dist=.12, rays=12)


def road_edge_f():
    """Parapet. +X is the outside (the game turns it round for the left-hand side): there runs a steam pipe, low enough to see over the coping."""
    L = 8.0
    pr = [(-.24, -1.2), (-.34, -.75), (-.34, .02), (-.295, .05), (-.295, .20), (-.34, .23), (-.34, .34), (.30, .34), (.34, -.75), (.24, -1.2)]
    extrude_z("dark", pr[::-1], -L / 2, L / 2, 4, 0, 1.2)
    cop = [(-.38, .31), (-.38, .46), (-.345, .53), (-.28, .565), (.08, .565), (.13, .54), (.15, .49), (.15, .31)]
    for z0, z1 in ((-4, -2), (-2, 0), (0, 2), (2, 4)):
        extrude_z("shell", cop[::-1], z0 + .012, z1 - .012, 1, .025, 1.0)
    # the pipe
    skin("brass", [[(.285 + math.cos(TAU * (j + .5) / 8) * .105, .43 + math.sin(TAU * (j + .5) / 8) * .105, -4 + 8 * i / 4) for j in range(8)] for i in range(5)], False, False, tint=.95)
    for z in (0,):
        skin("dark", [[(.285 + math.cos(TAU * (j + .5) / 8) * q, .43 + math.sin(TAU * (j + .5) / 8) * q, z + w) for j in range(8)] for q, w in ((.10, -.10), (.14, -.08), (.14, .08), (.10, .10))], False, False, tint=1.25)
    # amber slots on the inner side, in pairs
    for z0, z1 in ((-3.5, -2.55), (-1.45, -.25), (.25, 1.45), (2.55, 3.5)):
        skin("glowA", [[(-.29, .07, z), (-.318, .085, z), (-.318, .165, z), (-.29, .18, z)] for z in (z0, z1)])
    br = [(-.37, -.16), (-.42, -.10), (-.43, .47), (-.395, .575), (-.30, .61), (.30, .61), (.40, .57), (.43, .47), (.42, .20), (.36, .16)]
    for z in (-2, 2):
        extrude_z("brass", br[::-1], z - .27, z + .27, 1, .04)
        for q in (-.17, .17):
            for y in (.0, .40):
                lathe("dark", [(.05, 0), (.032, .03)], 6, (-.41, y, z + q), LEFT, tint=1.3)
    return done("road_edge_f", False, .55, (-1.2, .1), dist=.5)


ROAD = {"ingot_stack": ingot_stack, "hot_ladle": hot_ladle, "slag_gate": slag_gate, "steam_fan": steam_fan, "brazier": brazier, "gauge_post": gauge_post,
        "road_slab_f": lambda: slab("road_slab_f", False), "road_slab_f2": lambda: slab("road_slab_f2", True), "road_edge_f": road_edge_f}
