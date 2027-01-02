"""Run with Blender -b --python-exit-code 1 -P repair-bonus-normals.py."""

import json
import struct
from pathlib import Path

from mathutils import Vector

path = Path(__file__).resolve().parents[2] / "assets/models/penguins/powerups/bonuses.glb"
source = path.read_bytes()
end = 20 + struct.unpack_from("<I", source, 12)[0]
doc = json.loads(source[20:end])
binary = bytearray(source[end + 8:])
mesh = next(node["mesh"] for node in doc["nodes"] if node["name"] == "dynamite")
primitive = doc["meshes"][mesh]["primitives"][0]


def offset(accessor):
    view = doc["bufferViews"][accessor["bufferView"]]
    return view.get("byteOffset", 0) + accessor.get("byteOffset", 0)


def vectors(accessor):
    assert accessor["componentType"] == 5126 and accessor["type"] == "VEC3"
    return [
        Vector(struct.unpack_from("<3f", binary, offset(accessor) + 12 * i))
        for i in range(accessor["count"])
    ]


positions = vectors(doc["accessors"][primitive["attributes"]["POSITION"]])
normal_accessor = doc["accessors"][primitive["attributes"]["NORMAL"]]
normals = vectors(normal_accessor)
indices = doc["accessors"][primitive["indices"]]
assert indices["componentType"] == 5123
triangles = struct.iter_unpack(
    "<3H", binary[offset(indices):offset(indices) + indices["count"] * 2]
)

# The flat details have two opposite windings with shared vertices. Averaging
# both sheets cancels the normals. Take the first incident face's winding.
missing = {i for i, normal in enumerate(normals) if normal.length < 1e-6}
if not missing:
    print("Dynamite normals already repaired.")
else:
    assert len(missing) == 28
    for a, b, c in triangles:
        normal = (positions[b] - positions[a]).cross(positions[c] - positions[a])
        if not normal.length:
            continue
        for i in missing.intersection((a, b, c)):
            normals[i] = normal.normalized()
            struct.pack_into("<3f", binary, offset(normal_accessor) + 12 * i, *normals[i])
            missing.remove(i)
    assert not missing
    normal_accessor["min"] = list(map(min, zip(*normals)))
    normal_accessor["max"] = list(map(max, zip(*normals)))
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    path.write_bytes(
        struct.pack("<4sII", b"glTF", 2, 28 + len(header) + len(binary))
        + struct.pack("<I4s", len(header), b"JSON") + header
        + source[end:end + 8] + binary
    )
    print("Repaired 28 dynamite normals.")
