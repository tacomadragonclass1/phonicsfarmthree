"""Models of the great falls behind the village: land, cliffs, pools, woodwork, the tree, the pagoda and both gates. Its shape is north.py."""
import math

from mathutils import Matrix, Vector, noise

import gorge
import gorge_models as gm
import gouache as g
import make_models as mm
import north
import palette as c
from gorge import lerp
from gorge_models import UP, at, frame, lantern, planking, rail, tiled_roof, tower_mesh
from gouache import Paint, Part
from make_models import T, prism, rot, smooth

PLAN, PEAKS, MESAS, BASINS, POOL = north.PLAN, north.PEAKS, north.MESAS, north.BASINS, north.POOL
rim, inside, river = north.rim, north.inside, north.river
RIVER_Y = 0.35
CREAM = Paint('#f6ead0', '#c8ab8a')
CREAM_WARM = Paint('#eccb98', '#b98a62')
CREAM_WET = Paint('#c9b38d', '#8f7c66')
RED = Paint('#d8432f', '#93302c')
RED_DEEP = Paint('#a93227', '#702523')
AQUA_PALE = '#b6f0e2'
AQUA = '#46c6bd'
AQUA_DEEP = '#1f969c'


class Bowl:
    xs = gm.growing(-28, 28, 0.75, 9)
    zs = [z for z in gm.growing(-89.5, north.SEAM, 0.75, 8) if z <= north.SEAM + 0.01]
    distance = staticmethod(north.low_paths)
    height = staticmethod(north.ground)
    lip_step = 0.17

    @staticmethod
    def edge(x, z):
        """None under the pools, nor deep under the rocks; but where a rock opens for the camera there is earth to be seen."""
        return max(max(-7.5 - t.outside(x, z) for t in PEAKS + MESAS), -0.5 - min(inside(b, x, z) for b in BASINS + [POOL]))

    @staticmethod
    def paint(x, z):
        p = mm.grass_paint(x, z)
        foot = min(t.outside(x, z) for t in PEAKS + MESAS)
        p = p.blend(c.FUR, 0.7 * smooth(2.4, 0.2, foot))
        wet = north.wet(x, z)
        return p.blend(c.SAND, 0.75 * smooth(0.9, 0.2, wet)).blend(c.WATER_DARK, smooth(-0.1, -0.8, wet))

    @staticmethod
    def has_lip(p):
        return abs(p.x) < 26 and p.y < 82 and Bowl.edge(p.x, -p.y) < -0.3


def mesa_top(tower, spec):
    gorge.PLAN['tops'][tower.name] = {'width': 1.5, 'points': spec['path'], **({'mouth': spec['mouth']} if 'mouth' in spec else {})}
    return gm.top_land(tower)


def floor():
    """What he walks on: smooth, at every level."""
    b = PLAN['bounds']
    xs = [b['west'] - 2 + 0.5 * i for i in range(int((b['east'] - b['west'] + 4) / 0.5) + 1)]
    zs = [b['north'] + 0.5 * i for i in range(int((b['south'] - b['north'] + 3) / 0.5) + 1)]
    # Wide of where he goes: trees and bushes find their footing on it too.
    part = gm.sheet(xs, zs, lambda x, z: north.wet(x, z) > 0.1 and all(t.outside(x, z) > -0.6 for t in PEAKS + MESAS) and all(north.off_way(n, x, z) > -0.1 for n in north.OVERHEAD if n != 'stair 3' or x < -10.4),
                    lambda x, z: north.ground(x, z) + 0.09 * smooth(0, 0.3, north.low_paths(x, z)))
    for tower in MESAS:
        grid = [-7 + 0.5 * i for i in range(29)]
        part.join(gm.sheet([tower.tx + v for v in grid], [tower.tz + v for v in grid],
                           lambda x, z: north.on_top(tower, x, z) < 0.3,
                           lambda x, z: gorge.cap_height(tower, x, z) + 0.08))
    for name, way in north.WAYS.items():
        part.join(gm.deck(north.walked(name), way['half'] + 0.25))
    for x, z, r, y in PLAN['discs']:
        ring = [at(x + (r + 0.3) * math.cos(a), y, z - (r + 0.3) * math.sin(a)) for a in [2 * math.pi * i / 20 for i in range(20)]]
        part.add(ring, [UP] * 20, [gm.PLAIN] * 20, [tuple(range(20))])
    return part


