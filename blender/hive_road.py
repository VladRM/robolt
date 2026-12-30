"""ROBOLT chapter 5, the Hive: its organs that attack the road, and what stands on it -> public/models/hive_road.glb

    blender -b -P blender/hive_road.py [-- OUT.glb module ...]

glTF coordinates (X right, Y up, +Z toward the player), helpers of play.py. Every module is ONE mesh with ONE material, `organ`:
COLOR_0.rgb is the square root of its colour with the shade baked in, COLOR_0.a = 1 - how much it glows (src/render/organs.ts).

pulse        two glands that grip both parapets; what lies over y = .5 swells
stalk        straight up from y = 0 to 9, bent by the game along a chain; the mound it grows from is modelled 20 m lower and stays put
eyehead      looks along +Z, origin = centre of the ball (drawn by the game); upper lid modelled 20 m higher, lower lid 40 m higher
tentacle     like the stalk, 12 m long, suckers on its +Z side
resin_block  (pillar)   sac (cargo)   comb_cell (the shell of the cocoon; nodes silk1-4, lining, thread)   vent (grows over the robots' fan)
"""
import math, os, random, struct, json, sys
import bpy, bmesh
from mathutils import Matrix, Vector as V, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import port as P0
from port import R, PL

OUT = os.path.join(os.path.dirname(HERE), "public", "models", "hive_road.glb")
PI, TAU = math.pi, math.tau
box, ico, poly, skin, lathe, tube, flesh, group, done, child, T, rot, fang, catmull, lin = (PL[k] for k in "box ico poly skin lathe tube flesh group done child T rot fang catmull lin".split())
PM, SH, GL = PL["MATS"], PL["SHADE"], PL["GLOW"]
UP, FRONT = (0, 0, 0), (PI / 2, 0, 0)
mix = lambda a, b, t: tuple(p + (q - p) * t for p, q in zip(a, b))
hexc = lambda h: lin(h)[:3]
sm = PL["smooth01"]

# what a surface is made of: name -> (dark, middle, light), chosen by how high and how proud a point is; glowing ones have one colour and a strength
FLESH = {"meat": ("3A1844", "8C3C88", "DB93BC"), "deep": ("24102E", "4C2256", "7E3F7C"), "horn": ("4A2450", "C08FB4", "F3DDE0"), "resin": ("4E2350", "9C5590", "E5B0C6"), "wax": ("6B4560", "C79AA8", "F0D8CC")}
LIGHT = {"vein": ("22E3DC", 1.0), "dim": ("1FA7A6", .55), "core": ("9CFFF4", 1.0), "gum": ("0F6F78", .30), "maw": ("22E3DC", .85)}
for n in FLESH:
    PM[n] = (FLESH[n][1], .4, 0, None, 0)
    SH[n] = (.80, 1.0, (.30, .22, .40))
for n in LIGHT:
    PM[n] = (LIGHT[n][0], .4, 0, None, 0)
    GL.add(n)
COUNT = {}


def organ(ob, y0=None, y1=None, noise_=.5):
    """Colours by material and place, then a single material for all of it."""
    me = ob.data
    of = [0] * len(me.vertices)
    for p in me.polygons:
        for i in p.vertices:
            of[i] = p.material_index
    names = [m.name for m in me.materials]
    ys = [v.co.z for v in me.vertices if -15 < v.co.z < 15] or [0, 1]
    a, b = min(ys) if y0 is None else y0, max(ys) if y1 is None else y1
    col = me.color_attributes["Color"].data
    nrm = [V(n.vector) for n in me.vertex_normals]
    for i, v in enumerate(me.vertices):
        n = names[of[i]]
        c = col[i].color
        if n in LIGHT:
            h, k = LIGHT[n]
            col[i].color = (*(math.sqrt(q) for q in hexc(h)), 1 - k)
            continue
        lo, mid, hi = (hexc(h) for h in FLESH[n])
        y = v.co.z + (20 if v.co.z < -15 else 0) - (40 if v.co.z > 35 else 20 if v.co.z > 15 else 0)
        t = sm(a, b, y) * .55 + .30 * sm(-.3, 1, nrm[i].z) + noise_ * .5 * noise.noise(v.co * 1.7) + noise_ * .25 * noise.noise(v.co * 5)
        t = min(1, max(0, t))
        base = mix(lo, mid, t * 2) if t < .5 else mix(mid, hi, t * 2 - 1)
        col[i].color = (*(math.sqrt(max(0, min(1, p * q))) for p, q in zip(base, c)), 1)
    m = bpy.data.materials.get("organ") or bpy.data.materials.new("organ")
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .3
    for p in me.polygons:
        p.material_index = 0
    me.materials.clear()
    me.materials.append(m)
    return ob


