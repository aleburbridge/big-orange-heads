"""Export the Genie's faceted jewel in the kororā Head bone's local frame."""
from math import pi
from pathlib import Path

import bpy

# Use the loose Stephane setting. Only its back edge needs a new fit.
source = bpy.data.objects["bat-gem"]
mesh = source.data.copy()
jewel = bpy.data.objects.new("Forehead jewel", mesh)
bpy.context.collection.objects.link(jewel)
for v in mesh.vertices:
    if v.co.y > 0.5:
        v.co.y = 0.78
jewel.scale = (0.125,) * 3
jewel.rotation_euler = (-0.59, 0, pi)
jewel.location = (0, 0.4, 0.386)

# Bake the Opal palette into the facets so they stay legible across the ice.
colors = mesh.color_attributes.new(name="Opal", type="BYTE_COLOR", domain="CORNER")
for face in mesh.polygons:
    x, _, z = face.normal
    if mesh.materials[face.material_index].name == "rim":
        color = (1, 0.72 + 0.21 * z, 0.12)
    elif z > 0.5:
        color = (0.86, 1, 1)
    elif z < -0.5:
        color = (0.45, 0.15, 0.96)
    elif abs(x) > 0.5:
        color = (0.1, 0.45 + 0.38 * z, 1) if x < 0 else (0.93, 0.31, 0.92)
    else:
        color = (0.18, 0.97, 1)
    for i in face.loop_indices:
        colors.data[i].color_srgb = (*color, 1)
mesh.materials.clear()
opal = bpy.data.materials.new("Opal")
opal.use_nodes = True
nodes = opal.node_tree.nodes
nodes.clear()
glow = nodes.new("ShaderNodeBackground")
glow.inputs[0].default_value = (1, 1, 1, 1)
output = nodes.new("ShaderNodeOutputMaterial")
opal.node_tree.links.new(glow.outputs[0], output.inputs[0])
mesh.materials.append(opal)
bpy.ops.object.select_all(action="DESELECT")
jewel.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=str(Path(__file__).resolve().parents[3] / "assets/models/penguins/jewel.glb"),
    use_selection=True, export_vertex_color="ACTIVE",
)
