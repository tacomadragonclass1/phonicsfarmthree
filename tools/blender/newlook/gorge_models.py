"""Models of the gorge: its land, rock towers, water, woodwork, cottage, windmill and plants. Its shape is gorge.py."""
import math
import os

from mathutils import Matrix, Vector, noise

import gorge
import gouache as g
import make_models as mm
import palette as c
from gouache import Paint, Part
from make_models import OUT, T, prism, rot, smooth

UP = Vector((0, 0, 1))


def at(x, y, z):
    """Game coordinates to Blender's."""
    return Vector((x, -z, y))


def save(name):
    g.export(os.path.join(OUT, f'{name}.glb'))


def frame(origin, along, up=UP):
    """Local Y runs along a direction, X across it, Z up."""
    y = along.normalized()
    x = y.cross(up).normalized()
    return Matrix.Translation(origin) @ Matrix((x, y, x.cross(y))).transposed().to_4x4()


# ------------------------------------------------------------------- land ---

def growing(low, high, size, outer, growth=1.5):
    """Even inside the play area, then growing out to the horizon."""
    n = round((high - low) / size)
    middle = [low + (high - low) * i / n for i in range(n + 1)]
    before, after, step = [], [], size
    for _ in range(outer):
        step *= growth
        before.append((before[-1] if before else low) - step)
        after.append((after[-1] if after else high) + step)
    return before[::-1] + middle + after


class Valley:
    xs = growing(-26, 33, 0.55, 10)
    zs = growing(-29, 37, 0.55, 10)
    distance = staticmethod(gorge.low_paths)
    height = staticmethod(gorge.ground)
    lip_step = 0.17

    @staticmethod
    def edge(x, z):
        """No ground deep under the towers: it would only cost triangles."""
        return max(-1.2 - t.outside(x, z) for t in gorge.TOWERS + gorge.PEAKS)

    @staticmethod
    def paint(x, z):
        p = mm.grass_paint(x, z)
        d = gorge.shore(x, z)
        p = p.blend(c.GRASS_BANK, 0.8 * smooth(1.5, 0.3, d))
        # Lusher and darker at the feet of the rocks.
        foot = min(t.outside(x, z) for t in gorge.TOWERS + gorge.PEAKS)
        p = p.blend(c.FUR, 0.75 * smooth(2.2, 0.2, foot))
        return p.blend(c.SAND, smooth(0.12, -0.12, d)).blend(c.WATER_DARK, smooth(-0.3, -0.9, d))

    @staticmethod
    def has_lip(p):
        return -26 < p.x < 32 and -36 < p.y < 21 and Valley.edge(p.x, -p.y) < -0.3 and gorge.crossings(p.x, -p.y) > 0.25


def top_land(tower):
    class Top:
        xs = [tower.tx - 7 + 0.4 * i for i in range(36)]
        zs = [tower.tz - 7 + 0.4 * i for i in range(36)]
        distance = staticmethod(gorge.top_paths(tower))
        lip_step = 0.16

        @staticmethod
        def height(x, z):
            return gorge.cap_height(tower, x, z)

        @staticmethod
        def edge(x, z):
            return gorge.cap_edge(tower, x, z)

        @staticmethod
        def paint(x, z):
            return mm.grass_paint(x + 40, z).blend(c.FUR, 0.55 * smooth(-1.1, 0, gorge.cap_edge(tower, x, z)))

        @staticmethod
        def has_lip(p):
            h = gorge.PLAN['hut']
            return abs(p.x - h['x']) > h['halfWidth'] + 0.5 or abs(-p.y - h['z']) > h['halfDepth'] + 0.5
    return Top


PLAIN = Paint('#ffffff', '#ffffff')


def sheet(xs, zs, keep, height):
    """A bare grid of the cells `keep` wants, for things nobody sees."""
    part, index = Part(), {}

    def vertex(i, j):
        if (i, j) not in index:
            index[i, j] = len(part.v)
            part.add([at(xs[i], height(xs[i], zs[j]), zs[j])], [UP], [PLAIN], [])
        return index[i, j]

    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            corners = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            if any(keep(xs[a], zs[b]) for a, b in corners):
                part.f.append(tuple(vertex(a, b) for a, b in corners))
    return part


def deck(points, half):
    """A smooth ribbon of floor along points (x, z, y), squared off where it turns."""
    part = Part()
    lines = gorge.pairs(points)
    # Only at a turn: a level square laid on a slope would be a step he cannot climb.
    turns = [b for (a, b), (_, d) in zip(lines, lines[1:])
             if abs((b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0])) > 0.7 * math.dist(a[:2], b[:2]) * math.dist(b[:2], d[:2])]
    for a, b in gorge.pairs(points):
        d = Vector((b[0] - a[0], b[1] - a[1])).normalized()
        side = Vector((-d.y, d.x)) * half
        part.add([at(p[0] + s * side.x, p[2], p[1] + s * side.y) for p, s in ((a, 1), (a, -1), (b, -1), (b, 1))], [UP] * 4, [PLAIN] * 4, [(0, 1, 2, 3)])
    for p in turns:
        part.add([at(p[0] + sx * half, p[2], p[1] + sz * half) for sx, sz in ((-1, -1), (-1, 1), (1, 1), (1, -1))], [UP] * 4, [PLAIN] * 4, [(0, 1, 2, 3)])
    return part


def floor():
    """What Chuck walks on, at every level. The drawn ground is ragged; this is smooth."""
    def lifted(x, z):
        return gorge.ground(x, z) + 0.09 * smooth(0, 0.3, gorge.low_paths(x, z))

    b = gorge.PLAN['bounds']
    span = lambda lo, hi, size: [lo + size * i for i in range(int((hi - lo) / size) + 2)]  # noqa: E731
    part = sheet(span(b['west'] - 1, b['east'] + 1, 0.5), span(b['north'] - 1, b['south'] + 1, 0.5),
                 lambda x, z: min(gorge.low(x, z), max(abs(x - gorge.GATE['x']) - 2, abs(z - gorge.GATE['z']) - 3)) < 0.6, lifted)
    for tower in gorge.TOWERS:
        grid = span(-7, 7, 0.5)
        part.join(sheet([tower.tx + v for v in grid], [tower.tz + v for v in grid],
                        lambda x, z: gorge.cap_edge(tower, x, z) < 0.3, lambda x, z: gorge.cap_height(tower, x, z) + 0.08))
    part.join(deck(gorge.WALK['points'], gorge.WALK_HALF + 0.2))
    a, z = gorge.BRIDGE['from'], gorge.BRIDGE['to']
    part.join(deck([(gorge.lerp(a[0], z[0], t), gorge.lerp(a[1], z[1], t), gorge.bridge_height(t)) for t in [i / 16 for i in range(17)]], gorge.BRIDGE['width'] / 2 + 0.25))
    a, z = gorge.FOOT['from'], gorge.FOOT['to']
    part.join(deck([(gorge.lerp(a[0], z[0], t), gorge.lerp(a[1], z[1], t), gorge.footbridge_height(t)) for t in [i / 16 for i in range(17)]], gorge.FOOT['width'] / 2 + 0.25))
    s = gorge.STONES
    part.join(deck([(*s['from'], 0.05), (*s['to'], 0.05)], s['width'] / 2 + 0.2))
    return part