def cull(ob, keep=()):
    """Drops the faces nobody can see from the road in front (after the shade is baked). `keep`: materials left whole, for what throws the shadow."""
    me, names = ob.data, [m.name for m in ob.data.materials]
    tree = BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(f.vertices) for f in me.polygons])
    eyes = [V((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) for a in (math.radians(q) for q in range(-80, 81, 20)) for e in (.05, .30, .65, 1.1)]
    gone = set()
    for f in me.polygons:
        if names[f.material_index] in keep:
            continue
        c, n = f.center, f.normal
        pts = [c + n * .004] + [c.lerp(me.vertices[i].co, .8) + n * .004 for i in f.vertices]
        if not any(n.dot(d) > .02 and any(tree.ray_cast(q, d)[0] is None for q in pts) for d in eyes):
            gone.add(f.index)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in gone], context="FACES")
    bm.to_mesh(me)
    bm.free()
    return ob


def bvh():
    """Everything built so far, to lay veins on."""
    vs, fs = [], []
    for p in PL["parts"]:
        k = len(vs)
        vs += [V((v.co.x, v.co.z, -v.co.y)) for v in p.data.vertices]
        fs += [tuple(i + k for i in f.vertices) for f in p.data.polygons]
    return BVHTree.FromPolygons(vs, fs)


def lay(tree, c, dirs, lift=.0, far=6):
    """Points where rays coming in along `dirs` toward c touch the surface."""
    out = []
    for d in dirs:
        d = V(d).normalized()
        h = tree.ray_cast(V(c) + d * far, -d, far)
        if h[0] is not None:
            out.append(h[0] + d * lift)
    return out


def vein(tree, c, dirs, r=.05, m="vein", n=5, taper=.35, lift=.0):
    q = lay(tree, c, dirs, lift)
    q = [p for i, p in enumerate(q) if not i or (p - q[i - 1]).length < .75 and abs((p - V(c)).length - (q[i - 1] - V(c)).length) < .3]
    if len(q) > 2:
        tube(m, q, [r * taper, r, r * .9, r * taper], n, 2)


def sph(a, e):
    """direction: a = round about Y from +Z, e = height angle"""
    return (math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e))


