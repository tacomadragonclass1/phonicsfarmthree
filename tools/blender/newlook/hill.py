"""The hillside's shape: level steps of ground with grassy banks between, and roads that ramp up them."""
import json
import math
import os

from mathutils import Vector, noise

import palette as c

HERE = os.path.dirname(os.path.abspath(__file__))
PLAN = json.load(open(os.path.join(HERE, '..', '..', '..', 'src', 'world', 'hill.json')))

SEGMENTS = [(a, b, road['width'] / 2) for road in PLAN['roads'] for a, b in zip(road['points'], road['points'][1:])]
CLEARINGS = [(p['x'], p['z'], p['radius'], p['y']) for p in PLAN['clearings']]


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def ways(x, z):
    """(distance from its edge, its height there) for every road piece and clearing."""
    for (ax, az, ay), (bx, bz, by), half in SEGMENTS:
        dx, dz = bx - ax, bz - az
        t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
        yield math.hypot(x - ax - dx * t, z - az - dz * t) - half, ay + (by - ay) * t
    for cx, cz, r, y in CLEARINGS:
        yield math.hypot(x - cx, z - cz) - r, y


def distance(x, z):
    """Negative on a road."""
    d = 1e9
    for s, _ in ways(x, z):
        if s > 6:
            continue
        h = max(0.9 - abs(d - s), 0) / 0.9
        d = min(d, s) - h * h * 0.9 * 0.25
    d = min(d, 6)
    return d + 0.34 * noise.noise(Vector((x * 0.55, z * 0.55, 3.1))) + 0.12 * noise.noise(Vector((x * 1.9, z * 1.9, 8.0)))


def height(x, z):
    y = 0.0
    for bank in PLAN['banks']:
        edge = bank['z'] + bank['wave'] * (math.sin(x * 0.17 + bank['phase']) + 0.45 * math.sin(x * 0.43 + 2 * bank['phase']))
        y += bank['rise'] * smooth(-bank['half'], bank['half'], edge - z)
    y += 0.22 * noise.noise(Vector((x * 0.14, z * 0.14, 6)))
    # Past the edges of play: the sides roll, the foot runs downhill, and the far side of the summit falls away.
    y += smooth(26, 60, abs(x)) * (2.2 * math.sin(z * 0.09 + (1 if x > 0 else 3)) + 1.5)
    y -= 7 * smooth(31, 75, z) + 9 * smooth(46, 90, -z)
    # Roads lie level across, so they cut into a bank and are built out from it.
    total = lifted = 0.0
    nearest = 9.0
    for d, way in ways(x, z):
        if d < 3:
            w = 1 / (0.25 + max(0, d)) ** 3
            total += w
            lifted += w * way
            nearest = min(nearest, d)
    if total:
        y += (lifted / total - y) * (1 - smooth(0.35, 2.7, nearest))
    return y


def steepness(x, z):
    e = 0.3
    return math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e)


def bank_paint(paint, x, z):
    """Banks are a deeper, cooler green, so each step of the hill reads as a step from above."""
    return paint.blend(c.GRASS_BANK, 0.95 * smooth(0.30, 0.85, steepness(x, z)))


def steps(low, high, size=0.45, outer=14):
    """Even inside the play area, then growing out to the horizon."""
    n = round((high - low) / size)
    middle = [low + (high - low) * i / n for i in range(n + 1)]
    before, after, step = [], [], size
    for _ in range(outer):
        step *= 1.33
        before.append((before[-1] if before else low) - step)
        after.append((after[-1] if after else high) + step)
    return before[::-1] + middle + after
