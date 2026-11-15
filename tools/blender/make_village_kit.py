"""Builds the village kit models. Run from the repository root:

    python3 tools/blender/make_atlas.py /tmp/village_kit_atlas.png
    blender -b --python tools/blender/make_village_kit.py -- /tmp/village_kit_atlas.png public/assets/models/kit
    python3 tools/optimize-models.py

Every model is chunky and bevelled with smooth normals (the game's ink outline is an
inverted hull, which splits apart on hard-edged normals), stands on z = 0 with its
origin at the bottom centre, and faces -Y here, which is +Z ("toward the camera")
in the game. One material, one shared atlas; each part is mapped into one swatch.
"""
import math
import os
import sys

import bpy

ATLAS, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
SWATCHES = ['wood', 'wood_dark', 'wood_pale', 'stone', 'stone_pale', 'iron', 'glow', 'awning_red', 'cream', 'straw',
            'water', 'leaf', 'leaf_dark', 'pumpkin', 'apple', 'soil', 'petal_pink', 'petal_white', 'cloth_blue', 'duck']
COLUMNS, ROWS = 4, 5
material = None


def reset():
    global material
    bpy.ops.wm.read_factory_settings(use_empty=True)
    material = bpy.data.materials.new('kit/surface')
    material.use_nodes = True
    nodes = material.node_tree.nodes
    shader = next(node for node in nodes if node.type == 'BSDF_PRINCIPLED')
    image = nodes.new('ShaderNodeTexImage')
    image.image = bpy.data.images.load(ATLAS)
    material.node_tree.links.new(image.outputs['Color'], shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value = 0.9
    shader.inputs['Metallic'].default_value = 0.0


def paint(obj, swatch, bevel=0.035, planar=False):
    """Bevel, smooth, and map the whole object into one atlas swatch."""
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if bevel > 0:
        modifier = obj.modifiers.new('bevel', 'BEVEL')
        modifier.width = bevel
        modifier.segments = 2
        modifier.limit_method = 'ANGLE'
        modifier.angle_limit = math.radians(40)
    weighted = obj.modifiers.new('normals', 'WEIGHTED_NORMAL')
    weighted.keep_sharp = False
    bpy.ops.object.convert(target='MESH')
    for polygon in obj.data.polygons:
        polygon.use_smooth = True

    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')
    if planar:
        # One unbroken sheet seen from above (water): map it straight down, so no
        # seam between islands shows as a wedge of a different shade.
        xs = [v.co.x for v in obj.data.vertices]
        ys = [v.co.y for v in obj.data.vertices]
        for polygon in obj.data.polygons:
            for loop_index in polygon.loop_indices:
                co = obj.data.vertices[obj.data.loops[loop_index].vertex_index].co
                uv = obj.data.uv_layers.active.data[loop_index].uv
                uv.x = (co.x - min(xs)) / (max(xs) - min(xs))
                uv.y = (co.y - min(ys)) / (max(ys) - min(ys))
    index = SWATCHES.index(swatch)
    row, column = divmod(index, COLUMNS)
    inset = 0.12
    u0 = (column + inset) / COLUMNS
    v0 = 1 - (row + 1 - inset) / ROWS
    width = (1 - 2 * inset) / COLUMNS
    height = (1 - 2 * inset) / ROWS
    for loop in obj.data.uv_layers.active.data:
        loop.uv.x = u0 + loop.uv.x * width
        loop.uv.y = v0 + loop.uv.y * height
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj


def box(size, at, swatch, rot=(0, 0, 0), bevel=0.035):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=rot)
    obj = bpy.context.active_object
    obj.scale = size
    return paint(obj, swatch, bevel)


def cyl(radius, height, at, swatch, top=None, sides=10, rot=(0, 0, 0), bevel=0.03):
    """`at` is the centre. `top` is the top radius (default the same; 0 makes a cone)."""
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=radius, radius2=radius if top is None else top,
                                    depth=height, location=at, rotation=rot)
    return paint(bpy.context.active_object, swatch, bevel)


def ball(radius, at, swatch, scale=(1, 1, 1), detail=2):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=radius, location=at)
    obj = bpy.context.active_object
    obj.scale = scale
    return paint(obj, swatch, 0)


def export(name):
    meshes = [obj for obj in bpy.data.objects if obj.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    low = [min(v.co[i] for v in joined.data.vertices) for i in range(3)]
    high = [max(v.co[i] for v in joined.data.vertices) for i in range(3)]
    # Reported in the game's axes: x, y up, z toward the camera (which is -Y here).
    print(f'KIT {name} x {low[0]:.2f}..{high[0]:.2f}  y {low[2]:.2f}..{high[2]:.2f}  z {-high[1]:.2f}..{-low[1]:.2f}')
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{name}.glb'), export_format='GLB', use_selection=True,
                              export_apply=True, export_yup=True, export_animations=False)


