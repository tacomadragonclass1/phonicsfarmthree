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


def sleeper():
    """The long dark shape lying under the water. Its edge has the water's own paint, so it is soft."""
    part, across = Part(), (-1.35, -0.8, 0, 0.8, 1.35)
    line = curve(lake.PLAN['sleeper'], 70)
    for i, q in enumerate(line):
        way = line[min(i + 1, 70)] - line[max(i - 1, 0)]
        side = Vector((-way.y, way.x)).normalized()
        for s in across:
            deep = abs(s) < 1
            part.add([at(q.x + side.x * q.z * s, lake.WATER + 0.035, q.y + side.y * q.z * s)], [UP],
                     [Paint((SLEEPER if deep else c.WATER_DEEP).sun, (0, 0.9 if deep else 0, 0))], [])
    for i in range(70):
        for k in range(4):
            a = i * 5 + k
            part.f.append((a, a + 1, a + 6, a + 5))
    return part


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
    g.to_object('sleeper', sleeper(), m)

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


def giant_place():
    where = lake.PLAN['giant']
    return T(at(where['x'], lake.DAIS['top'] - 0.1, where['z'])) @ Matrix.Scale(where['scale'], 4) @ T((0, 0, where['seat']))


def bowl_radius(z):
    """The bowl in his hands: from its foot at 1.85 to its lip at 3.0."""
    t = max(0.0, min(1.0, (z - 1.85) / 1.15))
    return 0.55 + 0.75 * math.sin(t * math.pi / 2) ** 0.8


def adorn(part, tree, rng):
    """A bowl for the water, beads with a heart on them, and vines that have found his shoulders."""
    steps = [1.85 + 1.15 * i / 6 for i in range(7)]
    part.join(g.lathe([(bowl_radius(z), z) for z in steps] + [(1.36, 3.02), (1.36, 3.14), (1.2, 3.14), (1.1, 2.95)], 20,
                      [JADE, JADE.edge(0.12), JADE, JADE.edge(0.12), JADE, JADE, GOLD, GOLD.edge(), GOLD, JADE], smooth=True), T((0, BOWL_Y, 0)))
    part.join(g.lathe([(1.2, 3.0), (0, 3.02)], 20, [c.WATER_PALE]), T((0, BOWL_Y, 0)))
    for i in range(25):
        t = i / 12 - 1
        hit = tree.ray_cast(Vector((2.15 * t, -8, 6.55 - 2.35 * (1 - t * t))), Vector((0, 1, 0)))[0]
        if hit is None:
            continue
        if i == 12:
            part.join(heart(0.42, HEART, 0.14), T(hit + Vector((0, -0.12, -0.25))))
        else:
            part.join(g.ball(0.17, GOLD if i % 3 == 0 else JADE, 9, 6), T(hit + Vector((0, -0.08, 0))))
    for i in range(16):
        s = 1 if i % 2 else -1
        top = tree.ray_cast(Vector((s * rng.uniform(1.9, 3.7), rng.uniform(-0.9, 0.2), 12)), -UP)[0]
        if top is None:
            continue
        for k in range(rng.randrange(4, 9)):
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
        p.join(mm.prism(leaf, -0.07, 0.07, JADE if i % 2 else HEART.blend(GOLD, 0.25), 0.03), q)
        flame = [(-0.32, 3.8), (0.32, 3.8), (0.2, 4.2), (0.0, 4.75 if i % 2 else 4.35), (-0.2, 4.2)]
        p.join(mm.prism(flame, -0.08, 0.08, GOLD, 0.04), q)
        if i % 2:
            p.join(g.ball(0.15, c.GLOW.lamp(), 8, 6), q @ T((0, -0.12, 4.05)))
    return p


