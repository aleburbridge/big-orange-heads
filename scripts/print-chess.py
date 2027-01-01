"""blender -b assets/chess/chess-models.blend --python-exit-code 1 -P scripts/print-chess.py"""

from math import radians, tau
from pathlib import Path

import bpy
from mathutils import Matrix

output = Path(__file__).resolve().parents[1] / "public/art/chess"
frames = 48
size = 144
scene = bpy.context.scene
scene.render.resolution_x = frames * size
scene.render.resolution_y = size
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 92
scene.render.image_settings.color_mode = "RGBA"
scene.camera.location = ((frames - 1) / 2, -10, 0)
scene.camera.data.ortho_scale = frames
scene.cycles.samples = 8
models = {obj.name: obj for obj in scene.objects if obj.type == "MESH"}
for model in models.values():
    model.hide_render = True

# Each row shares one mesh. Tilt the turntable toward the viewer to show the crown.
for code in "PRNBQKprnbq":
    model = models[code]
    start = radians(-72 if code.upper() == "N" else 14)
    poses = []
    for frame in range(frames):
        pose = model.copy()
        pose.hide_render = False
        scene.collection.objects.link(pose)
        pose.matrix_world = (
            Matrix.Translation((frame, 0, 0.01))
            @ Matrix.Rotation(radians(11), 4, "X")
            @ Matrix.Rotation(start + tau * frame / frames, 4, "Z")
        )
        poses.append(pose)
    side = "white" if code.isupper() else "black"
    scene.render.filepath = str(output / f"{side}-{code.lower()}.webp")
    bpy.ops.render.render(write_still=True)
    for pose in poses:
        bpy.data.objects.remove(pose, do_unlink=True)
