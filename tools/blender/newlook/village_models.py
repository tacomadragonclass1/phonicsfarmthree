"""The village's houses and lanterns. Fronts face -Y; paints marked .lamp() glow after dark."""
import math

from mathutils import Matrix, Vector

import gorge
import gouache as g
import palette as c
from gorge_models import UP, at, canopy, lantern, old_wood, rail, save, tiled_roof
from gouache import Paint, Part
from make_models import T, prism, rot

PAPER_RED = c.LANTERN.lamp()
PAPER_GOLD = Paint('#ffc85a', '#e8963a').lamp()
PAPER_ROSE = Paint('#ff9c8a', '#e0705f').lamp()
WINDOW = Paint('#ffe3a0', '#e0b878').lamp()


def paper_lantern(paper=PAPER_RED, size=1.0, tall=1.0):
    """A ribbed silk lantern hanging from z = 0."""
    p = Part()
    n = 10
    ribs = [(0.13, -0.62), (0.25, -0.54), (0.32, -0.42), (0.335, -0.34), (0.32, -0.26), (0.25, -0.14), (0.13, -0.06)]
    ribs = [(r, z * tall) for r, z in ribs]
    p.join(g.lathe(ribs, n, [paper] * 6))
    p.join(g.lathe([(0.15, -0.07 * tall), (0.15, 0.0), (0.0, 0.01)], 8, [c.STRAW, c.STRAW]))
    p.join(g.lathe([(0.0, -0.69 * tall), (0.14, -0.68 * tall), (0.14, -0.61 * tall)], 8, [c.STRAW, c.STRAW]))
    p.join(g.tube((0, 0, -1.0 * tall), (0, 0, -0.68 * tall), 0.055, 0.02, c.RED, 5))
    return Part().join(p, Matrix.Scale(size, 4))


def lattice(w, h, bars=(3, 3), frame=c.TIMBER_DARK):
    """A paper window behind a wooden lattice, facing -Y, its foot at z = 0."""
    p = Part()
    p.join(g.box((w + 0.14, 0.10, h + 0.14), frame, 0.02), T((0, 0, -0.07)))
    p.join(g.box((w, 0.06, h), WINDOW, 0), T((0, -0.045, 0)))
    for i in range(1, bars[0]):
        p.join(g.box((0.035, 0.04, h), frame, 0), T((w * (i / bars[0] - 0.5), -0.08, 0)))
    for i in range(1, bars[1]):
        p.join(g.box((w, 0.04, 0.035), frame, 0), T((0, -0.08, h * i / bars[1])))
    return p


def round_window(r, frame=c.TIMBER):
    p = g.lathe([(0, 0), (r + 0.1, 0), (r + 0.1, 0.09), (r, 0.10), (r, 0.05), (0, 0.05)], 14, [frame, frame, frame.edge(), frame, WINDOW])
    out = Part().join(p, rot('X', 90))
    out.join(g.box((0.04, 0.04, 2 * r), frame, 0), T((0, -0.09, -r)))
    out.join(g.box((2 * r, 0.04, 0.04), frame, 0), T((0, -0.09, -0.02)))
    return out


def door_leaves(w, h, paint):
    p = Part()
    for s in (-1, 1):
        p.join(g.box((w / 2 - 0.02, 0.09, h), paint, 0.02), T((s * w / 4, -0.03, 0)))
        p.join(g.ball(0.045, c.STRAW, 6, 4), T((s * 0.09, -0.10, h * 0.48)))
    for s in (-1, 1):
        p.join(g.box((0.13, 0.2, h + 0.1), c.TIMBER_DARK, 0.02), T((s * (w / 2 + 0.06), -0.02, 0)))
    p.join(g.box((w + 0.4, 0.22, 0.14), c.TIMBER_DARK, 0.02), T((0, -0.02, h)))
    return p


def pot(paint, leaf=True, seed=1):
    p = g.lathe([(0.16, 0), (0.25, 0.24), (0.22, 0.34), (0.18, 0.32), (0, 0.32)], 9, [paint, paint, paint.edge(), c.TIMBER_DARK])
    if leaf:
        p.join(canopy([((0, 0, 0.55), 0.30)], seed, c.BUSH_TOP, c.BUSH_LOW, c.BUSH_DEEP, 0.17, 330, 4))
        for i in range(5):
            a = i * 2.4
            p.join(g.ball(0.06, c.FLOWER_PINK if i % 2 else c.CREAM, 5, 3), T((0.22 * math.cos(a), 0.22 * math.sin(a) - 0.06, 0.66)))
    return p