def lake_giant():
    """
    A kindly old man of stone, legs crossed, hands cupped, asleep so long that moss and a tree have grown on him.
    Our own figure: beard, brows and a crossed collar.
    """
    m = g.reset()
    rng = g.seeded(41)
    both = (-1, 1)
    robe, skin = [], []
    robe += [blob((0, 0.6, 2.2), (3.0, 2.3, 2.0)), blob((0, 0.5, 4.3), (2.55, 1.95, 2.6)), blob((0, -0.35, 3.3), (2.2, 1.7, 1.7)), blob((0, 0.45, 6.35), (2.75, 1.45, 1.25))]
    for s in both:
        robe += [limb((s * 1.3, 0.3, 1.35), (s * 4.0, -1.2, 1.15), 1.4, 1.15), limb((s * 2.4, 0.4, 6.4), (s * 3.5, -0.1, 4.1), 1.05, 1.0),
                 limb((s * 3.5, -0.2, 4.0), (s * 1.9, -2.1, 2.6), 1.0, 0.72), blob((s * 2.7, -1.5, 2.5), (0.95, 0.9, 1.1))]
    robe += [limb((3.9, -1.4, 0.95), (-1.0, -3.0, 0.85), 1.05, 0.8), limb((-3.9, -1.4, 0.95), (1.0, -3.15, 1.0), 1.05, 0.8)]
    trim = []
    for s in both:
        trim.append(cord([(s * 1.75, -0.78, 7.08), (s * 1.15, -1.48, 6.1), (s * 0.45, -1.75, 5.2), (0, -1.89, 4.7)] + ([(-1.0, -1.98, 3.9)] if s > 0 else []), 0.17))
        # The hem over each knee, and folds that follow it.
        trim.append(cord([(s * 1.5, -3.55, 1.55), (s * 3.0, -2.9, 2.0), (s * 4.5, -1.7, 1.95), (s * 5.1, -0.5, 1.6)], 0.12))
        robe += [cord([(s * 1.7, -3.1, 1.95), (s * 2.9, -2.35, 2.35), (s * 4.2, -1.2, 2.3)], 0.12),
                 cord([(s * 0.9, -1.85, 4.4), (s * 1.6, -1.8, 3.7), (s * 2.4, -1.5, 3.4)], 0.12)]
    trim.append(cord([(-2.6, -0.8, 3.6), (-1.4, -1.75, 3.45), (0, -2.08, 3.4), (1.4, -1.75, 3.45), (2.6, -0.8, 3.6)], 0.2))
    for s in both:
        robe += [cord([(s * 2.9, -0.95, 4.9), (s * 3.5, -1.2, 4.2), (s * 3.0, -1.9, 3.3)], 0.14), cord([(s * 4.6, -0.3, 1.9), (s * 3.9, -1.6, 2.15), (s * 2.9, -2.4, 1.8)], 0.15)]
        # A hand on each side of the bowl.
        skin += [limb((s * 2.15, -2.0, 2.75), (s * 1.62, -2.85, 2.5), 0.56, 0.52), blob((s * 1.42, -3.05, 2.35), (0.5, 0.72, 0.5), rot('Z', s * -18))]
        skin.append(limb((s * 1.5, -2.75, 2.75), (s * 1.12, -3.25, 3.05), 0.22, 0.17))
        skin += [blob((s * 1.72, 0.1, 9.05), (0.28, 0.42, 0.6)), blob((s * 0.8, -1.15, 8.75), (0.6, 0.5, 0.48))]
        # Heavy sleeping lids.
        skin += [blob((s * 0.72, -1.42, 9.33), (0.5, 0.3, 0.32))]
    skin += [limb((0, 0.2, 7.1), (0, 0, 8.0), 1.0, 0.95), blob((0, 0, 9.15), (1.72, 1.62, 1.75)), blob((0, -0.1, 10.0), (1.5, 1.4, 1.15)),
             limb((0, -1.45, 9.5), (0, -1.85, 8.85), 0.24, 0.36), blob((0.24, -1.72, 8.82), (0.24, 0.22, 0.2)), blob((-0.24, -1.72, 8.82), (0.24, 0.22, 0.2))]
    beard = [limb((0, -1.2, 8.0), (0, -1.9, 5.9), 0.85, 0.22), limb((0, -1.25, 7.9), (0.1, -2.05, 5.2), 0.6, 0.1)]
    for s in both:
        beard += [limb((s * 0.75, -1.1, 8.1), (s * 0.55, -1.75, 6.3), 0.62, 0.16), limb((s * 1.4, -0.65, 8.6), (s * 1.05, -1.35, 7.0), 0.42, 0.18),
                  limb((s * 0.12, -1.68, 8.5), (s * 1.05, -1.6, 8.1), 0.24, 0.1)]

    vs, ns, fs = blend_solid(robe + skin + beard + trim, 0.08, 4, 15000)
    kinds = []
    for name, blobs in (('robe', robe), ('skin', skin), ('beard', beard), ('trim', trim)):
        part = Part()
        for b in blobs:
            part.join(b)
        kinds.append((name, BVHTree.FromPolygons(part.v, part.f)))
    shut = hollows(vs, ns, fs)
    body = Part()
    paints = []
    for v, n, dark in zip(vs, ns, shut):
        kind = min(kinds, key=lambda k: k[1].find_nearest(v)[3])[0]
        stain = noise.noise(Vector((v.x * 0.9, v.y * 0.9, v.z * 0.35)))
        base = {'robe': ROBE.blend(c.LIME_WARM, 0.55 * smooth(0, 0.4, stain)), 'skin': STONE_WARM, 'beard': c.LIME.blend(c.CREAM, 0.45), 'trim': GOLD.blend(BRONZE, 0.3)}[kind]
        if kind == 'trim':
            paints.append(base.times(1.05 - 0.6 * min(0.7, dark)))
            continue
        base = base.blend(c.LIME_DARK, 0.45 * smooth(-0.1, -0.45, stain))
        patch = noise.noise(v * 0.55 + Vector((7, 0, 0))) + 0.35 * noise.noise(v * 1.9)
        green = smooth(0.35, 0.8, n.z) * smooth(-0.22, 0.12, patch) * (0.95 if kind == 'robe' else 0.25 if v.z < 9.8 else 1.0)
        if v.z > 10.2:
            green = max(green, smooth(10.2, 10.6, v.z + 0.4 * patch))
        green = max(green, 0.8 * smooth(0.9, 0.2, v.z + 0.6 * patch))
        moss_ = c.FUR.blend(c.FUR_LIGHT, 0.8 * smooth(-0.2, 0.4, stain))
        paints.append(base.blend(moss_, green).times(1.05 - 0.75 * min(0.7, dark * 1.35)))
    body.add(vs, ns, paints, fs)
    # The eyes are shut in a smile; the mouth another.
    face, asleep, awake = Part(), Part(), Part()
    for s in both:
        lid = [(s * (0.72 + 0.44 * t), -1.68 + 0.16 * t * t + (0.05 if t * s > 0 else 0), 9.17 - 0.13 * (1 - t * t)) for t in (-1, -0.5, 0, 0.5, 1)]
        asleep.join(thread(curve(lid, 14), 0.055, CREASE))
        eye = T((s * 0.72, -1.60, 9.26))
        awake.join(g.ball(0.36, c.CREAM, 16, 10, (1.1, 0.45, 0.85)), eye)
        awake.join(g.ball(0.19, SCALE, 14, 9, (1, 0.5, 1)), eye @ T((0, -0.12, -0.02)))
        awake.join(g.ball(0.11, c.INK, 12, 8, (1, 0.5, 1)), eye @ T((0, -0.19, -0.02)))
        awake.join(g.ball(0.045, c.WHITE, 6, 5), eye @ T((0.06, -0.25, 0.06)))
        # Four fingers round the bowl, leaving its front open for the water.
        for k in range(4):
            z = 2.02 + 0.26 * k
            r = bowl_radius(z) + 0.10
            finger = [Vector((s * r * math.cos(math.radians(t)), BOWL_Y - r * math.sin(math.radians(t)), z)) for t in [6 + (54 - 5 * abs(k - 1.5)) * j / 8 for j in range(9)]]
            face.join(thread(finger, 0.155, STONE_WARM.times(0.92 + 0.03 * k)))
        for i in range(6):
            t = i / 5
            face.join(g.ball(0.26 - 0.07 * abs(t - 0.4), c.FUR.blend(c.FUR_LIGHT, 0.7 * rng.random()), 9, 6, (1.15, 0.85, 0.8)),
                      T((s * (0.32 + 0.95 * t), -1.62 + 0.42 * t * t, 9.86 + 0.18 * math.sin(math.pi * t) - 0.1 * t)))
    mouth = [(0.4 * t, -1.99 + 0.12 * t * t, 8.36 + 0.13 * t * t) for t in (-1, -0.5, 0, 0.5, 1)]
    face.join(thread(curve(mouth, 14), 0.05, CREASE))
    tree = BVHTree.FromPolygons(vs, fs)
    adorn(face, tree, rng)
    # A bird's nest in the crook of one arm.
    nest = g.lathe([(0.3, 0), (0.5, 0.12), (0.55, 0.3), (0.42, 0.32), (0.3, 0.16), (0, 0.14)], 11, [c.WOOD_OLD, c.ROPE, c.ROPE.edge(), c.WOOD_OLD, c.WOOD_OLD])
    for x, y in ((0.12, 0.05), (-0.13, 0.08), (0.0, -0.13)):
        nest.join(g.ball(0.13, c.GLASS, 8, 6, (0.85, 0.85, 1.1)), T((x, y, 0.27)))
    face.join(nest, T(BVHTree.FromPolygons(vs, fs).ray_cast(Vector((2.35, 0.35, 12)), -UP)[0] - UP * 0.05))
    where = lake.PLAN['giant']
    place = giant_place()
    g.to_object('giant', Part().join(body, place), m)
    for name, part in (('face', face), ('asleep', asleep), ('awake', awake), ('throne', throne())):
        g.to_object(name, Part().join(part, place), m)
    # Its own origin in its middle, so that it can turn.
    g.to_object('halo', Part().join(halo(), Matrix.Scale(lake.PLAN['giant']['scale'], 4)), m, None, place @ Vector((0, 1.55, 9.3)))
    save('lake_giant')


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