def walls(b=gorge.PLAN['bounds'], walkable=gorge.walkable):
    """An unseen fence along the edge of everywhere he can walk, so nobody falls off a cliff or into the river."""
    size = 0.25
    nx, nz = int((b['east'] - b['west'] + 2) / size), int((b['south'] - b['north'] + 2) / size)
    xs = [b['west'] - 1 + size * i for i in range(nx + 1)]
    zs = [b['north'] - 1 + size * j for j in range(nz + 1)]
    f = [[walkable(x, z) for z in zs] for x in xs]
    part = Part()
    for i in range(nx):
        for j in range(nz):
            cuts = []
            ring = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            for (a, p), (q, r) in zip(ring, ring[1:] + ring[:1]):
                u, v = f[a][p], f[q][r]
                if (u < 0) != (v < 0):
                    t = u / (u - v)
                    cuts.append((xs[a] + (xs[q] - xs[a]) * t, zs[p] + (zs[r] - zs[p]) * t))
            for a, q in zip(cuts[::2], cuts[1::2]):
                part.add([at(a[0], -2, a[1]), at(q[0], -2, q[1]), at(q[0], 15, q[1]), at(a[0], 15, a[1])], [UP] * 4, [PLAIN] * 4, [(0, 1, 2, 3)])
    return part


def gorge_land():
    m = g.reset()
    whole = [Part(), Part(), Part()]
    for land in [Valley] + [top_land(t) for t in gorge.TOWERS]:
        for all_of, one in zip(whole, mm.ground_parts(land)):
            all_of.join(one)
    for name, part in zip(('path', 'grass_base', 'grass_rim'), whole):
        g.to_object(name, part, m)
    g.to_object('floor', floor(), m)
    g.to_object('walls', walls(), m)
    save('gorge_land')


# ------------------------------------------------------------------ rocks ---

def rock_paint(p, n, seed, shaded=False):
    """Bare stained limestone on the steep faces, green fur everywhere else."""
    patch = noise.noise(Vector((p.x * 0.16 + seed, p.y * 0.16, p.z * 0.13))) + 0.35 * noise.noise(Vector((p.x * 0.7, p.y * 0.7, p.z * 0.3 + seed)))
    bare = smooth(0.40, 0.20, n.z) * smooth(-0.02, 0.10, patch)
    stain = noise.noise(Vector((p.x * 1.5, p.y * 1.5, p.z * 0.16 + seed)))
    stone = c.LIME.blend(c.LIME_WARM, smooth(-0.1, 0.35, stain)).blend(c.LIME_DARK, smooth(-0.05, -0.35, stain))
    tone = noise.noise(Vector((p.x * 0.3, p.y * 0.3 + seed, p.z * 0.3)))
    fur = c.FUR.blend(c.FUR_LIGHT, 0.9 * smooth(0.0, 0.4, tone + 0.45 * n.z - 0.1)).blend(c.FUR_DEEP, 0.9 * smooth(0.05, -0.35, tone))
    if shaded:
        return c.LIME_DARK.times(0.72)
    return fur.blend(stone, bare)


def tower_mesh(tower, segments, step, seeds=None, rng=None, detail=1.0, ways=True):
    """`ways`: leave room for the gorge's own boardwalk, bridge, grotto and slide."""
    part = Part()
    rings = max(6, round((tower.height + 1.5) / step))
    ys = [-1.5 + (tower.height + 1.5) * k / rings for k in range(rings + 1)]
    if not tower.walkable:
        # Closer rings at the crown, where it curves.
        ys = [-1.5 + (tower.height + 1.5) * (1 - (1 - k / rings) ** 1.35) for k in range(rings + 1)]
    grid, cut = [], []
    for y in ys:
        cx, cz = tower.centre(y)
        row, marks = [], []
        for i in range(segments):
            a = 2 * math.pi * i / segments
            r = tower.radius(a, y)
            whole = r
            if seeds is not None and ways:
                while r > 0.4 and gorge.carve(cx + r * math.cos(a), cz + r * math.sin(a), y):
                    r -= 0.1
            row.append(at(cx + r * math.cos(a), y, cz + r * math.sin(a)))
            marks.append(whole - r > 0.05)
        grid.append(row)
        cut.append(marks)
    # Paint and half the light are smooth over the rock; the other half keeps its facets.
    round_n = [[None] * segments for _ in ys]
    paints = [[None] * segments for _ in ys]
    for k in range(rings + 1):
        for i in range(segments):
            across = grid[k][(i + 1) % segments] - grid[k][i - 1]
            up = grid[min(k + 1, rings)][i] - grid[max(k - 1, 0)][i]
            n = across.cross(up)
            cx, cz = tower.centre(ys[k])
            out = Vector((grid[k][i].x - cx, grid[k][i].y + cz, 0))
            n = n.normalized() if n.length > 1e-6 else UP
            round_n[k][i] = -n if n.dot(out) < 0 and n.z < 0.2 else n
            paints[k][i] = rock_paint(grid[k][i], round_n[k][i], tower.seed)
    for k in range(rings):
        for i in range(segments):
            j = (i + 1) % segments
            quad = [grid[k][j], grid[k][i], grid[k + 1][i], grid[k + 1][j]]
            n = (quad[2] - quad[0]).cross(quad[3] - quad[1])
            if n.length < 1e-6:
                continue
            n.normalize()
            mid = sum(quad, Vector()) / 4
            cx, cz = tower.centre(mid.z)
            out = Vector((mid.x - cx, mid.y + cz, 0)).normalized()
            if n.dot(out) < 0 and n.z < 0.2:
                n = -n
            carved = cut[k][i] and cut[k + 1][i] and cut[k][j]
            in_cave = carved and abs(mid.x - gorge.GATE['x']) < 2.4 and mid.z < gorge.GATE['height'] + 0.4 and abs(mid.y + gorge.GATE['z']) < 4
            spots = ((k, j), (k, i), (k + 1, i), (k + 1, j))
            dark = [rock_paint(mid, n, tower.seed, True)] * 4
            part.add(quad, [(n * 0.35 + round_n[a][b] * 0.65).normalized() for a, b in spots],
                     dark if in_cave else [paints[a][b] for a, b in spots], [(0, 1, 2, 3)])
            # Bare stone is pale; nothing grows there.
            if seeds is None or carved or paints[k][i].sun[2] > 0.2 or mid.z < 0.1 or mid.z > tower.height - 0.4:
                continue
            clear = min(gorge.along(mid.x, -mid.y, a, b)[0] for a, b in gorge.LEGS)
            if not ways:
                pass
            elif clear < 1.7 or gorge.along(mid.x, -mid.y, gorge.BRIDGE['from'], gorge.BRIDGE['to'])[0] < 1.6 and mid.z > 8:
                continue
            if ways and any((Vector((s[0], -s[1], s[2])) - mid).length < 1.7 for s in gorge.PLAN['slide']):
                continue
            area = (quad[2] - quad[0]).cross(quad[3] - quad[1]).length / 2
            green = 1 - 0.75 * smooth(0.3, 0.1, n.z)
            for _ in range(rng.choice((1, 2, 3)) if rng.random() < area * 0.24 * green * detail else 0):
                size = rng.uniform(0.6, 1.3)
                spot = quad[0].lerp(quad[1], rng.random()).lerp(quad[3].lerp(quad[2], rng.random()), rng.random()) - out * size * 0.20
                # The rock's own green there, so a shrub is a lump in the fur and not a spot on it.
                fur = paints[k][i].blend(c.FUR, 0.7 if n.z < 0.3 else 0.25).times(rng.uniform(0.94, 1.12))
                # One small triangle each: its first corner is the place, its long side the size.
                seeds.add([spot, spot + Vector((size, 0, 0)), spot + Vector((0, 0.01, 0))], [out] * 3, [fur] * 3, [(0, 1, 2)])
    if tower.walkable:
        # A shelf just under the turf, or daylight shows between the turf's edge and the rock.
        cx, cz = tower.centre(tower.height)
        rim = [p - UP * 0.03 for p in grid[-1]]
        middle = at(cx, tower.height - 0.03, cz)
        inner = [middle.lerp(p, 0.75) for p in rim]
        for i in range(segments):
            j = (i + 1) % segments
            part.add([rim[i], rim[j], inner[j], inner[i]], [UP] * 4, [c.FUR] * 4, [(0, 1, 2, 3)])
    return part