def tea_house():
    """Two storeys, two sweeping roofs, red posts and a row of lanterns."""
    m = g.reset()
    rng = g.seeded(41)
    p = Part()
    p.join(g.box((4.5, 3.5, 0.24), c.STONE, 0.05))
    p.join(g.box((3.7, 2.6, 2.0), c.PLASTER, 0.02), T((0, 0.15, 0.24)))
    for x in (-2.0, -0.72, 0.72, 2.0):
        p.join(g.lathe([(0.12, 0.24), (0.10, 2.3)], 7, [c.RED]), T((x, -1.5, 0)))
        p.join(g.lathe([(0.18, 0.22), (0.15, 0.36)], 7, [c.STONE.edge()]), T((x, -1.5, 0)))
    p.join(g.box((4.3, 0.14, 0.2), c.TIMBER_DARK, 0.02), T((0, -1.5, 2.06)))
    p.join(door_leaves(1.05, 1.62, c.RED), T((0, -1.18, 0.26)))
    for s in (-1, 1):
        p.join(lattice(0.86, 0.95), T((s * 1.25, -1.17, 0.80)))
    p.join(tiled_roof(2.75, 2.2, 0.95, 0.42, 4, rng, c.SLATE, c.SLATE_LIGHT, 0.62), T((0, 0, 2.22)))
    p.join(g.box((2.6, 1.8, 1.5), c.HONEY, 0.02), T((0, 0.1, 2.75)))
    for x in (-1.3, 1.3):
        p.join(g.box((0.16, 0.16, 1.55), c.RED, 0.02), T((x, -0.82, 2.75)))
    for x in (-0.78, 0, 0.78):
        p.join(lattice(0.56, 0.72, (2, 3), c.RED.times(0.8)), T((x, -0.83, 3.35)))
    # Balcony rail over the lower roof.
    for z in (3.0, 3.22):
        p.join(g.box((2.9, 0.06, 0.06), c.RED, 0), T((0, -1.05, z)))
    for i in range(8):
        p.join(g.box((0.05, 0.05, 0.42), c.RED, 0), T((-1.4 + i * 0.4, -1.05, 2.84)))
    p.join(tiled_roof(2.15, 1.75, 1.25, 0.55, 5, rng, c.SLATE, c.SLATE_LIGHT), T((0, 0.1, 4.2)))
    # A painted cup over the door: what the house is, for someone who cannot read yet.
    p.join(g.box((0.95, 0.09, 0.56), c.DOOR, 0.03), T((0, -1.62, 2.0)))
    p.join(prism([(-0.17, 0.30), (-0.12, 0.12), (0.12, 0.12), (0.17, 0.30)], -1.70, -1.66, c.CREAM, 0), T((0, 0, 2.02)))
    p.join(prism([(-0.22, 0.07), (0.22, 0.07), (0.19, 0.11), (-0.19, 0.11)], -1.70, -1.66, c.CREAM, 0), T((0, 0, 2.02)))
    for x in (-2.3, -1.36, 1.36, 2.3):
        p.join(paper_lantern(PAPER_RED, 0.82), T((x, -2.05, 2.2)))
    p.join(pot(c.TILE, seed=2), T((-1.05, -1.95, 0)))
    p.join(pot(c.BLUE, seed=3), T((1.75, -2.0, 0)))
    g.to_object('tea_house', p, m)
    save('tea_house')


