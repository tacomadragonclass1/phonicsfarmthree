"""The land of the great falls, behind the village: its shape and every place Chuck can stand. No Blender objects here, only maths."""
import json
import math
import os

from mathutils import Vector, noise

import gorge
from gorge import Tower, along, cap_edge, lerp, pairs, smooth

PLAN = json.load(open(os.path.join(gorge.HERE, '..', '..', '..', 'src', 'world', 'north.json')))
SEAM = PLAN['seam']
PEAKS = [Tower(t, False) for t in PLAN['peaks']]
MESAS = [Tower(t, True) for t in PLAN['mesas']]
BASINS = [tuple(b) for b in PLAN['basins']]
POOL = tuple(PLAN['pool'])
WAYS = PLAN['ways']
OVERHEAD = ('stair 1', 'stair 2', 'stair 3', 'planks', 'sky bridge')
RED_GATE, MOON_GATE = PLAN['redGate'], PLAN['moonGate']


def rim(b, a):
    """A basin's radius in one direction: scalloped, no two alike."""
    x, z, r, _ = b
    return r * (1 + 0.13 * noise.noise(Vector((math.cos(a) * 1.3 + x, math.sin(a) * 1.3 + z, 2))) + 0.035 * math.sin(a * 7 + x))


def inside(b, x, z):
    d = math.hypot(x - b[0], z - b[1])
    return d - rim(b, math.atan2(z - b[1], x - b[0]))


def river(z):
    return -1 + 0.8 * math.sin((z + 31) * 0.16)


def wet(x, z):
    """Distance to the nearest water; negative in it."""
    d = min(inside(b, x, z) for b in BASINS + [POOL])
    return min(d, abs(x - river(z)) - 2.9 + 0.4 * gorge.rough(x * 0.4, z * 0.4)) if -47 < z < -30.8 else d


def ground(x, z):
    y = lerp(0.75, 3.75, smooth(-42, -69, z)) + 0.22 * gorge.rough(x * 0.16, z * 0.16, 6) + 2.2 * smooth(18, 30, abs(x))
    y = lerp(y, y - 1.7, smooth(0.35, -0.7, wet(x, z)))
    # One land with the village's where they meet.
    return lerp(y, gorge.ground(x, z), smooth(-36, SEAM - 0.4, z))


def way_points(name, step=0.6):
    """Points along a way, sagging where it is a rope bridge."""
    way = WAYS[name]
    out = [tuple(way['points'][0])]
    for a, b in pairs(way['points']):
        n = max(1, round(math.dist(a[:2], b[:2]) / step)) if way.get('sag') else 1
        for i in range(1, n + 1):
            t = i / n
            out.append((lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t) - way.get('sag', 0) * 4 * t * (1 - t)))
    return out


def walked(name):
    """The same, run on level onto each rock top it comes to: the ragged edge of one would be a step."""
    points = way_points(name)
    out = list(points)
    for end, i, j in ((0, 0, 1), (len(points) + 1, -1, -2)):
        (x, z, y), (u, v, _) = points[i], points[j]
        if any(cap_edge(t, x, z) < 1 for t in MESAS + gorge.TOWERS):
            gone = math.dist((x, z), (u, v))
            out.insert(end, (x + 1.2 * (x - u) / gone, z + 1.2 * (z - v) / gone, y))
    return out


WALKED = {name: pairs(walked(name)) for name in WAYS}


SLIDE = gorge.slide_curve(60, PLAN['slide'])
# Where the slide is too low to walk under, but for its last step.
LOW_SLIDE = [q for q in SLIDE if q.z < ground(q.x, q.y) + 2.3 and (q - SLIDE[-1]).length > 1.9]


def under_slide(x, z):
    return min(math.hypot(x - q.x, z - q.y) for q in LOW_SLIDE) - 1.0


def off_way(name, x, z):
    return min(along(x, z, a, b)[0] for a, b in WALKED[name]) - WAYS[name]['half']


def on_top(tower, x, z):
    """Negative on a rock's top; its rim leaves room for the ways that climb to it."""
    d = cap_edge(tower, x, z) + 0.45
    beside = min(off_way(name, x, z) for name in ('bridge',) + OVERHEAD)
    # A cliff may stand in its back.
    d = max(d, 0.6 - min(t.outside(x, z, tower.height) for t in PEAKS))
    return max(d, min(d + 0.65, 1.0 - beside))




def low(x, z):
    """The meadows either side of the pools: negative where he can walk."""
    b = PLAN['bounds']
    d = max(b['west'] - x, x - b['east'], b['north'] - z, z - b['south'], 0.75 - wet(x, z))
    # Under the sky bridge and beyond it nobody goes: no two levels may lie over each other.
    if x > 0:
        d = max(d, -68.6 - z)
    d = max(d, -under_slide(x, z))
    # Nor behind what would hide him from the camera: west, east, north and south edges of each.
    for west, east, top, bottom in PLAN['nooks']:
        d = max(d, min(x - west, east - x, z - top, bottom - z))
    # Nor into the corners behind the rocks, where the camera could not follow.
    d = max(d, -82 - z, -20.5 - x if z < -66 else -23.5 - x)
    for t in PEAKS + MESAS:
        if abs(x - t.bx) < t.br + 3 and abs(z - t.bz) < t.br + 3:
            d = max(d, 0.4 - t.outside(x, z))
    for name in OVERHEAD:
        # The foot of the last stair is in the meadow.
        if name != 'stair 3' or x < -10.6:
            d = max(d, 0.35 - off_way(name, x, z))
    x0, _, z0 = PLAN['pavilion']
    return max(d, 2.75 - math.hypot(x - x0, z - z0))


def walkable(x, z):
    d = min([low(x, z)] + [off_way(name, x, z) for name in WAYS] + [on_top(t, x, z) for t in MESAS] + [math.hypot(x - a, z - b) - r for a, b, r, _ in PLAN['discs']])
    if z > -40:
        # Only the bridge goes back to the village.
        d = max(d, min(off_way('bridge', x, z), low(x, z), on_top(MESAS[0], x, z)))
    return max(d, shut(x, z))


def shut(x, z):
    """The posts of the two gates, and the cave's sides."""
    d = -1e9
    # And the brow of the hill beside the gate, or he could go round it.
    if -17.2 < z < RED_GATE['z'] + 0.5 and abs(x - RED_GATE['x']) < 9:
        d = abs(x - RED_GATE['x']) - 1.25
    if z < MOON_GATE['z'] + 0.6 and abs(x) < 6:
        d = max(d, abs(x - MOON_GATE['x']) - MOON_GATE['width'] / 2 + 0.35)
    return d


def carve(x, z, y):
    """No rock in the cave behind the falls, nor where someone climbs."""
    for name in OVERHEAD:
        for a, b in WALKED[name]:
            d, t = along(x, z, a, b)
            if d < WAYS[name]['half'] + 0.35 and -0.12 < y - lerp(a[2], b[2], t) < 2.4:
                return True
    if any(math.hypot(x - q.x, z - q.y) < 1.1 and 0.05 < y - q.z < 2 for q in SLIDE):
        return True
    return abs(x - MOON_GATE['x']) < 2.3 and z > -88.2 and y < MOON_GATE['y'] + 3.6


low_paths = gorge.ribbon([(p['points'], p['width'] / 2) for p in PLAN['paths']], PLAN['clearings'])
