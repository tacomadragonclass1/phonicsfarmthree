"""
Shape and colour helpers for the gouache look.

Every vertex carries two colours: COLOR_0 is what it is in sun, _shade is what
it is out of the sun. The game's material only blends between them, so shade
can be a warm olive or brown and never a grey-darkened copy.

Blender space: Z up, models face -Y (which is +Z in the game). Metres.
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector


def rgb(hex_colour):
    """#rrggbb (what a paint program shows) to linear, which glTF stores."""
    h = hex_colour.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


class Paint:
    """A sun colour and its shade."""

    def __init__(self, sun, shade):
        self.sun = rgb(sun) if isinstance(sun, str) else sun
        self.shade = rgb(shade) if isinstance(shade, str) else shade

    def blend(self, other, t):
        return Paint(mix(self.sun, other.sun, t), mix(self.shade, other.shade, t))

    def times(self, k):
        return Paint(tuple(c * k for c in self.sun), tuple(c * k for c in self.shade))

    def lamp(self):
        """The same paint, marked to glow after dark (GLOW_MARK in the game's night.ts). Use as is: blending would spoil the mark."""
        s = mix(self.shade, self.sun, 0.6)
        return Paint(self.sun, (s[0] + 4, s[1], s[2]))

    def edge(self, t=0.26):
        """The pale highlight a bevelled edge catches."""
        return Paint(mix(self.sun, rgb('#fff4d6'), t), mix(self.shade, self.sun, 0.35))


class Part:
    """Loose geometry with explicit normals and paint. Nothing is ever recalculated."""

    def __init__(self):
        self.v, self.n, self.sun, self.shade, self.f = [], [], [], [], []

    def add(self, verts, normals, paints, faces):
        base = len(self.v)
        self.v += [Vector(v) for v in verts]
        self.n += [Vector(n) for n in normals]
        self.sun += [p.sun for p in paints]
        self.shade += [p.shade for p in paints]
        self.f += [tuple(base + i for i in f) for f in faces]
        return self

    def join(self, other, matrix=None):
        m = matrix or Matrix()
        nm = m.to_3x3().inverted_safe().transposed()
        base = len(self.v)
        self.v += [m @ v for v in other.v]
        self.n += [(nm @ n).normalized() for n in other.n]
        self.sun += other.sun
        self.shade += other.shade
        flip = m.determinant() < 0
        self.f += [tuple(base + i for i in (reversed(f) if flip else f)) for f in other.f]
        return self

    def recolour(self, fn):
        """fn(position, normal, Paint) -> Paint, per vertex."""
        for i in range(len(self.v)):
            p = fn(self.v[i], self.n[i], Paint(self.sun[i], self.shade[i]))
            self.sun[i], self.shade[i] = p.sun, p.shade
        return self


def from_bmesh(bm, paint, pale=None, smooth=False, glint=0.26):
    """`paint` is a Paint or fn(face) -> Paint. `pale` is the set of bevel faces."""
    part = Part()
    bm.normal_update()
    if smooth:
        bm.verts.index_update()
        verts = list(bm.verts)
        part.add([v.co for v in verts], [v.normal for v in verts], [paint] * len(verts),
                 [[v.index for v in f.verts] for f in bm.faces])
    else:
        for f in bm.faces:
            p = paint(f) if callable(paint) else paint
            if pale is not None and f in pale:
                p = p.edge(glint)
            k = len(f.verts)
            part.add([v.co for v in f.verts], [f.normal] * k, [p] * k, [range(k)])
    bm.free()
    return part


def bevelled(bm, paint, bevel, glint=0.26):
    bm.normal_update()
    sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.35]
    pale = set()
    if bevel > 0 and sharp:
        done = bmesh.ops.bevel(bm, geom=sharp, offset=bevel, segments=1, affect='EDGES', profile=0.5)
        pale = set(done['faces'])
    return from_bmesh(bm, paint, pale, glint=glint)


def box(size, paint, bevel=0.02, taper=1.0, shear=None, glint=0.26):
    """A chunky block standing on z = 0. `taper` scales the top, `shear` moves it."""
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        top = v.co.z > 0
        k = taper if top else 1
        v.co = Vector((v.co.x * sx * k, v.co.y * sy * k, sz if top else 0))
        if top and shear:
            v.co += Vector((shear[0], shear[1], 0))
    return bevelled(bm, paint, bevel, glint)