def lamp_post():
    reset()
    cyl(0.2, 0.22, (0, 0, 0.11), 'stone', top=0.15, sides=8)
    cyl(0.07, 2.3, (0, 0, 1.3), 'iron', sides=8)
    box((0.62, 0.07, 0.07), (0.25, 0, 2.42), 'iron', bevel=0.015)
    box((0.3, 0.3, 0.06), (0.5, 0, 2.3), 'iron', bevel=0.015)
    box((0.22, 0.22, 0.3), (0.5, 0, 2.12), 'glow', bevel=0.03)
    cyl(0.2, 0.14, (0.5, 0, 1.93), 'iron', top=0.06, sides=4, rot=(math.pi, 0, math.pi / 4), bevel=0.01)
    export('lamp_post')


def market_stall():
    reset()
    for x in (-1.1, 1.1):
        for y in (-0.55, 0.55):
            box((0.11, 0.11, 2.2 if y > 0 else 1.9), (x, y, 1.1 if y > 0 else 0.95), 'wood_dark', bevel=0.02)
    box((2.5, 1.3, 0.1), (0, 0, 0.85), 'wood_pale')
    box((2.4, 0.08, 0.5), (0, -0.62, 0.55), 'wood')
    # Striped awning, sloping down toward the front.
    for i in range(6):
        x = -1.15 + i * 0.46
        box((0.47, 1.62, 0.07), (x, -0.02, 2.07), 'awning_red' if i % 2 == 0 else 'cream',
            rot=(math.radians(-10.5), 0, 0), bevel=0.02)
        cyl(0.235, 0.07, (x, -0.83, 1.86), 'awning_red' if i % 2 == 0 else 'cream', sides=8,
            rot=(math.pi / 2, 0, 0), bevel=0.01)
    # Produce.
    box((0.6, 0.45, 0.2), (-0.75, -0.2, 1.0), 'wood', bevel=0.02)
    for dx, dy in ((-0.9, -0.25), (-0.72, -0.12), (-0.58, -0.28), (-0.78, -0.3)):
        ball(0.11, (dx, dy, 1.15), 'apple')
    box((0.6, 0.45, 0.2), (0.0, -0.2, 1.0), 'wood', bevel=0.02)
    for dx, dy in ((-0.14, -0.26), (0.06, -0.14), (0.16, -0.3)):
        ball(0.13, (dx, dy, 1.16), 'pumpkin', scale=(1, 1, 0.8))
    cyl(0.2, 0.3, (0.75, -0.15, 1.05), 'straw', top=0.24, sides=9)
    for dx, dy in ((0.68, -0.2), (0.82, -0.1), (0.75, -0.24)):
        ball(0.09, (dx, dy, 1.24), 'leaf', scale=(1, 1, 1.3), detail=1)
    export('market_stall')


def barrel():
    reset()
    cyl(0.3, 0.3, (0, 0, 0.15), 'wood', top=0.37, sides=12)
    cyl(0.37, 0.3, (0, 0, 0.45), 'wood', sides=12)
    cyl(0.37, 0.3, (0, 0, 0.75), 'wood', top=0.3, sides=12)
    for z in (0.3, 0.6):
        cyl(0.385, 0.06, (0, 0, z), 'iron', sides=12, bevel=0.01)
    cyl(0.27, 0.03, (0, 0, 0.9), 'wood_dark', sides=12, bevel=0.01)
    export('barrel')


def crates():
    reset()
    def crate(size, at, turn):
        box((size, size, size), at, 'wood_pale', rot=(0, 0, turn))
        for z in (-0.36, 0.36):
            box((size * 1.04, size * 1.04, size * 0.12), (at[0], at[1], at[2] + z * size), 'wood', rot=(0, 0, turn), bevel=0.015)
    crate(0.7, (-0.3, 0.05, 0.35), 0.15)
    crate(0.62, (0.42, -0.08, 0.31), -0.25)
    crate(0.55, (-0.12, 0.0, 0.975), 0.5)
    export('crates')