def white_house():
    """White walls between stepped gables with dark tiles along their tops, as in the old villages of the south."""
    m = g.reset()
    rng = g.seeded(43)
    p = Part()
    white = Paint('#f7f0de', '#c9b79c')
    w, d, eave, ridge = 1.95, 1.5, 2.25, 3.35
    p.join(g.box((2 * w + 0.5, 2 * d + 0.4, 0.2), c.STONE, 0.04))
    p.join(Part().join(prism([(-d, 0.2), (d, 0.2), (d, eave), (0, ridge), (-d, eave)], -w, w, white, 0), rot('Z', 90)))
    rows = 5
    slope = math.atan2(ridge - eave, d)
    length = math.hypot(d, ridge - eave) + 0.42
    for side in (0, 180):
        f = rot('Z', side) @ T((0, 0, ridge + 0.05)) @ rot('X', math.degrees(slope))
        for r in range(rows):
            tone = c.SLATE.blend(c.SLATE_LIGHT, 0.5 * (r % 2) + 0.3 * rng.random())
            p.join(g.box((2 * w + 0.05, length / rows + 0.08, 0.11), tone, 0.015, glint=0.18), f @ T((0, -length * (r + 0.5) / rows, -0.02)) @ rot('X', 5))
    p.join(g.box((2 * w, 0.22, 0.2), c.SLATE_LIGHT, 0.04), T((0, 0, ridge + 0.06)))
    # The stepped end walls, each step with its own little cap of tiles.
    steps = [(-1.85, -1.05, 2.75), (-1.05, -0.45, 3.3), (-0.45, 0.45, 3.85), (0.45, 1.05, 3.3), (1.05, 1.85, 2.75)]
    for s in (-1, 1):
        for y0, y1, top in steps:
            p.join(g.box((0.24, y1 - y0, top), white, 0), T((s * (w + 0.05), (y0 + y1) / 2, 0)))
            p.join(g.box((0.50, y1 - y0 + 0.16, 0.14), c.SLATE, 0.03, taper=0.75), T((s * (w + 0.05), (y0 + y1) / 2, top)))
    # A round door, as the moon gate has: the two belong to each other.
    ring = g.lathe([(0.0, 0), (0.86, 0), (0.86, 0.14), (0.68, 0.16), (0.68, 0.06), (0, 0.06)], 18, [c.STONE, c.STONE, c.STONE.edge(), c.LIME_DARK, c.DOOR])
    p.join(ring, T((-0.7, -d - 0.02, 0.98)) @ rot('X', 90))
    p.join(g.box((0.05, 0.04, 1.3), c.DOOR.times(0.7), 0), T((-0.7, -d - 0.09, 0.34)))
    for s in (-1, 1):
        p.join(g.lathe([(0, 0), (0.08, 0), (0.08, 0.04), (0, 0.04)], 8, [c.STRAW] * 3), T((-0.7 + s * 0.16, -d - 0.08, 0.95)) @ rot('X', 90))
    p.join(g.box((1.7, 0.7, 0.14), c.STONE, 0.04), T((-0.7, -d - 0.35, 0)))
    p.join(lattice(0.95, 0.9, (4, 4)), T((1.05, -d - 0.02, 0.92)))
    p.join(prism([(0.4, 1.98), (1.7, 1.98), (1.6, 2.12), (0.5, 2.12)], -d - 0.35, -d, c.SLATE, 0.02))
    for x in (-1.72, 0.30):
        p.join(paper_lantern(PAPER_GOLD, 0.72, 1.15), T((x, -d - 0.24, 2.05)))
        p.join(g.box((0.05, 0.34, 0.05), c.TIMBER_DARK, 0), T((x, -d - 0.12, 2.05)))
    p.join(pot(c.RED, seed=5), T((1.75, -d - 0.45, 0)))
    g.to_object('white_house', p, m)
    save('white_house')


