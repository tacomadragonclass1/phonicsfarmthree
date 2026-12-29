"""Models of the lake beyond the moon gate: land, rocks, water, word stones, the stone giant and what sleeps under him."""
import math

import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

import gorge
import gouache as g
import lake
import make_models as mm
import palette as c
from gorge_models import PLAIN, UP, at, growing, lantern, save, sheet, tower_mesh, walls
from gouache import Paint, Part
from make_models import T, rot, smooth

STONE_WARM = Paint('#d9d2bb', '#9a917f')
ROBE = Paint('#a9c0b9', '#688a8b')
CREASE = Paint('#5d716e', '#46595a')
BRONZE = Paint('#c99a4a', '#83602f')
HEART = Paint('#ee5a4a', '#ab3334')
SCALE = Paint('#45b7a4', '#287a80')
SCALE_LIGHT = Paint('#8fdcb6', '#4ba28f')
BELLY = Paint('#ffe6a8', '#d9ac6c')
FIN = Paint('#ffb04f', '#cf7434')
GOLD = Paint('#ffd45c', '#cc8d30')
JADE = Paint('#5fc4a0', '#2f8a78')
PETAL_STONE = Paint('#f3c9bd', '#b98482')
SLEEPER = Paint('#1f5d62', '#1f5d62')


# ------------------------------------------------------------------- land ---

class Shore:
    xs = growing(-35, 33, 0.6, 9)
    zs = growing(-25, 30, 0.6, 9)
    distance = staticmethod(lake.paths)
    height = staticmethod(lake.ground)
    lip_step = 0.18

    @staticmethod
    def edge(x, z):
        """None deep under the rocks or far out in the lake."""
        return max(-1.2 - lake.outside_rocks(x, z), -2.0 - lake.shore(x, z))

    @staticmethod
    def paint(x, z):
        d = lake.shore(x, z)
        p = mm.grass_paint(x + 90, z)
        p = p.blend(c.GRASS_BANK, 0.8 * smooth(1.6, 0.3, d)).blend(c.FUR, 0.75 * smooth(2.4, 0.2, lake.outside_rocks(x, z)))
        # Where the hill breaks off over the lake its stone shows.
        high = lake.dry(x, z)
        stain = noise.noise(Vector((x * 0.9, z * 0.9, 3)))
        stone = c.LIME.blend(c.LIME_WARM, smooth(-0.1, 0.35, stain)).blend(c.LIME_DARK, smooth(-0.05, -0.35, stain))
        p = p.blend(stone, smooth(0.9, 2.0, high) * smooth(0.35, 0.1, d))
        return p.blend(c.SAND, smooth(0.12, -0.12, d) * smooth(1.4, 0.6, high)).blend(c.WATER_DARK, smooth(-0.6, -1.0, d))

    @staticmethod
    def has_lip(p):
        return abs(p.x) < 34 and -30 < p.y < 24 and Shore.edge(p.x, -p.y) < -0.3


def floor():
    """What he walks on: the shore, the stones as one smooth way, and the front of the dais."""
    def lifted(x, z):
        if lake.on_dock(x, z) < 0.6 and lake.shore(x, z) < 0.9:
            return lake.PLAN['dock']['y']
        if min(lake.on_dais(x, z), lake.on_crossing(x, z)) < 0.6 and lake.shore(x, z) < 0.4:
            return lake.crossing_height(z)
        return lake.ground(x, z) + 0.09 * smooth(0, 0.3, lake.paths(x, z))

    b = lake.PLAN['bounds']
    span = lambda lo, hi: [lo + 0.5 * i for i in range(int((hi - lo) / 0.5) + 2)]  # noqa: E731
    return sheet(span(b['west'] - 1, b['east'] + 1), span(b['north'] - 1, b['south'] + 1), lambda x, z: lake.walkable(x, z) < 0.6, lifted)


def lake_land():
    m = g.reset()
    for name, part in zip(('path', 'grass_base', 'grass_rim'), mm.ground_parts(Shore)):
        g.to_object(name, part, m)
    g.to_object('floor', floor(), m)
    g.to_object('walls', walls(lake.PLAN['bounds'], lake.walkable), m)
    save('lake_land')


def lake_rocks():
    m = g.reset()
    rng = g.seeded(23)
    for tower in lake.PEAKS:
        seeds = Part()
        near = tower.br < 3
        g.to_object(f'rock {tower.name}', tower_mesh(tower, 30 if near else 64, 0.5 if near else 0.7, seeds, rng, 0.9 if near else 0.6, ways=False), m)
        if seeds.v:
            g.to_object(f'seeds {tower.name}', seeds, m)
    save('lake_rocks')


# ------------------------------------------------------------------ water ---

def curve(points, steps):
    """A smooth line through points of any length."""
    p = [Vector(q) for q in points]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    out, spans = [], len(p) - 3
    for i in range(steps + 1):
        u = i / steps * spans
        k = min(int(u), spans - 1)
        t = u - k
        a, b, e, d = p[k:k + 4]
        out.append(0.5 * ((2 * b) + (e - a) * t + (2 * a - 5 * b + 4 * e - d) * t * t + (3 * b - a - 3 * e + d) * t ** 3))
    return out


def offering():
    """Water pouring from the bowl in the giant's hands into the shell at his feet."""
    p, columns, rows = Part(), 8, 16
    lip = giant_place() @ Vector((0, BOWL_Y - 1.28, 3.08))
    low, reach = lake.DAIS['top'] + 0.62, 0.95
    for r in range(rows + 1):
        v = r / rows
        z = lip.z - (lip.z - low) * v ** 1.7
        for i in range(columns + 1):
            u = i / columns - 0.5
            foam = smooth(0.7, 1.0, v) + 0.35 * abs(math.sin(i * 2.7))
            p.add([Vector((u * (1.0 + 0.5 * v), lip.y - reach * v ** 0.7 + 0.5 * u * u, z))], [Vector((0, -1, 0.3))], [Paint(g.mix(g.rgb('#a5ded3'), (1, 1, 1), min(1, foam)), (0, 0, 1))], [])
    for r in range(rows):
        for i in range(columns):
            k = r * (columns + 1) + i
            p.f.append((k, k + columns + 1, k + columns + 2, k + 1))
    pool = lip.y - reach
    p.join(g.lathe([(1.45, 0), (0, 0.02)], 20, [Paint('#c9efe6', (0.7, 0, 0))]), T((0, pool, low - 0.03)))
    return p


