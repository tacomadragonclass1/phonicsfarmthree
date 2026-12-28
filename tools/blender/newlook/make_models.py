"""
Build every model of the new-look test scene and export one GLB each.

    blender -b --factory-startup -P tools/blender/newlook/make_models.py -- [name ...]
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils import Matrix, Vector, noise  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

import gouache as g  # noqa: E402
import palette as c  # noqa: E402
from gouache import Paint, Part  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets', 'models')
FONT = os.path.join(ROOT, 'public', 'assets', 'fonts', 'Fredoka.ttf')

T = Matrix.Translation


def rot(axis, degrees):
    return Matrix.Rotation(math.radians(degrees), 4, axis)


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def prism(outline, y0, y1, paint, bevel=0.02):
    """An (x, z) outline pushed from y0 to y1. Outline runs counter-clockwise seen from -Y."""
    bm = bmesh.new()
    front = [bm.verts.new((x, y0, z)) for x, z in outline]
    back = [bm.verts.new((x, y1, z)) for x, z in outline]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(outline)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([front[j], front[i], back[i], back[j]])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return g.bevelled(bm, paint, bevel)


# ----------------------------------------------------------------- ground ---

# (x, game z, half width). The test scene's one path, and its turning to the cottage.
MAIN = [(-60, 40, 2.2), (-25, 17, 1.9), (-11, 8.2, 1.8), (-5, 3.8, 1.8), (0, 0.8, 2.3), (5, -0.6, 1.7),
        (11, -2.6, 1.7), (20, -9, 1.7), (30, -20, 1.8), (36, -40, 2.0)]
BRANCH = [(0, 0.8, 1.6), (-2.6, -1.8, 1.15), (-4.45, -6.7, 1.05)]
GRASS_LIFT = 0.10


def segment_distance(px, pz, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)))
    return math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t) - (a[2] + (b[2] - a[2]) * t)


def path_distance(x, z):
    """Negative on the path."""
    d = 1e9
    for line in (MAIN, BRANCH):
        for a, b in zip(line, line[1:]):
            s = segment_distance(x, z, a, b)
            h = max(0.9 - abs(d - s), 0) / 0.9
            d = min(d, s) - h * h * 0.9 * 0.25  # rounded inside corners where the paths meet
    return d + 0.34 * noise.noise(Vector((x * 0.55, z * 0.55, 3.1))) + 0.12 * noise.noise(Vector((x * 1.9, z * 1.9, 8.0)))


def hills(x, z):
    r = math.hypot(x, z)
    t = smooth(15, 62, r)
    return t * (0.6 + 1.5 * math.sin(x * 0.055 + 0.6) * math.cos(z * 0.05) + 1.0 * math.sin(x * 0.10 + z * 0.06))


def grid_steps():
    out, step = [0.0], 0.3
    for i in range(74):
        if i >= 46:
            step *= 1.13
        out.append(out[-1] + step)
    return [-v for v in reversed(out[1:])] + out


def grass_paint(x, z):
    """Warm-to-cool drift, then broad patches of lime and olive. The game's tufts take their colour from here."""
    n = noise.noise(Vector((x * 0.16, z * 0.16, 0)))
    p = c.GRASS.blend(c.GRASS_WARM if n > 0 else c.GRASS_COOL, min(1, abs(n) * 2.2))
    ragged = 0.10 * noise.noise(Vector((x * 1.1, z * 1.1, 4)))
    broad = noise.noise(Vector((x * 0.21 + 3.3, z * 0.27 + 1.0, 11))) + ragged
    p = p.blend(c.GRASS_LIME, 0.85 * smooth(0.16, 0.25, broad))
    return p.blend(c.GRASS_OLIVE, 0.75 * smooth(-0.20, -0.30, broad))


def path_paint(x, z):
    n = 0.40 + 2.1 * noise.noise(Vector((x * 0.19 + 9, z * 0.26, 2)))
    streak = 0.12 * noise.noise(Vector((x * 0.9, z * 3.4, 5)))
    return c.PATH_PALE.blend(c.PATH_RED, smooth(0, 1, n + streak))


class TestLand:
    """The flat test scene."""
    name = 'ground'
    xs = zs = grid_steps()
    distance = staticmethod(path_distance)
    height = staticmethod(hills)
    paint = staticmethod(grass_paint)
    lip_step = 0.10

    @staticmethod
    def has_lip(p):
        return p.length <= 20


def ground(land=TestLand):
    m = g.reset()
    path, grass, rim = ground_parts(land)
    g.to_object('path', path, m)
    g.to_object('grass_base', grass, m)
    g.to_object('grass_rim', rim, m)
    g.export(os.path.join(OUT, f'{land.name}.glb'))


