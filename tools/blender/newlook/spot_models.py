"""Places round the lake that are worth walking to, and the little stone keepers who sit in them with their scrolls.

A mesh whose name starts with `solid` is never drawn: the game takes it as what he bumps into and stands on.
"""
import math

from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

import gouache as g
import lake
import make_models as mm
import palette as c
from gorge_models import PLAIN, UP, at, canopy, lantern, planking, rail, save, tiled_roof
from gouache import Paint, Part
from lake_models import BRONZE, CREASE, GOLD, HEART, JADE, STONE_WARM, blend_solid, blob, curve, hollows, limb, lotus_petal, moss, thread
from make_models import T, rot, smooth

BIB = Paint('#ee5a4a', '#b0373a')
CAP_RED = Paint('#e8574a', '#a5363a')
PAPER = Paint('#fff6dd', '#ead2a4')
GEMS = [Paint('#8ff0e2', '#3fa9b8').lamp(), Paint('#c9a6ff', '#7d5fc4').lamp(), Paint('#ffb0d6', '#c7609c').lamp()]


def solid(name, parts, m):
    p = Part()
    for part, matrix in parts:
        p.join(part, matrix)
    g.to_object(f'solid {name}', p, m)


def post(r, h):
    return g.lathe([(r, 0), (r, h), (0, h)], 8, [PLAIN] * 2)


def slab(x, y, z):
    return g.box((x, y, z), PLAIN, 0)


# ------------------------------------------------------------- the keepers ---

def keeper_body(name, m, elbow, hand):
    """The child itself, its arms going from the shoulder by `elbow` to `hand` (each for the left side)."""
    robe = [blob((0, 0.02, 0.52), (0.37, 0.32, 0.36)), blob((0, 0.0, 0.76), (0.28, 0.23, 0.2)), limb((0.36, -0.12, 0.33), (-0.10, -0.36, 0.31), 0.16, 0.12), limb((-0.36, -0.12, 0.33), (0.10, -0.38, 0.33), 0.16, 0.12)]
    skin = [blob((0, -0.02, 1.17), (0.36, 0.33, 0.34)), blob((0, 0.02, 1.50), (0.10, 0.10, 0.10))]
    side = lambda s, q: (s * q[0], q[1], q[2])  # noqa: E731
    wrist = Vector(elbow).lerp(Vector(hand), 0.82)
    for s in (-1, 1):
        robe += [limb((s * 0.27, 0, 0.80), side(s, elbow), 0.10, 0.10), limb(side(s, elbow), side(s, wrist), 0.10, 0.085)]
        skin += [blob(side(s, hand), (0.085, 0.08, 0.08)), blob((s * 0.355, 0.0, 1.13), (0.055, 0.08, 0.12)), blob((s * 0.17, -0.24, 1.07), (0.12, 0.1, 0.1))]
    skin.append(blob((0, -0.345, 1.13), (0.04, 0.04, 0.035)))
    vs, ns, fs = blend_solid(robe + skin, 0.03, 3, 1200)
    kinds = []
    for kind, blobs in (('robe', robe), ('skin', skin)):
        part = Part()
        for one in blobs:
            part.join(one)
        kinds.append((kind, BVHTree.FromPolygons(part.v, part.f)))
    p, paints = Part(), []
    for v, n, dark in zip(vs, ns, hollows(vs, ns, fs, 0.4)):
        kind = min(kinds, key=lambda k: k[1].find_nearest(v)[3])[0]
        base = c.LIME.blend(c.LIME_DARK, 0.35) if kind == 'robe' else STONE_WARM.blend(c.CREAM, 0.35)
        paints.append(base.blend(c.FUR, 0.55 * smooth(0.4, 0.15, v.z)).times(1.06 - 0.7 * min(0.7, dark)))
    p.add(vs, ns, paints, fs)
    g.to_object(name, p, m)
    return BVHTree.FromPolygons(vs, fs)