def north_land():
    m = g.reset()
    whole = [Part(), Part(), Part()]
    for land in [Bowl] + [mesa_top(t, s) for t, s in zip(MESAS, PLAN['mesas'])]:
        for all_of, one in zip(whole, mm.ground_parts(land)):
            all_of.join(one)
    for name, part in zip(('path', 'grass_base', 'grass_rim'), whole):
        g.to_object(name, part, m)
    g.to_object('floor', floor(), m)
    # Beginning on the last line of the village's own fence, so the two are one.
    edge = gorge.PLAN['bounds']
    g.to_object('walls', gm.walls({'west': edge['west'], 'east': edge['east'], 'north': -88, 'south': edge['north'] - 2}, gm.everywhere, 23), m)
    gm.save('north_land')


# ------------------------------------------------------------------ rocks ---

def stone_paint(p, n, seed):
    return gm.rock_paint(p, n, seed)


def keyhole(rng):
    """A natural arch the bridge runs into: dark for a breath, and then the whole bowl at once."""
    part, seeds = Part(), Part()
    cx, y0, cz = -13.4, 11.2, -42.2
    nu, nv = 40, 22
    grid = []
    for i in range(nu + 1):
        t = i / nu
        a = math.pi * (1.08 - 1.16 * t)
        mid = Vector((cx + 3.55 * math.cos(a), -cz, y0 + 0.4 + 4.6 * math.sin(a)))
        out = Vector((math.cos(a), 0, math.sin(a)))
        foot = 1 + 0.45 * abs(math.cos(a)) ** 3
        row = []
        for j in range(nv):
            b = 2 * math.pi * j / nv
            bump = 1 + 0.26 * noise.noise(Vector((mid.x * 0.3 + math.cos(b), mid.z * 0.3 + math.sin(b) * 1.1, 7))) + 0.12 * noise.noise(Vector((mid.x + 2 * math.cos(b), mid.z, 2 * math.sin(b))))
            thick = (1.45 + (0.9 * max(0, math.sin(a)) if math.cos(b) > 0 else 0)) * foot
            row.append(mid + out * math.cos(b) * thick * bump + Vector((0, 1, 0)) * math.sin(b) * 2.7 * bump)
        grid.append(row)
    for i in range(nu):
        for j in range(nv):
            k = (j + 1) % nv
            q = [grid[i][j], grid[i + 1][j], grid[i + 1][k], grid[i][k]]
            n = (q[2] - q[0]).cross(q[3] - q[1]).normalized()
            centre = (sum(grid[i], Vector()) + sum(grid[i + 1], Vector())) / (2 * nv)
            mid = sum(q, Vector()) / 4
            if n.dot(mid - centre) < 0:
                n = -n
            part.add(q, [n] * 4, [stone_paint(v, n, 4.0) for v in q], [(0, 1, 2, 3)])
            if n.z > 0.15 and rng.random() < 0.5:
                size = rng.uniform(0.6, 1.2)
                fur = c.FUR.blend(c.FUR_LIGHT, rng.random() * 0.6)
                seeds.add([mid, mid + Vector((size, 0, 0)), mid + Vector((0, 0.01, 0))], [n] * 3, [fur] * 3, [(0, 1, 2)])
    return part, seeds


def lip_stones(rng):
    """The jaws the great falls pour through, the ledges they break on, and wet stones at the foot."""
    f = PLAN['falls']
    p = Part()
    spots = [(-7.6, 33.5, -90.5, 2.6, 2.8, 4.2), (7.8, 32.5, -90.3, 2.8, 2.8, 4.0), (-5.0, 37.6, -92.5, 3.2, 2.6, 2.3), (5.2, 37.2, -92.5, 3.4, 2.6, 2.2), (0.4, 39.2, -93.5, 4.4, 2.6, 2.0),
             (-1.6, 34.3, -91.0, 1.2, 1.3, 1.5), (3.0, 34.0, -91.2, 0.9, 1.1, 1.1),
             (-6.8, 18.4, -86.4, 2.3, 2.0, 2.8), (6.6, 14.5, -85.4, 2.6, 2.0, 2.4), (-3.6, 20.6, -86.9, 1.9, 1.5, 0.9), (4.0, 16.4, -86.0, 2.0, 1.5, 0.9),
             (-7.8, 5.0, -83.0, 2.4, 2.0, 2.6), (7.8, 5.0, -82.8, 2.2, 2.0, 2.2), (4.6, 4.2, -81.2, 1.2, 0.9, 1.0), (6.2, 4.2, -80.2, 1.2, 1.0, 1.1), (-5.2, 4.2, -81.4, 1.1, 0.9, 1.0), (-6.8, 4.1, -80.0, 0.8, 0.7, 0.7),
             (-3.7, 5.2, -85.6, 1.6, 1.9, 2.4), (3.7, 5.2, -85.6, 1.6, 1.9, 2.4), (-2.4, 8.6, -85.9, 1.9, 1.7, 1.3), (2.4, 8.7, -85.9, 1.9, 1.7, 1.3), (0, 9.4, -86.2, 2.2, 1.7, 1.3)]
    for i, (x, y, z, sx, sy, sz) in enumerate(spots):
        stone = mm.boulder(rng, (sx, sy, sz), 28, 0)
        place = T(at(f['x'] + x, y, z)) @ rot('Z', rng.uniform(-30, 30)) @ rot('Y', rng.uniform(-12, 12))
        base = c.LIME.blend(c.LIME_DARK, 0.3 + 0.4 * rng.random()).blend(c.LIME_WARM, rng.random() * 0.4)
        for half in (stone, Part().join(stone, Matrix.Diagonal((1, 1, -0.8, 1)))):
            part = Part().join(half, place)
            part.recolour(lambda v, n, _: base.times(0.86 + 0.18 * max(0, n.z) + 0.06 * math.sin(n.x * 9 + n.y * 7)).blend(c.FUR, 0.9 * smooth(0.36, 0.62, n.z)))
            p.join(part)
    # The cave behind the water, dark at its end, with great stones to close it round the ring.
    dark = Paint('#2c4a52', '#213c44')
    arch = [(3.4, -0.6)] + [(3.4 * math.cos(math.pi * i / 14), 1.6 + 2.9 * math.sin(math.pi * i / 14)) for i in range(15)] + [(-3.4, -0.6)]
    p.join(prism(arch, -0.1, 0.5, dark, 0), T(at(0, 4.2, -87.6)))
    return p