# ---------------------------------------------------------------- the pulse: jump
def pulse():
    for s in (-1, 1):
        rng = random.Random(3 + s)
        c = V((s * 4.72, 1.95, 0))
        # roots first: they hug the parapet and never move
        limbs = []
        for z, k in ((-1.25, 1), (-.35, 1.15), (.55, 1.1), (1.35, .9)):
            limbs.append(([(s * 4.6, 1.25, z * .6), (s * 3.93, .98, z * .95), (s * 3.62, .50, z * 1.1), (s * 3.66, .14, z * 1.25), (s * 3.36, .02, z * 1.42)], [.30 * k, .23 * k, .16 * k, .14 * k, .045]))
            limbs.append(([(s * 4.8, 1.2, z * .6), (s * 5.05, .6, z), (s * 5.0, -.3, z * 1.1), (s * 4.8, -1.3, z * 1.25)], [.34, .26, .20, .10]))
        # the sac: two chambers and an ear, leaning in over the road
        blobs = [(c + V((s * .1, .12, .1)), (1.22, 1.22, 1.36)), (c + V((s * .52, 1.12, -.42)), (.86, .80, .90)), (c + V((-s * .26, .98, .66)), (.66, .62, .66)), (c + V((s * .1, -.55, 0)), (.95, .62, 1.30))]
        limbs += [([c + V((-s * .3, -.35, .55)), (s * 3.92, 1.28, .98), (s * 3.62, 1.02, 1.36)], [.62, .50, .47]),                                           # the spout
                  ([c + V((s * .2, 1.2, -.4)), (s * 5.15, 4.05, -.55), (s * 6.0, 4.30, -.8), (s * 6.75, 3.3, -1.0), (s * 6.95, 1.2, -1.1), (s * 6.8, -2.2, -1.1)], [.46, .38, .36, .36, .38, .42]),   # great vessel, over and down the outside
                  ([c + V((-s * .1, 1.1, .55)), (s * 4.45, 3.65, .75), (s * 5.05, 3.95, .35), (s * 5.3, 3.4, -.4)], [.30, .22, .20, .24])]
        flesh("meat", limbs, blobs, voxel=.085, tris=1900, smooth=4)
        t = bvh()
        # the spout's lip and its throat
        with group(T(s * 3.60, 1.00, 1.40) @ rot(.18, -s * .82, 0)):
            lathe("resin", [(.42, -.16), (.55, -.04), (.58, .06), (.50, .14), (.38, .10), (.33, -.06)], 14, UP, FRONT, 1.15, cap0=False)
            lathe("maw", [(.345, -.03), (.2, -.05)], 10, UP, FRONT)
        # veins branch up over the chambers
        for a0, e0, e1, w, r in ((-.2, -.55, 1.15, .5, .060), (.75, -.6, 1.2, -.35, .055), (1.6, -.5, 1.0, .4, .05), (-1.0, -.45, 1.0, -.4, .055), (2.5, -.5, 1.1, .3, .05), (-1.9, -.4, .9, .3, .045)):
            f = lambda q, o=0: sph(-s * (a0 + w * math.sin(q * 4.2 + a0) * .55 + o * q), e0 + (e1 - e0) * q)
            vein(t, c + V((0, .25, 0)), [f(i / 9) for i in range(10)], r)
            vein(t, c + V((0, .25, 0)), [f(.42 + i / 10, 1.1) for i in range(6)], r * .7, taper=.2)
        for z in (-1.25, -.35, .55, 1.35):                                       # talons that hold the coping
            fang("horn", (s * 3.70, .50, z * 1.1), (-s * .5, -.75, .1), .52, .13, (s * .10, -.10, 0), 7)
        for y, a, L in ((3.35, .4, .55), (3.15, -.5, .48), (2.75, 1.25, .42), (2.7, -1.3, .42)):
            q = lay(t, c + V((0, y - 1.95, 0)), [(math.sin(a) * -s, .55, math.cos(a))], 0, 9)
            if q:
                fang("horn", q[0] - V((0, .06, 0)), (math.sin(a) * -s, 1.0, math.cos(a) * .9), L, .12, (0, .10, -.06), 6)
    for p in PL["parts"]:                                                        # a fifth larger, still holding the same edge
        for v in p.data.vertices:
            s = 1 if v.co.x > 0 else -1
            v.co.x, v.co.y, v.co.z = s * 3.62 + (v.co.x - s * 3.62) * 1.2, v.co.y * 1.2, .5 + (v.co.z - .5) * 1.2
    return organ(done("pulse", True, .72, (0, 2.9), dist=.8), .3, 4.0)


def mound(s=1.0, seed=1, r=1.0):
    """Torn, lipped socket on the outside of the parapet, 20 m lower than it belongs. Its middle is the root of the chain."""
    rng, k = random.Random(seed), 20
    with group(T(0, -k, 0)):
        limbs = [([(math.sin(a) * .30 * r, .30, math.cos(a) * .30 * r), (math.sin(a) * .95 * r, -.05, math.cos(a) * .95 * r), (math.sin(a + .25) * 1.55 * r, -.95, math.cos(a + .25) * 1.55 * r), (math.sin(a + .4) * 1.75 * r, -2.6, math.cos(a + .4) * 1.75 * r)], [.40 * r, .36 * r, .28 * r, .16 * r]) for a in (TAU * i / 7 + rng.uniform(-.15, .15) for i in range(7))]
        flesh("deep", limbs, [((0, -.75, 0), (1.15 * r, .95, 1.15 * r))], voxel=.11, tris=760, smooth=3)
        for i in range(7):                                                       # petals of the lip
            a = TAU * (i + .5) / 7
            tube("resin", [(math.sin(a) * .62 * r, -.05, math.cos(a) * .62 * r), (math.sin(a) * .86 * r, .32, math.cos(a) * .86 * r), (math.sin(a) * 1.10 * r, .58, math.cos(a) * 1.10 * r)], [.24 * r, .19 * r, .02], 6, 2)
        for i in range(5):
            a = TAU * (i + .2) / 5
            ico("vein", (math.sin(a) * 1.18 * r, -.42, math.cos(a) * 1.18 * r), (.13, .16, .13), 1)