def keeper():
    """A chubby little stone child sitting. `holding` has its fists up on the rods of an open scroll, `resting` its hands
    in its lap; the game shows one of them. Four different hats, one shown at a time."""
    m = g.reset()
    keeper_body('holding', m, (0.50, -0.20, 0.62), (0.655, -0.60, 0.70))
    tree = keeper_body('resting', m, (0.38, -0.12, 0.58), (0.20, -0.40, 0.52))
    p = Part()
    # A red bib with a heart, tied on by somebody kind.
    front = lambda x, z, lift: tree.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0)))[0] + Vector((0, -lift, 0))  # noqa: E731
    rows = [[front(u * w, z, 0.025) for u in (-1, -0.6, -0.2, 0.2, 0.6, 1)] for z, w in ((0.90, 0.20), (0.80, 0.24), (0.70, 0.22), (0.62, 0.12))]
    bib = Part()
    for row in rows:
        bib.add(row, [Vector((q.x * 1.5, -1, 0.15)).normalized() for q in row], [BIB] * 6, [])
    for j in range(3):
        for i in range(5):
            k = j * 6 + i
            bib.f.append((k, k + 6, k + 7, k + 1))
    p.join(bib)
    ink = CREASE
    for s in (-1, 1):
        lid = [front(s * (0.135 + 0.07 * t), 1.19 + 0.035 * (1 - t * t), 0.004) for t in (-1, -0.5, 0, 0.5, 1)]
        p.join(thread(curve(lid, 8), 0.014, ink, segments=5))
        p.join(g.ball(0.05, Paint('#f3a08c', '#c9705f'), 8, 5, (1.2, 0.35, 0.8)), T(front(s * 0.225, 1.085, 0.0)))
    p.join(thread(curve([front(0.075 * t, 1.045 + 0.028 * t * t, 0.004) for t in (-1, -0.5, 0, 0.5, 1)], 8), 0.012, ink, segments=5))
    p.join(moss(g.lathe([(0.62, -0.15), (0.60, 0.12), (0.50, 0.2), (0, 0.2)], 14, [c.LIME_DARK, c.LIME.edge(), c.LIME]), 0.5))
    for i in range(12):
        p.join(lotus_petal(0.17, 0.2, 0.16, c.LIME.blend(c.BLOSSOM, 0.45), c.BLOSSOM_LIGHT), rot('Z', 30 * i) @ T((0, -0.54, 0.04)))
    g.to_object('keeper', p, m)
    leaf = Part().join(g.lathe([(0.0, 0.07), (0.34, 0.0), (0.42, -0.07), (0.3, -0.03), (0, 0.02)], 12, [c.BUSH_TOP, c.BUSH_LOW, c.BUSH_DEEP, c.BUSH_DEEP], wobble=lambda a, r: UP * 0.06 * math.sin(3 * a) * r), T((0.02, 0, 1.55)) @ rot('Y', 9))
    leaf.join(g.tube((0.02, 0, 1.6), (0.10, 0.06, 1.78), 0.02, 0.012, c.BUSH_DEEP, 5))
    g.to_object('hat0', leaf, m)
    bird = Part().join(g.ball(0.13, c.BLUE.blend(c.WHITE, 0.2), 10, 7, (0.9, 1.15, 0.95)), T((0, 0, 1.69))).join(g.ball(0.09, c.CREAM, 8, 6), T((0, -0.07, 1.66)))
    bird.join(g.lock((0, -0.13, 1.72), (0, -0.22, 1.70), 0.03, c.BOOT)).join(g.lock((0, 0.1, 1.68), (0, 0.32, 1.78), 0.05, c.BLUE, 0.4))
    for s in (-1, 1):
        bird.join(g.ball(0.018, c.INK, 6, 4), T((s * 0.05, -0.125, 1.75)))
    g.to_object('hat1', bird, m)
    flower = Part()
    for i in range(6):
        flower.join(g.ball(0.09, c.FLOWER_PINK, 7, 5, (1, 1, 0.35)), T((0.24, -0.12, 1.44)) @ rot('Y', 40) @ rot('X', 25) @ rot('Z', 60 * i) @ T((0.09, 0, 0)))
    flower.join(g.ball(0.055, GOLD, 7, 5), T((0.26, -0.15, 1.47)))
    g.to_object('hat2', flower, m)
    cap = Part().join(g.lathe([(0.35, 1.30), (0.37, 1.35), (0.33, 1.47), (0.2, 1.58), (0, 1.62)], 14, [CAP_RED.edge(), CAP_RED, CAP_RED, CAP_RED], smooth=True)).join(g.ball(0.07, c.CREAM, 8, 6), T((0, 0, 1.65)))
    g.to_object('hat3', cap, m)
    roll = Part()
    roll.join(g.lathe([(0.075, -0.24), (0.085, -0.22), (0.085, 0.22), (0.075, 0.24)], 12, [PAPER, PAPER, PAPER], smooth=True)).join(g.lathe([(0.09, -0.04), (0.094, 0), (0.09, 0.04)], 12, [HEART, HEART], smooth=True))
    for s in (-1, 1):
        roll.join(g.ball(0.05, GOLD, 8, 6), T((0, 0, s * 0.27)))
    g.to_object('scroll', Part().join(roll, rot('Y', 90)), m, None, (0, -0.47, 0.60))
    save('keeper')


def scroll():
    """The scroll once it is open: two rods, and the paper between them for the game to stretch."""
    m = g.reset()
    for name, s in (('left', -1), ('right', 1)):
        rod = g.lathe([(0.075, -0.52), (0.095, -0.50), (0.095, 0.50), (0.075, 0.52)], 14, [PAPER, PAPER, PAPER], smooth=True)
        for e in (-1, 1):
            rod.join(g.lathe([(0.05, 0), (0.05, 0.08), (0.085, 0.10), (0.085, 0.17), (0.0, 0.21)], 10, [c.TIMBER, GOLD, GOLD, GOLD.edge()]), T((0, 0, e * 0.52)) @ (rot('X', 180) if e < 0 else Matrix()))
        g.to_object(name, rod, m)
    paper = Part()
    paper.join(g.box((1, 0.014, 0.98), PAPER, 0), T((0, 0, -0.49)))
    for z in (-0.46, 0.41):
        paper.join(g.box((1, 0.020, 0.05), HEART.blend(GOLD, 0.35), 0), T((0, 0, z)))
    g.to_object('paper', paper, m)
    save('scroll')


# ---------------------------------------------------------------- the places ---