def falls_mouth(rng):
    """Great stones stacked round a dark cleft, so the waterfall comes out of the mountain."""
    f = gorge.PLAN['falls']
    x0, lip, z0 = f['x'], f['top'], f['z'] - 2.4
    p = Part()
    # The cleft itself: shadow, whatever the light does.
    dark = Paint('#33504f', '#294443')
    arch = [(-1.7, 0)] + [(1.7 * math.cos(math.pi * i / 10), 0.5 + 1.75 * math.sin(math.pi * i / 10)) for i in range(11)] + [(-1.7, 0)]
    arch = [(1.7, -0.6)] + arch[1:-1] + [(-1.7, -0.6)]
    p.join(prism(arch, -0.1, 0.4, dark, 0), T(at(x0, lip, z0 - 0.15)))
    # x, y, z from the lip's middle; half sizes. Jaws first, then the brow, then steps down each side.
    stones_ = [(-2.75, -1.0, 0.7, 1.75, 1.7, 2.6), (2.85, -0.7, 0.6, 1.85, 1.8, 2.9),
               (-1.7, 1.75, 0.8, 1.7, 1.5, 0.95), (1.1, 2.15, 1.0, 2.2, 1.6, 1.0), (-0.5, 3.1, -0.1, 2.5, 1.7, 1.2),
               (-4.4, 1.4, -1.4, 1.9, 1.6, 2.3), (4.7, 1.9, -1.6, 1.9, 1.6, 2.1),
               (-3.3, -5.2, 0.5, 1.7, 1.6, 2.6), (3.2, -5.6, 0.7, 1.6, 1.6, 2.3), (4.7, -4.2, -0.2, 1.7, 1.5, 3.0),
               (0.55, -0.35, 1.2, 0.5, 0.6, 0.55),
               (-2.4, -7.9, 2.9, 1.1, 0.8, 0.85), (2.9, -7.9, 3.0, 1.3, 1.0, 1.1), (-1.5, -8.15, 3.9, 0.6, 0.5, 0.5), (1.5, -8.15, 4.2, 0.5, 0.45, 0.42)]
    for i, (x, y, z, sx, sy, sz) in enumerate(stones_):
        stone = mm.boulder(rng, (sx, sy, sz), 26, 0)
        place = T(at(x0 + x, lip + y, z0 + z)) @ rot('Z', rng.uniform(-30, 30)) @ rot('Y', rng.uniform(-14, 14))
        # boulder() is a half stone standing on the ground; its mirror image fills in below.
        under = Part().join(stone, Matrix.Diagonal((1, 1, -0.8, 1)))
        for half in (stone, under):
            part = Part().join(half, place)
            wet = i >= 10
            base = c.LIME_DARK if wet else c.LIME.blend(c.LIME_DARK, 0.25 + 0.4 * rng.random()).blend(c.LIME_WARM, rng.random() * 0.5)
            part.recolour(lambda v, n, _: base.times(0.86 + 0.16 * max(0, n.z) + 0.06 * math.sin(n.x * 9 + n.y * 7))
                          .blend(c.FUR if n.y < 0.2 else c.FUR_DEEP, 0 if wet else 0.95 * smooth(0.34, 0.60, n.z)))
            p.join(part)
    return p


def gorge_rocks():
    m = g.reset()
    rng = g.seeded(17)
    for tower in gorge.TOWERS + gorge.PEAKS:
        seeds = Part()
        fine = tower.walkable or tower.name == 'Moon Rock'
        part = tower_mesh(tower, 72 if fine else 44, 0.45 if fine else 0.9, seeds, rng, 1.0 if fine else 0.6)
        g.to_object(f'rock {tower.name}', part, m)
        g.to_object(f'seeds {tower.name}', seeds, m)
    g.to_object('rock falls mouth', falls_mouth(rng), m)
    save('gorge_rocks')


def gorge_far():
    m = g.reset()
    part = Part()
    for tower in gorge.far_peaks():
        peak = tower_mesh(tower, 22, 2.8)
        # Further off is bluer, before the haze takes it.
        blue = 0.30 + 0.45 * smooth(45, 85, math.hypot(tower.bx, tower.bz))
        peak.recolour(lambda p, n, paint: paint.blend(c.FAR_BLUE, blue))
        part.join(peak)
    g.to_object('far', part, m)
    save('gorge_far')


def shrub():
    """A cheap tuft of leaves for the cliffs. Near white, tinted by the rock's green where it stands."""
    m = g.reset()
    rng = g.seeded(9)
    white = Paint((1, 1, 1), tuple(min(1, b / a) for a, b in zip(c.FUR.sun, c.FUR.shade)))
    part = Part()
    part.join(g.ball(0.42, white.times(0.9), 6, 4, (1, 1, 0.85)))
    for i in range(13):
        z = 1 - 1.25 * (i + 0.5) / 13
        a = i * 2.39996
        s = math.sqrt(max(0, 1 - z * z))
        d = Vector((s * math.cos(a), s * math.sin(a), z))
        side = d.cross(UP)
        side = side.normalized() if side.length > 0.1 else Vector((1, 0, 0))
        tip = (d * 0.55 + side.cross(d) * -0.5 + side * rng.uniform(-0.6, 0.6)).normalized()
        w, h = rng.uniform(0.17, 0.24), rng.uniform(0.34, 0.46)
        root = d * 0.36
        across = tip.cross(d).normalized()
        paint = white.times(rng.uniform(0.9, 1.0) * (0.84 + 0.16 * z))
        part.add([root, root + tip * h * 0.5 + across * w, root + tip * h, root + tip * h * 0.5 - across * w], [d] * 4, [paint] * 4, [(0, 1, 2, 3)])
    g.sphere_normals(part, (0, 0, 0), (0.5, 0.5, 0.45), up=0.15)
    g.to_object('shrub', part, m)
    save('shrub')


# ------------------------------------------------------------------ water ---