def lake_water():
    m = g.reset()
    xs, zs = growing(-29, 29, 0.75, 0), growing(-31, 19, 0.75, 0)
    part, index = Part(), {}

    def vertex(i, j):
        if (i, j) not in index:
            x, z = xs[i], zs[j]
            d = lake.shore(x, z)
            shade = 0.0
            for t in lake.PEAKS:
                if z > t.bz:
                    shade = max(shade, smooth(6, 0.5, t.outside(x, z)))
            # The giant lies in the water before him.
            shade = max(shade, 0.8 * smooth(6.5, 3, abs(x)) * smooth(9, -1, z) * smooth(-14, -8, z))
            paint = c.WATER_PALE.blend(c.WATER_DEEP, smooth(-0.3, -3.2, d)).blend(c.WATER_DARK, 0.75 * shade)
            index[i, j] = len(part.v)
            part.add([at(x, lake.WATER, z)], [UP], [Paint(paint.sun, (smooth(-0.6, 0.0, d), shade, 0))], [])
        return index[i, j]

    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            corners = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            if min(lake.shore(xs[a], zs[b]) for a, b in corners) < 0.6:
                part.f.append(tuple(vertex(a, b) for a, b in corners))
    g.to_object('water', part, m)

    f, columns, rows, fall = lake.PLAN['falls'], 10, 14, Part()
    for r in range(rows + 1):
        v = r / rows
        y = f['top'] + 0.1 - (f['top'] - lake.WATER) * v ** 1.5
        z = f['z'] - 2.6 + 3.0 * math.sin(min(1, v * 2.0) * math.pi / 2)
        for i in range(columns + 1):
            u = i / columns - 0.5
            foam = smooth(0.75, 1.0, v) + 0.3 * abs(math.sin(i * 2.7))
            fall.add([at(f['x'] + u * f['width'] * (0.75 + 0.45 * v), y, z - 1.4 * u * u)], [Vector((0, -1, 0.3))],
                     [Paint(g.mix(g.rgb('#a5ded3'), (1, 1, 1), min(1, foam)), (0, 0, 1))], [])
    for r in range(rows):
        for i in range(columns):
            k = r * (columns + 1) + i
            fall.f.append((k, k + columns + 1, k + columns + 2, k + 1))
    g.to_object('falls', fall, m)
    g.to_object('offering', offering(), m)
    save('lake_water')


# ------------------------------------------------------------ word stones ---

class Letters:
    """Whole words as flat triangles, every one at the same letter size."""

    def __init__(self):
        self.font = bpy.data.fonts.load(mm.bold_font())

    def lay(self, word, size, widest, paint, matrix, tall=1.0):
        """x across, y up the page, facing +Z before `matrix`."""
        made = bpy.data.curves.new('word', 'FONT')
        made.font, made.body, made.size, made.resolution_u = self.font, word, 1, 4
        obj = bpy.data.objects.new('word', made)
        bpy.context.scene.collection.objects.link(obj)
        bpy.context.view_layer.update()
        mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        vs, fs = [v.co.copy() for v in mesh.vertices], [tuple(f.vertices) for f in mesh.polygons]
        bpy.data.objects.remove(obj)
        if word == 'I':
            # A plain stroke could be an l: give it its bars.
            lo, hi = min(v.y for v in vs), max(v.y for v in vs)
            mid, thick = sum(v.x for v in vs) / len(vs), 0.13
            for y in (lo, hi - thick):
                fs.append(tuple(len(vs) + k for k in range(4)))
                vs += [Vector((mid + sx * 0.22, y + sy, 0)) for sx, sy in ((-1, 0), (1, 0), (1, thick), (-1, thick))]
        left, right = min(v.x for v in vs), max(v.x for v in vs)
        k = min(size, widest / (right - left))
        low, high = min(v.y for v in vs), max(v.y for v in vs)
        n = (matrix.to_3x3() @ UP).normalized()
        return Part().add([matrix @ Vector(((v.x - (left + right) / 2) * k, (v.y - (low + high) / 2) * k * tall, 0)) for v in vs],
                          [n] * len(vs), [paint] * len(vs), fs)


def heart(size, paint, thick=0.12):
    """Upright, facing -Y."""
    spots = []
    for i in range(22):
        a = 2 * math.pi * i / 22
        spots.append((size * math.sin(a) ** 3, size * (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)) / 16))
    return mm.prism(spots[::-1], -thick, thick, paint, 0.03)


def moss(part, amount=0.8):
    """Green on whatever faces up, in patches."""
    return part.recolour(lambda p, n, paint: paint.blend(
        c.FUR.blend(c.FUR_LIGHT, 0.6), amount * smooth(0.5, 0.8, n.z) * smooth(-0.15, 0.15, noise.noise(p * 1.3))))


def lock_post():
    """A stone post in the water; its heart lock and its chain come away when it opens."""
    m = g.reset()
    p = moss(g.lathe([(0.52, -1.2), (0.46, 0.5), (0.38, 1.55), (0.50, 1.62), (0.50, 1.82), (0.30, 2.0), (0, 2.05)], 9,
                     [c.LIME_DARK, c.LIME, c.LIME_WARM, c.LIME, c.LIME.edge(), c.LIME.edge()]))
    p.join(g.lathe([(0.45, 0.92), (0.5, 0.95), (0.5, 1.08), (0.43, 1.12)], 12, [BRONZE] * 3))
    g.to_object('post', p, m)
    # Its own origin in its middle, so that it can turn and swell.
    lock = heart(0.46, HEART, 0.12)
    lock.join(g.lathe([(0.0, 0), (0.08, 0), (0.08, 0.03), (0, 0.03)], 8, [CREASE] * 3), T((0, -0.12, 0.05)) @ rot('X', 90))
    g.to_object('heart', lock, m, None, (0, -0.62, 1.05))
    chain = Part()
    a, b = Vector((0.42, -0.2, 1.0)), Vector((1.9, -0.9, -0.62))
    for i in range(9):
        q = a.lerp(b, i / 8) - UP * 0.35 * 4 * (i / 8) * (1 - i / 8)
        link = g.lathe([(0.11, -0.04), (0.19, -0.04), (0.19, 0.04), (0.11, 0.04), (0.11, -0.04)], 8, [BRONZE] * 4, squash=0.65)
        chain.join(link, T(q) @ rot('Z', -25) @ rot('Y', 45) @ rot('X', 90 * (i % 2)))
    g.to_object('chain', chain, m)
    save('lock_post')


