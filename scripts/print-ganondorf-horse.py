"""Print the supplied Gallop action for Ready, phones and the track views.

blender -b "$BOH_BLENDER/race/ganondorf-horse.blend" --python-exit-code 1 -P scripts/print-ganondorf-horse.py
"""

import sys
from math import cos, radians, sin
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Vector

scene = bpy.context.scene
output = Path(__file__).resolve().parents[1] / "assets/sprites/race"
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.render_aa = "16"
shade = scene.display.shading
shade.light = "FLAT"
shade.color_type = "TEXTURE"
shade.show_backface_culling = True
scene.render.film_transparent = True
scene.render.resolution_percentage = 100
bpy.ops.object.camera_add()
camera = scene.camera = bpy.context.object
camera.data.type = "ORTHO"
# Print the left-facing half of the turn in 11.25-degree steps. The other
# half is reflected on the track. Keep the original side camera for Ready.
views = [(-6, 0.15, 20.4)]
for direction in [1, -1]:
    for step in range(1, 9):
        t = step / 8
        yaw = -6 + (90 * direction + 6) * t
        views.append((yaw, 0.15 + 0.85 * sin(t * radians(90)), 20.4 + 4.6 * t))


def render_sheet(name, angles, scale):
    w, h = 192 * scale, 144 * scale
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    sheet = np.empty((len(angles), h, 24, w, 4), dtype=np.float32)
    with TemporaryDirectory() as folder:
        for frame in range(24):
            scene.frame_set(frame)
            # Reference coordinates for the Ready rider in lettering.css.
            saddle = bpy.data.objects["mesh_6_vis4"]
            print(
                "Saddle",
                frame,
                [round(sum(p[i] for p in saddle.bound_box) / 8, 2) for i in range(3)],
            )
            for row, (angle, height, width) in enumerate(angles):
                direction = Vector((cos(radians(angle)), sin(radians(angle)), height))
                camera.data.ortho_scale = width
                camera.location = direction * 50 + Vector((0, 0.46, 5.1))
                camera.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
                scene.render.filepath = f"{folder}/{row}-{frame}.png"
                bpy.ops.render.render(write_still=True)
                image = bpy.data.images.load(scene.render.filepath)
                pixels = np.empty((h, w, 4), dtype=np.float32)
                image.pixels.foreach_get(pixels.ravel())
                if pixels[[0, -1], :, 3].any() or pixels[:, [0, -1], 3].any():
                    raise ValueError(f"Clipped pose {row}, {frame}")
                sheet[-1 - row, :, frame] = pixels
                bpy.data.images.remove(image)

    # The byte PNG buffers already contain display-referred colors.
    scene.view_settings.view_transform = "Raw"
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 95
    scene.render.image_settings.color_mode = "RGBA"
    atlas = bpy.data.images.new(
        name, width=24 * w, height=len(angles) * h, alpha=True, float_buffer=True
    )
    atlas.pixels.foreach_set(sheet.ravel())
    atlas.save_render(str(output / (name + ".webp")), scene=scene)


# The Ready sticker can fill a large part of the TV. Render its side view
# separately so the 17-angle in-race sheet stays small.
if "--side-only" not in sys.argv:
    render_sheet("ganondorf-turns", views, 1)
render_sheet("ganondorf", views[:1], 3)