def limb(L, r0, r1, n, rows, ring, amp, flat=1.0, power=1.0):
    """The bare limb: rings of `n` points up +Y, swollen between `ring` creases."""
    out = []
    for i in range(rows + 1):
        t = i / rows
        r = r0 + (r1 - r0) * t ** power
        c = (t * ring) % 1
        r *= 1 + amp * (math.sin(PI * c) ** .55 - .6) * (1 - t * .4)
        out.append([(math.sin(TAU * j / n) * r, t * L, math.cos(TAU * j / n) * r * flat) for j in range(n)])
    return out


# ---------------------------------------------------------------- the tentacle: slide
def tentacle():
    L, n = 12.0, 11
    rad = lambda t: .66 + (.10 - .66) * t ** .85
    rr = limb(L, .66, .10, n, 60, 20, .16, .92, .85)
    skin("meat", rr, True, True)
    tube("meat", [(0, L - .02, 0), (0, L + .22, 0), (0, L + .42, .0)], [.10, .07, .01], 8, 2)
    for i in range(26):                                                          # two rows of suckers: a pale rim round a light
        t = (i + .5) / 26 * .93
        r = rad(t)
        for s in (-1, 1):
            a = s * .50
            q, w = V((math.sin(a) * r * .97, (t + s * .008) * L, math.cos(a) * r * .90)), r * .40 + .015
            with group(T(*q) @ rot(0, a, 0)):
                lathe("resin", [(w * .95, -.04), (w * 1.02, w * .22), (w * .82, w * .42), (w * .60, w * .30)], 8, UP, FRONT, 1.1, cap0=False)
                lathe("vein", [(w * .60, w * .30), (w * .2, w * .36)], 7, UP, FRONT)
    for i in range(13):                                                          # thorns down the back
        t = .06 + i / 13 * .86
        r = rad(t)
        fang("horn", (0, t * L, -r * .80), (0, .55, -1), .26 + r * .85, r * .36, (0, .16, .06), 6)
    for s in (-1, 1):                                                            # a vein along each side
        tube("vein", [(s * (rad(t) * 1.035), t * L, math.sin(t * 26) * rad(t) * .30 - .04) for t in (i / 22 * .96 for i in range(23))], [.055, .05, .035, .015], 5, 2)
    mound(1, 4, .92)
    return organ(done("tentacle", False, .9, (-1, 6), dist=.5, rays=18), -2, 13, .35)


# ---------------------------------------------------------------- the eye: leave the lane
def stalk():
    L, n = 9.0, 9
    rad = lambda t: .40 + (.23 - .40) * t
    skin("meat", limb(L, .40, .23, n, 44, 15, .13), True, True)
    for s in (0, PI):                                                            # two sinews wind round it, one of them alive
        q = [(math.sin(s + t * 9) * rad(t) * 1.05, t * L, math.cos(s + t * 9) * rad(t) * 1.05) for t in (i / 30 * .985 for i in range(31))]
        tube("vein" if s else "resin", q, [.055, .05, .045] if s else [.13, .10, .085], 5, 1)
    for i in range(6):
        t = .12 + i * .14
        a = i * 2.4
        fang("horn", (math.sin(a) * rad(t) * .8, t * L, math.cos(a) * rad(t) * .8), (math.sin(a), .8, math.cos(a)), .34, .10, (0, .12, 0), 5)
    mound(1, 9, .74)
    return organ(done("stalk", False, .9, (-1, 5), dist=.4, rays=18), -2, 10, .35)