def lathe(profile, segments, paints, smooth=False, squash=1.0, wobble=None):
    """`profile` is [(radius, z)] bottom to top; `paints` has one Paint per band."""
    part = Part()

    def point(r, z, i):
        a = 2 * math.pi * i / segments
        p = Vector((r * math.cos(a), r * squash * math.sin(a), z))
        return p + wobble(a, r) if wobble else p

    for band in range(len(profile) - 1):
        (r0, z0), (r1, z1) = profile[band], profile[band + 1]
        paint = paints[band]
        for i in range(segments):
            ring = [point(r0, z0, i), point(r0, z0, i + 1), point(r1, z1, i + 1), point(r1, z1, i)]
            quad = [p for k, p in enumerate(ring) if k == 0 or (p - ring[k - 1]).length > 1e-6]
            if len(quad) > 2 and (quad[0] - quad[-1]).length < 1e-6:
                quad.pop()
            if len(quad) < 3:
                continue
            flat = (quad[1] - quad[0]).cross(quad[2] - quad[0]).normalized()
            if smooth:
                dr, dz = r1 - r0, z1 - z0
                normals = []
                for p in quad:
                    out = Vector((p.x, p.y / squash, 0))
                    out = out.normalized() if out.length > 1e-6 else Vector((0, 0, 0))
                    n = out * dz + Vector((0, 0, -dr))
                    normals.append(n.normalized() if n.length > 1e-6 else flat)
            else:
                normals = [flat] * len(quad)
            part.add(quad, normals, [paint] * len(quad), [range(len(quad))])
    return part


def ball(radius, paint, segments=14, rings=9, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    for v in bm.verts:
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
    return from_bmesh(bm, paint, smooth=True)


def tube(a, b, ra, rb, paint, segments=10):
    """A smooth tapered limb from a to b."""
    a, b = Vector(a), Vector(b)
    axis = b - a
    part = lathe([(ra, 0), (rb, axis.length)], segments, [paint], smooth=True)
    return Part().join(part, Matrix.Translation(a) @ axis.to_track_quat('Z', 'Y').to_matrix().to_4x4())


def lock(base, tip, width, paint, thick=0.6):
    """A chunky faceted spike: hair."""
    base, tip = Vector(base), Vector(tip)
    axis = tip - base
    part = lathe([(0.0, 0), (width, axis.length * 0.18), (width * 0.8, axis.length * 0.5), (0.0, axis.length)],
                 5, [paint, paint, paint], squash=thick)
    return Part().join(part, Matrix.Translation(base) @ axis.to_track_quat('Z', 'X').to_matrix().to_4x4())


def sphere_normals(part, centre, radii, up=0.0):
    """Transfer the normals of an ellipsoid, so loose cards shade as one round form."""
    c = Vector(centre)
    for i, v in enumerate(part.v):
        d = v - c
        n = Vector((d.x / radii[0] ** 2, d.y / radii[1] ** 2, d.z / radii[2] ** 2))
        n = n.normalized() if n.length > 1e-6 else Vector((0, 0, 1))
        part.n[i] = (n + Vector((0, 0, up))).normalized()
    return part


def card(outline, paint_root, paint_tip, matrix, cup=0.0, curl=0.0):
    """
    One flat cut-paper shape. `outline` is [(x, y)] with y running root to tip.
    `cup` bends the middle up a little so it is not a perfect plane; `curl`
    lifts the tip, so a bough droops and then turns up again.
    """
    m = matrix
    top = max(y for _, y in outline)
    part = Part()
    verts = [m @ Vector((x, y, -cup * abs(x) + curl * y * y / top)) for x, y in outline]
    normal = (m.to_3x3() @ Vector((0, 0, 1))).normalized()
    paints = [paint_root.blend(paint_tip, max(0, min(1, y / top))) for _, y in outline]
    part.add(verts, [normal] * len(verts), paints, [range(len(verts))])
    return part


# ------------------------------------------------------------- blender out ---

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    material = bpy.data.materials.new('gouache')
    material.use_backface_culling = False
    return material


def to_object(name, part, material, parent=None, location=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in part.v], [], [list(f) for f in part.f])
    mesh.materials.append(material)
    colour = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    colour.data.foreach_set('color', [c for s in part.sun for c in (*s, 1.0)])
    shade = mesh.attributes.new('_shade', 'FLOAT_VECTOR', 'POINT')
    shade.data.foreach_set('vector', [c for s in part.shade for c in s])
    mesh.color_attributes.active_color = colour
    mesh.color_attributes.render_color_index = 0
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    mesh.normals_split_custom_set_from_vertices([tuple(n) for n in part.n])
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    obj.location = location
    return obj


def export(path):
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_yup=True, export_apply=False,
        export_normals=True, export_tangents=False, export_texcoords=False,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False,
        export_attributes=True, export_animations=True,
        export_animation_mode='NLA_TRACKS', export_force_sampling=True,
        export_optimize_animation_size=False,
    )


def seeded(seed):
    return random.Random(seed)