def gorge_water():
    m = g.reset()
    xs, zs = growing(-6, 16, 0.55, 12, 1.36), growing(-31, 30, 0.55, 12, 1.36)
    part, index = Part(), {}

    def vertex(i, j):
        if (i, j) not in index:
            x, z = xs[i], zs[j]
            d = gorge.shore(x, z)
            paint = c.WATER_PALE.blend(c.WATER_DEEP, smooth(-0.2, -1.8, d))
            # A tower's reflection lies in the water on the camera's side of it.
            shade = 0.0
            for t in gorge.TOWERS + gorge.PEAKS:
                reach = t.outside(x, z)
                if z > t.bz:
                    shade = max(shade, smooth(5.5, 0.5, reach))
            paint = paint.blend(c.WATER_DARK, 0.75 * shade)
            index[i, j] = len(part.v)
            # Shade red carries how near the bank is, for the pale line there.
            paint = Paint(paint.sun, (smooth(-0.55, 0.0, d), shade, 0))
            part.add([at(x, gorge.WATER, z)], [UP], [paint], [])
        return index[i, j]

    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            corners = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            if min(gorge.shore(xs[a], zs[b]) for a, b in corners) < 0.4 and zs[j] > -31:
                part.f.append(tuple(vertex(a, b) for a, b in corners))
    g.to_object('water', part, m)

    f = gorge.PLAN['falls']
    sheet_, columns, rows = Part(), 10, 12
    for r in range(rows + 1):
        v = r / rows
        # Over the lip, then straight down, spreading.
        y = f['top'] + 0.1 - (f['top'] - gorge.WATER) * v ** 1.5
        z = f['z'] - 2.4 + 2.6 * math.sin(min(1, v * 2.2) * math.pi / 2)
        for i in range(columns + 1):
            u = i / columns - 0.5
            foam = smooth(0.75, 1.0, v) + 0.3 * abs(math.sin(i * 2.7))
            sheet_.add([at(f['x'] + u * f['width'] * (0.8 + 0.35 * v), y, z - 1.2 * u * u)], [Vector((0, -1, 0.3))],
                       [Paint(g.mix(g.rgb('#a5ded3'), (1, 1, 1), min(1, foam)), (0, 0, 1))], [])
    for r in range(rows):
        for i in range(columns):
            k = r * (columns + 1) + i
            sheet_.f.append((k, k + columns + 1, k + columns + 2, k + 1))
    g.to_object('falls', sheet_, m)
    save('gorge_water')


# --------------------------------------------------------------- woodwork ---

def lantern(size=1.0):
    p = Part()
    glow = c.LANTERN.lamp()
    p.join(g.lathe([(0.03, -0.2), (0.13, -0.15), (0.17, 0), (0.13, 0.15), (0.03, 0.2)], 8, [c.STRAW, glow, glow, c.STRAW], smooth=False))
    p.join(g.tube((0, 0, 0.19), (0, 0, 0.36), 0.012, 0.012, c.TIMBER_DARK, 4))
    p.join(g.tube((0, 0, -0.34), (0, 0, -0.19), 0.03, 0.012, c.STRAW, 5))
    return Part().join(p, Matrix.Scale(size, 4))


def rail(a, b, drop, paint=c.ROPE, bits=5, thick=0.032):
    """A slack rope between two points."""
    p = Part()
    spots = [a.lerp(b, i / bits) - UP * drop * 4 * (i / bits) * (1 - i / bits) for i in range(bits + 1)]
    for u, v in zip(spots, spots[1:]):
        p.join(g.tube(u, v, thick, thick, paint, 5))
    return p


def old_wood(rng):
    return c.WOOD_OLD.blend(c.WOOD_GREY, rng.random()).times(rng.uniform(0.9, 1.08))


def planking(points, width, rng, gap=0.40, crooked=1.0):
    """Uneven boards across a way through points (Blender space)."""
    p = Part()
    lengths = [(b - a).length for a, b in zip(points, points[1:])]
    total, s = sum(lengths), 0.2
    while s < total:
        left, k = s, 0
        while left > lengths[k] and k < len(lengths) - 1:
            left -= lengths[k]
            k += 1
        a, b = points[k], points[k + 1]
        spot = a.lerp(b, left / lengths[k])
        tilt = (rot('Z', rng.uniform(-6, 6) * crooked) @ rot('Y', rng.uniform(-3, 3) * crooked) @ rot('X', rng.uniform(-3, 3) * crooked))
        size = (width + rng.uniform(-0.12, 0.20) * crooked, gap * rng.uniform(0.80, 0.94), 0.075)
        p.join(g.box(size, old_wood(rng), 0.012), frame(spot, b - a) @ T((rng.uniform(-0.06, 0.06) * crooked, 0, -0.075 + rng.uniform(-0.012, 0.012))) @ tilt)
        s += gap
    return p


def foot_of(x, z, y):
    """How far down a post from here must go to stand on rock or earth."""
    while y > gorge.ground(x, z) - 0.2:
        if any(t.outside(x, z, y) < -0.15 and not gorge.carve(x, z, y) for t in gorge.TOWERS):
            return y
        y -= 0.2
    return y


def boardwalk(rng):
    p = Part()
    pts = gorge.WALK['points'][1:]
    for number, (a, b) in enumerate(gorge.pairs(pts)):
        u, v = at(a[0], a[2], a[1]), at(b[0], b[2], b[1])
        p.join(planking([u, v], gorge.WALK['width'], rng))
        run = (v - u).normalized()
        side = run.cross(UP).normalized()
        if side.y > 0 or abs(side.y) < 0.2:
            side = -side
        long_leg = (v - u).length > 4
        for s in (-0.55, 0.55):
            p.join(g.tube(u + side * s - UP * 0.17, v + side * s - UP * 0.17, 0.07, 0.07, c.WOOD_GREY, 6))
        if (v - u).length < 1.3:
            continue  # the level end of a ramp: its landing has the posts
        if not long_leg:
            # Posts at the corner of a landing.
            outer = -1 if (u.x + v.x) / 2 < gorge.MILL.tx else 1
            spots = [Vector((q.x + outer * (gorge.WALK_HALF - 0.13), q.y + dy, q.z)) for q, dy in ((u, -0.5), (v, 0.5))]
        else:
            count = max(2, round((v - u).length / 1.9))
            spots = [u.lerp(v, (i + 0.5) / count) + side * (gorge.WALK_HALF - 0.05) for i in range(count)]
        tops = []
        for i, q in enumerate(spots):
            lean = Vector((rng.uniform(-0.09, 0.09), rng.uniform(-0.07, 0.07), 0))
            top = q + UP * rng.uniform(0.72, 0.98) + lean
            low = foot_of(q.x, -q.y, q.z - 0.2)
            p.join(g.tube(Vector((q.x - lean.x, q.y - lean.y, low)), top, 0.085, 0.065, old_wood(rng), 6))
            if long_leg and q.z - low > 1.2:
                back = q - side * 1.25
                p.join(g.tube(q - UP * 1.1, back - UP * 0.15, 0.05, 0.05, c.WOOD_GREY, 5))
            tops.append(top - UP * 0.08)
            if long_leg and i % 3 == 1:
                p.join(lantern(0.85), T(top + UP * 0.02 + side * 0.20 - UP * 0.36))
                p.join(g.tube(top - UP * 0.05, top + side * 0.24, 0.025, 0.02, c.TIMBER_DARK, 5))
        for q, r in zip(tops, tops[1:]):
            p.join(rail(q, r, rng.uniform(0.08, 0.22)))
    return p


