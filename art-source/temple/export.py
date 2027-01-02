"""Run blender -b --factory-startup --python-exit-code 1 -P art-source/temple/export.py."""

import json
from os import environ
from pathlib import Path

import bpy


source = Path(environ["BOH_BLENDER"]) / "temple/26.2/models/block"
output = Path(__file__).resolve().parents[2] / "assets/models/temple"
corners = {
    "south": (6, 7, 5, 4),
    "north": (3, 2, 0, 1),
    "west": (2, 6, 4, 0),
    "east": (7, 3, 1, 5),
    "up": (2, 3, 7, 6),
    "down": (4, 5, 1, 0),
}


def read(name):
    return json.loads((source / (name + ".json")).read_text())


def build(name, elements, textures):
    vertices, faces, tiles = [], [], []
    for element in elements:
        start, end = element["from"], element["to"]
        base = len(vertices)
        for i in range(8):
            x = (end if i & 1 else start)[0]
            y = (end if i & 2 else start)[1]
            z = (end if i & 4 else start)[2]
            # Blender is Z-up. Exporting to glTF restores the course's Y-up axes.
            vertices.append(((x - 8) / 16, (8 - z) / 16, y / 16))
        for direction, face in element["faces"].items():
            order = corners[direction]
            turns = face.get("rotation", 0) // 90
            faces.append([base + order[(i + turns) % 4] for i in range(4)])
            tile = textures[face["texture"][1:]].split("/")[-1]
            tiles.append((tile, face["uv"]))

    mesh = bpy.data.meshes.new(name)
    # The game walks each quad clockwise. glTF needs outward-facing CCW normals.
    mesh.from_pydata(vertices, [], [face[::-1] for face in faces])
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    # Preserve the authoring order across glTF triangulation and material splits.
    mesh.attributes.new("_CORNER", "FLOAT", "CORNER")
    uv = mesh.uv_layers.new()
    corner = mesh.attributes["_CORNER"]
    for polygon, (tile, (u, v, r, b)) in zip(mesh.polygons, tiles):
        material = bpy.data.materials.get(tile)
        if not material:
            material = bpy.data.materials.new(tile)
            material.use_nodes = True
        if tile not in mesh.materials:
            mesh.materials.append(material)
        polygon.material_index = mesh.materials.find(tile)
        for index, (x, y) in zip(reversed(polygon.loop_indices), [(u, v), (r, v), (r, b), (u, b)]):
            uv.data[index].uv = (x / 16, 1 - y / 16)
            corner.data[index].value = 4 * polygon.index + 3 - index % 4

    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(output / (name + ".glb")),
        export_format="GLB",
        use_selection=True,
        export_attributes=True,
        export_texcoords=True,
        export_normals=True,
    )


output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
iron, post, side = read("template_anvil"), read("fence_post"), read("fence_side")
oak = read("oak_fence_post")["textures"]
build("anvil", iron["elements"], {**iron["textures"], **read("anvil")["textures"]})
build("post", post["elements"], oak)
build("connected", post["elements"] + side["elements"], {**oak, **read("oak_fence_side")["textures"]})
