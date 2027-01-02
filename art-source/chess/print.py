"""blender -b --factory-startup --python-exit-code 1 -P art-source/chess/print.py"""

from pathlib import Path
from math import radians
import bpy
from mathutils import Vector

root = Path(__file__).parent
out = root.parents[1] / "assets/sprites/art/chess"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=str(root.parents[1] / "assets/models/chess/chess_models.glb"))
models = list(scene.objects)
for model in models:
    scene.collection.objects.unlink(model)

scene.render.engine = "CYCLES"
scene.cycles.samples = 64
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 1
scene.render.film_transparent = True
scene.render.resolution_percentage = 100
scene.render.resolution_y = 80
scene.render.resolution_x = 64 * 48
scene.view_settings.view_transform = "Standard"
scene.world = bpy.data.worlds.new("Fill")
scene.world.color = (0.56, 0.54, 0.49)
scene.world.cycles_visibility.glossy = False
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.quality = 94


def light(position, color, energy):
    bpy.ops.object.light_add(type="SUN", location=position)
    sun = bpy.context.object
    sun.rotation_euler = Vector(position).to_track_quat("Z", "Y").to_euler()
    sun.data.color = color
    sun.data.energy = energy
    sun.data.use_shadow = False


light((-4, -4, 6), (1, 0.91, 0.74), 2.5)
light((3, 2, 4), (1, 1, 1), 2)
bpy.ops.object.camera_add(location=(0, -4.9, 0.95))
camera = scene.camera = bpy.context.object
camera.rotation_euler = camera.location.to_track_quat("Z", "Y").to_euler()
camera.data.type = "ORTHO"
camera.data.ortho_scale = scene.render.resolution_x / 80

# Print the old 0.18cqw offset and 0.2cqw blur once at the strip resolution.
scene.use_nodes = True
tree = scene.node_tree
tree.nodes.clear()
layers = tree.nodes.new("CompositorNodeRLayers")
blur = tree.nodes.new("CompositorNodeBlur")
blur.filter_type = "GAUSS"
blur.size_x = blur.size_y = 3
tree.links.new(layers.outputs["Alpha"], blur.inputs["Image"])
move = tree.nodes.new("CompositorNodeTranslate")
move.inputs["Y"].default_value = -1.15
tree.links.new(blur.outputs["Image"], move.inputs["Image"])
shadow = tree.nodes.new("CompositorNodeSetAlpha")
shadow.inputs["Image"].default_value = (0.015, 0.008, 0.003, 0.5)
tree.links.new(move.outputs["Image"], shadow.inputs["Alpha"])
over = tree.nodes.new("CompositorNodeAlphaOver")
tree.links.new(shadow.outputs["Image"], over.inputs[1])
tree.links.new(layers.outputs["Image"], over.inputs[2])
tree.links.new(
    over.outputs["Image"], tree.nodes.new("CompositorNodeComposite").inputs["Image"]
)

for model in models:
    if model.name == "k":
        continue
    copies = []
    for i in range(48):
        obj = model.copy()
        scene.collection.objects.link(obj)
        obj.location = ((i - 23.5) * 0.8, 0, 0.01)
        obj.rotation_mode = "XYZ"
        obj.rotation_euler.z = radians(
            (-72 if model.name.upper() == "N" else 14) + i * 7.5
        )
        obj.visible_shadow = False
        copies.append(obj)
    prefix = "white" if model.name.isupper() else "black"
    scene.render.filepath = str(out / f"{prefix}-{model.name.lower()}.webp")
    bpy.ops.render.render(write_still=True)
    # Static black pieces only need the first angle. Keep the full strip
    # for Identity Theft. Crop before encoding to avoid a second lossy pass.
    if prefix == "black":
        scene.render.use_border = scene.render.use_crop_to_border = True
        scene.render.border_min_x = scene.render.border_min_y = 0
        scene.render.border_max_x = 1 / 48
        scene.render.border_max_y = 1
        scene.render.filepath = str(out / f"black-{model.name}-still.webp")
        bpy.ops.render.render(write_still=True)
        scene.render.use_border = scene.render.use_crop_to_border = False
    for obj in copies:
        bpy.data.objects.remove(obj, do_unlink=True)