def high_bridge(rng):
    p = Part()
    f, t = gorge.BRIDGE['from'], gorge.BRIDGE['to']
    pts = [at(gorge.lerp(f[0], t[0], u), gorge.bridge_height(u), gorge.lerp(f[1], t[1], u)) for u in [i / 24 for i in range(25)]]
    half = gorge.BRIDGE['width'] / 2
    p.join(planking(pts, 2 * half - 0.05, rng, 0.36, 0.8))
    side = (pts[-1] - pts[0]).cross(UP).normalized()
    for s in (0.01 - half, half - 0.01):
        for u, v in zip(pts, pts[1:]):
            p.join(g.tube(u + side * s - UP * 0.05, v + side * s - UP * 0.05, 0.04, 0.04, c.ROPE, 5))
            p.join(g.tube(u + side * s + UP * 0.80, v + side * s + UP * 0.80, 0.035, 0.035, c.ROPE, 5))
        for u in pts[2:-2:2]:
            p.join(g.tube(u + side * s - UP * 0.05, u + side * s + UP * 0.80, 0.018, 0.018, c.ROPE, 4))
        for q in (pts[1], pts[-2]):
            p.join(g.box((0.24, 0.24, 1.75), c.HONEY, 0.03, taper=0.85), T(q + side * s * 1.12 - UP * 0.5))
            p.join(g.box((0.32, 0.32, 0.1), c.TILE, 0.02, taper=0.6), T(q + side * s * 1.12 + UP * 1.24))
    for i in (6, 12, 18):
        p.join(lantern(0.8), T(pts[i] - side * (half + 0.05) + UP * 0.48))
    return p


def footbridge(rng):
    """A small stone arch, its underside a half circle for the water to complete."""
    p = Part()
    f, t = gorge.FOOT['from'], gorge.FOOT['to']
    half = gorge.FOOT['width'] / 2
    length = math.hypot(t[0] - f[0], t[1] - f[1])
    place = frame(at(f[0], 0, f[1]), at(t[0], 0, t[1]) - at(f[0], 0, f[1])) @ rot('Z', 90)

    def top(u):
        return gorge.footbridge_height(u)

    n = 22
    mid, r = length / 2, 1.75
    for i in range(n):
        x0, x1 = length * i / n, length * (i + 1) / n
        h0, h1 = top(i / n), top((i + 1) / n)

        def under(x):
            k = 1 - ((x - mid) / r) ** 2
            return -0.9 + (1.72 * math.sqrt(k) if k > 0 else -0.4)
        tone = c.STONE.blend(c.LIME, 0.5 + 0.5 * math.sin(i * 5.1)).times(0.95 + 0.05 * math.sin(i * 9.7))
        p.join(prism([(x0, under(x0)), (x1, under(x1)), (x1, h1 - 0.04), (x0, h0 - 0.04)], -half, half, tone, 0.012), place)
        # A low kerb each side, and worn paving between.
        for s in (-1, 1):
            p.join(prism([(x0 + 0.015, h0 - 0.05), (x1 - 0.015, h1 - 0.05), (x1 - 0.015, h1 + 0.24), (x0 + 0.015, h0 + 0.24)], s * half - 0.12, s * half + 0.12,
                         c.LIME.blend(c.STONE, 0.5 + 0.5 * math.sin(i * 3.3 + s)), 0.025), place)
    for u in (0.02, 0.98):
        for s in (-1, 1):
            q = place @ Vector((length * u, s * half, top(u)))
            p.join(g.box((0.34, 0.34, 0.75), c.STONE, 0.04, taper=0.85), T(q - UP * 0.2))
            p.join(lantern(0.9), T(q + UP * 0.86))
    return p


def stones(rng):
    p = Part()
    s = gorge.STONES
    a, b = at(s['from'][0], 0, s['from'][1]), at(s['to'][0], 0, s['to'][1])
    n = 5
    for i in range(n + 1):
        q = a.lerp(b, (i + 0.3) / (n + 0.5)) + Vector((0, rng.uniform(-0.12, 0.12), 0))
        r = rng.uniform(0.50, 0.60)
        p.join(g.lathe([(r * 0.8, -1.2), (r * 1.05, -0.2), (r, 0.02), (r * 0.82, 0.07), (0, 0.075)], 9,
                       [c.LIME_DARK, c.LIME, c.LIME_WARM, c.LIME.edge()]), T(q) @ Matrix.Diagonal((1.12, 1.5, 1, 1)) @ rot('Z', rng.uniform(0, 90)))
    return p


def raft():
    """Tied bamboo with turned-up noses, moored at the island."""
    p = Part()
    for i in range(7):
        x = (i - 3) * 0.2
        p.join(g.tube((x, -1.7, 0), (x, 1.3, 0), 0.10, 0.10, c.BAMBOO if i % 2 else c.STRAW, 7))
        p.join(g.tube((x, 1.3, 0), (x * 0.9, 2.1, 0.32), 0.10, 0.07, c.BAMBOO if i % 2 else c.STRAW, 7))
    for y in (-1.2, 0, 1.1):
        p.join(g.box((1.5, 0.12, 0.08), c.WOOD_OLD, 0.015), T((0, y, 0.09)))
    p.join(g.lathe([(0.30, 0), (0.36, 0.3), (0.31, 0.32), (0.27, 0.06), (0, 0.06)], 10, [c.ROPE, c.ROPE.edge(), c.ROPE.times(0.7), c.ROPE.times(0.7)]), T((0.2, -0.6, 0.12)))
    p.join(g.tube((-0.45, -1.4, 0.1), (-0.75, -1.5, 1.7), 0.03, 0.03, c.WOOD_OLD, 5))
    p.join(lantern(1.0), T((-0.5, -1.5, 1.35)))
    return p


def slide(rng):
    p = Part()
    pts = [Vector((q.x, -q.y, q.z)) for q in gorge.slide_curve()]
    section = [(-0.62, 0.42), (-0.50, 0.08), (-0.22, -0.06), (0.22, -0.06), (0.50, 0.08), (0.62, 0.42)]
    rings = []
    for i, q in enumerate(pts):
        run = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        rings.append((frame(q, run), run))
    for i in range(len(pts) - 1):
        (ma, _), (mb, _) = rings[i], rings[i + 1]
        for k in range(len(section) - 1):
            (x0, z0), (x1, z1) = section[k], section[k + 1]
            quad = [ma @ Vector((x0, 0, z0)), ma @ Vector((x1, 0, z1)), mb @ Vector((x1, 0, z1)), mb @ Vector((x0, 0, z0))]
            n = (quad[1] - quad[0]).cross(quad[2] - quad[0]).normalized()
            if n.z < 0:
                n = -n
            worn = c.HONEY.edge(0.35) if k == 2 else c.HONEY.blend(c.TIMBER, 0.35 * (i % 2) + 0.2 * (k % 2))
            p.add(quad, [n] * 4, [worn] * 4, [(0, 1, 2, 3)])
        for s in (-1, 1):
            p.join(g.tube(ma @ Vector((s * 0.63, 0, 0.43)), mb @ Vector((s * 0.63, 0, 0.43)), 0.06, 0.06, c.TIMBER, 5))
    for i in range(5, len(pts) - 3, 6):
        q, m = pts[i], rings[i][0]
        for s in (-1, 1):
            top = m @ Vector((s * 0.5, 0, -0.02))
            foot = foot_of(top.x + s * 0.2, -top.y, top.z - 0.1)
            p.join(g.tube((top.x + s * 0.2, top.y, foot), top, 0.09, 0.07, old_wood(rng), 6))
        p.join(g.tube(m @ Vector((-0.6, 0, -0.12)), m @ Vector((0.6, 0, -0.12)), 0.06, 0.06, c.WOOD_GREY, 5))
    return p


