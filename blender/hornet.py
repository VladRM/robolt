"""ROBOLT level 3 creatures: the Hornet (boss) and the wasp -> public/models/*.glb

    blender -b -P blender/hornet.py [-- hornet wasp]

Same tools and conventions as characters.py and weaver.py: identity rest rotations, node origin = joint, enemies face -Y,
colour and AO in COLOR_0, empties (toe*) mark the wrists for two-bone IK.
"""
import bpy, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import characters as C
from characters import *
from weaver import Rig2, up_, diamond

C.MATS.update({
    "wing": ("#E9D9EE", 0, .28, .10, .40),              # pale, see-through; vertex colours make the root warmer
    "wingFrame": ("#FFFFFF", .12, .47, 0, 1),
    "bioGlow": ("#FF2EC0", 0, .3, .95, 1),
})
INK, PL_K, PL_D, PL, PL_L, IV_D, IV, IV_L, VEIN = (tuple(lin(h)) for h in (
    "#140A1C", "#2C1430", "#4C2350", "#6E3A6E", "#9A6494", "#B79C93", "#E8D6BF", "#FBF0DC", "#E3C6C4"))
W1 = (1, 1, 1)
AO = (.50, .34, .50)
AMBER_D, AMBER, AMBER_L, WING_D, WING_L = (tuple(lin(h)) for h in (
    "#B3693E", "#F5AE52", "#FFE2A3", "#442D59", "#CFB9DF"))


