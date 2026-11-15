#!/usr/bin/env python3
"""Give the windmill's sails a node of their own, so the game can turn them.

The model arrives as one mesh. This sorts its triangles into the mill and the
four sails (the loose parts that hang in front of the cap, above the door), and
rewrites the index buffer in place as mill-then-sails with one accessor each.
Nothing else in the file changes, and running it twice is harmless.

    python3 tools/split-windmill-sails.py
"""
import json
import struct
from pathlib import Path

import numpy as np

PATH = Path(__file__).resolve().parent.parent / 'public/assets/models/village/windmill.glb'
# Sails are thin parts in this slab of depth, with their middles well above the door.
SAIL_Z = (1.12, 1.48)
SAIL_MIN_CENTRE_Y = 2.5
# The axis the sails turn about, in the model's own space.
HUB = [0.0, 4.55, 1.3]


def main() -> None:
    raw = PATH.read_bytes()
    json_len = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20 + json_len])
    bin_start = 20 + json_len + 8
    blob = bytearray(raw[bin_start:])

    if any(node.get('name') == 'Sails' for node in doc['nodes']):
        print('windmill.glb already has a Sails node')
        return

    prim = doc['meshes'][0]['primitives'][0]

    def view(index: int, width: int, dtype: str) -> np.ndarray:
        accessor = doc['accessors'][index]
        buffer_view = doc['bufferViews'][accessor['bufferView']]
        offset = buffer_view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        return np.frombuffer(blob, dtype, accessor['count'] * width, offset).reshape(-1, width)

    positions = view(prim['attributes']['POSITION'], 3, '<f4')
    index_accessor = doc['accessors'][prim['indices']]
    assert index_accessor['componentType'] == 5123, 'expected 16-bit indices'
    triangles = view(prim['indices'], 1, '<u2').reshape(-1, 3).copy()

    # Loose parts: triangles joined through vertices at the same position.
    welded: dict[tuple, int] = {}
    weld = np.array([welded.setdefault(tuple(p), len(welded)) for p in np.round(positions, 4)])
    parent = list(range(len(welded)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for a, b, c in weld[triangles]:
        root = find(a)
        parent[find(b)] = root
        parent[find(c)] = root
    part = np.array([find(i) for i in weld])

    sail_parts = set()
    for root in np.unique(part):
        points = positions[part == root]
        low, high = points.min(0), points.max(0)
        if low[2] >= SAIL_Z[0] and high[2] <= SAIL_Z[1] and (low[1] + high[1]) / 2 > SAIL_MIN_CENTRE_Y:
            sail_parts.add(root)
    is_sail = np.array([part[t[0]] in sail_parts for t in triangles])
    mill, sails = triangles[~is_sail], triangles[is_sail]
    assert len(sails) > 0 and len(mill) > 0

    buffer_view = doc['bufferViews'][index_accessor['bufferView']]
    offset = buffer_view.get('byteOffset', 0) + index_accessor.get('byteOffset', 0)
    packed = np.concatenate([mill.reshape(-1), sails.reshape(-1)]).astype('<u2').tobytes()
    blob[offset:offset + len(packed)] = packed

    index_accessor['count'] = int(mill.size)
    sails_accessor = dict(index_accessor, count=int(sails.size), byteOffset=index_accessor.get('byteOffset', 0) + int(mill.size) * 2)
    doc['accessors'].append(sails_accessor)
    doc['meshes'].append({
        'name': 'SailsMesh',
        'primitives': [dict(prim, indices=len(doc['accessors']) - 1)],
    })
    doc['nodes'].append({'mesh': len(doc['meshes']) - 1, 'name': 'Sails', 'extras': {'hub': HUB}})
    doc['scenes'][0]['nodes'].append(len(doc['nodes']) - 1)

    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    body = struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
    PATH.write_bytes(struct.pack('<4sII', b'glTF', 2, 12 + len(body)) + body)
    print(f'windmill.glb: {len(mill)} mill triangles, {len(sails)} sail triangles')


if __name__ == '__main__':
    main()