def moon_gate(rng):
    """A ring of old stones before a grotto, with something glowing inside."""
    p = Part()
    gate = gorge.GATE
    y0 = 0.05
    ring = T(at(gate['x'], y0 + 1.28, gate['z']))
    n = 18
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 0.93) / n
        r0, r1 = 1.36, 1.98 + rng.uniform(-0.05, 0.07)
        outline = [(r0 * math.cos(a0), r0 * math.sin(a0)), (r1 * math.cos(a0), r1 * math.sin(a0)), (r1 * math.cos(a1), r1 * math.sin(a1)), (r0 * math.cos(a1), r0 * math.sin(a1))]
        d = 0.42 + rng.uniform(-0.03, 0.05)
        stone = c.LIME.blend(c.LIME_WARM, rng.random()).times(rng.uniform(0.9, 1.05))
        # Moss on the crown.
        p.join(prism(outline, -d, d, stone.blend(c.FUR, 0.6 * smooth(0.55, 0.95, math.sin(a0))), 0.04), ring)
    for x, h, lean in ((-2.5, 2.3, 5), (2.55, 1.7, -7)):
        p.join(g.box((0.62, 0.5, h), c.LIME.blend(c.LIME_DARK, 0.3), 0.06, taper=0.78), T(at(gate['x'] + x, -0.1, gate['z'] + 0.5)) @ rot('Y', lean) @ rot('Z', x * 9))
    for i in range(9):
        a = i * 2.4
        x, z = gate['x'] + 0.98 * math.cos(a), gate['back'] + 0.45 + 0.25 * math.sin(a)
        h = rng.uniform(0.5, 1.35)
        glow = c.CRYSTAL.times(rng.uniform(0.85, 1.05)).lamp()
        p.join(g.lathe([(0.10, 0), (0.15, h * 0.72), (0, h)], 6, [glow, c.CRYSTAL.edge(0.4).lamp()]), T(at(x, -0.05, z)) @ rot('Y', 16 * math.cos(a)) @ rot('X', -10))
    return p


def gorge_wood():
    m = g.reset()
    rng = g.seeded(23)
    for name, part in (('boardwalk', boardwalk(rng)), ('high bridge', high_bridge(rng)), ('footbridge', footbridge(rng)), ('stones', stones(rng)),
                       ('slide', slide(rng)), ('moon gate', moon_gate(rng)),
                       ('raft', Part().join(raft(), T(at(9.3, gorge.WATER + 0.05, 19.6)) @ rot('Z', 24)))):
        g.to_object(name, part, m)
    save('gorge_wood')


# -------------------------------------------------------------- buildings ---

def tiled_roof(half_w, half_d, rise, sweep, rows, rng, tile=c.TILE, light=c.TILE_LIGHT, cut=1.0):
    """A hipped roof that sweeps up at its corners, in overlapping rows of tiles. `cut` below 1 leaves it a skirt, for another storey to stand in."""
    p = Part()
    per_side = 8

    def ring(t):
        """Points round the roof at height fraction t: 0 the eaves, 1 the ridge."""
        t *= cut
        w = gorge.lerp(half_w, half_w - half_d * 0.92, t)
        d = gorge.lerp(half_d, 0.10, t)
        z = rise * t ** 1.45
        out = []
        for (ax, ay), (bx, by) in (((-w, -d), (w, -d)), ((w, -d), (w, d)), ((w, d), (-w, d)), ((-w, d), (-w, -d))):
            for i in range(per_side):
                u = i / per_side
                corner = abs(2 * u - 1) ** 3
                out.append(Vector((gorge.lerp(ax, bx, u), gorge.lerp(ay, by, u), z + sweep * corner * (1 - t) ** 2)))
        return out

    for r in range(rows):
        low, high = ring(r / rows), ring((r + 1.12) / rows if r < rows - 1 else 1)
        for i in range(4 * per_side):
            j = (i + 1) % (4 * per_side)
            lift = UP * 0.075
            quad = [low[i] + lift, low[j] + lift, high[j], high[i]]
            n = (quad[1] - quad[0]).cross(quad[3] - quad[0]).normalized()
            if n.z < 0:
                n = -n
            tone = tile.blend(light, rng.random()).times(rng.uniform(0.95, 1.04))
            p.add(quad, [n] * 4, [tone] * 4, [(0, 1, 2, 3)])
            out = Vector((n.x, n.y, 0)).normalized() if abs(n.x) + abs(n.y) > 1e-3 else UP
            p.add([low[i] - UP * 0.02, low[j] - UP * 0.02, quad[1], quad[0]], [out] * 4, [light.edge(0.2)] * 4, [(0, 1, 2, 3)])
    eaves = ring(0)
    p.add([v - UP * 0.02 for v in eaves], [-UP] * len(eaves), [c.TIMBER_DARK] * len(eaves), [tuple(range(len(eaves)))])
    if cut < 1:
        return p
    ridge = half_w - half_d * 0.92
    p.join(g.box((2 * ridge + 0.5, 0.24, 0.22), c.STRAW, 0.05), T((0, 0, rise - 0.04)))
    for s in (-1, 1):
        p.join(g.lock((s * (ridge + 0.2), 0, rise + 0.02), (s * (ridge + 0.5), 0, rise + 0.52), 0.13, c.STRAW))
    return p


