"""The gorge's shape: rock towers round a river, and every place Chuck can stand. No Blender objects here, only maths."""
import json
import math
import os

from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
PLAN = json.load(open(os.path.join(HERE, '..', '..', '..', 'src', 'world', 'gorge.json')))
WATER = PLAN['water']
WALK = PLAN['walk']
WALK_HALF = WALK['width'] / 2


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def rough(x, y, z=0.0):
    return noise.noise(Vector((x, y, z)))


def along(x, z, a, b):
    """(distance from the line a-b, how far along it) in plan view."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0.0, min(1.0, ((x - a[0]) * dx + (z - a[1]) * dz) / ((dx * dx + dz * dz) or 1)))
    return math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t


def pairs(points):
    return list(zip(points, points[1:]))


# ------------------------------------------------------------------ water ---

RIVER = pairs(PLAN['river'])


def shore(x, z):
    """Distance to the water's edge; negative in the water, positive on land and on the island."""
    d = min(s - lerp(a[2], b[2], t) for a, b in RIVER for s, t in [along(x, z, a, b)])
    d += 0.35 * rough(x * 0.4, z * 0.4, 5)
    island = PLAN['island']
    return max(d, island['radius'] - math.hypot(x - island['x'], z - island['z']))


def ground(x, z):
    """The low ground: nearly flat, dropping into the river."""
    y = 0.16 * rough(x * 0.16, z * 0.16, 6)
    away = smooth(26, 70, math.hypot(x, z - 2))
    y += away * 1.2 * rough(x * 0.05, z * 0.05, 9)
    return lerp(y, -1.5, smooth(0.25, -1.1, shore(x, z)))


# ----------------------------------------------------------------- towers ---

class Tower:
    """A limestone tower, as a radius for every height and direction."""

    def __init__(self, spec, walkable):
        self.name, self.height, self.seed, self.walkable = spec['name'], spec['height'], spec['seed'] * 7.3, walkable
        self.bx, self.bz, self.br = spec['base']
        self.tx, self.tz, self.tr = spec.get('top', (self.bx + spec.get('lean', 0), self.bz, 0))
        self.waist, self.rough = spec.get('waist', 0), spec.get('rough', 0.14 * self.br)

    def centre(self, y):
        h = max(0, min(1, y / self.height))
        return lerp(self.bx, self.tx, h), lerp(self.bz, self.tz, h)

    def radius(self, a, y):
        h = max(0.0, min(1.0, y / self.height))
        ca, sa = math.cos(a), math.sin(a)
        if self.walkable:
            r = lerp(self.br, self.tr, h) - self.waist * math.sin(math.pi * h)
            calm = 1 - 0.75 * smooth(0.86, 1, h)
        else:
            # Steep sides, a rounded crown, a skirt of scree.
            r = self.br * ((1 - h ** 2.5) ** 0.62 * 0.84 + 0.16 * (1 - h) ** 3)
            calm = 1 - 0.8 * smooth(0.8, 1, h)
        flute = rough(ca * 1.5 + self.seed, sa * 1.5, y * 0.07) * 1.5 + rough(ca * 4 + self.seed, sa * 4, y * 0.10)
        ledge = rough(ca * 1.2, sa * 1.2 + self.seed, y * 0.55) * 0.8
        return max(0.02, r + self.rough * calm * (flute + ledge))

    def outside(self, x, z, y=0.0):
        cx, cz = self.centre(y)
        return math.hypot(x - cx, z - cz) - self.radius(math.atan2(z - cz, x - cx), y)


TOWERS = [Tower(t, True) for t in PLAN['towers']]
PEAKS = [Tower(t, False) for t in PLAN['peaks']]
MILL, COTTAGE = TOWERS


def far_peaks():
    """Rows of peaks for the mist to fade: the same every build."""
    out = []
    # Behind the great falls (north.json), and so tall that they show over its cliffs.
    rows = [(-122, 9, 17, 38, 10), (-138, 11, 15, 46, 11.5), (-158, 13, 16, 58, 14)]
    for r, (z, count, gap, tall, wide) in enumerate(rows):
        for i in range(count):
            k = math.sin((i + 1) * 12.9898 + r * 78.233) * 43758.5453
            u, v = k - math.floor(k), (k * 7.13) - math.floor(k * 7.13)
            x = (i - (count - 1) / 2) * gap + (u - 0.5) * 9 + r * 3
            out.append({'name': f'far {r}.{i}', 'seed': 100 + r * 20 + i, 'height': tall * (0.55 + 0.5 * v), 'base': [x, z + (v - 0.5) * 8, wide * (0.62 + 0.45 * u)]})
    for i, (x, z, h, r) in enumerate([(-50, -24, 25, 9.5), (-56, 0, 20, 9), (-60, 24, 24, 10), (52, -22, 27, 10), (59, 28, 22, 9.5),
                                      (-30, 62, 20, 10), (4, 74, 24, 10), (36, 58, 17, 9), (-52, 46, 22, 10), (58, 40, 22, 10),
                                      (-50, -52, 34, 10), (-54, -80, 42, 11), (52, -50, 31, 10), (55, -78, 40, 11), (-39, -28, 22, 7), (41, -28, 20, 7)]):
        out.append({'name': f'side {i}', 'seed': 200 + i, 'height': h, 'base': [x, z, r]})
    return [Tower(t, False) for t in out]