def hay_bales():
    reset()
    def round_bale(at, turn):
        cyl(0.55, 0.9, at, 'straw', sides=14, rot=(math.pi / 2, 0, turn), bevel=0.06)
        for offset in (-0.25, 0.25):
            dx, dy = -math.sin(turn) * offset, math.cos(turn) * offset
            cyl(0.565, 0.05, (at[0] + dx, at[1] + dy, at[2]), 'wood_pale', sides=14, rot=(math.pi / 2, 0, turn), bevel=0.01)
    round_bale((-0.55, 0.1, 0.55), 0.2)
    round_bale((0.62, -0.05, 0.55), -0.35)
    box((1.0, 0.55, 0.5), (0.05, -0.75, 0.25), 'straw', rot=(0, 0, 0.1), bevel=0.07)
    export('hay_bales')


def pond():
    reset()
    bpy.ops.mesh.primitive_cone_add(vertices=22, radius1=2.9, radius2=2.9, depth=0.08, location=(0, 0, 0.04))
    water = bpy.context.active_object
    water.scale = (1.15, 0.85, 1)
    paint(water, 'water', bevel=0, planar=True)
    # A ring of stones round the rim, no two alike.
    count = 26
    for i in range(count):
        angle = i / count * math.tau
        wobble = 1 + 0.035 * math.sin(i * 2.3)
        x = math.cos(angle) * 2.9 * 1.15 * wobble
        y = math.sin(angle) * 2.9 * 0.85 * wobble
        size = 0.34 + 0.1 * math.sin(i * 1.7) ** 2
        ball(size, (x, y, 0.1), 'stone' if i % 3 else 'stone_pale', scale=(1.15, 0.9, 0.62), detail=1)
    for x, y, r in ((-1.2, 0.5, 0.42), (-0.6, 1.0, 0.3), (1.3, -0.6, 0.38), (0.9, 0.9, 0.27)):
        cyl(r, 0.03, (x, y, 0.095), 'leaf', sides=9, bevel=0.01)
    ball(0.09, (-1.15, 0.55, 0.16), 'petal_pink', detail=1)
    ball(0.08, (1.3, -0.62, 0.16), 'petal_white', detail=1)
    # Reeds at the back.
    for i, (x, y) in enumerate(((-2.2, 1.6), (-1.9, 1.85), (-2.45, 1.3), (2.3, 1.5), (2.05, 1.8))):
        cyl(0.035, 1.1 + 0.2 * (i % 2), (x, y, 0.6), 'leaf_dark', sides=5, bevel=0)
        cyl(0.07, 0.3, (x, y, 1.2 + 0.2 * (i % 2)), 'wood_dark', sides=6, bevel=0.02)
    # A duck.
    ball(0.26, (0.2, -0.1, 0.24), 'duck', scale=(1.25, 0.85, 0.75))
    ball(0.15, (0.44, -0.1, 0.5), 'duck')
    cyl(0.06, 0.16, (0.62, -0.1, 0.48), 'pumpkin', top=0.02, sides=6, rot=(0, math.pi / 2, 0), bevel=0)
    cyl(0.1, 0.2, (-0.1, -0.1, 0.34), 'duck', top=0.0, sides=6, rot=(0, -math.pi / 2.6, 0), bevel=0)
    export('pond')


def gate_arch():
    reset()
    for x in (-1.95, 1.95):
        box((0.5, 0.5, 0.45), (x, 0, 0.225), 'stone')
        box((0.32, 0.32, 3.0), (x, 0, 1.95), 'wood')
        box((0.44, 0.44, 0.12), (x, 0, 3.5), 'wood_dark', bevel=0.02)
        box((0.07, 0.07, 0.4), (x * 0.86, -0.2, 2.75), 'iron', bevel=0.01)
        box((0.24, 0.24, 0.32), (x * 0.86, -0.2, 2.45), 'glow', bevel=0.03)
    box((4.5, 0.26, 0.3), (0, 0, 3.25), 'wood_dark')
    # A shallow arch of five boards under the beam.
    for i in range(5):
        t = (i - 2) / 2
        box((0.85, 0.12, 0.42), (t * 1.5, -0.02, 3.0 - 0.28 * t * t - 0.05), 'cream',
            rot=(0, math.radians(21) * t, 0), bevel=0.03)
    for x in (-1.2, 0, 1.2):
        ball(0.13, (x, -0.1, 3.5), 'awning_red', detail=1)
    export('gate_arch')