def bell_house():
    """An open red pavilion on the hilltop with a great bronze bell in it."""
    m = g.reset()
    rng = g.seeded(71)
    p = Part()
    p.join(moss(g.box((4.6, 4.2, 0.6), c.LIME, 0.06), 0.4), T((0, 0, -0.42)))
    for s in (-1, 1):
        for y in (-1.6, 1.6):
            p.join(g.lathe([(0.24, 0.15), (0.24, 0.34), (0.14, 0.4), (0.13, 3.5)], 9, [c.STONE, c.STONE.edge(), c.RED]), T((s * 1.85, y, 0)))
            p.join(g.box((0.16, 0.7, 0.2), JADE, 0.03), T((s * 1.85, y * 0.82, 3.05)))
        p.join(g.box((0.16, 3.7, 0.24), c.RED, 0.03), T((s * 1.85, 0, 3.3)))
        p.join(lantern(1.25), T((s * 1.85, -2.1, 2.75)))
    for y in (-1.6, 0, 1.6):
        p.join(g.box((4.2, 0.18, 0.26), c.TIMBER_DARK if y == 0 else JADE, 0.03), T((0, y, 3.36)))
    p.join(tiled_roof(2.75, 2.45, 1.5, 0.6, 5, rng, c.TILE, c.TILE_LIGHT), T((0, 0, 3.55)))
    g.to_object('house', p, m)
    bell = g.lathe([(0.0, 0), (0.24, -0.04), (0.44, -0.18), (0.52, -0.42), (0.55, -0.95), (0.63, -1.2), (0.70, -1.34), (0.62, -1.34), (0.5, -1.1), (0, -0.6)], 18,
                   [GOLD, BRONZE.blend(GOLD, 0.6), BRONZE.blend(GOLD, 0.35), BRONZE, GOLD, BRONZE, GOLD, CREASE, CREASE], smooth=True)
    for z in (-0.36, -0.82):
        bell.join(thread([Vector((0.56 * math.cos(a), 0.56 * math.sin(a), z)) for a in [2 * math.pi * i / 20 for i in range(21)]], 0.028, GOLD, False, 6))
    bell.join(g.tube((0, 0, -0.05), (0, 0, 0.3), 0.05, 0.05, c.TIMBER_DARK, 6))
    g.to_object('bell', bell, m, None, (0, 0.55, 3.15))
    solid('bell house', [(post(0.2, 3), T((s * 1.85, y, 0))) for s in (-1, 1) for y in (-1.6, 1.6)] + [(slab(4.6, 4.2, 0.6), T((0, 0, -0.42)))], m)
    save('bell_house')


def pinwheels():
    """A patch of paper windmills on sticks, all sizes. Each turning head is its own mesh with its hub at its origin."""
    m = g.reset()
    rng = g.seeded(72)
    p = Part()
    p.join(moss(g.box((2.6, 0.5, 0.42), c.LIME, 0.08), 0.8), T((0.1, 0.75, -0.1)))
    colours = [c.RED, GOLD, c.BLUE, c.FLOWER_PINK, JADE, c.BOOT]
    spots = [(-1.35, 0.35, 1.5), (-0.95, 0.8, 2.05), (-0.45, 0.95, 1.55), (0.25, 1.0, 2.35), (0.8, 0.8, 1.7), (1.25, 0.4, 2.0), (1.6, -0.1, 1.3), (-1.75, -0.1, 1.15)]
    for i, (x, y, h) in enumerate(spots):
        p.join(g.tube((x, y, -0.1), (x, y, h), 0.035, 0.03, c.TIMBER, 5))
        head, size = Part(), rng.uniform(0.34, 0.48)
        for k in range(6):
            tone = colours[(i + (k % 2) * 2) % 6]
            a = 60 * k
            blade = [Vector((0, 0, 0)), Vector((size * 0.52, -0.02, size * 0.24)), Vector((size, -0.02, 0.02)), Vector((size * 0.5, -0.10, -0.06))]
            q = rot('Y', a)
            n = (q.to_3x3() @ Vector((0.1, -1, 0.35))).normalized()
            head.add([q @ v for v in blade], [n] * 4, [tone, tone, tone.edge(0.15), tone.times(0.86)], [(0, 3, 2, 1)])
        head.join(g.ball(0.05, c.CREAM, 7, 5), T((0, -0.08, 0)))
        g.to_object(f'spin {i}', head, m, None, (x, y - 0.07, h))
    g.to_object('sticks', p, m)
    solid('sticks', [(slab(3.2, 0.5, 1.2), T((0.1, 0.8, 0)))], m)
    save('pinwheels')