# ------------------------------------------------------ where Chuck can go ---

LEGS = pairs(WALK['points'])
BRIDGE = PLAN['highBridge']
FOOT = PLAN['footbridge']
STONES = PLAN['stones']
BLOCKED_FEET = PLAN['slideFoot']


def bridge_height(t):
    """Level with each cliff top before it reaches the edge, or its end would be a step."""
    t = max(0.0, min(1.0, (t - 0.09) / 0.77))
    return lerp(BRIDGE['from'][2], BRIDGE['to'][2], t) - BRIDGE['sag'] * 4 * t * (1 - t)


def footbridge_height(t):
    return FOOT['rise'] * (0.5 - 0.5 * math.cos(2 * math.pi * t)) ** 0.8 + 0.1


def leg_ways(x, z):
    for a, b in LEGS:
        d, t = along(x, z, a, b)
        yield d - WALK_HALF, lerp(a[2], b[2], t)


# Behind this the valley lies hidden under the cliffs and the rope bridge: he could only fall into it.
VALLEY_NORTH = -8.2


def bounds(x, z):
    b = PLAN['bounds']
    return max(b['west'] - x, x - b['east'], b['north'] - z, z - b['south'])


def low(x, z):
    """The valley floor: negative where he can walk."""
    d = max(bounds(x, z), VALLEY_NORTH - z, 0.35 - shore(x, z))
    for tower in TOWERS + PEAKS:
        if abs(x - tower.bx) < tower.br + 3 and abs(z - tower.bz) < tower.br + 3:
            d = max(d, 0.4 - tower.outside(x, z))
    for a, b in LEGS[1:]:
        s, t = along(x, z, a, b)
        if lerp(a[2], b[2], t) > 0.45:
            d = max(d, WALK_HALF + 0.35 - s)
    s, _ = along(x, z, BLOCKED_FEET['from'], BLOCKED_FEET['to'])
    return max(d, BLOCKED_FEET['width'] / 2 - s)


def crossings(x, z):
    d = along(x, z, FOOT['from'], FOOT['to'])[0] - FOOT['width'] / 2 + 0.2
    return min(d, along(x, z, STONES['from'], STONES['to'])[0] - STONES['width'] / 2)


def cap_edge(tower, x, z):
    """Negative on top of a tower."""
    return math.hypot(x - tower.tx, z - tower.tz) - tower.radius(math.atan2(z - tower.tz, x - tower.tx), tower.height)


def high(x, z):
    d = min(s for s, _ in leg_ways(x, z))
    d = min(d, along(x, z, BRIDGE['from'], BRIDGE['to'])[0] - BRIDGE['width'] / 2 + 0.1)
    return min([d] + [cap_edge(t, x, z) + 0.45 for t in TOWERS])


def walkable(x, z):
    """Negative wherever Chuck may stand, on any level: no two levels lie over each other."""
    return min(low(x, z), crossings(x, z), high(x, z))


def cap_height(tower, x, z):
    return tower.height + 0.10 * rough(x * 0.3, z * 0.3, tower.seed) * smooth(0, -1.2, cap_edge(tower, x, z))


# ------------------------------------------------------------------ paths ---

def ribbon(ways, clearings=()):
    """A ragged-edged distance to a set of paths; negative on them."""
    def distance(x, z):
        d = 1e9
        for points, half in ways:
            for a, b in pairs(points):
                s = along(x, z, a, b)[0] - half
                h = max(0.9 - abs(d - s), 0) / 0.9
                d = min(d, s) - h * h * 0.9 * 0.25
        for p in clearings:
            d = min(d, math.hypot(x - p['x'], z - p['z']) - p['radius'])
        return min(d, 6) + 0.30 * rough(x * 0.55, z * 0.55, 3.1) + 0.10 * rough(x * 1.9, z * 1.9, 8.0)
    return distance


low_paths = ribbon([(p['points'], p['width'] / 2) for p in PLAN['paths']], PLAN['clearings'])


def top_paths(tower):
    top = PLAN['tops'][tower.name]
    ways = [(top['points'], top['width'] / 2)]
    if 'branch' in top:
        ways.append((top['branch'], top['width'] / 2))
    if 'mouth' in top:
        # Out over the edge where a slide begins: no turf may hang into it.
        ways.append((top['mouth'], 1.05))
    return ribbon(ways)


def carve(x, z, y):
    """True where rock would stand in the way of someone on the boardwalk."""
    for a, b in LEGS:
        s, t = along(x, z, a, b)
        if s < WALK_HALF + 0.34 and y > lerp(a[2], b[2], t) - 0.35:
            return True
    return False


def slide_curve(steps=48, points=PLAN['slide']):
    """Points down the slide, a smooth curve through the plan's points."""
    p = [Vector(q) for q in points]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    out = []
    spans = len(p) - 3
    for i in range(steps + 1):
        u = i / steps * spans
        k = min(int(u), spans - 1)
        t = u - k
        a, b, c, d = p[k:k + 4]
        out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out