def ground_parts(land):
    """The path, the grass laid over it, and the grass's ragged lip. `land.edge` (negative inside) cuts it to an outline."""
    xs, zs, path_distance, hills, grass_paint = land.xs, land.zs, land.distance, land.height, land.paint
    dist = [[path_distance(x, z) for z in zs] for x in xs]
    edge = getattr(land, 'edge', None)
    off = [[edge(x, z) for z in zs] for x in xs] if edge else None

    def onto(x, z, fn, sign):
        """Slide a corner that is over a line back onto it."""
        for _ in range(4):
            d = fn(x, z) * sign
            if d >= 0:
                break
            e = 0.05
            gx = (fn(x + e, z) * sign - d) / e
            gz = (fn(x, z + e) * sign - d) / e
            k = gx * gx + gz * gz or 1
            x, z = x - d * gx / k, z - d * gz / k
        return x, z

    def toward(x, z):
        """Distance to the nearest line the grass stops at."""
        return min(path_distance(x, z), -edge(x, z)) if edge else path_distance(x, z)

    def up(x, z, e=0.4):
        return Vector((hills(x - e, z) - hills(x + e, z), hills(x, z + e) - hills(x, z - e), 2 * e)).normalized()

    path, grass = Part(), Part()
    path_index, grass_index = {}, {}

    def path_vertex(i, j):
        if (i, j) not in path_index:
            x, z = xs[i], zs[j]
            if edge:
                x, z = onto(x, z, edge, -1)
            path_index[i, j] = len(path.v)
            path.add([(x, -z, hills(x, z))], [up(x, z)], [path_paint(x, z)], [])
        return path_index[i, j]

    def grass_vertex(i, j):
        if (i, j) not in grass_index:
            x, z = xs[i], zs[j]
            # A corner that falls on the path slides back to the path's edge.
            x, z = onto(x, z, path_distance, 1)
            if edge:
                x, z = onto(x, z, edge, -1)
            grass_index[i, j] = len(grass.v)
            grass.add([(x, -z, hills(x, z) + GRASS_LIFT)], [up(x, z)], [grass_paint(x, z)], [])
        return grass_index[i, j]

    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            corners = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            if edge and min(off[a][b] for a, b in corners) > 0:
                continue
            ds = [dist[a][b] for a, b in corners]
            if min(ds) < 0.5:
                path.f.append(tuple(path_vertex(a, b) for a, b in corners))
            if max(ds) > 0:
                grass.f.append(tuple(grass_vertex(a, b) for a, b in corners))

    # The ragged lip: square paper ends laid over the edge of the path.
    edge_count = {}
    for f in grass.f:
        for a, b in zip(f, f[1:] + f[:1]):
            edge_count[a, b] = edge_count.get((a, b), 0) + 1
    rng = g.seeded(5)
    rim = Part()
    for (a, b) in edge_count:
        if (b, a) in edge_count:
            continue
        va, vb = grass.v[a], grass.v[b]
        mid = (va + vb) / 2
        if not land.has_lip(mid) or (vb - va).length < 0.02:
            continue
        count = max(1, round((vb - va).length / land.lip_step))
        for k in range(count):
            p = va.lerp(vb, (k + rng.random()) / count)
            e = 0.06
            d = toward(p.x, -p.y)
            out = Vector((-(toward(p.x + e, -p.y) - d), (toward(p.x, -p.y + e) - d), 0))
            if out.length < 1e-6:
                continue
            out.normalize()
            paint = grass_paint(p.x, -p.y).times(rng.uniform(0.96, 1.03))
            big = 0.7 + 0.75 * rng.random() ** 2
            if out.y < 0.3 and k % 2:
                # Laid over the edge towards the viewer.
                yaw = math.degrees(math.atan2(-out.x, out.y)) + rng.uniform(-25, 25)
                matrix = T(p - out * 0.12 + Vector((0, 0, rng.uniform(0.0, 0.06)))) @ rot('Z', yaw) @ rot('X', rng.uniform(-52, -18))
            else:
                # Standing, leaning back, facing the home camera: the leaf tips make the edge.
                matrix = (T(p + out * (rng.uniform(-0.12, 0.17) if abs(out.x) > 0.75 else rng.uniform(-0.18, 0.06)) + Vector((0, 0, rng.uniform(-0.10, -0.03))))
                          @ rot('Z', rng.uniform(-30, 30)) @ rot('X', rng.uniform(52, 80)))
            scrap = leaf_fan(rng, 3, big, paint, matrix)
            rim.join(scrap)
    return path, grass, rim


def blade(w, h, lean=0.0):
    """A pointed leaf: narrow foot, full belly, sharp tip."""
    return [(w * 0.22, 0), (w * 0.5 + lean * 0.4, h * 0.48), (lean, h), (-w * 0.5 + lean * 0.4, h * 0.48), (-w * 0.22, 0)]


def leaf_fan(rng, leaves, size, paint, matrix):
    """Leaves spreading from one foot, all on the ground's own normal so the rug shades as one sheet."""
    fan = Part()
    for i in range(leaves):
        t = (i + 0.5) / leaves * 2 - 1
        turn = -t * 52 + rng.uniform(-9, 9)
        h = size * rng.uniform(0.27, 0.35) * (1 - 0.18 * abs(t))
        w = size * rng.uniform(0.20, 0.27)
        tone = paint.times(rng.uniform(0.965, 1.03))
        fan.join(g.card(blade(w, h, rng.uniform(-0.03, 0.03) * size), tone.times(0.88), tone.times(1.03),
                        matrix @ T((t * 0.05 * size, 0, i * 0.004)) @ rot('Z', turn)))
    fan.n = [Vector((0, 0, 1))] * len(fan.n)
    return fan


def grass():
    """
    Two tufts for the game to scatter: a full one, and a cheap one for further off.
    Their sun colour is near white, because each copy is tinted with the ground's
    colour where it stands; the shade colour is the grass's own sun-to-shade ratio.
    """
    m = g.reset()
    neutral = Paint((1, 1, 1), tuple(b / a for a, b in zip(c.GRASS.sun, c.GRASS.shade)))
    neutral.shade = tuple(min(1.0, v) for v in neutral.shade)
    for name, fans, leaves, wide in (('grass', 3, 4, 1.0), ('grass_far', 2, 3, 1.55)):
        rng = g.seeded(11)
        part = Part()
        for i in range(fans):
            a = math.radians(i * 137.5 + 40)
            r = 0.15 * math.sqrt(i)
            matrix = (T((r * math.cos(a), r * math.sin(a), -0.05)) @ rot('Z', rng.uniform(-32, 32))
                      @ rot('X', rng.uniform(52, 78)) @ Matrix.Scale(wide, 4, (1, 0, 0)))
            part.join(leaf_fan(rng, leaves, 1.0, neutral, matrix))
        g.to_object(name, part, m)
    g.export(os.path.join(OUT, 'grass.glb'))


# ---------------------------------------------------------------- foliage ---

# Half of a ragged bough, root to tip; every barb points outwards.
BARBS = [(0.05, 0), (0.12, 0.22), (0.25, 0.42), (0.17, 0.46), (0.28, 0.66), (0.19, 0.69), (0.24, 0.84), (0.13, 0.86), (0.07, 0.98)]
BOUGH = BARBS + [(-x, y) for x, y in reversed(BARBS)]