def stilt_house():
    """A fisher's hut of bamboo over the water's edge, under a shaggy roof."""
    m = g.reset()
    rng = g.seeded(47)
    p = Part()
    for x in (-1.9, 0, 1.9):
        for y in (-1.6, 1.4):
            p.join(g.tube((x * 1.04, y * 1.04, -0.9), (x, y, 0.62), 0.10, 0.09, old_wood(rng), 6))
    for i in range(12):
        p.join(g.box((0.35, 3.7, 0.09), old_wood(rng), 0.01), T((-2.0 + i * 0.364, -0.1 + rng.uniform(-0.06, 0.06), 0.55)))
    # Cane walls.
    for i in range(18):
        x = -1.53 + i * 0.18
        cane = c.BAMBOO.blend(c.STRAW, 0.45 + 0.4 * rng.random())
        for y in (-0.72, 1.3):
            if y < 0 and -1.0 < x < -0.15:
                continue
            p.join(g.tube((x, y, 0.62), (x, y, 2.35), 0.095, 0.095, cane, 6))
    for i in range(11):
        y = -0.68 + i * 0.196
        for x in (-1.6, 1.6):
            p.join(g.tube((x, y, 0.62), (x, y, 2.35), 0.095, 0.095, c.BAMBOO.blend(c.STRAW, 0.45 + 0.4 * rng.random()), 6))
    for z in (0.95, 2.05):
        for x0, x1 in ((-1.7, -1.02), (-0.12, 1.7)):
            p.join(g.tube((x0, -0.83, z), (x1, -0.83, z), 0.045, 0.045, c.WOOD_OLD, 5))
    # A cloth over the doorway, with a fish on it.
    p.join(g.box((0.86, 0.05, 1.1), c.BLUE, 0.01), T((-0.57, -0.74, 1.18)))
    p.join(prism([(-0.22, 0.0), (-0.04, 0.12), (0.12, 0.02), (0.24, 0.12), (0.24, -0.12), (0.12, -0.02), (-0.04, -0.12)], -0.80, -0.77, c.CREAM, 0), T((-0.57, 0, 1.75)))
    p.join(round_window(0.33, c.WOOD_OLD), T((0.85, -0.82, 1.5)))
    p.join(tiled_roof(2.3, 1.85, 1.45, 0.22, 5, rng, c.THATCH, c.THATCH_LIGHT), T((0, 0.25, 2.32)))
    # Steps down, a rail, a fishing rod and the catch drying.
    for i in range(3):
        p.join(g.box((1.0, 0.3, 0.09), old_wood(rng), 0.01), T((-0.57, -2.1 - i * 0.26, 0.42 - i * 0.18)))
    posts = [Vector((0.2, -1.85, 0.6)), Vector((1.1, -1.85, 0.6)), Vector((2.0, -1.85, 0.6)), Vector((2.05, -0.4, 0.6))]
    for q in posts:
        p.join(g.tube(q, q + UP * 0.72, 0.055, 0.05, c.WOOD_OLD, 5))
    for a, b in zip(posts, posts[1:]):
        p.join(rail(a + UP * 0.66, b + UP * 0.66, 0.08))
        p.join(rail(a + UP * 0.36, b + UP * 0.36, 0.06))
    for i in range(4):
        x = 0.42 + i * 0.4
        p.join(prism([(0, 0.0), (0.075, -0.14), (0.02, -0.3), (0.07, -0.38), (-0.07, -0.38), (-0.02, -0.3), (-0.075, -0.14)], -1.87, -1.84, c.LIME if i % 2 else c.BLOSSOM, 0), T((x, 0, 1.24)))
    p.join(g.tube((-1.95, -1.7, 0.6), (-2.3, -2.5, 2.9), 0.03, 0.015, c.BAMBOO, 5))
    p.join(paper_lantern(PAPER_ROSE, 0.78), T((-1.45, -1.55, 2.28)))
    p.join(paper_lantern(PAPER_GOLD, 0.68), T((1.95, -1.5, 2.3)))
    p.join(g.lathe([(0.26, 0), (0.33, 0.3), (0.27, 0.32), (0.22, 0.08), (0, 0.08)], 9, [c.ROPE, c.ROPE.edge(), c.ROPE.times(0.7), c.ROPE.times(0.7)]), T((1.5, -1.35, 0.64)))
    g.to_object('stilt_house', p, m)
    save('stilt_house')


