"""The four children a player can be. Fronts face -Y. One kit, so all of them walk, carry and cheer alike."""
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

import gouache as g
import palette as c
from gouache import Paint, Part
from make_models import HEAD_Z, OUT, T, animate, face_tools, head_shape, prism, rot, smooth

BROWN = c.SKIN
BROWN_CHEEK = c.BLUSH
DEEP = Paint('#8a5638', '#744630')
DEEP_CHEEK = Paint('#a65a48', '#87483a')
FAIR = Paint('#f2b98f', '#d99a74')
FAIR_CHEEK = Paint('#ee8f78', '#d27a66')
DARK_HAIR = Paint('#43302b', '#2a1e20')
DARK_HAIR_LIGHT = Paint('#6b4a3b', '#432f2b')
BLACK_HAIR = Paint('#352b33', '#211a24')
GINGER = Paint('#e07a34', '#a9502a')
GINGER_LIGHT = Paint('#f29a4c', '#bf6230')
MUSTARD = Paint('#ffc23e', '#cf8a2c')
NAVY = Paint('#46588f', '#2e3a66')
CORAL = Paint('#ff7f66', '#c9524a')
DENIM = Paint('#5b8fd0', '#3c6299')
VIOLET = Paint('#a678d8', '#7450a4')
PLUM = Paint('#7d5bb0', '#553c80')
JERSEY = Paint('#2f9fd8', '#2169a0')
SHOE_RED = Paint('#ee4f3c', '#ad2f30')