def tree():
    """A dark pine: stacked skirts of cut-paper boughs."""
    m = g.reset()
    rng = g.seeded(3)
    part = Part()
    part.join(g.lathe([(0.27, 0), (0.19, 0.5), (0.15, 1.6)], 7, [c.BARK, c.BARK]))

    tiers = 8
    for k in range(tiers):
        t = k / (tiers - 1)
        z = 1.30 + 4.1 * t ** 0.95
        reach = 1.75 * (1 - t) ** 0.9 + 0.36
        skirt = Part()
        for ring, (lift, scale, count) in enumerate(((0.0, 1.0, 11 - k // 2), (0.17, 0.70, 7))):
            for i in range(count):
                yaw = 360 * (i + 0.5 * ring + rng.uniform(-0.22, 0.22)) / count + k * 31
                length = reach * scale * rng.uniform(0.80, 1.08)
                droop = -(34 + 10 * (1 - t)) + rng.uniform(-8, 8)
                width = length * rng.uniform(1.15, 1.45)
                outline = [(x * width, y * length) for x, y in BOUGH]
                matrix = T((0, 0, z + lift + rng.uniform(-0.06, 0.06))) @ rot('Z', yaw) @ rot('X', droop)
                skirt.join(g.card(outline, c.PINE_LOW, c.PINE_TOP, matrix, cup=0.55, curl=0.26))
        # Each skirt shades as one squashed ball sitting on the trunk.
        g.sphere_normals(skirt, (0, 0, z - reach * 0.55), (reach, reach, reach * 0.8), up=0.1)
        skirt.recolour(lambda p, n, paint: paint.times(0.92 + 0.2 * t))
        part.join(skirt)
        # A slim dark core: blocks the view through the middle, leaves gaps between the tiers.
        part.join(g.lathe([(reach * 0.34, z - reach * 0.34), (0.04, z + 0.2)], 8, [c.PINE_LOW.times(0.8)], smooth=True))
    g.to_object('tree', part, m)
    g.export(os.path.join(OUT, 'tree.glb'))


LEAF = [(0.18, 0), (0.5, 0.42), (0.36, 0.84), (0.0, 1.0), (-0.36, 0.84), (-0.5, 0.42), (-0.18, 0)]

# One big dome with low bulges, so the outline is round but not a plain ball.
BUSH_CLUMPS = [((0, 0, 0.68), 0.86), ((-0.50, -0.10, 0.52), 0.60), ((0.50, -0.12, 0.50), 0.60),
               ((0.04, -0.42, 0.54), 0.58), ((-0.05, 0.42, 0.56), 0.60)]
GOLD_CLUMPS = [((0, 0, 0.56), 0.70), ((-0.44, -0.08, 0.40), 0.48), ((0.42, -0.10, 0.44), 0.50)]


def leafy_dome(clumps, seed, top, low, deep):
    """Overlapping balls of small leaf cards. Each ball's cards take the ball's normals."""
    rng = g.seeded(seed)
    part = Part()
    height = max(p[2] + r for p, r in clumps)

    def tone(z, n):
        """Dark where it meets the grass, light on the crown."""
        return deep.blend(low, smooth(0.02, 0.34, z / height)).blend(top, smooth(0.35, 0.95, 0.65 * z / height + 0.35 * n))

    for number, (centre, radius) in enumerate(clumps):
        centre = Vector(centre)
        clump = Part()
        count = int(520 * radius * radius)
        for i in range(count):
            # Even spread of directions over the ball.
            z = 1 - 2 * (i + 0.5) / count
            a = i * 2.39996 + number
            s = math.sqrt(1 - z * z)
            d = Vector((s * math.cos(a), s * math.sin(a), z))
            root = centre + d * radius * 0.93
            if root.z < 0.0 or any(o != number and (root - Vector(p)).length < r * 0.86
                                   for o, (p, r) in enumerate(clumps)):
                continue
            # The leaf lies on the ball like a shingle, its tip turned a little outwards.
            down = Vector((0, 0, -1)) - d * -d.z
            down = down.normalized() if down.length > 0.45 else Vector((math.cos(a), math.sin(a), 0))
            tip = (Matrix.Rotation(rng.uniform(-1.0, 1.0), 3, d) @ down + d * rng.uniform(0.06, 0.30)).normalized()
            side = tip.cross(d).normalized()
            frame = Matrix((side, tip, side.cross(tip))).transposed().to_4x4()
            w, h = rng.uniform(0.16, 0.22), rng.uniform(0.17, 0.23)
            paint = tone(root.z, d.z).times(rng.uniform(0.96, 1.03))
            clump.join(g.card([(x * w, y * h) for x, y in LEAF], paint.times(0.96), paint, T(root) @ frame))
        g.sphere_normals(clump, centre, (radius, radius, radius), up=0.12)
        part.join(clump)
        core = Part().join(g.ball(radius * 0.92, low, 16, 10), T(centre))
        core.recolour(lambda p, n, paint: tone(p.z, n.z).times(0.97))
        part.join(core)
    part.v = [Vector((v.x, v.y, max(v.z, -0.02))) for v in part.v]
    return part


def bush():
    m = g.reset()
    g.to_object('bush', leafy_dome(BUSH_CLUMPS, 8, c.BUSH_TOP, c.BUSH_LOW, c.BUSH_DEEP), m)
    g.export(os.path.join(OUT, 'bush.glb'))


def bush_yellow():
    m = g.reset()
    g.to_object('bush_yellow', leafy_dome(GOLD_CLUMPS, 21, c.GOLD_TOP, c.GOLD_LOW, c.GOLD_DEEP), m)
    g.export(os.path.join(OUT, 'bush_yellow.glb'))


# ------------------------------------------------------------------ rocks ---

def boulder(rng, size, points=22, bevel=0.007):
    """A cut stone: the hull of scattered points, small facets merged into flat planes, edges caught by light."""
    bm = bmesh.new()
    for i in range(points):
        z = 1 - 2 * (i + 0.5) / points
        a = i * 2.39996 + rng.uniform(-0.4, 0.4)
        s = math.sqrt(1 - z * z)
        k = rng.uniform(0.86, 1.08)
        bm.verts.new((s * math.cos(a) * size[0] * k, s * math.sin(a) * size[1] * k, max(-0.12, z * k) * size[2]))
    hull = bmesh.ops.convex_hull(bm, input=list(bm.verts))
    inside = {e for e in hull['geom_interior'] + hull['geom_unused'] if isinstance(e, bmesh.types.BMVert)}
    bmesh.ops.delete(bm, geom=list(inside), context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=0.20, verts=list(bm.verts), edges=list(bm.edges))

    def paint(face):
        n = face.normal.normalized()
        # Tops pale, sides deeper, and no two neighbours quite alike.
        t = 0.70 * max(0, n.z) + 0.22 * max(0, -n.y) + 0.26 * math.sin(n.x * 11 + n.y * 7 + n.z * 5)
        return c.ROCK.times(0.74).blend(c.ROCK_LIGHT, max(0, min(1, t)))

    stone = g.bevelled(bm, paint, 0)
    return edge_lit(stone, bevel) if bevel > 0 else stone


def edge_lit(stone, width):
    """A thin pale blue line just inside the edges of upward planes, where cut stone catches the sky."""
    out = Part()
    for f in stone.f:
        n = stone.n[f[0]]
        pts = [stone.v[i] for i in f]
        paint = Paint(stone.sun[f[0]], stone.shade[f[0]])
        middle = sum(pts, Vector()) / len(pts)
        reach = min((p - middle).length for p in pts)
        k = max(0.0, 1 - 1.6 * width / max(reach, 1e-4))
        inner = [middle + (p - middle) * k for p in pts]
        light = paint.blend(c.ROCK_EDGE, 0.75 * smooth(-0.1, 0.6, n.z))
        out.add(inner, [n] * len(inner), [paint] * len(inner), [range(len(inner))])
        for i in range(len(pts)):
            j = (i + 1) % len(pts)
            out.add([pts[i], pts[j], inner[j], inner[i]], [n] * 4, [light] * 4, [range(4)])
    return out


def rock():
    m = g.reset()
    rng = g.seeded(12)
    p = Part()
    p.join(boulder(rng, (0.46, 0.38, 0.52)), T((-0.28, 0.06, 0.0)) @ rot('Z', 20))
    p.join(boulder(rng, (0.36, 0.31, 0.34)), T((0.36, -0.02, 0.0)) @ rot('Z', -35))
    p.join(boulder(rng, (0.21, 0.18, 0.19), 16, 0.005), T((0.02, -0.40, 0.0)) @ rot('Z', 70))
    g.to_object('rock', p, m)
    g.export(os.path.join(OUT, 'rock.glb'))


# --------------------------------------------------------------- dressing ---

LETTER_SPOT = (1.25, 0.5)  # game x, z of the letter block: see src/world/testScene.ts
COTTAGE_SPOT = (-4.7, -9.4)


def dressing():
    """Flowers on the grass and pebbles along the path, placed here because the path's shape lives here."""
    m = g.reset()
    rng = g.seeded(31)

    def flower(size):
        f = Part()
        f.join(g.tube((0, 0, -0.1), (0.01, 0, 0.30), 0.010, 0.008, c.GRASS_OLIVE, 5))
        for i in range(5):
            petal = g.card([(0.022, 0), (0.05, 0.07), (0.028, 0.125), (-0.028, 0.125), (-0.05, 0.07), (-0.022, 0)],
                           c.PETAL.times(0.95), c.PETAL, T((0.01, 0, 0.30)) @ rot('Z', i * 72) @ rot('X', 20))
            petal.n = [Vector((0, 0, 1))] * len(petal.n)
            f.join(petal)
        f.join(g.ball(0.036, c.STRAW, 7, 5, (1, 1, 0.7)), T((0.01, 0, 0.312)))
        return Part().join(f, Matrix.Scale(size, 4))

    flowers = Part()
    # Small drifts, not an even sprinkle.
    drifts = [(-6.6, 0.6), (-3.6, -2.0), (0.6, -4.4), (3.9, -4.0), (6.6, -3.6), (2.0, 4.7), (6.2, 3.0), (-8.6, -4.0),
              (-1.6, -9.6), (8.6, -8.0), (1.4, -10.5), (-3.8, 7.6)]
    for cx, cz in drifts:
        for _ in range(rng.choice((2, 3, 4))):
            x, z = cx + rng.gauss(0, 0.55), cz + rng.gauss(0, 0.45)
            near_block = math.hypot(x - LETTER_SPOT[0], z - LETTER_SPOT[1]) < 2.8
            near_house = math.hypot(x - COTTAGE_SPOT[0], z - COTTAGE_SPOT[1]) < 3.0
            if path_distance(x, z) < 0.22 or near_block or near_house:
                continue
            flowers.join(flower(rng.uniform(0.85, 1.12)),
                         T((x, -z, hills(x, z) + GRASS_LIFT)) @ rot('Z', rng.uniform(0, 72)) @ rot('X', rng.uniform(8, 24)))

    pebbles = Part()
    placed = []
    for _ in range(9000):
        x, z = rng.uniform(-13, 13), rng.uniform(-8, 9)
        d = path_distance(x, z)
        if not -0.42 < d < -0.12 or math.hypot(x - LETTER_SPOT[0], z - LETTER_SPOT[1]) < 1.9:
            continue
        if math.hypot(x + 4.45, z + 6.7) < 1.5 or any(math.hypot(x - a, z - b) < gap for a, b, gap in placed):
            continue
        # A pebble with one or two small companions, then a long gap.
        placed.append((x, z, rng.uniform(1.1, 2.3)))
        for k in range(rng.choice((1, 2, 2, 3))):
            size = rng.uniform(0.13, 0.20) * (1 if k == 0 else 0.55)
            px, pz = (x, z) if k == 0 else (x + rng.uniform(-0.26, 0.26), z + rng.uniform(-0.2, 0.2))
            if path_distance(px, pz) > -0.08:
                continue
            stone = boulder(rng, (size, size * 0.8, size * 0.9), 11, 0)
            pebbles.join(stone, T((px, -pz, hills(px, pz))) @ rot('Z', rng.uniform(0, 360)))
    print('dressing', len(placed), 'pebble groups')
    g.to_object('flowers', flowers, m)
    g.to_object('pebbles', pebbles, m)
    g.export(os.path.join(OUT, 'dressing.glb'))


# ---------------------------------------------------------------- cottage ---

def cottage():
    m = g.reset()
    rng = g.seeded(4)
    p = Part()
    half_w, half_d, eave, ridge = 1.95, 1.55, 1.95, 3.55

    p.join(g.box((4.15, 3.35, 0.28), c.STONE, 0.04))
    # The house is a gabled block turned so the wide roof faces the path.
    body = prism([(-half_d, 0.2), (half_d, 0.2), (half_d, eave), (0, ridge), (-half_d, eave)], -half_w, half_w, c.PLASTER, 0)
    p.join(body, rot('Z', 90))

    for sx in (-1, 1):
        for sy in (-1, 1):
            p.join(g.box((0.34, 0.34, eave - 0.2), c.HONEY, 0.035, taper=0.86), T((sx * 1.86, sy * 1.46, 0.22)))
    for sy in (-1, 1):
        p.join(g.box((4.1, 0.2, 0.22), c.TIMBER, 0.03), T((0, sy * 1.56, eave - 0.2)))
    p.join(g.box((0.16, 0.14, 1.5), c.HONEY, 0.02), T((0.42, -1.56, 0.26)))

    # Roof: rows of thick salmon shingles, each a little out of line.
    run, rise = half_d + 0.42, 1.98
    slope = math.degrees(math.atan2(ridge - eave, half_d))
    length = math.hypot(half_d, ridge - eave) + 0.52
    rows, tabs, wide = 6, 8, 4.75
    for side in (0, 180):
        frame = rot('Z', side) @ T((0, 0, ridge + 0.10)) @ rot('X', slope)
        p.join(g.box((wide - 0.1, length, 0.1), c.ROOF.times(0.8), 0), frame @ T((0, -length / 2, -0.07)))
        for row in range(rows):
            y = -length * (row + 0.5) / rows
            offset = 0.5 if row % 2 else 0
            for tab in range(tabs + (1 if offset else 0)):
                tw = wide / tabs
                x0 = max(-wide / 2, -wide / 2 + (tab - offset) * tw)
                x1 = min(wide / 2, -wide / 2 + (tab + 1 - offset) * tw)
                tone = c.ROOF.blend(c.ROOF_LIGHT, rng.random()).times(rng.uniform(0.985, 1.015))
                h = length / rows + 0.09 + rng.uniform(-0.03, 0.03)
                p.join(g.box((x1 - x0 - 0.008, h, 0.085), tone, 0.012, glint=0.07),
                       frame @ T(((x0 + x1) / 2, y, 0.02)) @ rot('X', 4.5))
        for sx in (-1, 1):
            p.join(g.box((0.13, length + 0.02, 0.2), c.HONEY, 0.025), frame @ T((sx * wide / 2, -length / 2, -0.12)))
    for i in range(6):
        p.join(g.box((0.84, 0.36, 0.17), c.ROOF_LIGHT, 0.04), T((-wide / 2 + 0.4 + i * 0.79, 0, ridge + 0.09)) @ rot('X', rng.uniform(-3, 3)))

    # Chimney, leaning.
    p.join(g.box((0.62, 0.56, 1.5), c.STONE, 0.05, taper=0.86, shear=(0.06, 0)), T((1.15, 0.45, 2.75)))
    p.join(g.box((0.72, 0.66, 0.2), c.TIMBER_DARK, 0.04), T((1.21, 0.45, 4.2)))

    # Round-topped door in a deep frame, under its own little gable.
    def arch(w, h, steps=7):
        pts = [(-w, 0), (w, 0)]
        for i in range(steps + 1):
            a = math.pi * i / steps
            pts.append((w * math.cos(a), h - w * 0.75 + w * 0.75 * math.sin(a)))
        return pts

    door = Part()
    door.join(prism(arch(0.56, 1.66), -0.14, 0.1, c.CREAM, 0.035))
    door.join(prism(arch(0.43, 1.52), -0.20, 0.0, c.DOOR, 0.03))
    for x in (-0.15, 0.15):
        door.join(g.box((0.025, 0.02, 1.2), c.DOOR.times(0.72), 0), T((x, -0.205, 0.05)))
    door.join(g.lathe([(0.0, 0), (0.13, 0), (0.13, 0.05), (0.0, 0.05)], 10, [c.CREAM, c.CREAM.times(0.9), c.GLASS]),
              T((0, -0.20, 1.18)) @ rot('X', 90))
    door.join(g.ball(0.06, c.STRAW, 8, 6), T((0.3, -0.25, 0.72)))
    p.join(door, T((-0.62, -1.55, 0.26)))
    for sx in (-1, 1):
        p.join(g.box((0.17, 0.17, 1.72), c.HONEY, 0.025, taper=0.9), T((-0.62 + sx * 0.78, -2.12, 0.1)))
        p.join(g.box((1.16, 0.95, 0.12), c.ROOF, 0.03), T((-0.62, -1.88, 2.30)) @ rot('Y', sx * 34) @ T((sx * 0.5, 0, 0)))
    p.join(prism([(-0.8, 1.76), (0.8, 1.76), (0, 2.27)], -2.2, -2.08, c.PLASTER, 0.02), T((-0.62, 0, 0)))
    p.join(g.box((1.8, 0.14, 0.15), c.TIMBER, 0.025), T((-0.62, -2.14, 1.72)))
    p.join(g.box((1.7, 0.95, 0.17), c.STONE, 0.04), T((-0.62, -2.0, 0)))
    p.join(g.box((1.25, 0.4, 0.09), c.STONE.times(0.97), 0.03), T((-0.62, -2.62, 0)))

    # Window with a flower box.
    w = Part()
    w.join(g.box((1.02, 0.14, 0.92), c.CREAM, 0.035))
    for sx in (-1, 1):
        for sz in (0, 1):
            w.join(g.box((0.36, 0.06, 0.32), c.GLASS, 0.012), T((sx * 0.21, -0.07, 0.11 + sz * 0.38)))
    w.join(g.box((1.2, 0.34, 0.22), c.TIMBER, 0.03, taper=1.06), T((0, -0.17, -0.2)))
    for i in range(6):
        w.join(g.ball(0.13, c.BUSH_TOP, 7, 5), T((-0.48 + i * 0.19, -0.18, 0.05)))
        w.join(g.ball(0.075, c.FLOWER_PINK if i % 2 else c.CREAM, 7, 5), T((-0.46 + i * 0.185, -0.26, 0.13 + 0.05 * (i % 2))))
    p.join(w, T((1.12, -1.56, 0.86)))
    # Round window high in each end wall.
    for side in (-1, 1):
        disc = g.lathe([(0.0, 0), (0.34, 0), (0.34, 0.07), (0.25, 0.09), (0.25, 0.05), (0.0, 0.05)], 12,
                       [c.CREAM, c.CREAM.times(0.92), c.CREAM, c.CREAM.times(0.8), c.GLASS])
        p.join(disc, T((side * 1.95, 0, 2.25)) @ rot('Y', side * 90))
    g.to_object('cottage', p, m)
    g.export(os.path.join(OUT, 'cottage.glb'))


# ------------------------------------------------------------------ block ---

def bold_font():
    """Fredoka is one variable file; Blender only sees its light default, so cut a semibold."""
    import subprocess
    import tempfile
    path = os.path.join(tempfile.mkdtemp(), 'Fredoka-SemiBold.ttf')
    subprocess.run(['fonttools', 'varLib.instancer', FONT, 'wght=620', 'wdth=100', '-o', path], check=True, capture_output=True)
    return path


def glyph(letter, size):
    """A letter as flat triangles in x/z, centred, `size` tall at the x-height's own scale."""
    curve = bpy.data.curves.new('glyph', 'FONT')
    curve.font = bpy.data.fonts.load(bold_font())
    curve.body = letter
    curve.size = 1
    curve.resolution_u = 8
    obj = bpy.data.objects.new('glyph', curve)
    bpy.context.scene.collection.objects.link(obj)
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    vs = [v.co.copy() for v in mesh.vertices]
    fs = [tuple(f.vertices) for f in mesh.polygons]
    bpy.data.objects.remove(obj)
    lo = Vector((min(v.x for v in vs), min(v.y for v in vs)))
    hi = Vector((max(v.x for v in vs), max(v.y for v in vs)))
    k = size / max(hi.x - lo.x, hi.y - lo.y)
    mid = (lo + hi) / 2
    return [((v.x - mid.x) * k, (v.y - mid.y) * k) for v in vs], fs


def block(letter='m', ink=c.INK):
    m = g.reset()
    p = Part()
    s = 0.4
    p.join(g.box((2 * s, 2 * s, 2 * s), c.BLOCK_FRAME, 0.05))
    pts, faces = glyph(letter, 0.50)
    sides = [T((0, 0, s)) @ rot('Z', a) for a in (0, 90, 180, 270)] + [T((0, 0, s)) @ rot('X', -90)]
    for frame in sides:
        inset = 0.315
        panel = g.box((2 * inset, 2 * inset, 0.03), c.BLOCK_FACE, 0.018)
        p.join(panel, frame @ T((0, -s + 0.012, 0)) @ rot('X', 90))
        if frame is sides[-1]:
            continue  # the top stays blank: from behind, an m there would read as a w
        n = Vector((0, -1, 0))
        part = Part().add([(x, -s - 0.0215, z) for x, z in pts], [n] * len(pts), [ink] * len(pts), faces)
        # Font triangles may wind either way; the glyph must face out.
        a, b, d = (part.v[i] for i in part.f[0][:3])
        if (b - a).cross(d - a).y > 0:
            part.f = [tuple(reversed(f)) for f in part.f]
        p.join(part, frame)
    g.to_object('block', p, m)
    g.export(os.path.join(OUT, 'block.glb' if letter == 'm' else f'block_{letter}.glb'))


# ------------------------------------------------------------------ chuck ---

HEAD_Z = 0.36  # head centre above the neck pivot


def head_shape():
    """A wide soft pebble: heavy cheeks, narrower brow."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=26, v_segments=18, radius=1)
    for v in bm.verts:
        x, y, z = v.co
        cheek = 1 + 0.10 * smooth(0.35, -0.45, z)
        v.co = Vector((x * 0.375 * cheek, y * 0.325 * cheek, z * 0.335 + HEAD_Z))
    return bm


def face_tools(source):
    """Lays paint on the front of a head: a point on its face, and an oval that follows its curve."""
    tree_ = source if isinstance(source, BVHTree) else BVHTree.FromBMesh(source)

    def on_face(x, z, lift):
        hit, normal, _, _ = tree_.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0)))
        return hit + normal * lift, normal

    def oval(cx, cz, rx, rz, paint, lift, tilt=0.0):
        part = Part()
        verts, normals = [], []
        rings, seg = 3, 22
        for r in range(rings + 1):
            for i in range(seg if r else 1):
                a = 2 * math.pi * i / seg
                u, w = rx * r / rings * math.cos(a), rz * r / rings * math.sin(a)
                q, n = on_face(cx + u * math.cos(tilt) - w * math.sin(tilt), cz + u * math.sin(tilt) + w * math.cos(tilt), lift)
                verts.append(q)
                normals.append(n)
        faces = [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)]
        for r in range(1, rings):
            a0, b0 = 1 + (r - 1) * seg, 1 + r * seg
            faces += [(a0 + i, b0 + i, b0 + (i + 1) % seg, a0 + (i + 1) % seg) for i in range(seg)]
        return part.add(verts, normals, [paint] * len(verts), faces)

    return on_face, oval


def chuck():
    m = g.reset()

    # --- head -------------------------------------------------------------
    bm = head_shape()
    tree_ = BVHTree.FromBMesh(bm)
    head = g.from_bmesh(bm, c.SKIN, smooth=True)

    def flush(p, n, paint):
        if n.y > -0.1:
            return paint
        d = min(math.hypot(p.x - sx * 0.245, (p.z - HEAD_Z + 0.115) * 1.25) for sx in (-1, 1))
        return paint.blend(c.BLUSH, 0.55 * smooth(0.12, 0.04, d))

    head.recolour(flush)

    on_face, oval = face_tools(tree_)
    eye_z = HEAD_Z + 0.035
    for sx in (-1, 1):
        head.join(oval(sx * 0.094, eye_z, 0.088, 0.112, c.WHITE, 0.006))
        head.join(oval(sx * 0.090, eye_z - 0.002, 0.070, 0.092, c.INK, 0.012))
        head.join(g.ball(0.085, c.SKIN, 12, 8, (0.62, 0.8, 1.05)), T((sx * 0.405, 0.03, HEAD_Z - 0.03)))
        head.join(g.ball(0.045, c.BLUSH, 10, 6, (0.5, 0.7, 1.05)), T((sx * 0.452, -0.012, HEAD_Z - 0.03)))
    head.join(g.ball(0.036, c.BLUSH.blend(c.SKIN, 0.4), 10, 7, (1.2, 0.8, 0.85)), T((0, -0.352, HEAD_Z - 0.075)))

    # A lopsided grin, laid on the face as one ribbon.
    ribbon, count = Part(), 14
    verts, normals = [], []
    for i in range(count + 1):
        t = i / count
        x = -0.105 + 0.225 * t
        z = HEAD_Z - 0.150 - 0.036 * math.sin(math.pi * t) + 0.018 * t
        w = 0.013 * (0.55 + 0.45 * math.sin(math.pi * t))
        for s in (-1, 1):
            q, n = on_face(x, z + s * w, 0.007)
            verts.append(q)
            normals.append(n)
    ribbon.add(verts, normals, [c.MOUTH] * len(verts),
               [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(count)])
    head.join(ribbon)

    # Hair: a dark cap under the hat with chunky locks, and Chuck's two side tufts.
    bm = head_shape()
    for v in bm.verts:
        v.co = Vector((v.co.x * 1.07, v.co.y * 1.08 + 0.012, (v.co.z - HEAD_Z) * 1.05 + HEAD_Z))
    doomed = [f for f in bm.faces
              if f.calc_center_median().z < HEAD_Z + (0.17 if f.calc_center_median().y < -0.06 else -0.12)]
    bmesh.ops.delete(bm, geom=doomed, context='FACES')
    head.join(g.from_bmesh(bm, c.HAIR, smooth=True))
    for i, (x, drop) in enumerate(((-0.27, 0.13), (-0.16, 0.08), (-0.04, 0.10), (0.09, 0.06), (0.2, 0.11), (0.3, 0.14))):
        q, _ = on_face(x * 0.92, HEAD_Z + 0.19, 0.010)
        head.join(g.lock(q + Vector((0, 0.02, 0.015)), q + Vector((0.03, -0.010, -drop * 0.8)), 0.060, c.HAIR))
    for sx in (-1, 1):
        for k, (dy, dz, reach) in enumerate(((0.02, -0.02, 0.19), (0.10, -0.10, 0.17), (0.18, -0.15, 0.13))):
            root = Vector((sx * 0.35, 0.06 + dy, HEAD_Z + 0.10))
            head.join(g.lock(root, root + Vector((sx * reach, 0.04, dz - 0.1)), 0.075, c.HAIR))
    for i in range(7):
        a = math.radians(20 + i * 23.5)
        root = Vector((0.33 * math.cos(a), 0.30 * math.sin(a), HEAD_Z - 0.02))
        head.join(g.lock(root, root + Vector((0.03 * math.cos(a), 0.03 * math.sin(a), -0.24)), 0.085, c.HAIR))

    # Straw hat: big flat planes, a pale rim, tipped back so the eyes stay clear.
    def wave(a, r):
        return Vector((0, 0, (0.035 * math.cos(2 * a) + 0.012 * math.cos(3 * a + 1)) * smooth(0.3, 0.56, r)))

    hat = g.lathe([(0.33, 0.0), (0.520, -0.020), (0.534, -0.004), (0.520, 0.016), (0.345, 0.040),
                   (0.336, 0.115), (0.318, 0.118), (0.270, 0.235), (0.13, 0.280), (0.0, 0.285)], 18,
                  [c.STRAW_UNDER, c.STRAW.edge(0.6), c.STRAW.edge(0.6), c.STRAW, c.RED, c.RED.edge(0.4), c.STRAW,
                   c.STRAW.edge(0.3), c.STRAW.edge(0.3)], wobble=wave)
    head.join(hat, T((0, 0.075, HEAD_Z + 0.190)) @ rot('X', -17))

    # --- body, pivot at the hips -------------------------------------------
    body = Part()
    body.join(g.lathe([(0.0, 0.04), (0.186, 0.04), (0.192, 0.145), (0.0, 0.145)], 12, [c.BLUE, c.BLUE, c.BLUE], smooth=False, squash=0.82))
    body.join(g.lathe([(0.202, 0.13), (0.186, 0.26), (0.118, 0.36), (0.0, 0.37)], 14, [c.CREAM] * 3, smooth=False, squash=0.80))
    body.join(g.lathe([(0.205, 0.135), (0.207, 0.165)], 14, [c.TIMBER_DARK], squash=0.83))
    # The vest wraps the back and stops short of the middle in front.
    bm = bmesh.new()
    columns, levels = 13, [(0.234, 0.110), (0.224, 0.25), (0.146, 0.365)]
    grid = []
    for r, z in levels:
        grid.append([bm.verts.new((r * math.sin(a), -r * 0.86 * math.cos(a), z))
                     for a in (math.radians(34 + 292 * i / (columns - 1)) for i in range(columns))])
    for a, b in zip(grid, grid[1:]):
        for i in range(columns - 1):
            bm.faces.new([a[i], a[i + 1], b[i + 1], b[i]])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    made = bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.022)
    rim = {f for f in bm.faces if len(f.verts) == 4 and min(e.calc_length() for e in f.edges) < 0.0225}
    body.join(g.from_bmesh(bm, c.RED, rim))
    del made

    # --- limbs, pivots at shoulder and hip ----------------------------------
    def arm(sx):
        a = Part()
        a.join(g.tube((0, 0, 0.012), (sx * 0.066, 0, -0.078), 0.072, 0.078, c.CREAM))
        a.join(g.tube((sx * 0.050, 0, -0.06), (sx * 0.112, -0.012, -0.165), 0.054, 0.052, c.SKIN))
        a.join(g.ball(0.086, c.SKIN, 13, 9), T((sx * 0.128, -0.018, -0.205)))
        a.join(g.ball(0.032, c.SKIN, 8, 6), T((sx * 0.090, -0.088, -0.180)))
        return a

    def leg(sx):
        a = Part()
        a.join(g.tube((0, 0, -0.10), (0, 0, 0.09), 0.098, 0.092, c.BLUE))
        a.join(g.tube((0, 0, -0.18), (0, 0, -0.08), 0.056, 0.056, c.SKIN))
        a.join(g.lathe([(0.066, -0.225), (0.070, -0.155), (0.0, -0.15)], 10, [c.BOOT, c.BOOT.edge(0.5)]))
        a.join(g.ball(0.098, c.BOOT, 12, 8, (0.92, 1.38, 0.72)), T((sx * 0.006, -0.042, -0.232)))
        a.join(g.lathe([(0.0, -0.300), (0.088, -0.300), (0.094, -0.272)], 12, [c.TIMBER_DARK, c.TIMBER_DARK], squash=1.42),
               T((sx * 0.006, -0.042, 0)))
        return a

    hip = 0.30
    root = bpy.data.objects.new('chuck', None)
    bpy.context.scene.collection.objects.link(root)
    trunk = g.to_object('body', body, m, root, (0, 0, hip - 0.02))
    parts = {
        'body': trunk,
        'head': g.to_object('head', Part().join(head, Matrix.Scale(1.2, 4)), m, trunk, (0, 0, 0.315)),
        'armL': g.to_object('armL', arm(1), m, trunk, (0.172, 0, 0.295)),
        'armR': g.to_object('armR', arm(-1), m, trunk, (-0.172, 0, 0.295)),
        'legL': g.to_object('legL', leg(1), m, root, (0.097, 0, hip)),
        'legR': g.to_object('legR', leg(-1), m, root, (-0.097, 0, hip)),
    }
    animate(parts)
    g.export(os.path.join(OUT, 'chuck.glb'))


def animate(parts, stride=1.0):
    """Rigid puppet animation: no skeleton, so nothing to skin on a slow laptop. `stride` shortens the steps, for a skirt."""
    scene = bpy.context.scene
    scene.render.fps = 30
    rest = {name: obj.location.copy() for name, obj in parts.items()}

    def clip(name, frames, pose):
        for part, obj in parts.items():
            obj.animation_data_create()
            obj.animation_data.action = bpy.data.actions.new(f'{name}_{part}')
            for frame in range(frames + 1):
                turn, move = pose(part, 2 * math.pi * frame / frames)
                obj.rotation_euler = [math.radians(v) for v in turn]
                obj.location = rest[part] + Vector(move)
                obj.keyframe_insert('rotation_euler', frame=frame)
                obj.keyframe_insert('location', frame=frame)
            action, slot = obj.animation_data.action, obj.animation_data.action_slot
            obj.animation_data.action = None
            track = obj.animation_data.nla_tracks.new()
            track.name = name
            strip = track.strips.new(name, 0, action)
            strip.action_slot = slot
            obj.rotation_euler, obj.location = (0, 0, 0), rest[part]

    def idle(part, a):
        s = math.sin(a)
        return {
            'body': ((0, 0, 0), (0, 0, 0.006 * s)),
            'head': ((1.5 * s, 2.0 * math.sin(a + 0.8), 0), (0, 0, 0.004 * s)),
            'armL': ((0, -6 - 3 * s, 0), (0, 0, 0)),
            'armR': ((0, 6 + 3 * s, 0), (0, 0, 0)),
        }.get(part, ((0, 0, 0), (0, 0, 0)))

    def walk(part, a):
        s, two = math.sin(a), math.cos(2 * a)
        return {
            'body': ((4, 5 * s, 6 * s), (0, 0, 0.026 * (1 - two) / 2 + 0.004)),
            'head': ((-4 + 2 * two, -8 * s, -5 * s), (0, 0, 0)),
            'armL': ((40 * stride * s, -14, 0), (0, 0, 0)),
            'armR': ((-40 * stride * s, 14, 0), (0, 0, 0)),
            'legL': ((-42 * stride * s, 0, 0), (0, 0, 0.03 * max(0, math.cos(a)))),
            'legR': ((42 * stride * s, 0, 0), (0, 0, 0.03 * max(0, -math.cos(a)))),
        }[part]

    clip('idle', 60, idle)
    clip('walk', 14, walk)


BUILDERS = {'block_s': lambda: block('s'), 'block_t': lambda: block('t'), 'block_a': lambda: block('a', c.VOWEL),
            'ground': ground, 'grass': grass, 'tree': tree, 'bush': bush, 'bush_yellow': bush_yellow, 'dressing': dressing, 'rock': rock,
            'cottage': cottage, 'block': block, 'chuck': chuck}

if __name__ == '__main__':
    import gorge_models  # noqa: E402  (it builds on this file)
    import people_models  # noqa: E402
    import village_models  # noqa: E402
    BUILDERS.update({**gorge_models.BUILDERS, **village_models.BUILDERS, **people_models.BUILDERS})
    names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    os.makedirs(OUT, exist_ok=True)
    for name in names or BUILDERS:
        BUILDERS[name]()
        print('built', name, os.path.getsize(os.path.join(OUT, f'{name}.glb')))