def round_house():
    """A thatched round cottage that wandered in from another story."""
    m = g.reset()
    rng = g.seeded(53)
    p = Part()
    n = 14
    p.join(g.lathe([(1.86, -0.1), (1.82, 0.34), (1.70, 0.42)], n, [c.STONE, c.STONE.edge()]))
    p.join(g.lathe([(1.70, 0.36), (1.66, 1.1), (1.58, 2.05)], n, [c.CLAY, c.CLAY.edge(0.10)]))
    # Thatch in shaggy rings, its tip knocked to one side.
    rings = [(2.42, 1.78), (1.98, 2.42), (1.48, 3.0), (0.95, 3.52), (0.42, 3.98)]
    for i, (r, z) in enumerate(rings):
        up_r, up_z = rings[i + 1] if i + 1 < len(rings) else (0.0, 4.45)
        tone = c.THATCH.blend(c.THATCH_LIGHT, 0.2 + 0.6 * (i % 2))
        lean = 0.09 * i
        part = g.lathe([(r * 0.93, z - 0.12), (r + 0.05, z), (up_r * 0.98, up_z + 0.06)], n, [c.THATCH.times(0.8), tone],
                       wobble=lambda a, q: Vector((lean + 0.05 * math.sin(a * 5) * q, 0, 0.05 * math.sin(a * 7 + q))))
        p.join(part, rot('Z', i * 9))
    p.join(g.lathe([(0.0, 1.76), (1.9, 1.78), (2.3, 1.70)], n, [c.TIMBER_DARK, c.TIMBER_DARK]))
    # Arched door and round windows, set into the curve.
    arch = [(-0.5, 0), (0.5, 0)] + [(0.5 * math.cos(math.pi * i / 7), 1.02 + 0.45 * math.sin(math.pi * i / 7)) for i in range(8)]
    p.join(prism([(x * 1.25, z * 1.1) for x, z in arch], -0.12, 0.35, c.HONEY, 0.03), T((-0.35, -1.62, 0.2)))
    p.join(prism(arch, -0.18, 0.2, c.BUSH_LOW, 0.03), T((-0.35, -1.62, 0.22)))
    p.join(g.lathe([(0, 0), (0.15, 0), (0.15, 0.03), (0, 0.03)], 8, [c.CREAM, c.CREAM, WINDOW]), T((-0.35, -1.80, 1.35)) @ rot('X', 90))
    p.join(g.ball(0.05, c.STRAW, 6, 4), T((-0.05, -1.82, 0.85)))
    for a in (36, -62, 100):
        p.join(round_window(0.30, c.HONEY), rot('Z', a) @ T((0, -1.62, 1.2)))
    p.join(g.box((0.5, 0.5, 1.7), c.STONE, 0.05, taper=0.85), T((1.0, 0.55, 2.4)))
    p.join(g.box((0.6, 0.6, 0.13), c.TIMBER_DARK, 0.03), T((1.0, 0.55, 4.05)))
    p.join(g.box((1.2, 0.65, 0.16), c.STONE, 0.04), T((-0.35, -2.05, 0)))
    p.join(paper_lantern(PAPER_GOLD, 0.62), T((0.55, -2.1, 1.92)))
    # Toadstools and a little row of cabbages.
    for x, y, s in ((-1.75, -1.25, 1.0), (-2.05, -0.95, 0.7), (-1.6, -1.6, 0.6)):
        p.join(g.lathe([(0.07 * s, 0), (0.05 * s, 0.22 * s)], 6, [c.CREAM]), T((x, y, 0)))
        p.join(g.lathe([(0.20 * s, 0.2 * s), (0.17 * s, 0.3 * s), (0, 0.38 * s)], 8, [c.RED, c.RED.edge()]), T((x, y, 0)))
    for i in range(4):
        p.join(canopy([((0, 0, 0.14), 0.20)], 60 + i, c.BUSH_TOP.edge(0.2), c.BUSH_TOP, c.BUSH_LOW, 0.17, 420, 4), T((1.35 + i * 0.42, -1.95 + 0.18 * i, 0)))
    g.to_object('round_house', p, m)
    save('round_house')


def lotus():
    """A paper lotus with a candle in it, for the river."""
    m = g.reset()
    p = Part()
    for ring, (count, lean, size) in enumerate(((8, 26, 0.40), (6, 52, 0.33))):
        for i in range(count):
            tone = c.BLOSSOM_LIGHT if (i + ring) % 2 else c.BLOSSOM
            petal = [(0.05, 0), (0.14, 0.45), (0, 1.0), (-0.14, 0.45), (-0.05, 0)]
            matrix = rot('Z', 360 * (i + 0.5 * ring) / count) @ T((0, 0.10, 0.02)) @ rot('X', lean)
            p.join(g.card([(x * size * 1.9, y * size) for x, y in petal], tone, tone.edge(0.4), matrix))
    p.join(g.lathe([(0.34, 0), (0.34, 0.03), (0, 0.03)], 10, [c.BUSH_LOW, c.BUSH_TOP]))
    p.join(g.lathe([(0.10, 0.03), (0.13, 0.18), (0.06, 0.32), (0, 0.38)], 8, [PAPER_GOLD] * 3))
    p.n = [(n + UP * 0.6).normalized() for n in p.n]
    g.to_object('lotus', p, m)
    save('lotus')