def terraces():
    """Rims of pale stone the water has built, each a cup spilling into the next."""
    p = Part()
    for b in BASINS + [POOL]:
        x0, z0, r0, y = b
        n = max(40, int(r0 * 13))
        deep = 1.9 if b is not POOL else 1.5
        # Up the outside, over the rounded lip, and down into the water.
        shape = [(0.75, -deep), (0.5, -deep * 0.6), (0.36, -0.5), (0.24, -0.14), (0.05, 0.03), (-0.2, 0.0), (-0.34, -0.3)]
        rows = []
        for k, (o, h) in enumerate(shape):
            row = []
            for i in range(n):
                a = 2 * math.pi * i / n
                rib = 0.09 * math.sin(i * 2.1) + 0.12 * noise.noise(Vector((i * 0.7, x0, k * 0.3)))
                r = rim(b, a) + o + (rib if 0 < k < 4 else 0)
                row.append(at(x0 + r * math.cos(a), y + h + 0.05 * noise.noise(Vector((i * 0.4, z0, 1))), z0 + r * math.sin(a)))
            rows.append(row)
        for k in range(len(rows) - 1):
            for i in range(n):
                j = (i + 1) % n
                q = [rows[k][i], rows[k][j], rows[k + 1][j], rows[k + 1][i]]
                nrm = (q[2] - q[0]).cross(q[3] - q[1]).normalized()
                mid = sum(q, Vector()) / 4
                if nrm.dot(Vector((mid.x - x0, mid.y + z0, 0.6 if k > 2 else 0))) < 0 and k < 4:
                    nrm = -nrm
                streak = 0.5 + 0.5 * math.sin(i * 1.7 + x0)
                tone = CREAM if k in (3, 4) else CREAM.blend(CREAM_WARM, 0.35 + 0.5 * streak) if k == 2 else CREAM_WARM.blend(CREAM_WET, 0.3 + 0.6 * streak) if k < 2 else CREAM_WET
                p.add(q, [nrm] * 4, [tone] * 4, [(0, 1, 2, 3)])
    return p


def north_rocks():
    m = g.reset()
    rng = g.seeded(31)
    for tower in MESAS + PEAKS:
        seeds = Part()
        fine = tower.walkable
        part = tower_mesh(tower, 56 if fine else 46, 0.5 if fine else 1.15, seeds, rng, 1.0 if fine else 0.42, ways=False, carve=north.carve)
        g.to_object(f'rock {tower.name}', part, m)
        g.to_object(f'seeds {tower.name}', seeds, m)
    arch, seeds = keyhole(rng)
    g.to_object('rock keyhole', arch, m)
    g.to_object('seeds keyhole', seeds, m)
    g.to_object('rock lip', lip_stones(rng), m)
    g.to_object('terraces', terraces(), m)
    gm.save('north_rocks')


# ------------------------------------------------------------------ water ---

