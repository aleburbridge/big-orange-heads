"""blender -b assets/chess/chess-models.blend --python-exit-code 1 -P assets/chess/export.py"""

from pathlib import Path

import bpy

scene = bpy.context.scene
pieces = [obj for obj in scene.objects if obj.type == "MESH"]
scene.render.engine = "CYCLES"
scene.cycles.samples = 1
bpy.ops.object.select_all(action="DESELECT")
for piece in pieces:
    piece.select_set(True)
    bpy.context.view_layer.objects.active = piece
    # The kings have overlapping faces that collapse during decimation.
    if piece.name.upper() == "K":
        material = piece.active_material
        piece.data.remesh_voxel_size = 0.005
        bpy.ops.object.voxel_remesh()
        piece.data.materials.clear()
        piece.data.materials.append(material)
        piece.data.shade_smooth()

    # Preserve the knight's profile and spend fewer triangles on the round pawn.
    budget = {"K": 2200, "N": 2000, "P": 1000}.get(piece.name.upper(), 1500)
    triangle_count = len(piece.data.loop_triangles)
    if triangle_count > budget:
        simplify = piece.modifiers.new("Phone detail", "DECIMATE")
        simplify.ratio = budget / triangle_count
        simplify.use_collapse_triangulate = True
        for modifier in list(piece.modifiers):
            bpy.ops.object.modifier_apply(modifier=modifier.name)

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
    filepath=str(Path(__file__).with_name("chess_models.glb")),
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_texcoords=False,
    export_animations=False,
)
