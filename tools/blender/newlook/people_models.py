"""Annette, the bubble over her head, and the moon gate's doors. Fronts face -Y."""
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

import gouache as g
import palette as c
from gorge_models import save
from gouache import Paint, Part
from make_models import HEAD_Z, OUT, T, animate, face_tools, head_shape, prism, rot, smooth

SKIN = Paint('#8f5c3c', '#784a31')
CHEEK = Paint('#a8604a', '#8a4b3a')
GREY = Paint('#6a6069', '#453d49')
SILVER = Paint('#a79fa6', '#736a78')
GOLD = Paint('#ffd052', '#d1902f')
BLOUSE = Paint('#3f9a78', '#286453')
PLUM = Paint('#9a5488', '#653461')
BOOK = Paint('#c85a3a', '#8b3a2a')


def annette():
    m = g.reset()
    bm = head_shape()
    on_face, oval = face_tools(bm)
    head = g.from_bmesh(bm, SKIN, smooth=True)

    def flush(p, n, paint):
        if n.y > -0.1:
            return paint
        d = min(math.hypot(p.x - s * 0.245, (p.z - HEAD_Z + 0.115) * 1.25) for s in (-1, 1))
        return paint.blend(CHEEK, 0.6 * smooth(0.12, 0.04, d))

    head.recolour(flush)
    eye_z = HEAD_Z + 0.02
    for s in (-1, 1):
        head.join(oval(s * 0.125, eye_z, 0.070, 0.082, c.WHITE, 0.006))
        head.join(oval(s * 0.120, eye_z - 0.002, 0.050, 0.064, c.INK, 0.012))
        head.join(oval(s * 0.120 + 0.018, eye_z + 0.026, 0.014, 0.016, c.WHITE, 0.018))
        head.join(g.ball(0.075, SKIN, 10, 7, (0.6, 0.8, 1.0)), T((s * 0.400, 0.03, HEAD_Z - 0.03)))
        head.join(g.ball(0.032, GOLD, 8, 5), T((s * 0.425, -0.02, HEAD_Z - 0.125)))
        # Round gold glasses, standing just off her face.
        loop = [on_face(s * 0.125 + 0.112 * math.cos(a), eye_z + 0.112 * math.sin(a), 0.034)[0] for a in (2 * math.pi * i / 16 for i in range(16))]
        for a, b in zip(loop, loop[1:] + loop[:1]):
            head.join(g.tube(a, b, 0.0105, 0.0105, GOLD, 5))
        head.join(g.tube(on_face(s * 0.235, eye_z + 0.02, 0.034)[0], Vector((s * 0.392, 0.0, HEAD_Z + 0.03)), 0.010, 0.010, GOLD, 5))
        # Kind, slightly raised brows.
        brow = [on_face(s * (0.055 + 0.13 * t), eye_z + 0.150 + 0.020 * math.sin(math.pi * t), 0.012)[0] for t in (0, 0.5, 1)]
        for a, b in zip(brow, brow[1:]):
            head.join(g.tube(a, b, 0.013, 0.011, GREY, 5))
    head.join(g.tube(on_face(-0.018, eye_z + 0.01, 0.036)[0], on_face(0.018, eye_z + 0.01, 0.036)[0], 0.0105, 0.0105, GOLD, 5))
    head.join(g.ball(0.034, SKIN.blend(CHEEK, 0.45), 9, 6, (1.25, 0.8, 0.85)), T((0, -0.352, HEAD_Z - 0.075)))
    smile = [on_face(-0.105 + 0.21 * i / 10, HEAD_Z - 0.145 - 0.044 * math.sin(math.pi * i / 10), 0.004)[0] for i in range(11)]
    for i, (a, b) in enumerate(zip(smile, smile[1:])):
        head.join(g.tube(a, b, 0.0135, 0.0135, c.MOUTH, 5))

    # Grey hair swept back into a bun, with one silver streak.
    bm = head_shape()
    for v in bm.verts:
        v.co = Vector((v.co.x * 1.08, v.co.y * 1.09 + 0.014, (v.co.z - HEAD_Z) * 1.08 + HEAD_Z))
    doomed = []
    for f in bm.faces:
        q = f.calc_center_median()
        if q.z < HEAD_Z + (0.20 - 0.35 * abs(q.x) if q.y < -0.05 else -0.16):
            doomed.append(f)
    bmesh.ops.delete(bm, geom=doomed, context='FACES')
    hair = g.from_bmesh(bm, GREY, smooth=True)
    hair.recolour(lambda p, n, paint: paint.blend(SILVER, 0.9 * smooth(0.085, 0.03, abs(p.x - 0.10))))
    head.join(hair)
    head.join(g.ball(0.150, GREY, 12, 8, (1, 0.95, 0.85)), T((0, 0.10, HEAD_Z + 0.42)))
    head.join(g.lathe([(0.115, 0), (0.125, 0.02), (0.115, 0.04)], 12, [GOLD, GOLD]), T((0, 0.095, HEAD_Z + 0.315)))
    head.join(g.tube((-0.20, 0.06, HEAD_Z + 0.47), (0.21, 0.12, HEAD_Z + 0.38), 0.012, 0.012, c.RED, 5))
    head.join(g.ball(0.028, GOLD, 7, 5), T((-0.21, 0.06, HEAD_Z + 0.472)))

    # Body: a long bell of a skirt, a green blouse, a cream shawl collar.
    body = Part()
    body.join(g.lathe([(0.0, -0.33), (0.300, -0.33), (0.312, -0.29), (0.292, -0.255), (0.215, 0.0), (0.158, 0.13)], 16,
                      [PLUM.times(0.7), GOLD, GOLD, PLUM, PLUM], squash=0.88))
    for i in range(8):
        a = 2 * math.pi * (i + 0.5) / 8
        body.join(g.tube((0.215 * math.cos(a), 0.19 * math.sin(a), 0.0), (0.297 * math.cos(a), 0.262 * math.sin(a), -0.25), 0.010, 0.022, PLUM.times(1.12), 4))
    body.join(g.lathe([(0.165, 0.12), (0.182, 0.20), (0.172, 0.31), (0.105, 0.40), (0.0, 0.41)], 14, [BLOUSE] * 4, squash=0.82))
    body.join(g.lathe([(0.172, 0.112), (0.174, 0.145)], 14, [GOLD], squash=0.85))
    body.join(g.lathe([(0.200, 0.300), (0.170, 0.365), (0.098, 0.418)], 14, [c.CREAM, c.CREAM], squash=0.84))
    body.join(g.ball(0.028, c.RED, 8, 5), T((0, -0.158, 0.325)))

    def arm(s):
        a = Part()
        a.join(g.tube((0, 0, 0.012), (s * 0.075, -0.01, -0.105), 0.066, 0.074, BLOUSE))
        a.join(g.tube((s * 0.068, -0.01, -0.095), (s * 0.080, -0.075, -0.165), 0.056, 0.048, BLOUSE))
        a.join(g.lathe([(0.056, -0.015), (0.056, 0.015)], 8, [c.CREAM]), T((s * 0.080, -0.080, -0.170)) @ rot('X', 45))
        a.join(g.ball(0.068, SKIN, 11, 8), T((s * 0.078, -0.115, -0.200)))
        if s > 0:  # her book, tucked in the crook of one arm
            lean = T((s * 0.060, -0.165, -0.150)) @ rot('X', -18) @ rot('Z', 14)
            a.join(g.box((0.20, 0.055, 0.25), c.CREAM, 0.004), lean @ T((0, 0, -0.10)))
            for y in (-0.034, 0.034):
                a.join(g.box((0.225, 0.014, 0.275), BOOK, 0.004), lean @ T((0, y, -0.112)))
            a.join(g.box((0.10, 0.006, 0.05), GOLD, 0), lean @ T((0, -0.044, 0.02)))
        return a

    def leg(s):
        a = Part()
        a.join(g.tube((0, 0, -0.34), (0, 0, -0.05), 0.045, 0.050, c.CREAM, 7))
        a.join(g.ball(0.085, c.TIMBER_DARK, 11, 7, (0.9, 1.4, 0.7)), T((s * 0.006, -0.05, -0.375)))
        return a

    hip = 0.43
    root = bpy.data.objects.new('annette', None)
    bpy.context.scene.collection.objects.link(root)
    trunk = g.to_object('body', body, m, root, (0, 0, hip - 0.02))
    parts = {
        'body': trunk,
        'head': g.to_object('head', Part().join(head, Matrix.Scale(1.08, 4)), m, trunk, (0, 0, 0.365)),
        'armL': g.to_object('armL', arm(1), m, trunk, (0.158, 0, 0.325)),
        'armR': g.to_object('armR', arm(-1), m, trunk, (-0.158, 0, 0.325)),
        'legL': g.to_object('legL', leg(1), m, root, (0.085, 0, hip)),
        'legR': g.to_object('legR', leg(-1), m, root, (-0.085, 0, hip)),
    }
    animate(parts, stride=0.42)
    g.export(os.path.join(OUT, 'annette.glb'))