def flow(points, width, columns, bulge=0.6, seed=0.0, spread=1.0):
    """Falling water down a line of points (x, y, z), foaming where it lands."""
    p = Part()
    rows = len(points) - 1
    for r, (x, y, z) in enumerate(points):
        v = r / rows
        for i in range(columns + 1):
            u = i / columns - 0.5
            foam = 0.25 + 0.5 * smooth(0.7, 1.0, v) + 0.4 * abs(noise.noise(Vector((i * 0.55, v * 1.5, seed))))
            w = width * lerp(1, spread, v)
            p.add([at(x + u * w, y, z - bulge * (2 * u) ** 2)], [Vector((0, -1, 0.3))],
                  [Paint(g.mix(g.rgb('#8fd8d2'), (1, 1, 1), min(1, foam)), (0, 0, 1))], [])
    for r in range(rows):
        for i in range(columns):
            k = r * (columns + 1) + i
            p.f.append((k, k + columns + 1, k + columns + 2, k + 1))
    return p


def disc(b):
    x0, z0, r0, y = b
    n, rings = max(28, int(r0 * 8)), max(5, int(r0 * 1.3))
    p = Part()
    for k in range(rings + 1):
        for i in range(n):
            a = 2 * math.pi * i / n
            t = k / rings
            r = max(0.01, (rim(b, a) - 0.12) * t)
            x, z = x0 + r * math.cos(a), z0 + r * math.sin(a)
            paint = Paint(AQUA_DEEP, AQUA_DEEP).blend(Paint(AQUA, AQUA), smooth(0.2, 0.65, t)).blend(Paint(AQUA_PALE, AQUA_PALE), smooth(0.6, 1, t))
            foam = 0
            if b is POOL:
                foam = smooth(6.5, 1.5, math.hypot((x - PLAN['falls']['x']) * 0.6, z + 82) + 1.2 * noise.noise(Vector((x * 0.7, z * 0.7, 0))))
            paint = paint.blend(Paint('#ffffff', '#ffffff'), 0.9 * foam)
            p.add([at(x, y - 0.1, z)], [UP], [Paint(paint.sun, (0.8 * smooth(0.8, 1, t), 0, 0))], [])
    for k in range(rings):
        for i in range(n):
            j = (i + 1) % n
            p.f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    return p


def north_water():
    m = g.reset()
    p = Part()
    for b in BASINS + [POOL]:
        p.join(disc(b))
    # Down to the old river.
    zs = [-47.5 + 0.55 * i for i in range(31)]
    grid = Part()
    for z in zs:
        for i in range(13):
            u = i / 6 - 1
            grid.add([at(river(z) + u * 3.4, RIVER_Y, z)], [UP], [Paint(Paint(AQUA, AQUA).blend(c.WATER_DEEP, smooth(-44, -33, z)).blend(c.WATER_PALE, smooth(0.6, 1, abs(u))).sun, (smooth(0.7, 0.9, abs(u)), 0, 0))], [])
    for r in range(len(zs) - 1):
        for i in range(12):
            k = r * 13 + i
            grid.f.append((k, k + 1, k + 14, k + 13))
    p.join(grid)
    g.to_object('water', p, m)
    f = PLAN['falls']
    falls = Part()
    # Out of the cleft, down to a ledge, a leap, a second ledge, and the long drop.
    line = [(34.2, -92.6), (34.0, -91.2), (33.2, -90.0), (31, -89.0), (27, -88.2), (22.2, -87.7), (21.2, -86.6), (20.4, -85.6), (18, -84.9), (14, -84.3), (10, -83.8), (7, -83.3), (4.9, -82.8), (3.9, -82.4)]
    fine = []
    for (y0, z0), (y1, z1) in zip(line, line[1:]):
        k = max(1, round(abs(y1 - y0) / 1.1))
        fine += [(f['x'], lerp(y0, y1, i / k), lerp(z0, z1, i / k)) for i in range(k)]
    fine.append((f['x'], line[-1][0], line[-1][1]))
    falls.join(flow(fine, f['width'], 34, 1.0, 1.0, 1.28))
    # Threads down the walls beside it.
    for i, (x, top, z0, bottom, z1, w) in enumerate([(-12.6, 30, -87, 3.4, -82.4, 1.5), (-9.6, 24, -88, 4, -83, 0.8), (12.4, 27, -87.4, 3.6, -82.8, 1.3), (-23.5, 21, -75.6, 3.6, -72.4, 1.1), (15.6, 18, -86, 3.6, -82.4, 0.7)]):
        pts = [(x, lerp(top, bottom, (k / 14) ** 1.25), lerp(z0, z1, min(1, k / 6))) for k in range(15)]
        falls.join(flow(pts, w, 5, 0.1, i * 3.0, 1.6))
    # Over the rims: always down the camera's side.
    rng = g.seeded(6)
    for b in BASINS + [POOL]:
        for s in range(3 if b is not POOL else 7):
            a = math.radians(90 + (s - (1 if b is not POOL else 3)) * (34 if b is not POOL else 19) + rng.uniform(-9, 9))
            r = rim(b, a)
            x, z = b[0] + r * math.cos(a), b[1] + r * math.sin(a)
            wide = rng.uniform(0.5, 1.3) * (1 if b is not POOL else 1.3)
            strip = flow([(0, 0.03, -0.35), (0, 0.075, 0.05), (0, -0.1, 0.34), (0, -0.55, 0.52), (0, -1.1, 0.68)], wide, 4, 0.05, s + b[0], 1.15)
            falls.join(strip, T(at(x, b[3], z)) @ Matrix.Rotation(math.pi / 2 - a, 4, 'Z'))
    # And the step into the village's river.
    falls.join(flow([(river(-31), RIVER_Y + 0.02, -31.4), (river(-31), RIVER_Y, -30.9), (river(-31), 0, -30.5), (river(-31), -0.6, -30.3)], 6.2, 12, 0.1, 5.0, 1.02))
    g.to_object('falls', falls, m)
    gm.save('north_water')


