"""blender -b "$BOH_BLENDER/heart.blend" -P scripts/print-heart.py (Blender 4.5 and ffmpeg)."""

import random
import subprocess
import tempfile
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

art = Path(__file__).resolve().parents[1] / "assets/sprites/art"
scene = bpy.context.scene
heart = list(scene.objects)
center = Vector((0.48, 0.16, 1.98))
rng = random.Random(29)
for obj in heart:
    obj.data.transform(obj.matrix_world)
    obj.matrix_world.identity()
    for face in obj.data.polygons:
        face.use_smooth = False
    shader = obj.active_material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = 0.38

scene.render.engine = "CYCLES"
scene.cycles.samples = 16
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = True
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Khronos PBR Neutral"
scene.world = bpy.data.worlds.new("Stage")
scene.world.color = (0.34, 0.28, 0.35)


def aim(obj):
    obj.rotation_euler = (center - obj.location).to_track_quat("-Z", "Y").to_euler()


bpy.ops.object.camera_add(location=center + Vector((-1.6, -6, 1)))
camera = scene.camera = bpy.context.object
camera.data.type = "ORTHO"
aim(camera)
for location, power, color in [
    ((-3, -4, 6), 600, (1, 0.83, 0.66)),
    ((3, 2, 4), 700, (1, 0.43, 0.25)),
    ((4, -3, 1), 190, (0.87, 0.65, 1)),
]:
    bpy.ops.object.light_add(type="AREA", location=location)
    light = bpy.context.object
    aim(light)
    light.data.energy = power
    light.data.color = color
    light.data.shape = "DISK"
    light.data.size = 3


def render(path, size, span):
    camera.data.ortho_scale = span
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def fracture(obj):
    # Group neighboring faces, keeping the original UVs on each shard.
    seeds = rng.sample([p.center.copy() for p in obj.data.polygons], 26)
    cells = [
        min(range(len(seeds)), key=lambda i: (seeds[i] - p.center).length_squared)
        for p in obj.data.polygons
    ]
    for cell, pivot in enumerate(seeds):
        mesh = bmesh.new()
        mesh.from_mesh(obj.data)
        discard = [f for f in mesh.faces if cells[f.index] != cell]
        bmesh.ops.delete(mesh, geom=discard, context="FACES")
        if mesh.faces:
            piece = obj.copy()
            piece.hide_render = False
            piece.data = obj.data.copy()
            scene.collection.objects.link(piece)
            mesh.to_mesh(piece.data)
            for vert in piece.data.vertices:
                vert.co -= pivot
            piece.modifiers.new("Edge", "SOLIDIFY").thickness = 0.035
            impulse = (pivot - center).normalized() * rng.uniform(3.2, 6.2)
            impulse.z += 1.8
            spin = Vector([rng.uniform(-9, 9) for _ in range(3)])
            yield piece, pivot, impulse, spin
        mesh.free()
    obj.hide_render = True


with tempfile.TemporaryDirectory() as tmp:
    render(Path(tmp) / "heart.png", 400, 2.52)
    shards = [part for obj in heart for part in fracture(obj)]
    scene.cycles.samples = 12
    scene.cycles.use_denoising = False
    for i in range(16):
        t = (i + 1) / 20
        for obj, pivot, velocity, spin in shards:
            obj.location = pivot + velocity * t - Vector((0, 0, 5 * t * t))
            obj.rotation_euler = spin * t
            obj.scale = (1 - t**2,) * 3
        render(Path(tmp) / f"{i}.png", 640, 12.6)
    subprocess.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-i",
            f"{tmp}/%d.png",
            "-vf",
            "tile=4x4",
            "-frames:v",
            "1",
            f"{tmp}/burst.png",
        ],
        check=True,
    )
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = 92
    scene.view_settings.view_transform = "Standard"
    for source, dest in [("heart", "genie-heart"), ("burst", "heart-burst")]:
        image = bpy.data.images.load(f"{tmp}/{source}.png")
        image.save_render(filepath=str(art / f"{dest}.webp"), scene=scene)