def loft(points, radii, paint, squash=1.0, segments=9, tint=None):
    """A smooth tapering body along a curve: a swept lock of hair. Closed at both ends."""
    pts = [Vector(p) for p in points]
    # Round the corners: three steps of a Catmull-Rom curve between each pair of points.
    curve, sizes = [], []
    for i in range(len(pts) - 1):
        a, b, d, e = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for k in range(4):
            t = k / 4
            curve.append(0.5 * ((2 * b) + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3))
            sizes.append(radii[i] + (radii[i + 1] - radii[i]) * t)
    curve.append(pts[-1])
    sizes.append(radii[-1])
    verts, normals, faces = [], [], []
    side = None
    for i, q in enumerate(curve):
        along = (curve[min(i + 1, len(curve) - 1)] - curve[max(i - 1, 0)]).normalized()
        if side is None:
            side = along.cross(Vector((0, 0, 1)) if abs(along.z) < 0.9 else Vector((0, 1, 0))).normalized()
        side = (side - along * side.dot(along)).normalized()
        up = side.cross(along)
        for k in range(segments):
            a = 2 * math.pi * k / segments
            out = side * math.cos(a) + up * math.sin(a) * squash
            verts.append(q + out * sizes[i])
            normals.append((side * math.cos(a) * squash + up * math.sin(a)).normalized())
    for i in range(len(curve) - 1):
        for k in range(segments):
            n = (k + 1) % segments
            faces.append((i * segments + k, (i + 1) * segments + k, (i + 1) * segments + n, i * segments + n))
    last = (len(curve) - 1) * segments
    faces += [tuple(range(segments)), tuple(last + k for k in reversed(range(segments)))]
    # Faces must look outwards whichever way the curve ran.
    p = Part()
    first = faces[0]
    flat = (verts[first[1]] - verts[first[0]]).cross(verts[first[2]] - verts[first[0]])
    if flat.dot(normals[first[0]]) < 0:
        faces = [tuple(reversed(f)) for f in faces]
    paints = [paint.blend(tint, (i // segments) / len(curve)) if tint else paint for i in range(len(verts))]
    return p.add(verts, normals, paints, faces)


def cap(paint, low, size=1.07, lift=0.012):
    """Hair lying on the skull; `low(q)` is the height it stops at."""
    bm = head_shape()
    for v in bm.verts:
        v.co = Vector((v.co.x * size, v.co.y * (size + 0.01) + lift, (v.co.z - HEAD_Z) * size + HEAD_Z))
    doomed = [f for f in bm.faces if f.calc_center_median().z < low(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=doomed, context='FACES')
    return g.from_bmesh(bm, paint, smooth=True)


def face(skin, cheek, brow, lashes=False, wide=1.0, grin=1.0, brow_size=1.0, freckles=False):
    """Head with ears, eyes, brows and a smile. Returns it with the tools to lay more on it."""
    bm = head_shape()
    for v in bm.verts:
        v.co.x *= wide
    on_face, oval = face_tools(bm)
    head = g.from_bmesh(bm, skin, smooth=True)

    def flush(p, n, paint):
        if n.y > -0.1:
            return paint
        d = min(math.hypot(p.x - s * 0.245, (p.z - HEAD_Z + 0.115) * 1.25) for s in (-1, 1))
        return paint.blend(cheek, 0.6 * smooth(0.12, 0.04, d))

    head.recolour(flush)
    z = HEAD_Z + 0.015
    for s in (-1, 1):
        head.join(oval(s * 0.122, z, 0.074, 0.092, c.WHITE, 0.006))
        head.join(oval(s * 0.116, z - 0.002, 0.055, 0.074, c.INK, 0.012))
        head.join(oval(s * 0.116 + 0.020, z + 0.030, 0.017, 0.020, c.WHITE, 0.018))
        head.join(g.ball(0.080, skin, 11, 7, (0.6, 0.8, 1.0)), T((s * 0.392 * wide, 0.03, HEAD_Z - 0.03)))
        arch = [on_face(s * (0.055 + 0.125 * t), z + 0.140 + 0.020 * math.sin(math.pi * t), 0.012)[0] for t in (0, 0.5, 1)]
        for a, b in zip(arch, arch[1:]):
            head.join(g.tube(a, b, 0.0135 * brow_size, 0.012 * brow_size, brow, 6))
        if lashes:
            for k in range(2):
                a, _ = on_face(s * (0.180 + 0.008 * k), z + 0.052 - 0.034 * k, 0.010)
                b, _ = on_face(s * (0.222 + 0.008 * k), z + 0.082 - 0.040 * k, 0.020)
                head.join(g.tube(a, b, 0.010, 0.004, c.INK, 5))
        if freckles:
            for dx, dz in ((0.0, 0.0), (0.036, 0.014), (0.022, -0.026)):
                head.join(oval(s * (0.185 + dx), HEAD_Z - 0.092 + dz, 0.0085, 0.0085, cheek.times(0.86), 0.006))
    head.join(g.ball(0.032, skin.blend(cheek, 0.45), 9, 6, (1.2, 0.8, 0.85)), T((0, -0.350, HEAD_Z - 0.072)))
    smile = [on_face(grin * (-0.095 + 0.19 * i / 10), HEAD_Z - 0.142 - 0.042 * math.sin(math.pi * i / 10), 0.004)[0] for i in range(11)]
    for a, b in zip(smile, smile[1:]):
        head.join(g.tube(a, b, 0.0135, 0.0135, c.MOUTH, 5))
    return head, on_face, oval


def arm(s, skin, sleeve, k=1.0, long=False, cuff=None):
    a = Part()
    a.join(g.tube((0, 0, 0.012), (s * 0.066, 0, -0.078), 0.072, 0.076, sleeve))
    if long:
        a.join(g.tube((s * 0.054, 0, -0.06), (s * 0.112, -0.012, -0.158), 0.066, 0.062, sleeve))
        a.join(g.tube((s * 0.107, -0.011, -0.150), (s * 0.116, -0.013, -0.172), 0.066, 0.066, cuff or sleeve.edge(0.4)))
    else:
        a.join(g.tube((s * 0.050, 0, -0.06), (s * 0.112, -0.012, -0.165), 0.054, 0.052, skin))
    a.join(g.ball(0.080, skin, 12, 8), T((s * 0.128, -0.018, -0.208)))
    a.join(g.ball(0.030, skin, 7, 5), T((s * 0.090, -0.082, -0.184)))
    return Part().join(a, Matrix.Scale(k, 4))


def leg(s, length, skin, short, shoe, sock=None, thick=1.0, short_to=0.10, stripe=None):
    """`length` from hip to ground."""
    a = Part()
    a.join(g.tube((0, 0, -short_to), (0, 0, 0.09), 0.098 * thick, 0.092 * thick, short))
    if stripe:
        a.join(g.box((0.012, 0.045, short_to + 0.06), stripe, 0), T((s * 0.097 * thick, 0, -short_to)))
    a.join(g.tube((0, 0, -length + 0.10), (0, 0, -short_to + 0.02), 0.056 * thick, 0.060 * thick, skin))
    a.join(g.lathe([(0.064 * thick, -length + 0.085), (0.068 * thick, -length + 0.150), (0, -length + 0.152)], 10, [sock or c.CREAM] * 2))
    a.join(g.ball(0.096, shoe, 12, 8, (0.94, 1.40, 0.72)), T((s * 0.006, -0.042, -length + 0.068)))
    a.join(g.lathe([(0.0, -length), (0.088, -length), (0.095, -length + 0.030)], 12, [c.CREAM, c.CREAM], squash=1.44), T((s * 0.006, -0.042, 0)))
    return a


def assemble(name, head, body, arms, legs, hip, neck, shoulder, stance=0.097, head_scale=1.15, tail=None, stride=1.0):
    """`tail` is (part, place on the head): hair that swings by itself."""
    m = g.reset()
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    trunk = g.to_object('body', body, m, root, (0, 0, hip - 0.02))
    top = g.to_object('head', Part().join(head, Matrix.Scale(head_scale, 4)), m, trunk, (0, 0, neck))
    parts = {
        'body': trunk, 'head': top,
        'armL': g.to_object('armL', arms[0], m, trunk, (shoulder[0], 0, shoulder[1])),
        'armR': g.to_object('armR', arms[1], m, trunk, (-shoulder[0], 0, shoulder[1])),
        'legL': g.to_object('legL', legs[0], m, root, (stance, 0, hip)),
        'legR': g.to_object('legR', legs[1], m, root, (-stance, 0, hip)),
    }
    if tail:
        parts['tail'] = g.to_object('tail', Part().join(tail[0], Matrix.Scale(head_scale, 4)), m, top, Vector(tail[1]) * head_scale)
    animate(parts, stride=stride)
    g.export(os.path.join(OUT, f'{name}.glb'))


def chuck():
    """A boy with a great swoop of hair, in a mustard hoodie."""
    g.reset()
    head, on_face, _ = face(BROWN, BROWN_CHEEK, DARK_HAIR, brow_size=1.15)
    head.join(cap(DARK_HAIR, lambda q: HEAD_Z + (0.20 if q.y < -0.10 else 0.02 if q.y < 0.05 else -0.19)))
    z = HEAD_Z
    # The swoop: separate locks rising from one temple, sweeping over and flicking up on the other side.
    # Each is thin at the root and ends in a point, so it reads as hair and never as a cap.
    for root, crest, over, turn, tip, w, light in (
            ((0.24, -0.20, 0.17), (0.17, -0.31, 0.33), (-0.06, -0.33, 0.43), (-0.29, -0.27, 0.41), (-0.43, -0.22, 0.49), 0.115, 0.65),
            ((0.28, -0.12, 0.18), (0.22, -0.20, 0.38), (0.00, -0.22, 0.51), (-0.25, -0.18, 0.50), (-0.40, -0.14, 0.59), 0.125, 0.30),
            ((0.08, -0.26, 0.24), (-0.02, -0.33, 0.33), (-0.18, -0.30, 0.33), (-0.32, -0.23, 0.29), (-0.42, -0.20, 0.35), 0.085, 0.90),
            ((0.27, -0.02, 0.20), (0.18, -0.06, 0.38), (-0.04, -0.06, 0.47), (-0.27, -0.04, 0.42), (-0.41, 0.00, 0.48), 0.130, 0.12),
            ((0.24, 0.09, 0.20), (0.12, 0.09, 0.35), (-0.08, 0.11, 0.39), (-0.27, 0.13, 0.32), (-0.38, 0.16, 0.36), 0.120, 0.0)):
        at = [Vector(q) + Vector((0, 0, z)) for q in (root, crest, over, turn, tip)]
        head.join(loft(at, [w * 0.5, w, w, w * 0.62, 0.008], DARK_HAIR, 0.75, tint=DARK_HAIR.blend(DARK_HAIR_LIGHT, 0.4 + light * 0.6)))
    for i in range(7):
        a = math.radians(24 + i * 22)
        q = Vector((0.355 * math.cos(a), 0.31 * math.sin(a), z - 0.06))
        head.join(g.lock(q, q + Vector((0.05 * math.cos(a) - 0.02, 0.05 * math.sin(a), -0.17)), 0.080, DARK_HAIR))

    body = Part()
    body.join(g.lathe([(0.0, 0.0), (0.180, 0.0), (0.188, 0.08), (0.0, 0.08)], 12, [NAVY] * 3, squash=0.84))
    body.join(g.lathe([(0.196, 0.055), (0.202, 0.095)], 14, [MUSTARD.times(0.86)], squash=0.84))
    body.join(g.lathe([(0.212, 0.090), (0.208, 0.20), (0.175, 0.310), (0.110, 0.370), (0.0, 0.375)], 14, [MUSTARD] * 4, squash=0.84))
    body.join(prism([(-0.105, 0.105), (0.105, 0.105), (0.075, 0.205), (-0.075, 0.205)], -0.192, -0.150, MUSTARD.times(0.88), 0.008))
    # The hood, lying in a roll round his neck and down his back.
    body.join(loft([(0.105, -0.125, 0.315), (0.175, -0.01, 0.345), (0.13, 0.13, 0.350), (0, 0.18, 0.345), (-0.13, 0.13, 0.350), (-0.175, -0.01, 0.345), (-0.105, -0.125, 0.315)],
                   [0.022, 0.045, 0.060, 0.066, 0.060, 0.045, 0.022], MUSTARD.times(0.93)))
    body.join(g.ball(0.115, MUSTARD.times(0.93), 11, 7, (1.0, 0.55, 1.0)), T((0, 0.175, 0.285)))
    for s in (-1, 1):
        body.join(g.tube((s * 0.045, -0.150, 0.315), (s * 0.050, -0.188, 0.225), 0.009, 0.009, c.CREAM, 5))
    assemble('chuck', head, body, [arm(s, BROWN, MUSTARD, 1.0, True, MUSTARD.times(0.86)) for s in (1, -1)],
             [leg(s, 0.32, BROWN, NAVY, SHOE_RED) for s in (1, -1)], 0.32, 0.325, (0.176, 0.300))


def pony():
    """A girl with a high ponytail, in denim dungarees."""
    g.reset()
    head, on_face, _ = face(BROWN, BROWN_CHEEK, DARK_HAIR, lashes=True)
    z = HEAD_Z
    head.join(cap(DARK_HAIR, lambda q: z + (0.17 if q.y < -0.10 else -0.03 if q.y < 0.08 else -0.25)))
    # A fringe parted to one side, and a loose strand before each ear.
    head.join(loft([(-0.10, -0.20, z + 0.32), (0.06, -0.31, z + 0.27), (0.22, -0.28, z + 0.18), (0.335, -0.17, z + 0.06)], [0.06, 0.085, 0.075, 0.012], DARK_HAIR, 0.6, tint=DARK_HAIR_LIGHT))
    head.join(loft([(-0.07, -0.20, z + 0.32), (-0.18, -0.28, z + 0.24), (-0.29, -0.21, z + 0.13), (-0.345, -0.13, z + 0.02)], [0.05, 0.070, 0.055, 0.010], DARK_HAIR, 0.6, tint=DARK_HAIR_LIGHT))
    for s in (-1, 1):
        head.join(loft([(s * 0.35, -0.12, z + 0.08), (s * 0.385, -0.15, z - 0.06), (s * 0.365, -0.17, z - 0.19)], [0.035, 0.030, 0.005], DARK_HAIR, 0.7))
    tie = (0, 0.20, z + 0.30)
    aim = T(tie) @ rot('X', -42)
    head.join(g.lathe([(0.070, 0.00), (0.105, 0.025), (0.105, 0.060), (0.070, 0.085)], 12, [CORAL, CORAL.edge(0.3), CORAL]), aim)
    tail = Part()
    tail.join(loft([(0, 0.02, 0.03), (0, 0.13, 0.13), (0, 0.27, 0.09), (0, 0.34, -0.10), (0.01, 0.31, -0.31), (0.04, 0.38, -0.50)],
                   [0.055, 0.115, 0.145, 0.150, 0.110, 0.008], DARK_HAIR, 0.85, tint=DARK_HAIR_LIGHT))
    tail.join(loft([(0.03, 0.10, 0.10), (0.09, 0.27, 0.04), (0.11, 0.31, -0.15), (0.07, 0.25, -0.38)], [0.05, 0.08, 0.075, 0.006], DARK_HAIR_LIGHT.blend(DARK_HAIR, 0.5), 0.8))

    body = Part()
    body.join(g.lathe([(0.160, 0.12), (0.172, 0.24), (0.150, 0.315), (0.095, 0.365), (0.0, 0.37)], 14, [CORAL] * 4, squash=0.82))
    body.join(g.lathe([(0.0, 0.0), (0.186, 0.0), (0.194, 0.09), (0.182, 0.185)], 14, [DENIM, DENIM, DENIM], squash=0.84))
    body.join(g.lathe([(0.186, 0.170), (0.188, 0.200)], 14, [DENIM.edge(0.35)], squash=0.85))
    body.join(prism([(-0.105, 0.18), (0.105, 0.18), (0.090, 0.300), (-0.090, 0.300)], -0.166, -0.120, DENIM, 0.010))
    body.join(prism([(-0.050, 0.205), (0.050, 0.205), (0.045, 0.262), (-0.045, 0.262)], -0.174, -0.160, DENIM.edge(0.35), 0.004))
    for s in (-1, 1):
        body.join(loft([(s * 0.080, -0.150, 0.285), (s * 0.095, -0.085, 0.352), (s * 0.090, 0.04, 0.362), (s * 0.050, 0.135, 0.280), (s * 0.030, 0.155, 0.185)], [0.021] * 5, DENIM, 0.55, 6))
        body.join(g.ball(0.018, MUSTARD, 7, 5), T((s * 0.078, -0.172, 0.282)))
    assemble('pony', head, body, [arm(s, BROWN, CORAL) for s in (1, -1)],
             [leg(s, 0.32, BROWN, DENIM, MUSTARD, short_to=0.14) for s in (1, -1)], 0.32, 0.320, (0.164, 0.292), tail=(tail, tie))


def specs():
    """A bookish girl: big red glasses, two puffs of hair, a violet cardigan and a satchel."""
    g.reset()
    rng = g.seeded(7)
    head, on_face, oval = face(DEEP, DEEP_CHEEK, BLACK_HAIR, lashes=True, grin=0.9)
    z = HEAD_Z
    head.join(cap(BLACK_HAIR, lambda q: z + (0.215 - 0.25 * abs(q.x) if q.y < -0.06 else -0.06 if q.y < 0.08 else -0.25), 1.05))
    head.join(g.tube((0, -0.215, z + 0.300), (0, 0.12, z + 0.360), 0.007, 0.007, DEEP, 5))
    for s in (-1, 1):
        centre = Vector((s * 0.315, 0.07, z + 0.315))
        head.join(g.ball(0.165, BLACK_HAIR, 12, 8), T(centre))
        for i in range(26):
            u = 1 - 2 * (i + 0.5) / 26
            a = i * 2.39996
            out = Vector((math.sqrt(1 - u * u) * math.cos(a), math.sqrt(1 - u * u) * math.sin(a), u))
            head.join(g.ball(rng.uniform(0.050, 0.064), BLACK_HAIR.times(rng.uniform(0.95, 1.25)), 6, 4), T(centre + out * 0.145))
        head.join(g.lathe([(0.075, -0.018), (0.088, 0), (0.075, 0.018)], 10, [MUSTARD, MUSTARD]), T((s * 0.225, 0.045, z + 0.235)) @ rot('Y', s * 45))
        # Glasses: thick, round and red.
        eye = z + 0.015
        rim = [on_face(s * 0.124 + 0.116 * math.cos(a), eye + 0.114 * math.sin(a), 0.036)[0] for a in (2 * math.pi * i / 18 for i in range(18))]
        for a, b in zip(rim, rim[1:] + rim[:1]):
            head.join(g.tube(a, b, 0.0155, 0.0155, c.RED, 6))
        head.join(g.tube(on_face(s * 0.238, eye + 0.02, 0.036)[0], Vector((s * 0.388, 0.0, z + 0.03)), 0.013, 0.012, c.RED, 5))
    head.join(g.tube(on_face(-0.016, z + 0.028, 0.040)[0], on_face(0.016, z + 0.028, 0.040)[0], 0.0145, 0.0145, c.RED, 6))

    body = Part()
    body.join(g.lathe([(0.0, -0.095), (0.246, -0.095), (0.250, -0.070), (0.178, 0.10)], 16, [NAVY.times(0.7), NAVY.edge(0.4), NAVY], squash=0.86))
    body.join(g.lathe([(0.176, 0.08), (0.184, 0.19), (0.158, 0.305), (0.098, 0.365), (0.0, 0.37)], 14, [VIOLET] * 4, squash=0.84))
    body.join(g.lathe([(0.182, 0.070), (0.187, 0.105)], 14, [PLUM], squash=0.85))
    # The cream blouse shows where the cardigan is open.
    body.join(prism([(-0.040, 0.080), (0.040, 0.080), (0.062, 0.325), (-0.062, 0.325)], -0.166, -0.110, c.CREAM, 0.006))
    for s in (-1, 1):
        body.join(prism([(0, 0.330), (s * 0.085, 0.350), (s * 0.075, 0.285)] if s > 0 else [(0, 0.330), (-0.075, 0.285), (-0.085, 0.350)], -0.180, -0.140, c.CREAM, 0.004))
    for k in range(3):
        body.join(g.ball(0.013, c.RED, 6, 4), T((0, -0.172, 0.12 + 0.065 * k)))
    # Satchel on her hip, its strap across her.
    body.join(loft([(-0.120, -0.085, 0.340), (-0.020, -0.180, 0.225), (0.130, -0.155, 0.095), (0.215, -0.02, 0.035)], [0.017] * 4, c.TIMBER, 0.5, 6))
    body.join(loft([(-0.120, -0.085, 0.340), (-0.085, 0.08, 0.335), (0.05, 0.165, 0.200), (0.215, 0.03, 0.035)], [0.017] * 4, c.TIMBER, 0.5, 6))
    body.join(g.box((0.085, 0.200, 0.150), c.TIMBER, 0.02), T((0.258, 0.01, -0.085)))
    body.join(g.box((0.020, 0.205, 0.085), c.TIMBER_DARK, 0.008), T((0.300, 0.01, -0.010)))
    body.join(g.ball(0.015, MUSTARD, 6, 4), T((0.313, 0.01, -0.005)))
    assemble('specs', head, body, [arm(s, DEEP, VIOLET, 0.97, True, PLUM) for s in (1, -1)],
             [leg(s, 0.32, c.CREAM, NAVY, PLUM, c.CREAM, 0.92, 0.06) for s in (1, -1)], 0.32, 0.320, (0.162, 0.292), stride=0.8)


def champ():
    """A tall broad boy, all shoulders, in a sports vest."""
    g.reset()
    head, on_face, _ = face(FAIR, FAIR_CHEEK, GINGER.times(0.85), wide=1.03, grin=1.15, brow_size=1.6, freckles=True)
    z = HEAD_Z
    head.join(cap(GINGER, lambda q: z + (0.195 if q.y < -0.10 else 0.07 if q.y < 0.06 else -0.21), 1.05))
    # A short brush of hair standing up in front.
    for row, (y, h, n) in enumerate(((-0.215, 0.135, 7), (-0.13, 0.13, 7), (-0.03, 0.11, 6), (0.08, 0.10, 6), (0.18, 0.09, 5))):
        for i in range(n):
            x = (i / (n - 1) - 0.5) * (0.44 - 0.03 * row)
            base = Vector((x, y, z + 0.265 + 0.06 * (1 - (x / 0.25) ** 2) + (0.022 * row if row < 3 else 0.055 if row == 3 else 0.005)))
            head.join(g.lock(base, base + Vector((x * 0.18, -0.035 + 0.02 * row, h * (1.0 - 0.9 * x * x / 0.06 * 0.3))), 0.062, GINGER_LIGHT if (i + row) % 2 else GINGER, 0.9))

    body = Part()
    body.join(g.lathe([(0.0, -0.02), (0.200, -0.02), (0.210, 0.09), (0.0, 0.10)], 12, [SHOE_RED] * 3, squash=0.80))
    # A wedge of a chest: narrow waist, wide shoulders.
    body.join(g.lathe([(0.198, 0.070), (0.215, 0.20), (0.285, 0.375), (0.275, 0.445), (0.150, 0.520), (0.0, 0.53)], 16, [JERSEY] * 5, squash=0.68))
    body.join(g.lathe([(0.201, 0.065), (0.206, 0.100)], 16, [c.WHITE], squash=0.72))
    body.join(g.lathe([(0.112, 0.490), (0.104, 0.590)], 12, [FAIR], squash=0.92))
    body.join(g.lathe([(0.168, 0.505), (0.118, 0.530)], 14, [c.WHITE], squash=0.76))
    for s in (-1, 1):
        body.join(g.ball(0.100, FAIR, 12, 8, (1.0, 0.95, 1.0)), T((s * 0.275, 0, 0.435)))
        body.join(loft([(s * 0.185, -0.135, 0.485), (s * 0.235, -0.125, 0.400), (s * 0.205, -0.158, 0.290)], [0.016] * 3, c.WHITE, 0.5, 6))
    star = [((0.082 if i % 2 == 0 else 0.036) * math.sin(math.pi * i / 5), (0.082 if i % 2 == 0 else 0.036) * math.cos(math.pi * i / 5) + 0.330) for i in range(10)]
    for sy, turn in ((1, 0), (-1, 180)):
        for i in range(10):
            a, b = star[i], star[(i + 1) % 10]
            body.join(prism([(0, 0.330), a, b], -0.206, -0.160, MUSTARD, 0), rot('Z', turn))

    def strong(s):
        a = Part()
        a.join(g.ball(0.098, FAIR, 12, 8, (0.95, 0.95, 1.15)), T((s * 0.048, 0, -0.055)))
        a.join(g.tube((s * 0.040, 0, -0.02), (s * 0.115, -0.010, -0.165), 0.084, 0.066, FAIR))
        a.join(g.tube((s * 0.108, -0.010, -0.150), (s * 0.150, -0.030, -0.285), 0.070, 0.056, FAIR))
        a.join(g.tube((s * 0.139, -0.026, -0.250), (s * 0.148, -0.029, -0.282), 0.066, 0.064, c.WHITE))
        a.join(g.ball(0.090, FAIR, 12, 8), T((s * 0.160, -0.038, -0.335)))
        a.join(g.ball(0.034, FAIR, 7, 5), T((s * 0.118, -0.110, -0.310)))
        return a
    assemble('champ', head, body, [strong(s) for s in (1, -1)],
             [leg(s, 0.43, FAIR, SHOE_RED, JERSEY, c.WHITE, 1.16, 0.17, c.WHITE) for s in (1, -1)], 0.43, 0.505, (0.285, 0.440), 0.112, 1.03, stride=0.9)


BUILDERS = {'chuck': chuck, 'pony': pony, 'specs': specs, 'champ': champ}


def turntable():
    """The round stage the children stand on while one is chosen. It turns about its middle."""
    m = g.reset()
    n, r = 16, 2.12
    deck = Part()
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        paint = c.CREAM if i % 2 else CORAL
        ring = [(0, 0, 0)] + [(r * math.cos(a + (b - a) * k / 3), r * math.sin(a + (b - a) * k / 3), 0) for k in range(4)]
        deck.add([Vector(q) for q in ring], [Vector((0, 0, 1))] * 5, [paint] * 5, [(0, 1, 2, 3, 4)])
    # A gold lip, a red side with studs, and a skirt deep enough to meet uneven ground.
    deck.join(g.lathe([(r + 0.07, -0.60), (r + 0.07, -0.05), (r + 0.10, -0.03), (r + 0.10, 0.03), (r - 0.02, 0.03), (r - 0.02, -0.01)], 48,
                      [c.RED, MUSTARD, MUSTARD, MUSTARD, MUSTARD], smooth=False))
    for i in range(n):
        a = 2 * math.pi * (i + 0.5) / n
        deck.join(g.ball(0.045, MUSTARD, 8, 6), T(((r + 0.08) * math.cos(a), (r + 0.08) * math.sin(a), -0.115)))
    deck.join(g.lathe([(0.0, 0.012), (0.34, 0.012), (0.36, 0.0)], 24, [MUSTARD, MUSTARD]))
    g.to_object('turntable', deck, m)
    g.export(os.path.join(OUT, 'turntable.glb'))


BUILDERS['turntable'] = turntable