# --------------------------------------------------------- things built ------

def rope_bridge(name, rng, lanterns):
    p = Part()
    pts = [at(x, y, z) for x, z, y in north.way_points(name)]
    n = len(pts) - 1
    half = north.WAYS[name]['half'] + 0.1
    p.join(planking(pts, 2 * half - 0.05, rng, 0.38, 0.8))
    side = (pts[-1] - pts[0]).cross(UP).normalized()
    for s in (0.01 - half, half - 0.01):
        for u, v in zip(pts, pts[1:]):
            p.join(g.tube(u + side * s - UP * 0.05, v + side * s - UP * 0.05, 0.045, 0.045, c.ROPE, 5))
            p.join(g.tube(u + side * s + UP * 0.85, v + side * s + UP * 0.85, 0.04, 0.04, c.ROPE, 5))
        for u in pts[1:-1:2]:
            p.join(g.tube(u + side * s - UP * 0.05, u + side * s + UP * 0.85, 0.02, 0.02, c.ROPE, 4))
        for q in (pts[0], pts[-1]):
            p.join(g.box((0.3, 0.3, 2.1), RED, 0.03, taper=0.88), T(q + side * s * 1.14 - UP * 0.5))
            p.join(g.box((0.42, 0.42, 0.14), c.TILE, 0.02, taper=0.6), T(q + side * s * 1.14 + UP * 1.6))
    for i in range(lanterns):
        q = pts[int((i + 0.7) / lanterns * n)]
        for s in (-half - 0.06, half + 0.06):
            p.join(lantern(0.9), T(q + side * s + UP * 0.48))
    return p


def gate_frame(rng):
    """Vermilion, gold and tile, with a gold blossom over the way through. No letter on it: he would take that for one to be found."""
    p = Part()
    for s in (-1, 1):
        p.join(g.box((0.66, 0.66, 0.5), c.STONE, 0.06), T((s * 1.75, 0, -0.1)))
        p.join(g.tube((s * 1.75, 0, 0.3), (s * 1.75, 0, 4.0), 0.21, 0.18, RED, 12))
        p.join(g.lathe([(0.24, 0), (0.24, 0.2)], 12, [c.STRAW]), T((s * 1.75, 0, 3.1)))
        p.join(lantern(1.5), T((s * 2.45, 0, 2.75)))
        p.join(g.tube((s * 1.7, 0, 3.3), (s * 2.5, 0, 3.3), 0.05, 0.05, RED_DEEP, 6))
    p.join(g.box((4.7, 0.26, 0.34), RED, 0.04), T((0, 0, 2.82)))
    p.join(g.box((5.2, 0.3, 0.36), RED, 0.04), T((0, 0, 3.62)))
    p.join(Part().join(g.lathe([(0.0, 0), (0.62, 0), (0.68, 0.09), (0.62, 0.18), (0.5, 0.18), (0.45, 0.1), (0.0, 0.1)], 28, [c.STRAW, c.STRAW, c.STRAW.edge(0.4), c.STRAW, c.HONEY, RED_DEEP]), T((0, -0.14, 3.3)) @ rot('X', 90)))
    for i in range(5):
        a = math.pi / 2 + i * 2 * math.pi / 5
        p.join(g.ball(0.17, c.BLOSSOM, 10, 6, (1, 0.35, 1)), T((0.21 * math.cos(a), -0.29, 3.3 + 0.21 * math.sin(a))))
    p.join(g.ball(0.1, c.STRAW, 8, 6, (1, 0.6, 1)), T((0, -0.36, 3.3)))
    p.join(tiled_roof(3.2, 1.05, 0.95, 0.55, 5, rng), T((0, 0, 4.0)))
    return p