def hut():
    """The one cottage on its rock. It opens like a doll's house: front and roof lift away when Chuck is inside."""
    m = g.reset()
    rng = g.seeded(6)
    plan = gorge.PLAN['hut']
    w, d, wall = plan['halfWidth'], plan['halfDepth'], 2.15
    left, right = plan['door']
    base, front, roof = Part(), Part(), Part()
    base.join(g.box((2 * w + 0.5, 2 * d + 0.5, 0.24), c.STONE, 0.05), T((0, 0, -0.16)))
    for i in range(11):
        base.join(g.box((2 * w - 0.1, 0.33, 0.03), c.HONEY.blend(c.TIMBER, rng.random() * 0.6), 0.008), T((0, -d + 0.2 + i * 0.35, 0.07)))
    base.join(g.box((2 * w, 0.18, wall), c.PLASTER, 0.02), T((0, d - 0.05, 0.06)))
    for s in (-1, 1):
        base.join(g.box((0.18, 2 * d, wall), c.PLASTER, 0.02), T((s * (w - 0.05), 0, 0.06)))
        base.join(g.box((0.26, 0.26, wall + 0.06), c.TIMBER, 0.03), T((s * w, d, 0)))
    # Low sills stay when the front goes, so the room still has an edge.
    for a, b in ((-w, left), (right, w)):
        front.join(g.box((b - a, 0.18, wall), c.PLASTER, 0.02), T(((a + b) / 2, -d + 0.05, 0.06)))
        base.join(g.box((b - a, 0.24, 0.26), c.TIMBER, 0.03), T(((a + b) / 2, -d + 0.05, 0.04)))
    front.join(g.box((right - left, 0.18, 0.42), c.PLASTER, 0.02), T(((left + right) / 2, -d + 0.05, wall - 0.36)))
    for x in (-w, w, left - 0.06, right + 0.06):
        front.join(g.box((0.2, 0.3, wall + 0.04), c.TIMBER, 0.03), T((x, -d + 0.02, 0.02)))
    front.join(g.box((2 * w + 0.2, 0.24, 0.2), c.TIMBER, 0.03), T((0, -d, wall - 0.1)))
    # The door stands open.
    base.join(g.box((0.10, 1.05, 1.62), c.DOOR, 0.03), T((left - 0.06, -d - 0.52, 0.06)) @ rot('Z', -18))
    # A round lit window with a flower box.
    lit = c.GLOW.lamp()
    front.join(g.lathe([(0, 0), (0.55, 0), (0.55, 0.09), (0.42, 0.11), (0.42, 0.06), (0, 0.06)], 16,
                       [c.TIMBER, c.TIMBER, c.TIMBER.edge(), c.TIMBER, lit]), T((1.15, -d - 0.03, 1.22)) @ rot('X', 90))
    for x in (-1, 1):
        front.join(g.box((0.05, 0.05, 0.84), c.TIMBER, 0), T((1.15 + x * 0.14, -d - 0.12, 0.80)))
        front.join(g.box((0.84, 0.05, 0.05), c.TIMBER, 0), T((1.15, -d - 0.12, 1.20 + x * 0.14)))
    front.join(g.box((1.3, 0.34, 0.2), c.TIMBER_DARK, 0.03), T((1.15, -d - 0.22, 0.42)))
    for i in range(7):
        front.join(g.ball(0.14, c.BUSH_TOP, 7, 5), T((0.62 + i * 0.18, -d - 0.22, 0.66)))
        front.join(g.ball(0.08, (c.FLOWER_PINK, c.CREAM, c.STRAW)[i % 3], 6, 4), T((0.62 + i * 0.18, -d - 0.32, 0.76 + 0.05 * (i % 2))))
    for x in (left - 0.35, right + 0.4):
        front.join(lantern(1.15), T((x, -d - 0.42, 1.55)))

    roof.join(tiled_roof(w + 0.75, d + 0.75, 1.75, 0.62, 7, rng), T((0, 0, wall + 0.02)))
    roof.join(g.box((0.5, 0.5, 1.5), c.STONE, 0.05, taper=0.88), T((1.25, 0.75, wall + 0.5)))
    roof.join(g.box((0.62, 0.62, 0.16), c.TIMBER_DARK, 0.03), T((1.25, 0.75, wall + 1.95)))

    # Inside: a rug where the letter waits, a bed, a table with a lamp, a shelf.
    base.join(g.lathe([(0.78, 0), (0.78, 0.02), (0.56, 0.024), (0.30, 0.028), (0, 0.03)], 20, [c.RED, c.RED, c.CREAM, c.TILE]), T((0.35, 0.05, 0.10)) @ Matrix.Diagonal((1.15, 0.85, 1, 1)))
    base.join(g.box((0.95, 1.7, 0.36), c.TIMBER, 0.04), T((1.72, 0.85, 0.08)))
    base.join(g.box((0.86, 1.2, 0.18), c.BLUE, 0.07), T((1.72, 0.62, 0.42)))
    base.join(g.box((0.7, 0.36, 0.16), c.CREAM, 0.06), T((1.72, 1.42, 0.44)))
    base.join(g.box((0.95, 0.12, 0.85), c.TIMBER_DARK, 0.04), T((1.72, 1.72, 0.08)))
    base.join(g.lathe([(0.08, 0), (0.08, 0.5), (0.42, 0.52), (0.42, 0.6), (0, 0.6)], 12, [c.TIMBER, c.TIMBER, c.HONEY, c.HONEY.edge()]), T((-1.72, 1.2, 0.08)))
    base.join(g.lathe([(0.12, 0), (0.14, 0.2), (0, 0.34)], 8, [lit, lit]), T((-1.72, 1.2, 0.68)))
    base.join(g.box((1.3, 0.24, 0.07), c.TIMBER, 0.015), T((-0.3, d - 0.24, 1.42)))
    for i in range(6):
        base.join(g.box((0.13, 0.17, 0.30 + 0.05 * (i % 3)), (c.RED, c.BLUE, c.STRAW, c.TILE, c.BLOSSOM, c.CREAM)[i], 0.012), T((-0.78 + i * 0.17, d - 0.24, 1.48)))
    for name, part in (('base', base), ('front', front), ('roof', roof)):
        g.to_object(name, part, m)
    save('hut')


def windmill():
    m = g.reset()
    rng = g.seeded(14)
    p = Part()
    n = 10
    p.join(g.lathe([(1.85, -0.3), (1.78, 0.5), (1.66, 0.7)], n, [c.STONE, c.STONE.edge()]))
    rows = 9
    for r in range(rows):
        z0, z1 = 0.7 + 3.7 * r / rows, 0.7 + 3.7 * (r + 1) / rows
        r0, r1 = 1.62 - 0.58 * r / rows, 1.62 - 0.58 * (r + 1) / rows
        p.join(g.lathe([(r0 + 0.05, z0), (r1 + 0.015, z1)], n, [c.PLASTER.blend(c.CREAM, rng.random() * 0.5).times(rng.uniform(0.96, 1.03))]))
    p.join(g.lathe([(1.22, 4.36), (1.32, 4.44), (1.22, 4.56)], n, [c.TIMBER, c.TIMBER]))
    p.join(g.lathe([(1.42, 4.5), (1.22, 4.95), (0.8, 5.55), (0.28, 6.05), (0.0, 6.3)], n, [c.TILE, c.TILE_LIGHT, c.TILE, c.TILE_LIGHT]))
    p.join(g.lathe([(0.0, 0), (0.09, 0.05), (0.05, 0.35), (0, 0.5)], 6, [c.STRAW, c.STRAW, c.STRAW]), T((0, 0, 6.2)))
    # Door and two round windows on the front.
    door = [(-0.46, 0), (0.46, 0)] + [(0.46 * math.cos(math.pi * i / 6), 1.15 + 0.42 * math.sin(math.pi * i / 6)) for i in range(7)]
    p.join(prism([(x * 1.25, z * 1.1) for x, z in door], -0.12, 0.3, c.TIMBER, 0.03), T((0, -1.62, 0.02)))
    p.join(prism(door, -0.18, 0.1, c.DOOR, 0.03), T((0, -1.62, 0.04)))
    for z, y in ((2.5, -1.36), (3.55, -1.18)):
        p.join(g.lathe([(0, 0), (0.30, 0), (0.30, 0.08), (0.21, 0.08), (0.21, 0.05), (0, 0.05)], 12,
                       [c.TIMBER, c.TIMBER, c.TIMBER, c.TIMBER, c.GLOW.lamp()]), T((0, y, z)) @ rot('X', 84))
    g.to_object('tower', p, m)

    s = Part()
    s.join(g.lathe([(0.0, 0), (0.30, 0.02), (0.24, 0.28), (0, 0.36)], 10, [c.TIMBER_DARK, c.HONEY, c.HONEY]), rot('X', 90))
    for k in range(4):
        blade = Part()
        blade.join(g.box((0.13, 0.11, 3.35), c.TIMBER, 0.02), T((0, -0.12, 0.1)))
        for i in range(8):
            blade.join(g.box((0.86, 0.05, 0.06), c.HONEY, 0), T((0.34, -0.13, 0.72 + i * 0.36)))
        for x in (0.10, 0.76):
            blade.join(g.box((0.05, 0.05, 2.6), c.HONEY, 0), T((x, -0.13, 0.70)))
        # Cloth over most of the frame, billowing a little.
        cloth = Part()
        for i in range(6):
            z0, z1 = 0.78 + i * 0.4, 0.78 + (i + 1) * 0.4
            bow = [0.05 * math.sin(math.pi * q / 6) for q in (i, i + 1)]
            tone = c.CREAM if i % 2 else c.CREAM.blend(c.BLOSSOM, 0.35)
            cloth.add([(0.08, -0.19 - bow[0], z0), (0.74, -0.19 - bow[0], z0), (0.74, -0.19 - bow[1], z1), (0.08, -0.19 - bow[1], z1)],
                      [(0, -1, 0.1)] * 4, [tone] * 4, [(0, 1, 2, 3)])
        blade.join(cloth)
        s.join(blade, rot('Y', k * 90 + 20))
    g.to_object('sails', s, m, location=(0, -1.5, 4.95))
    save('windmill')