def word_stone():
    """One stone of the crossing; its top is at 0."""
    m = g.reset()
    r = lake.CROSS['radius']
    stone = g.lathe([(r * 0.7, -1.3), (r * 1.02, -0.30), (r * 1.04, -0.10), (r * 0.96, -0.02), (r * 0.80, 0.0), (0, 0.0)], 18,
                    [c.LIME_DARK, c.LIME, c.LIME.edge(), c.LIME_WARM, c.STONE.blend(c.CREAM, 0.35)])
    g.to_object('word_stone', stone.recolour(lambda p, n, paint: paint.blend(c.FUR, 0.6 * smooth(-0.12, -0.3, p.z))), m)
    save('word_stone')


def tricky_words():
    """Every tricky word as flat ink, lying face up; the game lays them on stones and scrolls."""
    m = g.reset()
    letters = Letters()
    for word in dict.fromkeys(w for part in lake.PLAN['sets'] for w in part):
        g.to_object(f'word_{word}', letters.lay(word, 1.25, 1.5, c.INK, Matrix(), 1.12), m)
    save('tricky_words')


def way_home(p):
    """A round moon door standing free on the shore: the way back to the village."""
    k = lake.PLAN['home']
    q = T(at(k['x'], lake.ground(k['x'], k['z']), k['z']))
    inner, outer, thick = 1.35, 1.75, 0.3
    ring = Part()
    n = 26
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        paint = c.LIME.blend(c.LIME_WARM, 0.7 * (i % 2))
        ring.join(mm.prism([(inner * math.cos(a), inner * math.sin(a)), (outer * math.cos(a), outer * math.sin(a)),
                            (outer * math.cos(b), outer * math.sin(b)), (inner * math.cos(b), inner * math.sin(b))], -thick, thick, paint, 0.03))
    p.join(moss(ring, 0.8), q @ T((0, 0, inner - 0.1)))
    for s in (-1, 1):
        p.join(moss(g.box((0.9, 1.0, 0.75), c.LIME, 0.06, taper=0.9), 0.6), q @ T((s * 1.5, 0, -0.15)))
        p.join(lantern(1.0), q @ T((s * 0.95, -0.36, 2.35)))


def lake_stones():
    """What stays put: the giant's dais, and the way home."""
    m = g.reset()
    k, d = lake.CROSS, lake.DAIS
    base, r, top = Part(), d['radius'], d['top']
    base.join(g.lathe([(r + 0.9, -1.6), (r + 0.75, -0.1), (r + 0.55, 0.05), (r + 0.3, 0.05), (r + 0.2, 0.55), (r + 0.32, 0.62), (r + 0.32, 0.78), (r, 0.82),
                       (r - 0.05, top - 0.08), (r - 0.13, top), (0, top)], 40,
                      [c.LIME_DARK, c.LIME.edge(), c.LIME, c.LIME_WARM, c.LIME, c.LIME.edge(), c.LIME, c.LIME_DARK, c.LIME.edge(), c.STONE]), T(at(d['x'], 0, d['z'])))
    base.recolour(lambda p, n, paint: paint.blend(c.FUR, 0.85 * smooth(0.5, 0.8, n.z) * smooth(-0.05, 0.2, noise.noise(p * 0.45)))
                  .blend(c.FUR_DEEP, 0.7 * smooth(0.0, -0.4, p.z)))
    for i in range(6):
        z, y = k['to'] - 3.0 * (i + 0.5) / 6, gorge.lerp(k['y'], top, (i + 1) / 6)
        base.join(g.box((3.8, 0.56, y + 1.5), c.STONE.blend(c.LIME, 0.5 * (i % 2)), 0.04), T(at(0, -1.5, z)))
    lip = giant_place() @ Vector((0, BOWL_Y - 1.28, 3.08))
    shell = g.lathe([(0.7, 0), (0.95, 0.12), (1.25, 0.42), (1.62, 0.66), (1.66, 0.74), (1.45, 0.72), (1.2, 0.5)], 20, [c.LIME, c.LIME_WARM, c.LIME, GOLD, GOLD.edge(), c.LIME_DARK])
    base.join(shell, T((0, lip.y - 0.95, top)))
    # Four bowls of light along the front.
    for i in range(5):
        a = math.radians(-90 + (i - 2) * 24 + (0 if i == 2 else 5 * (1 if i > 2 else -1)))
        if i == 2:
            continue
        q = at(d['x'], top, d['z']) + Vector((math.cos(a), math.sin(a), 0)) * (r - 0.75)
        base.join(moss(g.lathe([(0.42, 0), (0.34, 0.12), (0.24, 0.6), (0.44, 0.86), (0.5, 0.98), (0.4, 0.98), (0.3, 0.9), (0, 0.9)], 10,
                               [c.LIME, c.LIME_WARM, c.LIME, c.LIME.edge(), c.LIME.edge(), CREASE, CREASE]), 0.4), T(q))
        base.join(g.lathe([(0.26, 0.88), (0.3, 1.05), (0.17, 1.3), (0, 1.6)], 7, [c.GLOW.lamp(), c.GLOW.lamp(), c.LANTERN.lamp()]), T(q))
    way_home(base)
    g.to_object('dais', base, m)
    save('lake_stones')


# -------------------------------------------------------------- the giant ---

def blend_solid(blobs, voxel, relax, faces):
    """Balls and limbs melted into one carved body. Returns (vertices, normals, triangles)."""
    body = Part()
    for blob in blobs:
        body.join(blob)
    m = bpy.data.materials.new('clay')
    obj = g.to_object('clay', body, m)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    # Parts come with doubled seam vertices: weld them so every blob is closed.
    weld = obj.modifiers.new('weld', 'WELD')
    weld.merge_threshold = 0.0005
    melt = obj.modifiers.new('melt', 'REMESH')
    melt.mode, melt.voxel_size = 'VOXEL', voxel
    ease = obj.modifiers.new('ease', 'SMOOTH')
    ease.factor, ease.iterations = 0.5, relax
    thin = obj.modifiers.new('thin', 'DECIMATE')
    bpy.context.view_layer.update()
    thin.ratio = 1.0
    count = len(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons) * 2
    thin.ratio = min(1.0, faces / count)
    bpy.context.view_layer.update()
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    vs, ns = [v.co.copy() for v in mesh.vertices], [v.normal.copy() for v in mesh.vertices]
    fs = [tuple(f.vertices) for f in mesh.polygons]
    bpy.data.objects.remove(obj)
    print('melted', len(vs), len(fs))
    return vs, ns, fs