def eyehead():
    B = .74                                                                      # radius of the ball
    # the cup behind the ball, its neck, the brow
    flesh("meat", [([(0, -.10, -.55), (0, -.02, -1.0), (0, .0, -1.45)], [.62, .42, .27]),
                   ([(-.92, -.02, .05), (-.72, .74, .16), (0, 1.04, .22), (.72, .74, .16), (.92, -.02, .05)], [.12, .24, .22, .24, .12]),
                   ([(-.92, .02, .05), (-.66, -.66, .10), (0, -.90, .14), (.66, -.66, .10), (.92, .02, .05)], [.12, .16, .15, .16, .12])],
          [((0, 0, -.42), (.98, .96, .62))], voxel=.062, tris=1150, smooth=3)
    for x, y, L, b in ((0, 1.10, .95, 0), (-.46, .98, .78, -.16), (.46, .98, .78, .16), (-.84, .62, .55, -.18), (.84, .62, .55, .18)):   # a crown of horns: small sister of the Queen's
        fang("horn", (x, y - .06, .06), (x * .75, 1, -.28), L, .15, (b, .05, .18), 8)
    for s in (-1, 1):
        fang("horn", (s * .60, -.70, .06), (s * .5, -1, .15), .42, .11, (0, 0, .12), 6)
        tube("vein", [(s * .30, .86, .40), (s * .66, .62, .36), (s * .90, .12, .20), (s * .74, -.42, .24), (s * .34, -.74, .32)], [.02, .055, .06, .05, .02], 5, 3)
    # lids: shells round the ball that turn about X; closed they meet at the middle
    for up, k in ((1, 20), (-1, 40)):
        with group(T(0, k, 0)):
            rows = []
            for i in range(9):                                                   # from the lip to the back
                e = PI * (.0 + .62 * i / 8)
                rim_ = 1 + (.085 if i < 1 else .05 if i < 2 else 0)
                rows.append([V((math.cos(a) * 1.0, math.sin(e) * math.sin(a) * up, math.cos(e) * math.sin(a))) * (B + .075) * rim_ for a in (PI * (.03 + .94 * j / 12) for j in range(13))])
            inner = [[p * .925 for p in r] for r in rows]
            for grid, flip in ((rows, 0), (inner, 1)):
                bm = bmesh.new()
                vs = [[bm.verts.new(p) for p in r] for r in grid]
                for a, b in zip(vs, vs[1:]):
                    for j in range(12):
                        q = (a[j], a[j + 1], b[j + 1], b[j])
                        bm.faces.new(q if (up > 0) == bool(flip) else q[::-1])
                if not flip:                                                     # the lip's edge closes the gap between the two shells
                    e = [bm.verts.new(p) for p in inner[0]]
                    for j in range(12):
                        q = (vs[0][j], e[j], e[j + 1], vs[0][j + 1])
                        bm.faces.new(q if up > 0 else q[::-1])
                PL["finish"](bm, "resin" if up > 0 else "meat", 1.05 if not flip else .5)
            tube("vein", [V((math.cos(a), up * .10 * math.sin(a), math.sin(a))) * (B + .135) for a in (PI * (.08 + .84 * j / 10) for j in range(11))], [.014, .04, .045, .04, .014], 5, 1)
    return organ(done("eyehead", False, .9, (-1, 1), dist=.5), -1, 1.6, .4)


# ---------------------------------------------------------------- go round: tall and solid
def hexa(r, k=1.0, a0=PI / 6):
    return [(math.cos(a0 + TAU * i / 6) * r * k, math.sin(a0 + TAU * i / 6) * r * k) for i in range(6)]


def column(x, z, r, h, tilt, seed, lit=1.0):
    """One cell of old comb, standing: waxen edges round panes with light behind them, a sunken lid of resin on top."""
    rng = random.Random(seed)
    with group(T(x, 0, z) @ rot(tilt[0], rng.uniform(-.12, .12), tilt[1])):
        ring = lambda k, y: [(px, y, pz) for px, pz in hexa(r, k, PI / 6)]
        skin("deep", [ring(.90, 0), ring(.90, h - .04)], False, False, smooth=False)
        for i in range(6):                                                       # corner posts
            p, q = hexa(r * .93)[i], hexa(r * .90)[i]
            tube("wax", [(p[0] * 1.10, -.02, p[1] * 1.10), (p[0], .25, p[1]), (p[0], h, p[1])], [.16, .095, .10], 5, 1)
        skin("resin", [[V((px, y, pz)) for px, pz in hexa(r, k)] for k, y in ((1.12, -.02), (1.12, .10), (.98, .20))], False, False)
        d, rows = r * .90 * math.cos(PI / 6), max(2, round((h - .3) / .62))
        for i in range(6):                                                       # on the sides that can be seen: cells one over another, light behind their lids
            a = PI / 6 + TAU * (i + .5) / 6
            if math.sin(a) < -.2:
                continue
            hh, w = (h - .26) / rows / 2, r * .40
            for j in range(rows):
                on = rng.random()
                m = "core" if on < .16 * lit else "vein" if on < .55 * lit else "dim" if on < .88 else "gum"
                six = lambda k: [(-w * k, -hh * .46 * k), (0, -hh * .98 * k), (w * k, -hh * .46 * k), (w * k, hh * .46 * k), (0, hh * .98 * k), (-w * k, hh * .46 * k)]
                with group(rot(0, PI / 2 - a, 0) @ T(0, .16 + hh * (2 * j + 1), 0)):
                    skin("wax", [[(x, y, z) for x, y in six(k)] for k, z in ((1.02, d - .02), (.90, d + .085), (.74, d + .01))], False, False, tint=.9 + .15 * j / rows)
                    poly(m, six(.77), d + .02, .01, 0, 1, back=False)
        skin("wax", [ring(.97, h - .03), ring(1.06, h + .05), ring(.95, h + .13), ring(.74, h + .03)], False, False)
        skin("dim", [ring(.76, h + .02), ring(.1, h - .03)], False, True)