def wishing_tree():
    """A tree older than the village: a hollow big enough to sit in, lanterns and ribbons in its branches."""
    m = g.reset()
    rng = g.seeded(73)
    bark = [limb((0, 0.6, -0.4), (0.1, 0.7, 3.4), 1.25, 0.8), blob((0, 0.5, 0.3), (1.65, 1.3, 0.8))]
    ways = [(-3.1, 0.2, 5.6), (3.2, 0.5, 5.7), (-1.4, 1.6, 6.4), (1.5, -0.7, 6.3), (0.1, 1.9, 6.7)]
    for x, y, z in ways:
        bark += [limb((0.1, 0.7, 2.9), (x * 0.45, 0.6 + y * 0.4, 4.4), 0.62, 0.42), limb((x * 0.45, 0.6 + y * 0.4, 4.4), (x, y, z), 0.42, 0.2)]
    for i in range(9):
        a = math.radians(-205 + 32 * i + rng.uniform(-6, 6))
        if abs(math.degrees(a) + 90) < 24:
            continue
        far = rng.uniform(2.1, 2.9)
        bark.append(limb((0.9 * math.cos(a), 0.5 + 0.8 * math.sin(a), 0.55), (far * math.cos(a), 0.5 + far * math.sin(a), -0.15), 0.36, 0.12))
    vs, ns, fs = blend_solid(bark, 0.09, 3, 5200)
    # The hollow: whatever is in it is pushed back into the trunk.
    p, paints = Part(), []
    moved = []
    for v in vs:
        inside = max(0, 1 - ((v.x / 0.85) ** 2 + ((v.z - 0.75) / 1.25) ** 2)) if v.y < 0.6 and v.z > -0.1 else 0
        moved.append(v + Vector((0, 1.5 * min(1, inside * 2.2), 0)))
    for v, w, n in zip(moved, vs, ns):
        deep = smooth(0.1, 1.0, v.y - w.y)
        paints.append(c.BARK.blend(c.WOOD_OLD, 0.4 * smooth(-0.2, 0.7, math.sin(v.x * 7 + v.z * 1.3))).blend(c.FUR, 0.6 * smooth(0.3, 0.8, n.z)).blend(Paint('#4a2f2a', '#35211f'), 0.9 * deep))
    p.add(moved, ns, paints, fs)
    clumps = [((x * 1.02, y, z + 0.6), 1.75) for x, y, z in ways] + [((0.1, 0.7, 7.5), 1.9), ((-2.3, 1.3, 6.3), 1.4), ((2.4, 1.2, 6.5), 1.45)]
    p.join(canopy(clumps, 74, c.BUSH_TOP, c.BUSH_LOW, c.BUSH_DEEP, 0.5, 36, 6))
    for i, (x, y) in enumerate(((-3.0, -0.8), (-2.0, -1.0), (-1.25, -0.6), (1.2, -1.5), (2.1, -1.0), (3.1, -0.5), (-3.8, 0.4), (3.9, 0.7))):
        drop = 0.9 + 0.5 * ((i * 0.618) % 1)
        top = 5.35 - 0.1 * abs(x)
        p.join(g.tube((x, y, top - drop), (x, y, top + 0.6), 0.014, 0.014, c.TIMBER_DARK, 4)).join(lantern(1.35), T((x, y, top - drop - 0.35)))
    for i in range(16):
        x, y = rng.uniform(-3.7, 3.7), rng.uniform(-1.6, 0.4)
        if abs(x) < 0.9:
            continue
        long, tone = rng.uniform(0.7, 1.2), (HEART, GOLD, c.FLOWER_PINK, c.CREAM)[i % 4]
        top = 5.4 - 0.1 * abs(x)
        p.join(g.box((0.13, 0.02, long), tone, 0.004), T((x, y, top - long)) @ rot('Z', rng.uniform(-30, 30)) @ rot('X', 6))
    g.to_object('tree', p, m)
    solid('trunk', [(post(0.55, 4), T((-1.25, 0.6, -0.3))), (post(0.55, 4), T((1.25, 0.6, -0.3))), (post(1.1, 4), T((0, 1.6, -0.3)))], m)
    save('wishing_tree')


def koi(paint, spots):
    p = Part().join(g.ball(0.17, paint, 10, 7, (0.75, 1.9, 0.5)))
    for x, y, r in spots:
        p.join(g.ball(r, HEART, 7, 5, (1, 1.2, 0.35)), T((x, y, 0.07)))
    p.join(g.lock((0, 0.26, 0), (0, 0.58, 0), 0.13, paint.edge(), 0.25))
    for s in (-1, 1):
        p.join(g.lock((s * 0.1, -0.1, 0), (s * 0.28, 0.06, -0.01), 0.06, paint.edge(), 0.3)).join(g.ball(0.022, c.INK, 5, 4), T((s * 0.075, -0.24, 0.055)))
    return p