def blob(centre, radii, turn=None):
    return Part().join(g.ball(1, PLAIN, 24, 16), T(centre) @ (turn or Matrix()) @ Matrix.Diagonal((*radii, 1)))


def limb(a, b, ra, rb):
    p = g.tube(a, b, ra, rb, PLAIN, 20)
    return p.join(blob(a, (ra,) * 3)).join(blob(b, (rb,) * 3))


def cord(points, r, steps=14):
    """A thin raised fold along a curve."""
    p, line = Part(), curve(points, steps)
    for u, v in zip(line, line[1:]):
        p.join(limb(u, v, r, r))
    return p


def thread(line, r, paint, ends=True, segments=9):
    """One unbroken round cord, its light smooth from end to end."""
    p = Part()
    for i, q in enumerate(line):
        way = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        turn = way.to_track_quat('Z', 'Y').to_matrix()
        ring = [turn @ Vector((math.cos(2 * math.pi * k / segments), math.sin(2 * math.pi * k / segments), 0)) for k in range(segments)]
        p.add([q + n * r for n in ring], ring, [paint] * segments, [])
    for i in range(len(line) - 1):
        for k in range(segments):
            j = (k + 1) % segments
            p.f.append((i * segments + k, i * segments + j, (i + 1) * segments + j, (i + 1) * segments + k))
    for q in (line[0], line[-1]) if ends else ():
        p.join(g.ball(r, paint, segments, 6), T(q))
    return p


def hollows(vs, ns, fs, reach=2.2):
    """0..1 for each vertex: how shut in it is. Soft shadow painted where stone meets stone."""
    tree = BVHTree.FromPolygons(vs, fs)
    rays = []
    for i in range(20):
        z = (i + 0.5) / 20
        s = math.sqrt(1 - z * z)
        rays.append(Vector((s * math.cos(i * 2.39996), s * math.sin(i * 2.39996), z)))
    out = []
    for v, n in zip(vs, ns):
        face = n.to_track_quat('Z', 'Y').to_matrix()
        hit = 0.0
        for ray in rays:
            far = tree.ray_cast(v + n * 0.05, face @ ray, reach)[3]
            if far is not None:
                hit += 1 - far / reach
        out.append(hit / len(rays))
    return out


BOWL_Y = -3.05


# His joints, in his own measure: where he bends, turns his head, and where each arm begins.
HIP = Vector((0, 0.5, 1.8))
NECK = Vector((0, 0.15, 7.4))
EYE = Vector((0.74, -1.30, 9.22))
SHOULDER = Vector((2.75, 0.3, 6.25))
UPPER, FORE = 2.75, 3.05
# The same stone as it was on the day it was painted.
FRESH = {'robe': Paint('#3fb39c', '#000000'), 'skin': Paint('#f3cfa4', '#000000'), 'beard': Paint('#fff6e4', '#000000'), 'trim': Paint('#ffcb45', '#000000')}


def giant_place():
    where = lake.PLAN['giant']
    return T(at(where['x'], lake.DAIS['top'] - 0.1, where['z'])) @ Matrix.Scale(where['scale'], 4) @ T((0, 0, where['seat']))


def bowl_radius(z):
    """The bowl in his hands: from its foot at 1.85 to its lip at 3.0."""
    t = max(0.0, min(1.0, (z - 1.85) / 1.15))
    return 0.55 + 0.75 * math.sin(t * math.pi / 2) ** 0.8


def bowl():
    """For the water; it stands in his lap, so he can take a hand from it."""
    p = Part()
    steps = [1.85 + 1.15 * i / 6 for i in range(7)]
    p.join(g.lathe([(bowl_radius(z), z) for z in steps] + [(1.36, 3.02), (1.36, 3.14), (1.2, 3.14), (1.1, 2.95)], 20,
                   [JADE, JADE.edge(0.12), JADE, JADE.edge(0.12), JADE, JADE, GOLD, GOLD.edge(), GOLD, JADE], smooth=True), T((0, BOWL_Y, 0)))
    return p.join(g.lathe([(1.2, 3.0), (0, 3.02)], 20, [c.WATER_PALE]), T((0, BOWL_Y, 0)))


def necklace(part, tree):
    """Beads over his chest. Gives back where the five empty settings go."""
    empty = []
    for i in range(25):
        t = i / 12 - 1
        hit = tree.ray_cast(Vector((2.15 * t, -8, 6.55 - 2.35 * (1 - t * t))), Vector((0, 1, 0)))[0]
        if hit is None:
            continue
        if i in (4, 8, 12, 16, 20):
            empty.append(hit + Vector((0, -0.10, -0.08)))
        else:
            part.join(g.ball(0.17, GOLD if i % 3 == 0 else JADE, 9, 6), T(hit + Vector((0, -0.08, 0))))
    return empty


def vines(part, tree, rng, xs, ys, count, longest):
    """What has found his shoulders."""
    for i in range(count):
        s = 1 if i % 2 else -1
        top = tree.ray_cast(Vector((s * rng.uniform(*xs), rng.uniform(*ys), 12)), -UP)[0]
        if top is None:
            continue
        for k in range(rng.randrange(4, longest)):
            z = top.z + 0.1 - 0.30 * k
            front = tree.ray_cast(Vector((top.x, -8, z)), Vector((0, 1, 0)))[0]
            if front is None:
                break
            green = c.FUR.blend(c.FUR_LIGHT, rng.random())
            part.join(g.ball(rng.uniform(0.13, 0.2), green, 6, 4, (1.1, 0.6, 1)), T(front + Vector((rng.uniform(-0.08, 0.08), -0.05, 0))))
            if rng.random() < 0.22:
                part.join(g.ball(0.11, c.BLOSSOM_LIGHT, 6, 4), T(front + Vector((0.1, -0.2, 0))))