# ----------------------------------------------------------------- plants ---

def canopy(clumps, seed, top, low, deep, leaf, per_area, core_rings=7):
    """Balls of big simple leaves: cheaper than the bushes, for trees seen from above."""
    rng = g.seeded(seed)
    part = Part()
    floor_z = min(p[2] - r for p, r in clumps)
    height = max(p[2] + r for p, r in clumps) - floor_z
    for number, (centre, radius) in enumerate(clumps):
        centre = Vector(centre)
        clump = Part()
        count = int(per_area * radius * radius)
        for i in range(count):
            z = 1 - 1.7 * (i + 0.5) / count
            a = i * 2.39996 + number
            s = math.sqrt(1 - z * z)
            d = Vector((s * math.cos(a), s * math.sin(a), z))
            root = centre + d * radius * 0.92
            if any(o != number and (root - Vector(p)).length < r * 0.85 for o, (p, r) in enumerate(clumps)):
                continue
            down = (Vector((0, 0, -1)) + d * d.z)
            down = down.normalized() if down.length > 0.4 else Vector((math.cos(a), math.sin(a), 0))
            tip = (Matrix.Rotation(rng.uniform(-1, 1), 3, d) @ down + d * rng.uniform(0.15, 0.5)).normalized()
            across = tip.cross(d).normalized()
            w, h = leaf * rng.uniform(0.42, 0.58), leaf * rng.uniform(0.9, 1.25)
            up = (root.z - floor_z) / height
            paint = deep.blend(low, smooth(0.05, 0.4, up)).blend(top, smooth(0.35, 0.95, 0.6 * up + 0.4 * d.z)).times(rng.uniform(0.94, 1.04))
            clump.add([root, root + tip * h * 0.45 + across * w, root + tip * h, root + tip * h * 0.45 - across * w], [d] * 4, [paint] * 4, [(0, 1, 2, 3)])
        g.sphere_normals(clump, centre, (radius,) * 3, up=0.12)
        part.join(clump)
        core = Part().join(g.ball(radius * 0.9, low, core_rings + 3, core_rings), T(centre))
        core.recolour(lambda p, n, paint: deep.blend(low, smooth(0, 0.5, (p.z - floor_z) / height)).blend(top, 0.6 * smooth(0.5, 1, n.z)))
        part.join(core)
    return part


ROUND_CLUMPS = [((0, 0, 3.5), 1.35), ((-1.05, -0.1, 2.9), 0.95), ((1.05, 0.1, 3.0), 0.98), ((0.1, -0.95, 2.8), 0.9), ((0, 0.95, 3.1), 0.9)]


def trunk():
    p = Part()
    p.join(g.tube((0, 0, -0.1), (0.08, 0, 1.4), 0.30, 0.20, c.BARK, 7))
    for x, y in ((-0.8, 0), (0.85, 0.1), (0.1, -0.8)):
        p.join(g.tube((0.08, 0, 1.3), (x, y, 2.6), 0.15, 0.08, c.BARK, 5))
    return p


def round_tree():
    m = g.reset()
    p = trunk()
    p.join(canopy(ROUND_CLUMPS, 5, c.BUSH_TOP, c.BUSH_LOW, c.BUSH_DEEP, 0.38, 88))
    g.to_object('round_tree', p, m)
    save('round_tree')


def blossom_tree():
    m = g.reset()
    p = trunk()
    p.join(canopy(ROUND_CLUMPS, 15, c.BLOSSOM_LIGHT, c.BLOSSOM, c.BLOSSOM.times(0.85), 0.27, 190))
    g.to_object('blossom_tree', p, m)
    save('blossom_tree')


def light_bush():
    """The approved bushes again at a fifth of the triangles, for a place with many of them."""
    m = g.reset()
    g.to_object('light_bush', canopy(mm.BUSH_CLUMPS, 8, c.BUSH_TOP, c.BUSH_LOW, c.BUSH_DEEP, 0.25, 165, 5), m)
    save('light_bush')


def light_gold():
    m = g.reset()
    g.to_object('light_gold', canopy(mm.GOLD_CLUMPS, 21, c.GOLD_TOP, c.GOLD_LOW, c.GOLD_DEEP, 0.23, 190, 5), m)
    save('light_gold')


def bamboo():
    """A leaning clump of canes with drooping sprays of leaves."""
    m = g.reset()
    rng = g.seeded(27)
    p = Part()
    for i in range(8):
        a = i * 2.39996
        r = 0.17 * math.sqrt(i + 0.3)
        out = Vector((math.cos(a), math.sin(a), 0))
        tall = rng.uniform(4.2, 6.4)
        spots = [out * (r + (0.25 + 0.95 * rng.random()) * (k / 4) ** 2.2) + UP * tall * k / 4 for k in range(5)]
        tone = c.BAMBOO.blend(c.STRAW, 0.35 * rng.random())
        for k, (u, v) in enumerate(zip(spots, spots[1:])):
            p.join(g.tube(u - UP * 0.02, v, 0.075 - 0.012 * k, 0.063 - 0.012 * k, tone.times(1.0 if k % 2 else 0.93), 5))
        for k in range(7):
            t = 0.42 + 0.58 * k / 6
            seg = min(3, int(t * 4))
            q = spots[seg].lerp(spots[seg + 1], t * 4 - seg)
            yaw = rng.uniform(0, 360)
            for j in range(4):
                leaf = [(0.0, 0), (0.085, 0.3), (0, 0.95), (-0.085, 0.3)]
                size = rng.uniform(0.75, 1.15)
                green = c.BAMBOO_LEAF.blend(c.FUR_DEEP, 0.55 * rng.random()).times(0.86 + 0.18 * t)
                p.join(g.card([(x * size * 1.5, y * size) for x, y in leaf], green.times(0.9), green,
                              T(q) @ rot('Z', yaw + (j - 1.5) * 42) @ rot('X', rng.uniform(-48, -8))))
    g.sphere_normals(p, (0, 0, 2.6), (1.5, 1.5, 3.4), up=0.1)
    g.to_object('bamboo', p, m)
    save('bamboo')


BUILDERS = {'gorge_land': gorge_land, 'gorge_rocks': gorge_rocks, 'gorge_far': gorge_far, 'gorge_water': gorge_water, 'gorge_wood': gorge_wood,
            'shrub': shrub, 'hut': hut, 'windmill': windmill, 'round_tree': round_tree, 'blossom_tree': blossom_tree, 'bamboo': bamboo, 'light_bush': light_bush, 'light_gold': light_gold}