def red_gate():
    """The two leaves, each hung at its post, to swing away from him."""
    m = g.reset()
    for s, name in ((-1, 'doorL'), (1, 'doorR')):
        p = Part()
        for i in range(4):
            x = s * (0.2 + 0.385 * i) - s * 1.55
            p.join(g.box((0.36, 0.11, 2.6), RED.blend(RED_DEEP, 0.25 * (i % 2)), 0.015), T((x, 0, 0.12)))
            for z in (0.55, 1.2, 1.85, 2.45):
                p.join(g.ball(0.055, c.STRAW, 6, 4), T((x, -0.08, z)))
        for z in (0.35, 2.2):
            p.join(g.box((1.5, 0.07, 0.2), RED_DEEP, 0.01), T((s * -0.78, 0.08, z)))
        # A ring to knock with.
        for i in range(12):
            a, b = 2 * math.pi * i / 12, 2 * math.pi * (i + 1) / 12
            x = s * 0.2 - s * 1.55
            p.join(g.tube((x + 0.13 * math.cos(a), -0.12, 1.4 + 0.13 * math.sin(a)), (x + 0.13 * math.cos(b), -0.12, 1.4 + 0.13 * math.sin(b)), 0.025, 0.025, c.STRAW, 5))
        g.to_object(name, p, m, None, (s * 1.55, 0, 0))
    gm.save('red_gate')


def moon_gate(rng):
    """A ring of old stones before the cave behind the falls, with something glowing inside."""
    p = Part()
    gate = north.MOON_GATE
    y0 = gate['y']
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
        p.join(g.box((0.62, 0.5, h), c.LIME.blend(c.LIME_DARK, 0.3), 0.06, taper=0.78), T(at(gate['x'] + x, y0 - 0.4, gate['z'] + 0.5)) @ rot('Y', lean) @ rot('Z', x * 9))
    for i in range(9):
        a = i * 2.4
        x, z = gate['x'] + 0.98 * math.cos(a), gate['back'] + 0.45 + 0.25 * math.sin(a)
        h = rng.uniform(0.5, 1.35)
        glow = c.CRYSTAL.times(rng.uniform(0.85, 1.05)).lamp()
        p.join(g.lathe([(0.10, 0), (0.15, h * 0.72), (0, h)], 6, [glow, c.CRYSTAL.edge(0.4).lamp()]), T(at(x, y0 - 0.05, z)) @ rot('Y', 16 * math.cos(a)) @ rot('X', -10))
    return p


def steps(rng):
    p = Part()
    for number in (1, 2, 3):
        a, b = [at(x, y, z) for x, z, y in north.WAYS[f'stair {number}']['points']]
        n = round((a.z - b.z) / 0.2)
        along = Vector((b.x - a.x, b.y - a.y, 0))
        side = along.normalized().cross(UP)
        for i in range(n):
            t = (i + 0.5) / n
            q = a.lerp(b, t)
            q.z = lerp(a.z, b.z, (i + 1) / n)
            block = g.box((2.3 + rng.uniform(-0.1, 0.14), along.length / n * 1.25, 1.6), c.STONE.blend(c.LIME, rng.random()).times(rng.uniform(0.92, 1.04)), 0.03)
            p.join(block, frame(q - UP * 1.55, along) @ rot('Z', rng.uniform(-2, 2)))
        for sgn in (-1, 1):
            tops = []
            for t in (0.05, 0.5, 0.95):
                q = a.lerp(b, t) + side * 1.25 * sgn
                p.join(g.box((0.2, 0.2, 2.1), RED, 0.02, taper=0.9), T(q - UP * 1.0))
                p.join(g.box((0.28, 0.28, 0.1), c.STRAW, 0.02, taper=0.6), T(q + UP * 1.1))
                tops.append(q + UP * 0.9)
            for u, v in zip(tops, tops[1:]):
                p.join(rail(u, v, 0.12))
    return p


