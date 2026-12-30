"""The shape of the lake beyond the moon gate: its shore, its hill, its rocks, and where he can walk. Only maths."""
import json
import math
import os

import gorge
from gorge import along, lerp, rough, smooth

PLAN = json.load(open(os.path.join(gorge.HERE, '..', '..', '..', 'src', 'world', 'lake.json')))
WATER = PLAN['water']
PEAKS = [gorge.Tower(t, False) for t in PLAN['peaks']]
DAIS = PLAN['dais']
CROSS = PLAN['crossing']
paths = gorge.ribbon([(p['points'], p['width'] / 2) for p in PLAN['paths']], PLAN['clearings'])


def shore(x, z):
    """Distance to the water's edge; negative in the water."""
    k = PLAN['lake']
    d = (math.hypot((x - k['x']) / k['halfWidth'], (z - k['z']) / k['halfDepth']) - 1) * k['halfDepth']
    # No bays where the crossing begins.
    calm = smooth(3, 9, abs(x))
    return d + calm * 2.6 * rough(x * 0.10, z * 0.10, 15) + 0.35 * rough(x * 0.4, z * 0.4, 5)


def dry(x, z):
    """The meadow, and the hill over the lake."""
    h = PLAN['hill']
    y = 0.16 * rough(x * 0.16, z * 0.16, 6) + h['height'] * smooth(h['reach'], 2, math.hypot(x - h['x'], z - h['z']))
    return y + smooth(34, 80, math.hypot(x, z)) * 1.4 * rough(x * 0.05, z * 0.05, 9)


def ground(x, z):
    return lerp(dry(x, z), -1.5, smooth(0.25, -1.1, shore(x, z)))


def outside_rocks(x, z):
    return min(t.outside(x, z) for t in PEAKS)


def on_dais(x, z):
    """Negative on the open front of the giant's stone."""
    return max(math.hypot(x - DAIS['x'], z - DAIS['z']) - DAIS['radius'] + 0.5, -5.9 - z)


def on_crossing(x, z):
    return max(abs(x) - CROSS['halfWidth'], z - CROSS['from'], -3 - z)


def on_dock(x, z):
    k = PLAN['dock']
    way = max(abs(z - k['z']) - k['half'], k['west'] - x, x - k['east'])
    return min(way, max(abs(z - k['z']) - k['endHalf'], k['west'] - x, x - k['end']))


def walkable(x, z):
    b = PLAN['bounds']
    # On the hill no further than the bell house: behind its roof nobody would see him.
    back = -11.2 if x < -18 else b['north']
    low = max(b['west'] - x, x - b['east'], back - z, z - b['south'], 0.4 - shore(x, z), 0.5 - outside_rocks(x, z))
    return min(low, on_dais(x, z), on_dock(x, z), max(on_crossing(x, z), abs(x) - (1.7 if z < CROSS['to'] else 9)))


def crossing_height(z):
    """Level over the stones, then up the steps of the dais."""
    t = max(0.0, min(1.0, (CROSS['to'] - z) / 3.0))
    return lerp(CROSS['y'], DAIS['top'], t)
