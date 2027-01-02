"""blender -b "$BOH_BLENDER/chess/chess-pieces.blend" --python-exit-code 1 -P art-source/chess/export.py"""

from pathlib import Path

import bpy

scene = bpy.context.scene
pieces = [obj for obj in scene.objects if obj.type == "MESH"]
scene.render.engine = "CYCLES"
scene.cycles.samples = 1
bpy.ops.object.select_all(action="DESELECT")
for piece in pieces:
    piece.select_set(True)

    colors = piece.data.color_attributes.new("Finish", "BYTE_COLOR", "POINT")
    piece.data.color_attributes.active_color = colors
    piece.data.color_attributes.render_color_index = piece.data.color_attributes.active_color_index

# Transfer the procedural base colors without baking the studio lighting.
bpy.context.view_layer.objects.active = pieces[0]
bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"}, target="VERTEX_COLORS")
for material in {piece.active_material for piece in pieces}:
    nodes = material.node_tree
    shader = next(node for node in nodes.nodes if node.type == "BSDF_PRINCIPLED")
    finish = nodes.nodes.new("ShaderNodeVertexColor")
    finish.layer_name = "Finish"
    nodes.links.new(finish.outputs["Color"], shader.inputs["Base Color"])

bpy.ops.export_scene.gltf(
    filepath=str(Path(__file__).resolve().parents[2] / "assets/models/chess/chess_models.glb"),
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_texcoords=False,
    export_animations=False,
)