def lotus_petal(wide, tall, out, paint, tip):
    """One petal standing at the origin and leaning towards -Y, curling back at its tip."""
    p, nu, nv = Part(), 6, 7
    def spot(u, v):
        w = wide * math.sin(math.pi * min(1, 0.22 + 0.78 * v) ** 0.85) if v < 1 else 0.0
        return Vector((u * w, -out * math.sin(v * 1.9) * 1.05 + 0.34 * wide * u * u * (1 - 0.6 * v), tall * v))
    for j in range(nv + 1):
        for i in range(nu + 1):
            u, v = 2 * i / nu - 1, j / nv
            a, b = spot(min(1, u + 0.02), v) - spot(max(-1, u - 0.02), v), spot(u, min(1, v + 0.02)) - spot(u, max(0, v - 0.02))
            n = a.cross(b)
            n = n.normalized() if n.length > 1e-7 else Vector((0, -1, 0.2)).normalized()
            if n.y > 0:
                n = -n
            p.add([spot(u, v)], [n], [paint.blend(tip, smooth(0.55, 1.0, v)).times(0.82 + 0.2 * v - 0.08 * abs(u))], [])
    for j in range(nv):
        for i in range(nu):
            k = j * (nu + 1) + i
            p.f.append((k, k + 1, k + nu + 2, k + nu + 1))
    return p


def throne():
    """The great stone lotus he sits on: two rows of petals round a drum, open in front for the water."""
    p = Part()
    drum = g.lathe([(5.7, -1.15), (5.5, -0.7), (5.2, -0.1), (5.35, 0.12), (0, 0.16)], 36, [c.LIME_DARK, c.LIME, c.LIME_WARM, GOLD.blend(BRONZE, 0.4)], squash=0.66)
    p.join(moss(drum, 0.6), T((0, -0.55, 0)))
    for row, (count, wide, tall, out, z, grow) in enumerate(((22, 0.95, 1.75, 0.75, -1.1, 1.0), (22, 0.85, 1.15, 0.9, -1.15, 1.09))):
        for i in range(count):
            a = 2 * math.pi * (i + 0.5 * row) / count
            # A way out for the water.
            if abs(math.cos(a)) < 0.17 and math.sin(a) < 0:
                continue
            x, y = 5.45 * grow * math.cos(a), 3.6 * grow * math.sin(a) - 0.55
            face_ = math.atan2(math.sin(a) / 3.6, math.cos(a) / 5.45)
            paint = PETAL_STONE if row == 0 else PETAL_STONE.blend(c.CREAM, 0.45)
            p.join(lotus_petal(wide, tall, out, paint.blend(c.LIME_WARM, 0.25), GOLD), T((x, y, z)) @ rot('Z', math.degrees(face_) + 90))
    return p


def halo():
    """A wheel of gold behind his head."""
    p = Part()
    def ring(r, thick, paint):
        line = [Vector((r * math.cos(2 * math.pi * i / 48), 0, r * math.sin(2 * math.pi * i / 48))) for i in range(49)]
        p.join(thread(line, thick, paint, False, 8))
    p.join(g.lathe([(2.72, -0.05), (2.72, 0.05), (0, 0.05)], 40, [GOLD, GOLD.blend(c.CREAM, 0.5)]), rot('X', 90))
    ring(2.75, 0.13, GOLD)
    ring(3.75, 0.17, GOLD)
    for i in range(24):
        q = rot('Y', 15 * i)
        leaf = [(0.0, 2.85), (0.27, 3.12), (0.20, 3.45), (0.0, 3.68), (-0.20, 3.45), (-0.27, 3.12)]
        p.join(mm.prism(leaf, -0.07, 0.07, JADE if i % 2 else PETAL_STONE, 0.03), q)
        flame = [(-0.32, 3.8), (0.32, 3.8), (0.2, 4.2), (0.0, 4.75 if i % 2 else 4.35), (-0.2, 4.2)]
        p.join(mm.prism(flame, -0.08, 0.08, GOLD, 0.04), q)
        if i % 2:
            p.join(g.ball(0.15, c.GLOW.lamp(), 8, 6), q @ T((0, -0.12, 4.05)))
    return p


class Carved:
    """One moving piece of him: melted from blobs, painted old and mossy, with the colours it had when new."""

    def __init__(self, faces, rest=None, **kinds):
        """`rest` puts a piece where it is while he sleeps, so moss knows which way is up and how high."""
        rest = rest or Matrix()
        vs, ns, fs = blend_solid([b for blobs in kinds.values() for b in blobs], 0.08, 4, faces)
        trees = []
        for name, blobs in kinds.items():
            part = Part()
            for b in blobs:
                part.join(b)
            trees.append((name, BVHTree.FromPolygons(part.v, part.f)))
        self.tree = BVHTree.FromPolygons(vs, fs)
        self.rest = rest
        self.fresh, old = [], []
        for v, n, dark in zip(vs, ns, hollows(vs, ns, fs)):
            kind = min(trees, key=lambda k: k[1].find_nearest(v)[3])[0]
            q, up = rest @ v, (rest.to_3x3() @ n).z
            stain = noise.noise(Vector((q.x * 0.9, q.y * 0.9, q.z * 0.35)))
            shut = 1.05 - 0.75 * min(0.7, dark * 1.35)
            self.fresh.append(FRESH[kind].times(shut * (0.94 + 0.12 * stain)).sun)
            if kind == 'trim':
                old.append(GOLD.blend(BRONZE, 0.3).times(1.05 - 0.6 * min(0.7, dark)))
                continue
            base = {'robe': ROBE.blend(c.LIME_WARM, 0.55 * smooth(0, 0.4, stain)), 'skin': STONE_WARM, 'beard': c.LIME.blend(c.CREAM, 0.45)}[kind]
            base = base.blend(c.LIME_DARK, 0.45 * smooth(-0.1, -0.45, stain))
            patch = noise.noise(q * 0.55 + Vector((7, 0, 0))) + 0.35 * noise.noise(q * 1.9)
            green = smooth(0.35, 0.8, up) * smooth(-0.22, 0.12, patch) * (0.95 if kind == 'robe' else 0.25 if q.z < 9.8 else 1.0)
            if q.z > 10.2:
                green = max(green, smooth(10.2, 10.6, q.z + 0.4 * patch))
            green = max(green, 0.8 * smooth(0.9, 0.2, q.z + 0.6 * patch))
            old.append(base.blend(c.FUR.blend(c.FUR_LIGHT, 0.8 * smooth(-0.2, 0.4, stain)), green).times(shut))
        self.part = Part().add(vs, ns, old, fs)

    def extra(self, part, fresh=None):
        """Loose pieces on it, which never wore, or wore from `fresh`."""
        self.part.join(part)
        self.fresh += [fresh.sun] * len(part.v) if fresh else part.sun
        return self

    def put(self, name, m, origin, place):
        """Into the file, its own origin at the joint it turns on. `_fresh` is its new colour, `_rise` how high it sits while he sleeps, metres."""
        size = place.to_scale().x
        obj = g.to_object(name, Part().join(self.part, Matrix.Scale(size, 4)), m, None, place @ origin)
        fresh = obj.data.attributes.new('_fresh', 'FLOAT_VECTOR', 'POINT')
        fresh.data.foreach_set('vector', [x for colour in self.fresh for x in colour])
        rise = obj.data.attributes.new('_rise', 'FLOAT', 'POINT')
        rise.data.foreach_set('value', [(place @ (self.rest @ v)).z for v in self.part.v])
        return obj