def resin_block():
    column(-.46, .20, .58, 1.86, (.02, .03), 5, 1.2)
    column(.50, .16, .56, 2.34, (.01, -.035), 9, 1.3)
    column(.04, -.46, .56, 2.80, (-.02, 0), 14, .9)
    column(-.62, -.42, .34, 1.25, (0, .10), 3, .6)
    column(.72, -.44, .33, 1.55, (0, -.09), 4, .6)
    # what glued them together
    flesh("meat", [([(-1.02, .02, .50), (-.62, .22, .78), (0, .20, .80), (.62, .22, .76), (1.02, .02, .48)], [.12, .20, .17, .20, .12]),
                   ([(-.02, 0, .82), (.02, .55, .62), (-.02, 1.15, .50), (.03, 1.75, .40), (.02, 2.10, .15)], [.22, .17, .14, .12, .08]),
                   ([(-1.0, 0, -.2), (-1.02, .6, .05), (-.86, 1.2, .32), (-.55, 1.72, .60), (-.2, 1.95, .5)], [.20, .13, .10, .09, .06]),
                   ([(1.02, 0, .0), (1.0, .7, .25), (.78, 1.35, .60), (.55, 1.9, .62), (.75, 2.35, .25)], [.20, .13, .10, .08, .05])], voxel=.055, tris=620, smooth=2)
    for x, y, z, l in ((-.55, 1.86, .80, .34), (.28, 2.34, .72, .46), (.72, 2.32, .66, .26), (-.2, 1.84, .74, .22)):   # resin that ran over the edge
        tube("resin", [(x, y + .06, z - .18), (x, y + .02, z), (x, y - l * .6, z + .02), (x, y - l, z + .02)], [.09, .10, .06, .085], 5, 1, 1.2)
    return organ(cull(done("resin_block", True, .70, (0, 2.0)), ("deep",)), 0, 2.9, .3)


def sac():
    """Heavy drop on a cord, light inside, held in a net of sinew. Its foot hangs just over the road."""
    n, cy = 14, 1.12
    prof = [(.30, .06), (.62, .16), (.88, .42), (1.0, .82), (.98, 1.22), (.84, 1.62), (.60, 1.96), (.36, 2.24), (.20, 2.48)]
    f = lambda t: V(catmull([(r, y, 0) for r, y in prof], 6)[min(48, int(t * 48))])
    P = lambda a, t, k=1.0: V((math.sin(a) * f(t).x * k, f(t).y, math.cos(a) * f(t).x * .80 * k))
    skin("dim", [[P(TAU * j / n, i / 14) for j in range(n)] for i in range(0, 15, 2)], True, True)
    # brighter patches: what is stored in it
    for a, t, s in ((-.42, .42, .30), (.38, .30, .24), (.30, .58, .22), (-.15, .16, .17), (1.0, .45, .24), (-1.1, .36, .22), (-.55, .68, .15)):
        q = P(a, t, .93)
        ico("core" if s > .23 else "vein", q, (s, s * 1.1, s * .55), 2, (0, a, 0))
    m = 9                                                                        # the net: sinews down and across, knots where they meet
    lines = []
    for j in range(m):
        a = TAU * j / m
        lines.append(([P(a + .16 * math.sin(i * 1.3 + j * 2.1), i / 10, 1.03) for i in range(11)], [.05, .085, .07, .085, .12]))
    for k, t in enumerate((.10, .30, .50, .70)):
        lines.append(([P(TAU * j / 18, t + .035 * math.sin(j * 2.2 + k), 1.03) for j in range(19)], [.065, .065]))
    flesh("meat", lines + [([(0, 2.35, 0), (0, 2.70, 0), (0, 3.1, 0), (0, 3.4, 0)], [.30, .17, .10, .06])], [(P(TAU * j / m, .50, 1.0), (.11, .13, .10)) for j in range(m)], voxel=.05, tris=1900, smooth=2)
    for j in range(6):
        a = TAU * (j + .5) / 6
        fang("horn", P(a, .06, .9), (math.sin(a) * .8, -.35, math.cos(a) * .8), .34, .10, (0, .12, 0), 6)
        fang("horn", P(a + .3, .86, .9), (math.sin(a + .3), 1.1, math.cos(a + .3)), .36, .09, (0, .10, 0), 6)
    return organ(cull(done("sac", True, .80, (0, 2)), ("dim",)), 0, 2.6, .4)