def koi_pond():
    """A round pond with an island in it, and a red bridge just long enough to be fun. The fish are their own meshes."""
    m = g.reset()
    rng = g.seeded(75)
    p = Part()
    p.join(g.lathe([(2.35, 0.03), (0, 0.03)], 28, [Paint('#58b5a8', '#3a8a86')]))
    for i in range(24):
        a = 2 * math.pi * i / 24 + rng.uniform(-0.05, 0.05)
        if math.cos(a) > 0.94:
            continue
        stone = g.box((rng.uniform(0.5, 0.68), 0.5, rng.uniform(0.26, 0.42)), c.LIME.blend(c.LIME_WARM, rng.random()), 0.08, taper=0.8)
        p.join(moss(stone, 0.7), T((2.5 * math.cos(a), 2.5 * math.sin(a), -0.08)) @ rot('Z', math.degrees(a) + 90 + rng.uniform(-9, 9)))
    p.join(moss(g.lathe([(0.98, 0), (0.92, 0.2), (0.75, 0.27), (0, 0.27)], 13, [c.LIME, c.LIME.edge(), c.FUR_LIGHT]), 0.9), T((-0.55, 0, 0)))
    top = lambda t: 0.27 + 0.42 * math.sin(math.pi * t)  # noqa: E731
    line = [Vector((3.2 - 3.0 * t, 0, top(t) - 0.22 * (1 - t))) for t in [i / 10 for i in range(11)]]
    p.join(planking(line, 1.25, rng, 0.26, 0.25).recolour(lambda q, n, paint: paint.blend(c.RED, 0.72)))
    for s in (-1, 1):
        ends = [q + Vector((0, s * 0.68, 0)) for q in line]
        for q in ends[1:10:4]:
            p.join(g.lathe([(0.075, -0.3), (0.075, 0.55), (0.11, 0.6), (0.0, 0.72)], 7, [c.RED, GOLD, GOLD]), T(q))
        for u, v in zip(ends[1:], ends[2:-0 or None]):
            p.join(g.tube(u + UP * 0.45, v + UP * 0.45, 0.045, 0.045, c.RED, 6))
    for x, y, r in ((-1.7, -1.1, 0.33), (-1.2, -1.55, 0.25), (0.6, 1.5, 0.35), (-1.75, 1.0, 0.28), (0.9, -1.45, 0.3)):
        p.join(g.lathe([(r, 0.05), (r * 0.9, 0.06), (0, 0.055)], 10, [c.BUSH_TOP, c.BUSH_LOW]), T((x, y, 0)))
    for x, y in ((-1.7, -1.1), (0.6, 1.5)):
        for k in range(7):
            p.join(lotus_petal(0.08, 0.2, 0.12, c.BLOSSOM, c.BLOSSOM_LIGHT), T((x, y, 0.06)) @ rot('Z', 360 * k / 7) @ T((0, -0.05, 0)))
    for x, y in ((-2.75, 0.9), (-2.9, 0.3), (1.9, 2.2)):
        for k in range(4):
            q = Vector((x + 0.12 * (k % 2), y + 0.1 * k, 0))
            p.join(g.tube(q, q + Vector((0.05 * k, 0, 1.0 + 0.2 * k)), 0.022, 0.014, c.BUSH_LOW, 4)).join(g.tube(q + Vector((0.05 * k, 0, 0.95 + 0.2 * k)), q + Vector((0.05 * k, 0, 1.25 + 0.2 * k)), 0.05, 0.05, c.BARK, 6))
    g.to_object('pond', p, m)
    for i, (paint, spots) in enumerate(((c.CREAM, [(0, -0.12, 0.09), (0.03, 0.12, 0.07)]), (c.BOOT, []), (c.CREAM, [(-0.02, 0.0, 0.11)]), (GOLD, []))):
        g.to_object(f'koi {i}', koi(paint, spots), m)
    walls = [(slab(0.5, 0.3, 1.3), T((2.5 * math.cos(a), 2.5 * math.sin(a), 0)) @ rot('Z', math.degrees(a) + 90)) for a in [2 * math.pi * (i + 0.5) / 32 for i in range(32)] if abs(a) > 0.31 and abs(a - 2 * math.pi) > 0.31]
    walls += [(slab(2.9, 0.12, 1.5), T((1.75, s * 0.70, 0))) for s in (-1, 1)]
    walls += [(slab(0.12, 0.9, 1.6), T((-0.05 - 0.9 * math.cos(math.radians(d)), 0.95 * math.sin(math.radians(d)), 0)) @ rot('Z', -d)) for d in (-66, -33, 0, 33, 66)]
    deck = Part()
    for q in line:
        for y in (-0.7, 0.7):
            deck.add([q + Vector((0, y, 0))], [UP], [PLAIN], [])
    deck.f += [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(10)]
    solid('pond', walls + [(deck, Matrix()), (g.lathe([(0.95, 0), (0.95, 0.27), (0, 0.27)], 12, [PLAIN] * 2), T((-0.55, 0, 0)))], m)
    save('koi_pond')