def around(centre, blobs):
    """Blobs given in his measure, moved so that the joint is the origin."""
    return [Part().join(b, T(-centre)) for b in blobs]


def between(a, b):
    """Turns what hangs straight down so that it runs from a to b."""
    return (a - b).to_track_quat('Z', 'Y').to_matrix().to_4x4()


def ring_of(r, z, thick):
    return cord([(r * math.cos(2 * math.pi * i / 8), r * math.sin(2 * math.pi * i / 8), z) for i in range(9)], thick, 28)


def giant_arm(m, s, place):
    """Upper arm, forearm, hand and fingers, each hanging straight down from its joint; the game bends them."""
    down = lambda z, x=0.0, y=0.0: Vector((x, y, -z))  # noqa: E731
    shoulder = Vector((s * SHOULDER.x, SHOULDER.y, SHOULDER.z))
    elbow, wrist = Vector((s * 3.9, -0.1, 3.8)), Vector((s * 1.65, -2.3, 2.4))
    upper = Carved(1500, T(shoulder) @ between(shoulder, elbow), robe=[
        limb(down(0), down(UPPER), 1.08, 0.95),
        cord([down(0.9, 0.95, -0.35), down(1.5, 0.45, -0.95), down(1.9, -0.5, -0.95)], 0.12), cord([down(1.7, 0.95, 0.2), down(2.2, 0.6, -0.8), down(2.5, -0.3, -0.95)], 0.11)])
    upper.put(f'upper{s}', m, shoulder, place)
    fore = Carved(1900, T(elbow) @ between(elbow, wrist), robe=[
        limb(down(0), down(1.9), 0.95, 0.86), blob(down(2.2), (0.97, 0.97, 0.32)), cord([down(0.7, 0.9, -0.2), down(1.3, 0.4, -0.8), down(1.6, -0.5, -0.75)], 0.11)],
        trim=[ring_of(1.0, -2.42, 0.13)], skin=[limb(down(2.2), down(FORE), 0.56, 0.52)])
    fore.put(f'fore{s}', m, shoulder + down(UPPER), place)
    knuckle = 1.2
    # Round the bowl, fingers forward.
    cupped = T(wrist) @ rot('X', -90)
    hand = Carved(1300, cupped, skin=[
        blob(down(0), (0.5, 0.5, 0.5)), blob(down(0.62), (0.40, 0.66, 0.78)), blob(down(1.05), (0.33, 0.66, 0.34)),
        limb(down(0.35, 0, -0.35), down(0.8, -s * 0.28, -0.88), 0.27, 0.23), limb(down(0.8, -s * 0.28, -0.88), down(1.3, -s * 0.5, -0.98), 0.23, 0.18)])
    at_wrist = shoulder + down(UPPER + FORE)
    hand.put(f'hand{s}', m, at_wrist, place)
    for name, start, long, thick in (('fingers', knuckle, 0.72, 0.185), ('tips', knuckle + 0.72, 0.62, 0.165)):
        fingers = Carved(800, cupped @ T(down(start)), skin=[limb(down(0, 0, y), down(long * (1 - 0.10 * abs(i - 1.3)), 0, y * 1.04), thick, thick * 0.92)
                                          for i, y in enumerate((-0.48, -0.16, 0.16, 0.48))])
        fingers.put(f'{name}{s}', m, at_wrist + down(start), place)