def pavilion(rng):
    """Annette's place by the water: red posts, a swept roof, lanterns."""
    p = Part()
    p.join(g.lathe([(2.7, 0), (2.7, 0.35), (2.5, 0.42), (0, 0.42)], 8, [c.STONE, c.STONE.edge(0.3), c.STONE]), rot('Z', 22.5))
    for x in (-1.6, 1.6):
        for y in (-1.6, 1.6):
            p.join(g.tube((x, y, 0.35), (x, y, 3.0), 0.13, 0.12, RED, 9))
            p.join(lantern(1.15), T((x * 1.28, y * 1.28, 2.45)))
    for y in (-1.6, 1.6):
        p.join(g.box((3.7, 0.18, 0.28), RED_DEEP, 0.03), T((0, y, 2.75)))
        p.join(Part().join(g.box((3.7, 0.18, 0.28), RED_DEEP, 0.03), rot('Z', 90)), T((y, 0, 2.75)))
    p.join(tiled_roof(2.75, 2.7, 1.0, 0.75, 5, rng, cut=0.62), T((0, 0, 3.0)))
    p.join(tiled_roof(1.35, 1.3, 1.2, 0.5, 5, rng), T((0, 0, 3.85)))
    p.join(g.ball(0.2, c.STRAW, 10, 6), T((0, 0, 5.2)))
    # A low table with a pot of tea.
    p.join(g.lathe([(0.5, 0), (0.6, 0.45), (0.62, 0.52), (0, 0.52)], 14, [c.TIMBER, c.HONEY, c.HONEY]), T((0.5, 0.5, 0.42)))
    p.join(g.ball(0.17, c.TILE_LIGHT, 10, 6), T((0.5, 0.5, 1.08)))
    return p


def pagoda(rng):
    p = Part()
    p.join(g.box((4.6, 4.6, 0.4), c.STONE, 0.06), T((0, 0, -0.05)))
    z, w = 0.35, 1.65
    for level in range(4):
        h = 1.9 - 0.18 * level
        p.join(g.box((2 * w - 0.4, 2 * w - 0.4, h), c.PLASTER, 0.02), T((0, 0, z)))
        for x in (-1, 1):
            for y in (-1, 1):
                p.join(g.tube((x * (w - 0.15), y * (w - 0.15), z), (x * (w - 0.15), y * (w - 0.15), z + h), 0.11, 0.1, RED, 8))
            p.join(g.box((0.62, 0.06, h * 0.55), c.GLOW.lamp(), 0.01), T((x * w * 0.42, -(w - 0.21), z + h * 0.22)))
            p.join(g.box((0.05, 0.09, h * 0.6), RED_DEEP, 0), T((x * w * 0.42, -(w - 0.21), z + h * 0.2)))
            p.join(lantern(0.8), T((x * (w + 0.62), -(w + 0.62), z + h - 0.25)))
        z += h
        last = level == 3
        p.join(tiled_roof(w + 0.85, w + 0.83, 1.5 if last else 0.95, 0.55, 5, rng, cut=1 if last else 0.5), T((0, 0, z - 0.05)))
        z += 0.36
        w -= 0.27
    z += 1.0
    for i in range(5):
        p.join(g.lathe([(0.0, 0), (0.26 - 0.04 * i, 0.08), (0.0, 0.2)], 10, [c.STRAW, c.STRAW]), T((0, 0, z + i * 0.2)))
    p.join(g.tube((0, 0, z - 0.3), (0, 0, z + 1.7), 0.05, 0.015, c.STRAW, 6))
    return p


def great_tree(rng):
    """The old blossom tree in the middle of the water: roots deep in its rock, lanterns in its boughs."""
    p = Part()
    bark, dark = c.BARK, c.BARK.times(0.8)

    def limb(points, r0, r1, sides=10):
        for k, (u, v) in enumerate(zip(points, points[1:])):
            n = len(points) - 1
            p.join(g.tube(u, v, lerp(r0, r1, k / n), lerp(r0, r1, (k + 1) / n), bark.blend(dark, 0.4 * (k % 2)), sides))

    trunk = [Vector(q) for q in ((0, 0, -0.3), (0.35, 0.1, 1.6), (0.1, 0.25, 3.4), (-0.7, 0.2, 5.2), (-1.1, 0, 6.6))]
    limb(trunk, 1.35, 0.8, 12)
    for i in range(11):
        a = i * 2 * math.pi / 11 + rng.uniform(-0.2, 0.2)
        d = Vector((math.cos(a), math.sin(a), 0))
        # Into the grass close by: he needs the rest of the rock to walk on.
        reach = rng.uniform(1.75, 2.15)
        limb([d * 0.6 + UP * 1.1, d * 1.25 + UP * 0.36, d * reach - UP * 0.12, d * (reach + 0.3) - UP * 0.45], 0.4, 0.14, 6)
    clumps, tips = [], []
    for i, (x, y, z, r) in enumerate([(-6.6, -0.6, 8.0, 2.3), (-4.4, 1.6, 9.6, 2.6), (-3.6, -2.4, 9.2, 2.3), (-1.2, 0.2, 11.6, 3.1), (1.8, -1.6, 10.2, 2.6), (2.6, 1.6, 10.8, 2.6), (4.9, 0.0, 9.0, 2.4), (6.6, -0.8, 7.4, 1.8), (0.2, -3.0, 8.8, 2.0), (-8.4, -0.4, 6.7, 1.5)]):
        end = Vector((x, y, z))
        root = trunk[3 if z < 9 else 4]
        knee = root.lerp(end, 0.55) + Vector((0, 0, -0.7))
        limb([root, knee, end], 0.42, 0.14, 7)
        clumps.append(((x, y, z), r))
        tips.append((end, r))
    p.join(gm.canopy(clumps, 41, Paint('#ffe0dc', '#ee9fb0'), Paint('#ffa9b8', '#dc7391'), Paint('#ee7f9c', '#b9557a'), 0.42, 52, 8))
    for i, (end, r) in enumerate(tips):
        for k in range(3):
            a = i * 1.7 + k * 2.1
            spot = end + Vector((math.cos(a) * r * 0.62, math.sin(a) * r * 0.62, -r * 0.62))
            drop = rng.uniform(0.7, 2.6)
            p.join(g.tube(spot, spot - UP * drop, 0.018, 0.018, c.STRAW, 4))
            p.join(lantern(rng.uniform(1.0, 1.7)), T(spot - UP * (drop + 0.3)))
    return p