def lake_dragon():
    """The one who was locked under the lake: a gentle water dragon, up at last and looking back at the child."""
    m = g.reset()
    p = Part()
    low = lake.WATER
    # Three humps going away, then the neck rising by the crossing.
    for a, b, tall, r in (((13.6, 1.4), (9.8, 2.6), 2.0, 0.95), ((18.0, -1.2), (15.0, 0.6), 1.35, 0.72), ((21.0, -3.6), (19.2, -2.2), 0.7, 0.45)):
        line = [at(gorge.lerp(a[0], b[0], t), low - 0.9 + (tall + 0.9) * math.sin(math.pi * t), gorge.lerp(a[1], b[1], t)) for t in [i / 16 for i in range(17)]]
        radii = [r] * 17
        p.join(scaled(line, radii)).join(fins(line, radii, 3, 0.95))
    ahead = Vector((-0.45, -1, 0)).normalized()
    neck = curve([at(8.6, low - 1.2, 2.6), at(7.3, low + 1.0, 2.9), at(7.8, low + 3.0, 2.4), at(7.4, low + 4.6, 3.0), at(6.9, low + 5.4, 3.9)], 26)
    radii = [1.0 - 0.36 * i / 26 for i in range(27)]
    p.join(scaled(neck, radii, front=ahead)).join(fins(neck, radii, 4, 0.9, ahead))
    head = Part()
    head.join(g.ball(0.95, SCALE, 16, 11, (1.0, 1.0, 0.9)))
    head.join(g.ball(0.72, SCALE_LIGHT, 14, 9, (1.05, 1.0, 0.68)), T((0, -0.85, -0.18)))
    head.join(g.ball(0.66, BELLY, 14, 9, (1.05, 1.0, 0.5)), T((0, -0.82, -0.42)))
    for s in (-1, 1):
        head.join(g.ball(0.30, c.WHITE, 12, 8), T((s * 0.46, -0.62, 0.52)))
        head.join(g.ball(0.17, c.INK, 10, 7), T((s * 0.45, -0.85, 0.54)))
        head.join(g.ball(0.06, c.WHITE, 6, 5), T((s * 0.45 + 0.06, -1.0, 0.61)))
        head.join(g.ball(0.15, c.BLUSH.blend(c.FLOWER_PINK, 0.6), 8, 6, (1, 0.5, 0.7)), T((s * 0.72, -0.98, -0.16)))
        head.join(g.ball(0.06, CREASE, 6, 5), T((s * 0.22, -1.52, 0.06)))
        head.join(g.lock((s * 0.42, 0.1, 0.65), (s * 0.72, 0.75, 1.75), 0.17, BELLY, 1.0)).join(g.lock((s * 0.55, 0.4, 1.1), (s * 1.0, 0.3, 1.55), 0.10, BELLY, 1.0))
        head.join(g.lock((s * 0.8, 0.25, 0.1), (s * 1.75, 0.65, 0.45), 0.32, FIN, 0.35)).join(g.lock((s * 0.8, 0.3, -0.15), (s * 1.6, 0.75, -0.25), 0.26, FIN, 0.35))
        whisker = curve([(s * 0.6, -1.3, -0.1), (s * 1.15, -1.5, -0.25), (s * 1.5, -1.35, -0.75), (s * 1.75, -1.45, -0.95)], 8)
        head.join(thread(whisker, 0.045, FIN, segments=6))
    smile = curve([(-0.52, -1.27, -0.2), (-0.3, -1.5, -0.32), (0, -1.58, -0.36), (0.3, -1.5, -0.32), (0.52, -1.27, -0.2)], 10)
    head.join(thread(smile, 0.035, CREASE, segments=6))
    for i in range(4):
        head.join(g.lock((0, 0.15 + 0.22 * i, 0.75 - 0.18 * i), (0, 0.75 + 0.25 * i, 1.35 - 0.3 * i), 0.24, FIN, 0.5))
    p.join(head, T(neck[-1] + Vector((-0.1, -0.35, 0.35))) @ rot('Z', -24) @ rot('X', 6))
    # White water where he breaks the surface.
    for x, z, r in ((8.0, 2.75, 1.35), (13.6, 1.4, 1.2), (9.9, 2.6, 1.1), (18.0, -1.2, 0.95), (15.0, 0.6, 0.95), (21.0, -3.6, 0.65), (19.2, -2.2, 0.65)):
        p.join(g.lathe([(r, 0.05), (r * 1.18, 0.05)], 18, [Paint('#eafaf2', '#bfe3dc')]), T(at(x, low, z)))
    g.to_object('dragon', p, m)
    save('lake_dragon')


BUILDERS = {'lake_land': lake_land, 'lake_rocks': lake_rocks, 'lake_water': lake_water, 'lake_stones': lake_stones, 'lake_giant': lake_giant, 'lake_dragon': lake_dragon,
            'word_stone': word_stone, 'tricky_words': tricky_words, 'lock_post': lock_post}