def lake_giant():
    """
    A kindly old man of stone, legs crossed, a bowl in his hands, asleep so long that moss and a tree have grown on him.
    Our own figure: beard, brows and a crossed collar. Made in pieces that turn on their joints; StoneGiant.ts in the game moves them.
    """
    m = g.reset()
    rng = g.seeded(41)
    both = (-1, 1)
    place = giant_place()

    # The legs, which never move.
    robe, trim = [blob((0, 0.6, 2.1), (2.9, 2.2, 1.8))], []
    for s in both:
        robe += [limb((s * 1.3, 0.3, 1.35), (s * 4.0, -1.2, 1.15), 1.4, 1.15), cord([(s * 1.7, -3.1, 1.95), (s * 2.9, -2.35, 2.35), (s * 4.2, -1.2, 2.3)], 0.12),
                 cord([(s * 4.6, -0.3, 1.9), (s * 3.9, -1.6, 2.15), (s * 2.9, -2.4, 1.8)], 0.15)]
        trim.append(cord([(s * 1.5, -3.55, 1.55), (s * 3.0, -2.9, 2.0), (s * 4.5, -1.7, 1.95), (s * 5.1, -0.5, 1.6)], 0.12))
    robe += [limb((3.9, -1.4, 0.95), (-1.0, -3.0, 0.85), 1.05, 0.8), limb((-3.9, -1.4, 0.95), (1.0, -3.15, 1.0), 1.05, 0.8)]
    Carved(5000, None, robe=robe, trim=trim).extra(bowl()).put('lap', m, Vector(), place)

    # Chest, belly and back, bending at the hip.
    robe = [blob((0, 0.5, 4.2), (2.55, 1.95, 2.7)), blob((0, -0.35, 3.3), (2.2, 1.7, 1.7)), blob((0, 0.45, 6.35), (2.75, 1.45, 1.25))]
    trim = [cord([(-2.6, -0.8, 3.6), (-1.4, -1.75, 3.45), (0, -2.08, 3.4), (1.4, -1.75, 3.45), (2.6, -0.8, 3.6)], 0.2)]
    for s in both:
        trim.append(cord([(s * 1.75, -0.78, 7.08), (s * 1.15, -1.48, 6.1), (s * 0.45, -1.75, 5.2), (0, -1.89, 4.7)] + ([(-1.0, -1.98, 3.9)] if s > 0 else []), 0.17))
        robe.append(cord([(s * 0.9, -1.85, 4.4), (s * 1.6, -1.8, 3.7), (s * 2.4, -1.5, 3.4)], 0.12))
    torso = Carved(5200, T(HIP), robe=around(HIP, robe), trim=around(HIP, trim))
    whole = BVHTree.FromPolygons([v + HIP for v in torso.part.v], torso.part.f)
    beads = Part()
    empty = necklace(beads, whole)
    vines(beads, whole, rng, (1.6, 2.5), (-0.9, 0.1), 12, 8)
    nest = g.lathe([(0.3, 0), (0.5, 0.12), (0.55, 0.3), (0.42, 0.32), (0.3, 0.16), (0, 0.14)], 11, [c.WOOD_OLD, c.ROPE, c.ROPE.edge(), c.WOOD_OLD, c.WOOD_OLD])
    for x, y in ((0.12, 0.05), (-0.13, 0.08), (0.0, -0.13)):
        nest.join(g.ball(0.13, c.GLASS, 8, 6, (0.85, 0.85, 1.1)), T((x, y, 0.27)))
    beads.join(nest, T(whole.ray_cast(Vector((1.9, 0.45, 12)), -UP)[0] - UP * 0.05))
    torso.extra(Part().join(beads, T(-HIP))).put('torso', m, HIP, place)
    size = Matrix.Scale(place.to_scale().x, 4)
    for i, q in enumerate(empty):
        # An empty setting, for the heart of a lock.
        g.to_object(f'slot{i}', Part().join(heart(0.5, BRONZE.blend(CREASE, 0.45), 0.07), size), m, None, place @ q)

    skin = [limb((0, 0.2, 6.9), (0, 0, 8.0), 1.0, 0.95), blob((0, 0, 9.15), (1.72, 1.62, 1.75)), blob((0, -0.1, 10.0), (1.5, 1.4, 1.15)),
            limb((0, -1.45, 9.5), (0, -1.85, 8.85), 0.24, 0.36), blob((0.24, -1.72, 8.82), (0.24, 0.22, 0.2)), blob((-0.24, -1.72, 8.82), (0.24, 0.22, 0.2))]
    beard = [limb((0, -1.2, 8.0), (0, -1.9, 5.9), 0.85, 0.22), limb((0, -1.25, 7.9), (0.1, -2.05, 5.2), 0.6, 0.1)]
    for s in both:
        skin += [blob((s * 1.72, 0.1, 9.05), (0.28, 0.42, 0.6)), blob((s * 0.8, -1.12, 8.7), (0.6, 0.5, 0.42))]
        beard += [limb((s * 0.75, -1.1, 8.1), (s * 0.55, -1.75, 6.3), 0.62, 0.16), limb((s * 1.4, -0.65, 8.6), (s * 1.05, -1.35, 7.0), 0.42, 0.18),
                  limb((s * 0.12, -1.68, 8.5), (s * 1.05, -1.6, 8.1), 0.24, 0.1)]
    head = Carved(6000, T(NECK), skin=around(NECK, skin), beard=around(NECK, beard))
    face = Part()
    for s in both:
        for i in range(6):
            t = i / 5
            face.join(g.ball(0.26 - 0.07 * abs(t - 0.4), c.FUR.blend(c.FUR_LIGHT, 0.7 * rng.random()), 9, 6, (1.15, 0.85, 0.8)),
                      T((s * (0.32 + 0.95 * t), -1.66 + 0.42 * t * t, 9.92 + 0.18 * math.sin(math.pi * t) - 0.1 * t)))
    mouth = [(0.4 * t, -1.99 + 0.12 * t * t, 8.36 + 0.13 * t * t) for t in (-1, -0.5, 0, 0.5, 1)]
    face.join(thread(curve(mouth, 14), 0.05, CREASE))
    head.extra(Part().join(face, T(-NECK))).put('head', m, NECK, place)

    r = 0.42
    for s in both:
        middle = Vector((s * EYE.x, EYE.y, EYE.z))
        eye = g.ball(r, c.CREAM, 18, 12)
        eye.join(g.ball(0.24, SCALE, 16, 9, (1, 0.45, 1)), T((0, -0.345, 0))).join(g.ball(0.13, c.INK, 12, 8, (1, 0.45, 1)), T((0, -0.41, 0)))
        eye.join(g.ball(0.05, c.WHITE, 6, 5), T((0.08, -0.455, 0.09)))
        g.to_object(f'eye{s}', Part().join(eye, size), m, None, place @ middle)
        # A stone lid: half a shell over the eye, shut in a smile; it turns back into his brow.
        lid = Part().join(g.lathe([((r + 0.055) * math.cos(a), (r + 0.055) * math.sin(a)) for a in [math.pi / 2 * i / 7 for i in range(8)]], 20, [STONE_WARM.times(0.96)] * 7, smooth=True))
        edge = [Vector(((r + 0.06) * math.cos(math.pi * i / 14), -(r + 0.06) * math.sin(math.pi * i / 14), 0)) for i in range(15)]
        lid.join(thread(edge, 0.05, CREASE))
        g.to_object(f'lid{s}', Part().join(lid, size @ rot('X', 30)), m, None, place @ middle)
        giant_arm(m, s, place)
    g.to_object('throne', Part().join(throne(), place), m)
    # Its own origin in its middle, so that it can turn.
    g.to_object('halo', Part().join(halo(), size), m, None, place @ Vector((0, 1.55, 9.3)))
    save('lake_giant')


def lever():
    """What wakes him: a stone drum with a long golden lever in it. Its arm stands straight up and turns on its own origin."""
    m = g.reset()
    p = moss(g.lathe([(0.62, 0), (0.62, 0.12), (0.5, 0.18), (0.46, 0.5), (0.56, 0.58), (0.56, 0.7), (0.42, 0.76), (0, 0.76)], 12,
                     [c.LIME, c.LIME.edge(), c.LIME_WARM, c.LIME, GOLD, GOLD.edge(), c.LIME.edge()]), 0.5)
    p.join(g.box((0.95, 0.2, 0.05), CREASE, 0.01), T((0, 0, 0.75)))
    p.join(heart(0.2, HEART, 0.05), T((0, -0.5, 0.33)))
    g.to_object('base', p, m)
    arm = g.tube((0, 0, 0), (0, 0, 1.15), 0.085, 0.065, GOLD, 10)
    arm.join(g.lathe([(0.12, 1.05), (0.13, 1.12), (0.08, 1.18)], 10, [BRONZE, BRONZE])).join(g.ball(0.21, HEART, 16, 11), T((0, 0, 1.3)))
    g.to_object('arm', arm, m, None, (0, 0, 0.6))
    save('lever')


# ------------------------------------------------------------- the dragon ---