def stone_turtle():
    """A turtle as big as a cart, asleep under a garden of its own. `head` can nod; its origin is the neck."""
    m = g.reset()
    rng = g.seeded(76)
    p = Part()
    dome = g.lathe([(2.05, 0.42), (2.0, 0.62), (1.75, 1.05), (1.25, 1.48), (0.6, 1.72), (0, 1.78)], 24, [c.LIME_WARM, c.LIME, c.LIME, c.LIME, c.LIME], smooth=True, squash=0.8)
    p.join(moss(dome, 0.95))
    p.join(g.lathe([(1.5, 0.2), (2.22, 0.36), (2.24, 0.5), (2.0, 0.6)], 24, [c.LIME_DARK, GOLD.blend(c.LIME, 0.5), c.LIME.edge()], squash=0.8))
    for ring, count, r in ((1.35, 8, 0.36), (0.62, 5, 0.34), (0, 1, 0.36)):
        for i in range(count):
            a = 2 * math.pi * i / count + ring
            x, y = ring * math.cos(a), 0.8 * ring * math.sin(a)
            z = 1.78 * math.sqrt(max(0.05, 1 - (ring / 2.12) ** 2))
            n = Vector((x / 4.4, y / 2.8, z / 3.2)).normalized()
            p.join(g.lathe([(r, -0.05), (r * 0.9, 0.07), (r * 0.55, 0.10), (0, 0.10)], 6, [JADE, JADE.edge(0.3), JADE.blend(c.LIME, 0.45)]), T((x, y, z - 0.04)) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    for s in (-1, 1):
        for x in (-1.25, 1.15):
            p.join(moss(g.lathe([(0.5, -0.1), (0.52, 0.2), (0.4, 0.55), (0, 0.6)], 10, [c.LIME_DARK, c.LIME, c.LIME], smooth=True), 0.4), T((x, s * 1.35, 0)) @ rot('Z', 20 * s))
    p.join(g.lock((1.95, 0, 0.45), (2.85, 0.1, 0.2), 0.24, c.LIME))
    # The garden on its back.
    p.join(g.tube((0.75, 0.35, 1.3), (0.85, 0.35, 2.4), 0.13, 0.09, c.BARK, 6))
    p.join(canopy([((0.85, 0.35, 2.85), 0.75), ((0.35, 0.2, 2.6), 0.5), ((1.3, 0.5, 2.6), 0.5)], 77, c.BLOSSOM_LIGHT, c.BLOSSOM, c.BLOSSOM.times(0.85), 0.24, 150, 5))
    for i in range(9):
        a = i * 2.4
        p.join(g.ball(0.07, (c.PETAL, c.FLOWER_PINK, GOLD)[i % 3], 6, 4), T((1.1 * math.cos(a) - 0.2, 0.8 * math.sin(a), 1.66 - 0.18 * (i % 3))))
    p.join(g.box((0.34, 0.34, 0.4), c.STONE, 0.04), T((-0.7, 0.35, 1.55))).join(g.box((0.22, 0.22, 0.24), c.GLOW.lamp(), 0), T((-0.7, 0.35, 1.93))).join(g.box((0.56, 0.56, 0.16), c.STONE, 0.05, taper=0.35), T((-0.7, 0.35, 2.17)))
    g.to_object('turtle', p, m)
    head = Part().join(g.ball(0.5, c.LIME, 14, 9, (1.05, 0.95, 0.85)), T((-0.75, 0, 0.35))).join(g.tube((0.35, 0, -0.1), (-0.6, 0, 0.28), 0.32, 0.3, c.LIME.blend(c.LIME_WARM, 0.5), 12))
    for s in (-1, 1):
        lid = curve([(-0.75 - 0.18 * t, s * 0.47 + s * 0.02 * (1 - abs(t)), 0.47 + 0.09 * (1 - t * t)) for t in (-1, 0, 1)], 8)
        head.join(thread(lid, 0.03, CREASE, segments=5)).join(g.ball(0.09, Paint('#f3a08c', '#c9705f'), 7, 5, (1, 0.3, 0.7)), T((-0.95, s * 0.42, 0.28)))
    head.join(thread(curve([(-1.14, -0.3, 0.27), (-1.25, -0.12, 0.2), (-1.27, 0, 0.19), (-1.25, 0.12, 0.2), (-1.14, 0.3, 0.27)], 10), 0.025, CREASE, segments=5))
    head.join(moss(g.ball(0.3, c.FUR, 9, 6, (1.1, 1, 0.45)), 1), T((-0.68, 0, 0.72)))
    g.to_object('head', head, m, None, (-1.85, 0, 0.55))
    solid('turtle', [(g.lathe([(2.2, -0.2), (2.2, 2.2), (0, 2.2)], 14, [PLAIN] * 2, squash=0.85), Matrix()), (post(0.6, 1.5), T((-2.6, 0, 0)))], m)
    save('stone_turtle')


def dock():
    """A crooked pier with a lantern boat tied to it. Built in place, in world coordinates."""
    m = g.reset()
    rng = g.seeded(78)
    k, p = lake.PLAN['dock'], Part()
    y, z = k['y'], k['z']
    p.join(planking([at(k['east'] + 0.6, 0.0, z), at(k['east'] - 1.2, y, z), at(k['end'], y, z)], 2 * k['half'], rng, 0.42, 0.7))
    p.join(planking([at(k['end'], y + 0.01, z), at(k['west'], y + 0.01, z)], 2 * k['endHalf'], rng, 0.42, 0.4))
    for x, w in ((k['east'] - 1.6, k['half']), (k['end'] + 1.2, k['half']), (k['end'] - 0.1, k['endHalf']), (k['west'] + 0.1, k['endHalf'])):
        for s in (-1, 1):
            p.join(g.lathe([(0.14, -1.6), (0.12, 0.62), (0.15, 0.66), (0, 0.74)], 7, [c.TIMBER_DARK, c.ROPE, c.ROPE]), T(at(x, y, z + s * (w + 0.05))))
    for s in (-1, 1):
        p.join(rail(at(k['end'] - 0.1, y + 0.55, z + s * (k['endHalf'] + 0.05)), at(k['west'] + 0.1, y + 0.55, z + s * (k['endHalf'] + 0.05)), 0.16))
    p.join(rail(at(k['west'] + 0.1, y + 0.55, z - k['endHalf']), at(k['west'] + 0.1, y + 0.55, z + k['endHalf']), 0.16))
    pole = at(k['west'] + 0.1, y, z - k['endHalf'] - 0.05)
    p.join(g.tube(pole, pole + UP * 3.2, 0.09, 0.06, c.TIMBER, 7)).join(g.tube(pole + UP * 3.0, pole + Vector((0.95, 0, 3.15)), 0.05, 0.04, c.TIMBER, 6)).join(lantern(1.7), T(pole + Vector((0.9, 0, 2.55))))
    g.to_object('dock', p, m)
    # The boat: ribs of a long leaf, joined.
    boat, sides, rows = Part(), 7, 9
    for i in range(rows):
        t = i / (rows - 1) * 2 - 1
        w, low, lip = 0.62 * (1 - abs(t) ** 2.6) + 0.05, 0.02 + 0.30 * t * t, 0.42 + 0.42 * abs(t) ** 2.4
        for j in range(sides):
            a = math.pi * j / (sides - 1)
            q = Vector((2.1 * t, w * math.cos(a), lip - (lip - low) * math.sin(a) ** 0.6))
            boat.add([q], [Vector((0.3 * t, math.cos(a), -math.sin(a) * 0.7)).normalized()], [(c.RED if j in (0, sides - 1) else c.TIMBER).blend(c.WOOD_OLD, 0.2)], [])
    for i in range(rows - 1):
        for j in range(sides - 1):
            q = i * sides + j
            boat.f.append((q, q + sides, q + sides + 1, q + 1))
    for x in (-0.75, 0.6):
        boat.join(g.box((0.3, 1.0, 0.07), c.HONEY, 0.01), T((x, 0, 0.36)))
    for x in (-0.55, 0.45):
        for s in (-1, 1):
            boat.join(g.tube((x, s * 0.5, 0.35), (x, s * 0.42, 1.45), 0.03, 0.03, c.BAMBOO, 5))
    hood = Part()
    for i in range(9):
        a = math.pi * i / 8
        for x in (-0.75, 0.65):
            hood.add([Vector((x, 0.55 * math.cos(a), 1.3 + 0.42 * math.sin(a)))], [Vector((0, math.cos(a), math.sin(a)))], [c.THATCH if i % 2 else c.THATCH_LIGHT], [])
    hood.f += [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(8)]
    boat.join(hood)
    boat.join(lantern(1.2), T((1.0, 0, 1.15))).join(g.tube((1.0, 0, 1.55), (0.6, 0, 1.65), 0.02, 0.02, c.TIMBER, 4)).join(lantern(1.2), T((-1.1, 0, 1.15))).join(g.tube((-1.1, 0, 1.55), (-0.7, 0, 1.65), 0.02, 0.02, c.TIMBER, 4))
    g.to_object('boat', boat, m, None, tuple(at(k['end'] + 1.9, lake.WATER, z - 2.35)))
    save('lake_dock')


def mushrooms():
    """A ring of mushrooms taller than he is. Their spots light up at night."""
    m = g.reset()
    rng = g.seeded(79)
    p, solids = Part(), []
    for x, y, h, r, paint in ((-1.75, 0.6, 1.9, 1.05, CAP_RED), (1.7, 0.75, 2.5, 1.3, CAP_RED), (0.05, 1.7, 3.3, 1.65, CAP_RED.blend(c.BOOT, 0.4)), (-1.25, -0.75, 0.8, 0.5, GOLD), (1.6, -0.8, 0.95, 0.55, c.FLOWER_PINK),
                              (2.45, 0.0, 0.65, 0.4, GOLD), (-2.45, -0.2, 0.7, 0.42, c.FLOWER_PINK)):
        lean = Vector((0.08 * x, 0.05, 1)).normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
        q = T((x, y, -0.1)) @ lean
        p.join(g.lathe([(r * 0.34, 0), (r * 0.24, h * 0.4), (r * 0.2, h * 0.9)], 9, [c.CREAM.times(0.9), c.CREAM], smooth=True), q)
        cap = [(r * 0.2, h * 0.86), (r * 0.96, h * 0.80), (r, h * 0.86), (r * 0.86, h * 0.86 + r * 0.34), (r * 0.5, h * 0.86 + r * 0.60), (0, h * 0.86 + r * 0.68)]
        p.join(g.lathe(cap, 18, [c.CREAM.times(0.8), paint, paint, paint, paint], smooth=True), q)
        for i in range(9 if r > 0.8 else 5):
            a, t = i * 2.39996 + x, math.sqrt((i + 0.6) / (9 if r > 0.8 else 5)) * 0.85
            z = h * 0.86 + r * 0.68 * math.sqrt(max(0, 1 - t * t * 1.02))
            n = Vector((t * math.cos(a), t * math.sin(a), 0.75))
            p.join(g.ball(r * rng.uniform(0.09, 0.15), c.GLOW.blend(c.CREAM, 0.5).lamp(), 7, 5, (1, 1, 0.35)), q @ T((r * 0.97 * t * math.cos(a), r * 0.97 * t * math.sin(a), z)) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4())
        solids.append((post(max(0.18, r * 0.36), h), T((x, y, 0))))
    g.to_object('mushrooms', p, m)
    solid('mushrooms', solids, m)
    save('mushrooms')


def crystal_cave():
    """A mossy rock with a mouth, and crystals growing in it that never go quite dark."""
    m = g.reset()
    rng = g.seeded(80)
    rock = [limb((-2.1, 0.4, -0.3), (-1.7, 0.6, 2.3), 1.05, 0.95), limb((2.1, 0.4, -0.3), (1.75, 0.6, 2.5), 1.1, 1.0), limb((-1.6, 0.5, 3.0), (1.7, 0.5, 3.3), 0.95, 1.05), blob((0, 2.3, 1.7), (2.7, 0.9, 2.5)),
            blob((0.4, 1.3, 4.3), (1.4, 1.1, 0.9)), blob((-3.0, 0.7, 0.4), (0.9, 0.8, 0.9)), blob((3.2, 0.6, 0.3), (1.0, 0.8, 0.8))]
    for x, y, z, r in ((-2.5, -0.1, 1.3, 0.8), (-1.5, 0.1, 3.2, 0.85), (2.6, 0.0, 1.7, 0.85), (1.3, -0.1, 3.7, 0.9), (-0.3, 0.2, 3.9, 0.95), (-2.6, 0.9, 2.6, 0.9), (2.7, 1.0, 2.9, 0.95), (-2.1, -0.3, 0.1, 0.75), (2.2, -0.3, 0.1, 0.8)):
        rock.append(blob((x, y, z), (r, r * 0.8, r * 0.9)))
    vs, ns, fs = blend_solid(rock, 0.11, 1, 3600)
    # Broken like the limestone round about: flat ledges and upright cracks.
    vs = [v + n * (0.26 * noise.cell(Vector((v.x * 1.1, v.y * 1.1, v.z * 0.7))) + 0.2 * noise.noise(v * 1.5)) for v, n in zip(vs, ns)]
    faces, fs, vs2, ns2 = fs, [], [], []
    for f in faces:
        n = sum(((vs[b] - vs[f[0]]).cross(vs[d] - vs[f[0]]) for b, d in zip(f[1:], f[2:])), Vector())
        n = n.normalized() if n.length > 1e-9 else UP
        fs.append(tuple(range(len(vs2), len(vs2) + len(f))))
        for i in f:
            vs2.append(vs[i])
            ns2.append((n * 0.65 + ns[i] * 0.35).normalized())
    vs, ns = vs2, ns2
    p, paints = Part(), []
    for v, n in zip(vs, ns):
        inside = smooth(1.75, 1.35, math.hypot(v.x * 1.05, max(0, v.z - 1.0) * 0.85)) * smooth(-0.3, 0.5, v.y)
        stone = c.LIME.blend(c.LIME_DARK, smooth(-0.2, 0.6, math.sin(v.x * 3 + v.z * 5) * math.sin(v.y * 4))).blend(c.LIME_WARM, 0.4 * smooth(0.3, 0.9, math.sin(v.z * 2.2 + v.x)))
        paints.append(stone.blend(c.FUR.blend(c.FUR_LIGHT, 0.4), smooth(0.35, 0.7, n.z)).blend(Paint('#4b5f86', '#38466b'), 0.8 * inside))
    p.add(vs, ns, paints, fs)
    for i, (x, y, z, h, lean) in enumerate(((-1.15, 0.9, 0, 1.25, -14), (-0.72, 1.25, 0, 1.75, -5), (-0.2, 1.35, 0, 1.1, 4), (0.35, 1.35, 0, 1.55, 6), (0.85, 1.15, 0, 2.0, 11), (1.25, 0.8, 0, 1.15, 18), (-1.45, 0.4, 0, 0.7, -25), (1.5, 0.3, 0, 0.65, 26),
                                                (-2.6, -0.55, 0, 0.95, -22), (-2.2, -0.8, 0, 0.6, -8), (2.75, -0.5, 0, 0.85, 20), (0.9, 0.9, 5.0, 0.8, 14), (0.35, 0.9, 5.1, 0.6, -6))):
        r = 0.13 + 0.07 * h
        gem = g.lathe([(r * 0.8, -0.2), (r, h * 0.55), (0, h)], 6, [GEMS[i % 3], Paint(g.mix(GEMS[i % 3].sun, (1, 1, 1), 0.35), GEMS[i % 3].shade)])
        p.join(gem, T((x, y, z)) @ rot('Y', lean) @ rot('Z', rng.uniform(0, 60)))
    g.to_object('cave', p, m)
    solid('cave', [(post(0.95, 3), T((-2.2, 0.5, 0))), (post(1.0, 3), T((2.25, 0.5, 0))), (slab(4.4, 0.8, 3), T((0, 1.75, 0))), (post(0.7, 1.5), T((-3.1, 0.6, 0))), (post(0.75, 1.5), T((3.3, 0.6, 0)))], m)
    save('crystal_cave')


BUILDERS = {'keeper': keeper, 'scroll': scroll, 'bell_house': bell_house, 'pinwheels': pinwheels, 'wishing_tree': wishing_tree, 'koi_pond': koi_pond,
            'stone_turtle': stone_turtle, 'lake_dock': dock, 'mushrooms': mushrooms, 'crystal_cave': crystal_cave}