def lantern_strings():
    """Lanterns on lines across the village lane, built in place."""
    m = g.reset()
    rng = g.seeded(61)
    p = Part()
    papers = [PAPER_RED, PAPER_GOLD, PAPER_ROSE]
    for number, line in enumerate(gorge.PLAN['lanternStrings']):
        a, b = (at(x, gorge.ground(x, z), z) for x, z in line)
        tops = []
        for q in (a, b):
            tall = 3.7 + rng.uniform(-0.1, 0.15)
            p.join(g.tube(q - UP * 0.2, q + UP * tall, 0.10, 0.07, c.RED, 7))
            p.join(g.lathe([(0.17, 0), (0.12, 0.10), (0.05, 0.16), (0, 0.28)], 7, [c.STRAW, c.STRAW, c.STRAW]), T(q + UP * tall))
            tops.append(q + UP * (tall - 0.12))
        sag = 0.55
        p.join(rail(tops[0], tops[1], sag, c.TIMBER_DARK, 8, 0.02))
        count = 5
        for i in range(count):
            u = (i + 1) / (count + 1)
            q = tops[0].lerp(tops[1], u) - UP * sag * 4 * u * (1 - u)
            p.join(paper_lantern(papers[(i + number) % 3], 0.72 + 0.12 * (i % 2)), T(q - UP * 0.02))
    g.to_object('lantern strings', p, m)
    save('lantern_strings')


def community_board():
    """The village notice board under its own little roof, a big open book painted at its head and papers pinned below."""
    m = g.reset()
    rng = g.seeded(71)
    p = Part()
    for s in (-1, 1):
        p.join(g.lathe([(0.24, 0), (0.20, 0.2), (0.14, 0.26)], 8, [c.STONE, c.STONE.edge()]), T((s * 1.18, 0, 0)))
        p.join(g.tube((s * 1.18, 0, 0.1), (s * 1.18, 0, 2.45), 0.095, 0.08, c.RED, 7))
    p.join(g.box((2.3, 0.12, 1.5), c.TIMBER_DARK, 0.03), T((0, 0, 0.62)))
    p.join(g.box((2.08, 0.06, 1.28), c.HONEY, 0.01), T((0, -0.06, 0.73)))
    # The book: two cream pages, a red vowel-coloured cover peeping out below.
    p.join(prism([(-0.62, 0.0), (0.62, 0.0), (0.62, 0.66), (0, 0.58), (-0.62, 0.66)], -0.125, -0.09, c.VOWEL, 0.01), T((0, 0, 1.12)))
    for s in (-1, 1):
        page = [(0.0, 0.05), (0.56, 0.08), (0.56, 0.68), (0.0, 0.60)]
        page = page if s > 0 else [(-x, z) for x, z in reversed(page)]
        p.join(prism(page, -0.17, -0.12, c.CREAM, 0.01), T((0, 0, 1.12)))
        for i, tone in enumerate((c.VOWEL, c.DOOR, c.BLUE)):
            p.join(g.box((0.34, 0.02, 0.05), tone, 0), T((s * 0.29, -0.175, 1.27 + 0.14 * i)))
    # Papers and a star sticker, each held by a round pin.
    notes = [(-0.80, 0.80, 0.30, 0.34, c.FLOWER_PINK, 5), (-0.36, 0.77, 0.34, 0.26, c.CREAM, -4), (0.32, 0.79, 0.30, 0.27, c.GLASS, 6),
             (0.80, 0.82, 0.30, 0.36, c.STRAW, -5), (-0.83, 1.42, 0.26, 0.32, c.BAMBOO, -7), (0.84, 1.44, 0.26, 0.30, c.BOOT, 7)]
    for x, z, w, h, tone, tilt in notes:
        turn = T((x, -0.10, z)) @ rot('Y', tilt)
        p.join(g.box((w, 0.02, h), tone, 0), turn)
        p.join(g.ball(0.035, c.RED if tone is not c.FLOWER_PINK else c.BLUE, 6, 4), turn @ T((0, -0.03, h - 0.04)))
    p.join(tiled_roof(1.62, 0.62, 0.46, 0.2, 3, rng, c.TILE, c.TILE_LIGHT), T((0, 0, 2.34)))
    for s in (-1, 1):
        p.join(paper_lantern(PAPER_GOLD, 0.5), T((s * 1.38, -0.30, 2.22)))
    g.to_object('community_board', p, m)
    save('community_board')


BUILDERS = {'community_board': community_board, 'tea_house': tea_house, 'white_house': white_house, 'stilt_house': stilt_house, 'round_house': round_house, 'lotus': lotus, 'lantern_strings': lantern_strings}