# ---------------------------------------------------------------- punch to free
def comb_cell():
    """The shell of a cocoon (weaver.py) as a cell of the comb: origin and nodes the same, so the robot inside and his escape stay as they are."""
    root = bpy.data.objects.new("comb_cell", None)
    bpy.context.collection.objects.link(root)
    H = lambda k, z, a0=0.0: [V((math.cos(TAU * i / 6 + a0) * .80 * k, math.sin(TAU * i / 6 + a0) * .96 * k + .04, z)) for i in range(6)]
    quarters = ((1, 1, (0, 1)), (-1, 1, (2, 3)), (1, -1, (5, 0)), (-1, -1, (3, 4)))

    def put(name, at):
        ob = organ(done(name, False, .92, dist=.4), -1, 1.1, .4)
        p = V((at[0], -at[2], at[1]))
        ob.data.transform(Matrix.Translation(-p))
        ob.location, ob.parent = p, root

    def wall(i0, frac0, frac1, zf, zb):
        """part of one side of the hexagon, a thick waxen wall with a rolled lip"""
        prof = ((.80, zf - .02), (.84, zf + .06), (.95, zf + .09), (1.05, zf + .02), (1.04, zf - .14), (.99, zb + .10), (.93, zb), (.80, zb))
        rows = []
        for t in (frac0, (frac0 + frac1) / 2, frac1):
            rows.append([H(k, z)[i0 % 6].lerp(H(k, z)[(i0 + 1) % 6], t) for k, z in prof])
        skin("wax", rows, True, True, tint=.95)
    # node order of the cocoon: 1 = right front, 2 = left front, 3 = right back, 4 = left back (its x, seen from the player)
    for nm, sx, sides, at in (("silk1", 1, ((0, 0, .5), (5, 0, 1), (4, .5, 1)), (.35, 0, .2)), ("silk2", -1, ((2, 0, 1), (3, 0, 1), (1, .5, 1)), (-.35, 0, .2))):
        for i, a, b in ((0, 0, 1), (5, 0, 1), (1, 0, .5), (4, .5, 1)) if sx > 0 else ((2, 0, 1), (3, 0, 1), (1, .5, 1), (4, 0, .5)):
            wall(i, a, b, .40, -.02)
        # bars of resin still cross the opening: he looks out between them
        for y0, x1, y1, r in ((.92, .20, .62, .075), (-.86, .24, -.60, .07), (.10, .50, -.10, .05)):
            tube("resin", [(sx * .74, y0 * .9, .34), (sx * (.74 + x1) / 2, (y0 + y1) / 2, .47), (sx * x1, y1, .42)], [r * 1.3, r * .85, r * .45], 6, 3, 1.15)
        tube("vein", [H(.985, .47)[k % 6] for k in ((1, 0, 5, 4) if sx > 0 else (1, 2, 3, 4))][0:4], [.026, .026], 5, 1)
        put(nm, at)
    for nm, sx, at in (("silk3", 1, (.3, 0, -.3)), ("silk4", -1, (-.3, 0, -.3))):
        rows = []
        for k, z in ((1.0, .02), (1.0, -.22), (.82, -.44), (.45, -.58), (.02, -.62)):
            h = H(k, z)
            pts = [h[1].lerp(h[2], .5)] + ([h[1], h[0], h[5]] if sx > 0 else [h[2], h[3], h[4]]) + [h[4].lerp(h[5], .5)]
            rows.append(pts)
        bm = bmesh.new()
        for off, flip in ((0, False), (.07, True)):
            vs = [[bm.verts.new(p * (1 - off)) for p in r] for r in rows]
            for a, b in zip(vs, vs[1:]):
                for j in range(4):
                    q = (a[j], a[j + 1], b[j + 1], b[j])
                    bm.faces.new(q if (sx > 0) == flip else q[::-1])
        PL["finish"](bm, "resin", .9)
        put(nm, at)
    skin("dim", [[p for p in H(k, z)] for k, z in ((.77, -.03), (.77, -.18), (.62, -.36), (.25, -.46))], False, True)      # the light behind him; turned inside out below
    ob = PL["parts"][-1]
    ob.data.flip_normals()
    put("lining", (0, 0, 0))
    flesh("meat", [([(0, .78, -.05), (0, 1.12, 0), (0, 1.5, 0), (0, 2.3, 0)], [.34, .19, .11, .06]), ([(-.62, .74, .05), (-.25, 1.02, .08), (0, 1.35, 0)], [.10, .11, .07]), ([(.62, .74, .05), (.25, 1.02, .08), (0, 1.35, 0)], [.10, .11, .07])], voxel=.05, tris=280, smooth=2)
    tube("meat", [(0, 2.2, 0), (0, 7, 0), (0, 15.9, 0)], [.06, .05, .03], 6, 0)
    put("thread", (0, .92, 0))
    return root