def wing(o, ang, L, w, sweep=.10, lead=.055, vein=.024, cells=(.30, .52, .72), boss=False, torn=False):
    """leaf-shaped wing in the plane facing the road: root at o, `ang` degrees above the horizon, on the +X side"""
    o, a = V(o), math.radians(ang)
    ex, ey = V((math.cos(a), sweep, math.sin(a))).normalized(), V((-math.sin(a), 0, math.cos(a)))
    if torn:
        # A broken spar and two deep bites in the membrane leave a lopsided outline.
        tips = [(.70, .52), (.57, .25), (.78, .35), (.72, .03), (.58, -.13), (.65, -.39)]
    else:
        tips = [(.84, .56), (.99, .22), (.97, -.12), (.74, -.46)]
    bounds = [(0, .05), (.18, .34), (.52, .56), *tips, (.40, -.46), (.12, -.22), (0, -.05)]
    out = poly([(x * L, y * w) for x, y in bounds], 44, 1 if torn else 3)
    at = lambda x, y: o + ex * x + ey * y
    m = plate(out, o, ex, ey, .012, "wing", bev=.06, puff=.006, nr=3)
    membrane = [PL, WING_L, W1] if boss else [(1, .62, .80), (.98, .86, .95), W1]
    paint(m, membrane, lambda q: (q - o).dot(ex) / L)
    top = lambda u: max((p.y for p in out if abs(p.x - u * L) < .05 * L), default=0)
    low = lambda u: min((p.y for p in out if abs(p.x - u * L) < .05 * L), default=0)
    mat = "wingFrame" if boss else "hide"
    vein_col = [WING_D, PL_L] if boss else [IV_D, VEIN]
    ln = lambda pts, r0, r1, seg=8: htube([at(*p) for p in pts], [r0, r1], vein_col, n=6, seg=seg, k=1, mat=mat)
    k = len(out)
    i0 = min(range(k), key=lambda i: (out[i].x, abs(out[i].y)))
    ring = [out[(i0 + j) % k] for j in range(k + 1)]
    if ring[k // 4].y < 0:
        ring.reverse()
    half = k // 2 + 1
    upper = [PL_K, WING_D, PL_D] if boss else [PL, IV, VEIN]
    lower = [PL_L, WING_D] if boss else [VEIN, IV_D]
    r = [m, htube([at(p.x, p.y) for p in ring[:half + 1]], [lead * 1.5, lead, lead * .55], upper, n=7, seg=26 if boss else 22, k=0, mat=mat),
         htube([at(p.x, p.y) for p in ring[half:]], [lead * (.65 if boss else .5), lead * .45], lower, n=6, seg=23 if boss else 18, k=0, mat=mat)]
    # two long veins, then a honeycomb of short ones between them
    if torn:
        A = [(0, 0), (.25 * L, .10 * w), (.53 * L, .20 * w), (.69 * L, .29 * w)]
        B = [(0, 0), (.22 * L, -.10 * w), (.50 * L, -.16 * w), (.59 * L, -.31 * w)]
        cells = (.26, .43)
    else:
        A = [(0, 0), (.25 * L, .10 * w), (.55 * L, .20 * w), (.80 * L, .20 * w), (.93 * L, .30 * w)]
        B = [(0, 0), (.22 * L, -.10 * w), (.50 * L, -.16 * w), (.76 * L, -.12 * w), (.95 * L, .04 * w)]
    r += [ln(A, vein * 1.7, vein * .8, 12), ln(B, vein * 1.5, vein * .8, 12)]
    y = lambda P, u: next(p[1] + (q[1] - p[1]) * (u * L - p[0]) / (q[0] - p[0]) for p, q in zip(P, P[1:]) if p[0] <= u * L <= q[0] + 1e-6)
    for u in cells:
        r += [ln([(u * L, y(A, u)), ((u + .05) * L, top(u + .05) * .98)], vein, vein * .8, 4),
              ln([((u + .06) * L, y(B, u + .06)), ((u + .03) * L, low(u + .03) * .98)], vein, vein * .8, 4),
              ln([((u + .02) * L, y(A, u + .02)), ((u + .09) * L, y(B, u + .09))], vein, vein * .8, 4)]
    return r


def cross_eye(s, sx, d, a, b, rot, h):
    """slanted lamp under a scowl: dark socket, bright dome, a slit of a pupil and one glint"""
    d = (sx * d[0], d[1], d[2])
    alm = lambda k: [V((p.x * sx, p.y)) for p in poly([(-a * 1.05 * k, -b * .55 * k), (-a * .35 * k, b * .42 * k), (a * .55 * k, b * 1.0 * k), (a * 1.05 * k, b * .55 * k), (a * .70 * k, -b * .60 * k), (-a * .2 * k, -b * .95 * k)], 28, 2)]
    R = math.radians(rot * sx)
    tw = lambda o: [V((p.x * math.cos(R) - p.y * math.sin(R), p.x * math.sin(R) + p.y * math.cos(R))) for p in o]
    return [panel(s, d, tw(alm(1.28)), h * .45, "ink", bev=.12, nr=2), panel(s, d, tw(alm(1)), h * .8, "eye", bev=.16, nr=3, dome=h * .9),
            panel(s, d, ell(b * .20, b * .52, 2, 16, -sx * a * .12, 0), h * 1.75, "ink", bev=.25, nr=2, dome=h * .15),
            panel(s, d, ell(b * .14, b * .14, 2, 12, -sx * a * .02 - b * .10, b * .30), h * 2.2, "soft", bev=.4, nr=1)]


def sickle(p, r, seg=11):
    """an ivory claw with a dark plum root"""
    return htube(p, [r, r * 1.05, r * .72, .012], [IV_D, IV, IV_L, IV_L], n=11, seg=seg)


# ---------------------------------------------------------------- WASP
def wasp():
    """a flying plum: almost all head, two cross lamps, a striped tail. Origin at the hero's feet, body centre .95 m above."""
    r = Rig2("wasp", .74)
    r.node("root", None, (0, 0, 0))
    ts = Surf((0, .12, .98), (.34, .34, .33), .95, .95)
    r.node("body", "root", (0, .05, .98), [paint(blob(ts, "hide", 7), [PL_K, PL_D], up_(.6, 1.3)),
        *[htube([V((0, .02, .98)) + V((math.sin(t) * .22, -.10, math.cos(t) * .22)), V((0, -.05, .98)) + V((math.sin(t) * .50, -.10, math.cos(t) * .50))], [.15, .15, .05], [IV_D, IV, IV_L], n=8, seg=5) for t in (2 * PI * i / 9 for i in range(9))]])
    hs = Surf((0, -.36, 1.12), (.62, .50, .52), .92, .92, lambda p: (p.x * (1 + .22 * p.z), p.y, p.z))
    head = [paint(blob(hs, "hide", 11), [PL_D, PL, PL_L], up_(.62, 1.66)),
            paint(panel(hs, (0, -1, .72), diamond(.17, .36), .04, "hide", bev=.2, nr=2), [IV_D, IV_L], up_(1.2, 1.6))]
    for sx in (1, -1):
        head += cross_eye(hs, sx, (.52, -1, .02), .50, .40, 16, .05)
        head += [sickle([(sx * .28, -.40, 1.52), (sx * .52, -.42, 1.72), (sx * .58, -.44, 1.96), (sx * .40, -.46, 2.12)], .115),
                 sickle([(sx * .20, -.76, .80), (sx * .22, -.86, .66), (sx * .07, -.88, .54)], .085, 7)]
        b = [hs.at(V((sx * u, -1, z)).normalized(), h) for u, z, h in ((.06, .16, .07), (.36, .40, .10), (.80, .62, .10), (1.15, .62, .03))]
        head.append(htube(b, [.05, .10, .09, .02], [PL_K, PL_D, PL], n=9, seg=9))
    r.node("head", "body", (0, -.10, 1.05), head)
    # tail curls under him, sting forward
    a1 = Surf((0, .44, .72), (.47, .45, .42), .95, .95)
    ax = V((0, -.30, 1))
    abd = [paint(blob(a1, "hide", 9), [PL_K, PL_D, PL], up_(.3, 1.1)), band(a1, -4, 24, .03, "hide", IV, 30, ax), band(a1, -52, -28, .03, "hide", IV, 26, ax),
           torus((0, .53, .30), (0, .25, -1), .13, .05, "gold", n=16, m=6),
           htube([(0, .54, .30), (0, .55, .12), (0, .44, -.10)], [.11, .08, .01], [W1, W1], n=9, seg=6, mat="bioGlow")]
    r.node("abd", "body", (0, .28, .92), abd)
    r.pair("wing*", "body", (.20, .22, 1.28), wing((.20, .22, 1.28), 30, 1.42, .74, .16, .032, .014, (.34, .6)) + wing((.20, .26, 1.20), -4, .98, .50, .2, .026, .012, (.45,)), side=1)
    r.pair("arm*", "body", (.26, -.18, .80), [htube([(.26, -.18, .80), (.50, -.38, .74), (.54, -.50, .50)], [.07, .06, .05], [PL_D, PL], n=8, seg=6), sickle([(.54, -.50, .52), (.52, -.56, .36), (.42, -.62, .22)], .06, 6)], side=1)
    r.pair("leg*", "body", (.22, .10, .72), [htube([(.22, y, .72), (.44, y + .06, .62), (.42, y + .16, .28)], [.055, .045, .015], [PL_D, PL, IV_D], n=7, seg=7) for y in (.04, .28)], side=1)
    r.build(.28, ao_tint=AO)


# ---------------------------------------------------------------- THE HORNET
def hornet():
    """9.5 m across the wings. Origin = chest; horned head above and in front, striped tail and sting hanging below."""
    r = Rig2("hornet", .66)
    r.node("root", None, (0, 0, 0))
    ts = Surf((0, .05, 0), (.98, .86, .92), .9, .9, lambda p: (p.x * (1 + .16 * p.z), p.y, p.z))
    body = [paint(blob(ts, "hide", 11), [PL_K, PL_D, PL], up_(-1.0, .9)),
            tube([(0, -.2, .5), (0, -.55, .95)], [.55, .50], "hide", PL_K, n=14, seg=4),
            tube([(0, .1, -.6), (0, .28, -1.0)], [.42, .36], "hide", PL_K, n=12, seg=4)]
    # fur collar
    nk = V((0, -.42, .60))
    n_ = V((0, -.62, .78)).normalized()
    fx, fy, _ = frame(n_)
    for i in range(13):
        t = 2 * PI * (i + .5) / 13
        e = fx * math.cos(t) + fy * math.sin(t)
        k = 1 + .16 * (i & 1)
        body.append(htube([nk + e * .50, nk + e * .84 * k - n_ * .02, nk + e * 1.07 * k - n_ * .24], [.18, .21, .02], [IV_D, IV, IV_L], n=9, seg=6))
    for sx in (1, -1):    # shoulders
        body += [ball((sx * .92, -.22, .22), .36, "hide", 6, PL_D), torus((sx * 1.12, -.30, .28), (1 * sx, -.25, .2), .255, .055, "gold", n=22, m=6),
                 ball((sx * .80, -.22, -.34), .27, "hide", 6, PL_D)]
    r.node("body", "root", (0, 0, 0), body)

    # An amber thorax guard fractures down its centre, then loses the right-hand plate.
    chest = (0, -1, -.27)
    def armor(out):
        return paint(panel(ts, chest, poly(out, 36, 1), .14, "hide", bev=.18, nr=2, dome=.025),
                     [AMBER_D, AMBER, AMBER_L], up_(-.8, .26))
    upper_l, upper_r = (-.53, .25), (.53, .25)
    side_l, side_r = (-.43, -.17), (.43, -.17)
    r.node("plateIntact", "body", (0, 0, 0), [
        armor([upper_l, (0, .44), upper_r, side_r, (0, -.58), side_l]),
        panel(ts, chest, diamond(.12, .20), .19, "ink", bev=.18, nr=2)])
    r.node("plateLeft", "body", (0, 0, 0), [
        armor([upper_l, (-.06, .42), (-.13, .22), (.01, .09), (-.14, -.13), (-.10, -.35), (0, -.58), side_l])])
    r.node("plateRight", "body", (0, 0, 0), [
        armor([(.03, .41), upper_r, side_r, (.11, -.50), (-.01, -.33), (-.02, -.14), (.14, .11), (-.02, .25)])])
    r.node("plateUnder", "body", (0, 0, 0), [
        panel(ts, chest, poly([(-.48, .24), (0, .35), (.48, .24), (.37, -.18), (0, -.50), (-.37, -.18)], 32, 1), .038,
              "ink", bev=.14, nr=2),
        *[panel(ts, chest, ell(.20 - .038 * i, .038, 2, 20, .14 - .038 * i, .11 - .14 * i, rot=-18), .080,
                "bioGlow", bev=.20, nr=2) for i in range(3)]])

    hc = V((0, -1.12, 1.30))
    hs = Surf(hc, (1.0, .84, .92), .9, .9, lambda p: (p.x * (1 + .30 * p.z if p.z > 0 else 1 + .52 * p.z), p.y - (.16 * p.z * p.z if p.z < 0 else 0), p.z * (1.22 if p.z < 0 else 1)))
    head = [paint(blob(hs, "hide", 14), [PL_K, PL_D, PL, PL_L], up_(.1, 2.2)),
            # nose blade and cheek stripes
            paint(panel(hs, (0, -1, -.42), poly([(-.10, .42), (.10, .42), (.15, .02), (0, -.44), (-.15, .02)], 30, 1), .07, "hide", bev=.2, nr=2), [PL_D, PL_L], up_(.3, 1.3))]
    for sx in (1, -1):
        head += cross_eye(hs, sx, (.50, -1, .02), .44, .27, 24, .085)
        head += [paint(panel(hs, (sx * .62, -1, -.58), ell(.27, .065, 2.4, 20, rot=-sx * 48), .05, "hide", bev=.3, nr=2), [IV_D, IV], up_(.3, 1.0)),
                 panel(hs, (sx * 1, -.30, .10), ell(.30, .40, 2.4, 22), .05, "hide", PL_D, bev=.2, nr=2)]
    r.node("head", "body", (0, -.52, .88), head)
    # crown: two great horns, two small ones and a stone between them
    cc = V((0, -1.18, 2.02))
    cr = [paint(panel(hs, (0, -1, 1.12), poly([(-.40, .22), (0, .40), (.40, .22), (.16, -.20), (0, -.44), (-.16, -.20)], 34, 2), .07, "gold", bev=.16, nr=2), [W1, W1], up_(0, 1)),
          htube([cc + V((0, -.32, -.24)), cc + V((0, -.40, .10)), cc + V((0, -.26, .82))], [.17, .23, .012], [W1, W1], n=6, seg=7, mat="bioGlow", k=1)]
    for sx in (1, -1):
        cr += [htube([cc + V((sx * .42, -.06, -.06)), cc + V((sx * .72, -.10, .34)), cc + V((sx * .78, -.16, .92)), cc + V((sx * .46, -.22, 1.34))], [.20, .19, .13, .012], [IV_D, IV, IV_L, IV_L], n=11, seg=12)]
    r.node("crown", "head", cc, cr)
    r.pair("horn*", "head", (.86, -1.05, 1.86), [
        ball((.88, -1.05, 1.80), .33, "hide", 6, PL_D), torus((1.04, -1.06, 1.86), (1, 0, .30), .28, .06, "gold", n=22, m=6),
        htube([(.90, -1.05, 1.80), (1.50, -1.06, 1.86), (2.02, -1.12, 2.36), (2.02, -1.20, 3.02), (1.62, -1.26, 3.48)], [.27, .29, .23, .15, .012], [IV_D, IV, IV_L, IV_L], n=13, seg=16)], side=1)
    for sfx, sx in (("L", 1), ("R", -1)):     # the scowl
        c0 = hs.at(V((sx * .5, -1, .42)).normalized(), .08)
        b = [hs.at(V((sx * u, -1, z)).normalized(), h) for u, z, h in ((.03, -.10, .11), (.24, .20, .20), (.60, .50, .21), (1.02, .72, .13), (1.35, .74, .02))]
        r.node("brow" + sfx, "head", c0, [htube(b, [.07, .16, .17, .10, .02], [PL_K, PL_D, PL, PL], n=11, seg=13)])
    j0 = V((.34, -1.72, .52))
    r.pair("jaw*", "head", j0, [ball(j0, .17, "hide", 5, PL_D), torus(j0 + V((.02, -.05, -.10)), (.1, -.25, -1), .145, .035, "gold", n=16, m=6),
                                sickle([j0 + V((.02, -.04, -.08)), j0 + V((.14, -.14, -.38)), j0 + V((.02, -.18, -.70)), j0 + V((-.24, -.16, -.84))], .155)], side=1)

    # tail: three rings that bend, then the sting
    def seg(c, rr, stripes, tilt=(0, 0, 1)):
        s = Surf(c, rr, .94, .94)
        return [paint(blob(s, "hide", 10), [PL_K, PL_D, PL], up_(c[2] - rr[2], c[2] + rr[2] * 1.2))] + [band(s, a, b, .045, "hide", AMBER_L, 40, V(tilt)) for a, b in stripes]
    r.node("abd1", "body", (0, .28, -.86), seg((0, .36, -1.42), (.90, .84, .66), ((-2, 26), (-62, -34))))
    r.node("abd2", "abd1", (0, .40, -1.78), seg((0, .42, -2.14), (.80, .74, .54), ((-26, 8),)))
    r.node("abd3", "abd2", (0, .42, -2.44), seg((0, .42, -2.70), (.60, .56, .44), ((-20, 16),)))
    p = V((0, .42, -3.02))
    r.node("sting", "abd3", p, [lathe(p, (0, 0, -1), [(.36, -.10), (.40, .02), (.30, .16), (.24, .16)], "gold", n=24),
                                htube([p + V((0, 0, .05)), p + V((0, 0, -.45)), p + V((0, 0, -1.42))], [.23, .17, .010], [(.85, .7, .85), W1, W1], n=9, seg=9, mat="bioGlow")])
    m = p + V((0, 0, -1.42))
    r.node("muzzle", "sting", m)
    r.node("spit", "sting", m, [ball(m, .34, "bioGlow", 7)])      # grows while she charges

    a, b = V((.52, .52, .55)), V((.56, .58, .22))
    for i, pivot, shape in ((1, a, (25, 4.55, 1.95, .10, .106, .036)),
                            (2, b, (-5, 3.45, 1.30, .14, .080, .032, (.36, .62)))):
        r.pair(f"wing*{i}", "body", pivot, side=1)
        r.pair(f"wing*{i}Intact", f"wing*{i}", pivot, wing(pivot, *shape, boss=True), side=1)
        r.node(f"wingR{i}Torn", f"wingR{i}", (-pivot.x, pivot.y, pivot.z), mirror(wing(pivot, *shape, boss=True, torn=True)))

    def limb(i, h, k, t, claw, r0):
        h, k, t = V(h), V(k), V(t)
        d, s = k - h, t - k
        r.pair(f"leg*{i}", "body", h, [htube([h, h + d * .5 + V((0, 0, .06)), k], [r0, r0 * 1.12, r0 * .86], [PL_K, PL_D, PL], n=12, seg=8), ball(k, r0 * 1.12, "hide", 6, PL_K)], side=1)
        r.pair(f"shin*{i}", f"leg*{i}", k, [torus(k + s * .14, s, r0 * 1.02, r0 * .22, "gold", n=20, m=6),
            htube([k + s * .1, k + s * .5 + V((.05, 0, .02)), t], [r0 * .92, r0 * 1.42, r0 * 1.15], [PL, PL_D, PL_L], n=12, seg=9), torus(t - s * .04, s, r0 * 1.12, r0 * .22, "gold", n=20, m=6)], side=1)
        r.pair(f"toe*{i}", f"shin*{i}", t, None, side=1)
        r.pair(f"claw*{i}", f"shin*{i}", t, [sickle([t + V(q) for q in claw], r0 * 1.12, 13)], side=1)
    limb(1, (.98, -.28, .24), (2.05, -.72, .74), (2.62, -1.22, -.42), ((0, 0, .04), (.10, -.18, -.45), (-.02, -.34, -1.00), (-.44, -.40, -1.46)), .235)
    limb(2, (.82, -.28, -.36), (1.48, -.66, -.16), (1.72, -1.10, -1.02), ((0, 0, .04), (.06, -.14, -.34), (-.03, -.25, -.76), (-.34, -.28, -1.10)), .185)
    h = V((.58, .28, -.48))
    r.pair("leg*3", "body", h, [htube([h, h + V((.62, .30, -.10)), h + V((.80, .52, -.80)), h + V((.66, .74, -1.62))], [.15, .14, .10, .015], [PL_K, PL_D, PL, IV], n=9, seg=13)], side=1)
    r.build(.62, ao_tint=AO, grad=.88)


ALL3 = {"hornet": hornet, "wasp": wasp}
if __name__ == "__main__":
    want = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else list(ALL3)
    for k in want:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        ALL3[k]()