def bubble():
    """A speech bubble with sound coming out of it: 'listen'. No letters, or it would give the answer away."""
    m = g.reset()
    p = Part()
    n = 26
    edge = [(0.36 * math.cos(2 * math.pi * i / n), 0.29 * math.sin(2 * math.pi * i / n)) for i in range(n)]
    # The tail replaces two points at the bottom.
    k = round(n * 0.70)
    edge[k] = (edge[k][0] + 0.02, -0.46)
    p.join(prism([(x * 1.10, z * 1.12) for x, z in edge], 0.0, 0.05, c.RED, 0.01))
    p.join(prism(edge, -0.035, 0.0, c.CREAM, 0.01))
    p.join(g.ball(0.055, c.INK, 10, 6, (1, 0.4, 1)), T((-0.17, -0.05, 0)))
    for r in (0.13, 0.235, 0.34):
        arc = [(-0.17 + r * math.cos(a), r * math.sin(a)) for a in (math.radians(-42 + 84 * i / 8) for i in range(9))]
        for a, b in zip(arc, arc[1:]):
            p.join(g.tube((a[0], -0.048, a[1]), (b[0], -0.048, b[1]), 0.021, 0.021, c.RED, 5))
    g.to_object('bubble', p, m)
    save('bubble')


def gate_doors():
    """Two half-moon doors for the ring of stones, each hung at its outer edge."""
    m = g.reset()
    r, mid = 1.40, 1.33
    for s, name in ((-1, 'doorL'), (1, 'doorR')):
        def half(outer, inner=0.0, gap=0.012):
            angles = [math.radians(90 - 180 * i / 14) for i in range(15)]
            pts = [(outer * math.cos(a), outer * math.sin(a)) for a in angles]
            pts += [(inner * math.cos(a), inner * math.sin(a)) for a in reversed(angles)] if inner else []
            # Outlines run the same way round on both sides, or one door would be inside out.
            pts = [(s * max(x, gap) - s * r, z) for x, z in pts]
            return pts if s < 0 else pts[::-1]
        p = Part()
        p.join(prism(half(r), -0.07, 0.07, c.DOOR, 0))
        for outer, inner, paint in ((r, 1.24, c.DOOR.times(0.72)), (0.60, 0.50, GOLD)):
            ring = half(outer, inner)
            for i in range(14):
                quad = [ring[i], ring[i + 1], ring[-2 - i], ring[-1 - i]]
                p.join(prism(quad, -0.115, -0.06, paint, 0))
        for radius, count in ((0.92, 5), (1.32, 7)):
            for i in range(count):
                a = math.radians(-72 + 144 * i / (count - 1))
                p.join(g.ball(0.06 if radius < 1 else 0.035, GOLD, 8, 5, (1, 0.6, 1)), T((s * radius * math.cos(a) - s * r, -0.10, radius * math.sin(a))))
        # A full moon, split down the middle where the doors meet.
        p.join(prism(half(0.34), -0.115, -0.06, c.CREAM, 0))
        for x, z, size in (((0.12, 0.12, 0.055), (0.19, -0.10, 0.035)) if s > 0 else ((0.14, -0.08, 0.07), (0.17, 0.13, 0.03))):
            p.join(g.lathe([(0, 0), (size, 0), (size, 0.012), (0, 0.012)], 9, [c.HONEY.blend(c.CREAM, 0.55)] * 3), T((s * x - s * r, -0.115, z)) @ rot('X', 90))
        g.to_object(name, p, m, None, (s * r, 0, mid))
    save('gate_doors')


def plinth():
    """A round stone for a letter to stand on, clear of the grass."""
    m = g.reset()
    p = g.lathe([(0.80, -0.15), (0.78, 0.20), (0.70, 0.27), (0.70, 0.31), (0.66, 0.36), (0, 0.36)], 14,
                [c.LIME_WARM, c.LIME_WARM.edge(0.3), c.LIME_DARK, c.STONE, c.STONE])
    p.recolour(lambda q, n, paint: paint.blend(c.FUR, 0.55 * smooth(0.12, -0.05, q.z)))
    g.to_object('plinth', p, m)
    save('plinth')


BUILDERS = {'plinth': plinth, 'annette': annette, 'bubble': bubble, 'gate_doors': gate_doors}