# ---------------------------------------------------------------- friendly
def vent():
    """What has grown over the robots' fan: lips that lie open round the ring. The fan itself comes from the harbour (`fan`)."""
    limbs = []
    for i in range(9):
        a = TAU * i / 9 + (.12 if i % 2 else -.08)
        if i in (4, 5):
            continue                                                             # the side toward the player stays clean: the robots' ring shows
        a += PI
        q = lambda r, y, da=0: (math.sin(a + da) * r, y, math.cos(a + da) * r)
        limbs.append(([q(1.42, .0, .2), q(1.20, .12, .1), q(1.02, .38), q(.80, .34, -.12), q(.62, .27, -.22)], [.09, .15, .13, .08, .015]))
    flesh("meat", limbs + [([(math.sin(a) * 1.12, .06, math.cos(a) * 1.12) for a in (PI * (.30 + 1.4 * i / 12) for i in range(13))], [.05, .13, .15, .13, .05])], voxel=.05, tris=900, smooth=2)
    for i in range(7):
        a = PI * (.45 + 1.1 * i / 6)
        ico("vein", (math.sin(a) * 1.20, .20, math.cos(a) * 1.20), (.075, .085, .075), 1)
    return organ(done("vent", True, .85, (0, .4), dist=.4), 0, .5, .4)


MODULES = dict(pulse=pulse, tentacle=tentacle, stalk=stalk, eyehead=eyehead, resin_block=resin_block, sac=sac, comb_cell=comb_cell, vent=vent)


def bytes4(path):
    """city.finish, but the fourth byte of a colour is kept: it says how much a point glows."""
    src = open(P0.C.__file__).read()
    f = "def finish(path):" + src.split("def finish(path):")[1].split("\n\n\n")[0]
    f = f.replace('for c in range(3)) + b"\\xff"', "for c in range(k)) + b\"\\xff\" * (4 - k)")
    ns = dict(struct=struct, json=json)
    exec(f, ns)
    ns["finish"](path)


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = a.pop(0) if a and a[0].endswith(".glb") else OUT
    for nm in a or MODULES:
        ob = MODULES[nm]()
        COUNT[nm] = sum(len(p.vertices) - 2 for o in [ob, *ob.children] if o.data for p in o.data.polygons)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=out, use_selection=True, export_format="GLB", export_yup=True, export_apply=False, export_animations=False, export_skins=False, export_morph=False,
                              export_texcoords=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_cameras=False, export_lights=False)
    P0.unshare(out)
    R.C.finish = bytes4
    R.pack(out)
    for k, n in COUNT.items():
        print(f"== {k}: {n} tris")
    print("== total", sum(COUNT.values()))