def scarecrow():
    reset()
    box((0.1, 0.1, 1.9), (0, 0, 0.95), 'wood_dark', bevel=0.02)
    box((1.5, 0.09, 0.09), (0, 0, 1.4), 'wood_dark', bevel=0.02)
    box((0.62, 0.34, 0.72), (0, 0, 1.2), 'cloth_blue', bevel=0.08)
    for x in (-0.52, 0.52):
        box((0.46, 0.22, 0.22), (x, 0, 1.4), 'cloth_blue', bevel=0.06)
        ball(0.12, (x * 1.5, 0, 1.4), 'straw', scale=(1.5, 0.8, 0.8), detail=1)
    ball(0.27, (0, 0, 1.82), 'cream', scale=(1, 0.95, 1))
    cyl(0.48, 0.05, (0, 0, 2.0), 'straw', sides=12, bevel=0.02)
    cyl(0.25, 0.3, (0, 0, 2.15), 'straw', top=0.1, sides=10)
    cyl(0.05, 0.14, (0, -0.3, 1.8), 'pumpkin', top=0.0, sides=6, rot=(math.pi / 2, 0, 0), bevel=0)
    for x in (-0.1, 0.1):
        ball(0.04, (x, -0.24, 1.9), 'iron', detail=1)
    ball(0.16, (0, 0, 0.78), 'straw', scale=(1.6, 1.0, 0.6), detail=1)
    export('scarecrow')


def flower_bed():
    reset()
    box((2.2, 0.95, 0.24), (0, 0, 0.12), 'soil', bevel=0.05)
    for i in range(7):
        x = -1.08 + i * 0.36
        for y in (-0.5, 0.5):
            ball(0.19, (x, y, 0.13), 'stone_pale' if i % 2 else 'stone', scale=(1.1, 0.8, 0.9), detail=1)
    for y in (-0.24, 0.24):
        for x in (-1.14, 1.14):
            ball(0.19, (x, y, 0.13), 'stone', scale=(0.8, 1.1, 0.9), detail=1)
    colours = ['petal_pink', 'petal_white', 'glow', 'apple', 'petal_pink', 'cloth_blue']
    for i in range(12):
        x = -0.85 + (i % 6) * 0.34
        y = -0.2 + (i // 6) * 0.4 + 0.05 * math.sin(i * 2.1)
        h = 0.42 + 0.14 * math.sin(i * 1.3) ** 2
        cyl(0.025, h, (x, y, 0.24 + h / 2), 'leaf_dark', sides=5, bevel=0)
        ball(0.1, (x, y, 0.3), 'leaf', scale=(1.4, 1.4, 0.7), detail=1)
        ball(0.105, (x, y, 0.26 + h), colours[(i * 5) % 6], scale=(1, 1, 0.75), detail=1)
    export('flower_bed')


def apple_basket():
    reset()
    cyl(0.3, 0.42, (0, 0, 0.21), 'straw', top=0.42, sides=11)
    cyl(0.44, 0.07, (0, 0, 0.42), 'wood_pale', sides=11, bevel=0.02)
    for x, y, z in ((-0.15, -0.1, 0.5), (0.14, -0.12, 0.5), (0.0, 0.16, 0.5), (0.0, -0.02, 0.62), (0.2, 0.12, 0.49), (-0.2, 0.12, 0.49)):
        ball(0.13, (x, y, z), 'apple')
    ball(0.13, (0.62, -0.2, 0.12), 'apple')
    cyl(0.03, 0.08, (0.0, -0.02, 0.77), 'wood_dark', sides=5, bevel=0)
    export('apple_basket')


def fence_picket():
    # One board, 0.95 m tall with a rounded top. The game stands hundreds of these
    # along the fence line (src/world/Fence.ts), so it is kept light.
    reset()
    box((0.17, 0.07, 0.86), (0, 0, 0.43), 'petal_white', bevel=0.02)
    cyl(0.085, 0.07, (0, 0, 0.86), 'petal_white', sides=10, rot=(math.pi / 2, 0, 0), bevel=0.015)
    export('fence_picket')


def fence_post():
    reset()
    box((0.3, 0.3, 0.12), (0, 0, 0.06), 'stone_pale', bevel=0.03)
    box((0.22, 0.22, 1.1), (0, 0, 0.6), 'petal_white', bevel=0.03)
    box((0.3, 0.3, 0.07), (0, 0, 1.17), 'petal_white', bevel=0.02)
    ball(0.12, (0, 0, 1.3), 'petal_white', detail=2)
    export('fence_post')


def fence_rail():
    # One metre long, centred, running along x: the game stretches it between two pickets.
    reset()
    box((1.0, 0.05, 0.09), (0, 0, 0), 'petal_white', bevel=0.015)
    export('fence_rail')


for make in (fence_picket, fence_post, fence_rail, lamp_post, market_stall, barrel, crates, hay_bales, pond, gate_arch, scarecrow, flower_bed, apple_basket):
    make()