def hop_stones(rng):
    """Pale round stones wherever a way goes over water, and boards up round the tree's rock."""
    p = Part()

    def stone(x, z, y, r):
        p.join(g.lathe([(r * 0.9, -1.1), (r, -0.1), (r * 0.86, 0), (0, 0.01)], 10, [CREAM_WET, CREAM, CREAM]), T(at(x, y - 0.02, z)) @ rot('Z', rng.uniform(0, 90)))

    for name in ('trail', 'low trail', 'hops', 'falls stones'):
        points = north.WAYS[name]['points']
        for a, b in gorge.pairs(points):
            n = max(1, round(math.dist(a[:2], b[:2]) / 1.75))
            for i in range(n):
                t = (i + 0.5) / n
                x, z = lerp(a[0], b[0], t), lerp(a[1], b[1], t)
                if north.wet(x, z) < 0.3:
                    stone(x, z, lerp(a[2], b[2], t), rng.uniform(0.86, 0.96))
    for x, z, r, y in PLAN['discs']:
        stone(x, z, y - 0.02, r + 0.15)
    p.join(g.box((2.9, 7.4, 0.9), c.STONE, 0.05), T(at(0, 3.36, -83.4)))
    centre = (MESAS[3].tx, MESAS[3].tz)
    for (a, b) in gorge.pairs(north.WAYS['planks']['points'][:-1]):
        u, v = at(a[0], a[2], a[1]), at(b[0], b[2], b[1])
        p.join(planking([u, v], 1.6, rng, 0.42, 0.7))
        q = u.lerp(v, 0.5)
        inner = Vector((centre[0], -centre[1], q.z)) - q
        p.join(g.tube(q - UP * 0.1, q + inner * 0.3 - UP * 1.5, 0.08, 0.08, c.WOOD_GREY, 5))
    return p


def north_wood():
    m = g.reset()
    rng = g.seeded(33)
    gate = north.RED_GATE
    px, pz = PLAN['pagoda']
    tree_at = MESAS[3]
    x, y, z = PLAN['pavilion']
    for name, part in (
        ('red gate', Part().join(gate_frame(rng), T(at(gate['x'], gate['y'] - 0.1, gate['z'])))),
        ('moon gate', moon_gate(rng)),
        ('bridge', rope_bridge('bridge', rng, 6)),
        ('sky bridge', rope_bridge('sky bridge', rng, 3)),
        ('stairs', steps(rng)),
        ('pavilion', Part().join(pavilion(rng), T(at(x, y - 0.1, z)) @ rot('Z', -20))),
        ('pagoda', Part().join(pagoda(rng), T(at(px, MESAS[4].height + 0.1, pz)) @ rot('Z', -14))),
        ('slide', gm.slide(rng, north.SLIDE, lambda x, z, y: north.ground(x, z) - 0.2)),
        ('tree', Part().join(great_tree(rng), T(at(tree_at.tx, 7.4, tree_at.tz)))),
        ('hops', hop_stones(rng)),
        ('raft', Part().join(gm.raft(), T(at(1.2, RIVER_Y + 0.05, -39.4)) @ rot('Z', 100))),
    ):
        g.to_object(name, part, m)
    gm.save('north_wood')


BUILDERS = {'north_land': north_land, 'north_rocks': north_rocks, 'north_water': north_water, 'north_wood': north_wood, 'red_gate': red_gate}