def scaled(line, radii, segments=16, front=None):
    """A scaly body along a line of points, its pale belly underneath or on the side `front` points to."""
    p, rings = Part(), []
    for i, q in enumerate(line):
        way = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        side = way.cross(-front if front else UP).normalized()
        up = side.cross(way)
        ring = []
        for k in range(segments):
            a = 2 * math.pi * k / segments
            n = side * math.cos(a) + up * math.sin(a)
            paint = BELLY.times(1.0 if i % 2 else 0.93) if math.sin(a) < -0.45 else SCALE.blend(SCALE_LIGHT, 0.10 + 0.28 * ((i + k) % 2) + 0.25 * smooth(0.5, 1, math.sin(a)))
            ring.append((q + n * radii[i], n, paint))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(segments):
            j = (k + 1) % segments
            four = [r0[k], r0[j], r1[j], r1[k]]
            p.add([f[0] for f in four], [f[1] for f in four], [r0[k][2]] * 4, [(0, 1, 2, 3)])
    return p


def fins(line, radii, every, size, front=None):
    p = Part()
    for i in range(every, len(line) - 1, every):
        way = (line[i + 1] - line[i - 1]).normalized()
        side = way.cross(-front if front else UP).normalized()
        up = side.cross(way)
        q = line[i] + up * radii[i] * 0.85
        s = size * radii[i]
        p.join(g.lock(q - way * s * 0.25, q + up * s - way * s * 0.55, s * 0.36, FIN, 0.45))
    return p


DRAGON_LONG = 46.0


def dragon_radius(d):
    """How thick he is this far behind his head, metres."""
    return gorge.lerp(0.80, 1.22, smooth(0, 13, d)) * gorge.lerp(1, 0.16, smooth(20, DRAGON_LONG, d))


def lake_dragon():
    """
    The one who was locked under the lake: a gentle water dragon. His body lies straight behind the origin, to be bent along
    his way through the water by WaterDragon.ts; head, jaw and one leg are their own pieces, each on its joint.
    """
    m = g.reset()
    n = 150
    line = [Vector((0, DRAGON_LONG * (1 - i / n), 0)) for i in range(n + 1)]
    radii = [dragon_radius(q.y) for q in line]
    body = scaled(line, radii, 14).join(fins(line, radii, 3, 1.0))
    for s in (-1, 0, 1):
        body.join(g.lock((0, DRAGON_LONG - 0.6, 0), (s * 1.3, DRAGON_LONG + (2.6 if s == 0 else 1.9), 0.5 - abs(s) * 0.3), 0.42, FIN, 0.4))
    g.to_object('body', body, m)

    size = Matrix.Scale(1.42, 4)
    seat = size @ T((0, -0.35, 0.18))
    head = Part()
    head.join(g.ball(0.95, SCALE, 16, 11, (1.0, 1.0, 0.9)))
    head.join(g.ball(0.72, SCALE_LIGHT, 14, 9, (1.05, 1.0, 0.68)), T((0, -0.85, -0.12)))
    head.join(g.ball(0.60, HEART, 12, 8, (1.0, 0.95, 0.42)), T((0, -0.80, -0.36)))
    for s in (-1, 1):
        head.join(g.ball(0.30, c.WHITE, 12, 8), T((s * 0.46, -0.62, 0.52)))
        head.join(g.ball(0.17, c.INK, 10, 7), T((s * 0.45, -0.85, 0.54)))
        head.join(g.ball(0.06, c.WHITE, 6, 5), T((s * 0.45 + 0.06, -1.0, 0.61)))
        head.join(g.ball(0.15, c.BLUSH.blend(c.FLOWER_PINK, 0.6), 8, 6, (1, 0.5, 0.7)), T((s * 0.72, -0.98, -0.10)))
        head.join(g.ball(0.06, CREASE, 6, 5), T((s * 0.22, -1.52, 0.10)))
        head.join(g.lock((s * 0.42, 0.1, 0.65), (s * 0.72, 0.95, 1.85), 0.17, BELLY, 1.0)).join(g.lock((s * 0.55, 0.5, 1.15), (s * 1.0, 0.45, 1.65), 0.10, BELLY, 1.0))
        head.join(g.lock((s * 0.8, 0.25, 0.1), (s * 1.75, 0.85, 0.45), 0.32, FIN, 0.35)).join(g.lock((s * 0.8, 0.3, -0.15), (s * 1.6, 0.95, -0.25), 0.26, FIN, 0.35))
        whisker = curve([(s * 0.6, -1.3, -0.05), (s * 1.25, -1.35, -0.1), (s * 1.75, -0.7, -0.3), (s * 2.2, 0.3, -0.2)], 10)
        head.join(thread(whisker, 0.045, FIN, segments=6))
    for i in range(4):
        head.join(g.lock((0, 0.05 + 0.2 * i, 0.8 - 0.12 * i), (0, 0.85 + 0.25 * i, 1.45 - 0.2 * i), 0.24, FIN, 0.5))
    g.to_object('head', Part().join(head, seat), m)
    jaw = g.ball(0.66, BELLY, 14, 9, (1.05, 1.0, 0.42)).join(g.ball(0.50, HEART, 12, 6, (1.0, 1.0, 0.3)), T((0, -0.02, 0.12)))
    # On its hinge under his eyes.
    g.to_object('jaw', Part().join(Part().join(jaw, T((0, -0.55, -0.18))), size), m, None, seat @ Vector((0, -0.27, -0.27)))

    leg = limb((0, 0, 0), (0.75, 0.5, -0.75), 0.55, 0.36).recolour(lambda p_, n_, paint: SCALE)
    leg.join(limb((0.75, 0.5, -0.75), (0.95, -0.25, -1.45), 0.34, 0.26).recolour(lambda p_, n_, paint: SCALE_LIGHT))
    leg.join(g.ball(0.40, SCALE_LIGHT, 12, 8, (1, 1.15, 0.6)), T((0.97, -0.45, -1.55)))
    for x in (-0.24, 0.0, 0.24):
        leg.join(g.lock((0.97 + x, -0.75, -1.58), (0.97 + x * 1.5, -1.25, -1.72), 0.12, BELLY, 1.0))
    g.to_object('leg', leg, m)
    save('lake_dragon')


BUILDERS = {'lake_land': lake_land, 'lake_rocks': lake_rocks, 'lake_water': lake_water, 'lake_stones': lake_stones, 'lake_giant': lake_giant, 'lake_dragon': lake_dragon,
            'word_stone': word_stone, 'tricky_words': tricky_words, 'lever': lever, 'lock_post': lock_post}
