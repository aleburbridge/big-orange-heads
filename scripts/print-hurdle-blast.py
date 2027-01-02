"""Build or reprint the hurdle fireball in Blender 4.5.

blender -b --factory-startup --python-exit-code 1 -P scripts/print-hurdle-blast.py
Pass "$BOH_BLENDER/race/hurdle-blast.blend" in place of --factory-startup to print edits.
"""

from math import cos, exp, pi, sin
from os import environ
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
frames, size = 18, 144
rng = Random(31)


def fire():
    # Rough, incandescent interiors cool into a dark rolling smoke rim.
    mat = bpy.data.materials.new("Flame to soot")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    nodes.clear()
    link = mat.node_tree.links.new

    def node(kind, x, y):
        n = nodes.new("ShaderNode" + kind)
        n.location = (x, y)
        return n

    texture = node("TexCoord", -970, 150)
    noise = node("TexNoise", -760, 150)
    noise.inputs["Scale"].default_value = 2.8
    noise.inputs["Detail"].default_value = 4
    noise.inputs["Roughness"].default_value = 0.67
    link(texture.outputs["Object"], noise.inputs["Vector"])
    edge = node("LayerWeight", -760, -230)
    shape = node("Math", -490, 100)
    shape.operation = "MULTIPLY_ADD"
    link(edge.outputs["Facing"], shape.inputs[0])
    shape.inputs[1].default_value = -0.32
    link(noise.outputs[0], shape.inputs[2])
    heat = node("Math", -270, 100)
    heat.operation = "ADD"
    link(shape.outputs[0], heat.inputs[0])
    for f, glow in [(1, 0.65), (3, 0.39), (6, 0.23), (10, 0.04), (13, -0.15), (18, -0.26)]:
        heat.inputs[1].default_value = glow
        heat.inputs[1].keyframe_insert("default_value", frame=f)
    ramp = node("ValToRGB", -50, 100)
    link(heat.outputs[0], ramp.inputs[0])
    colors = ramp.color_ramp.elements
    colors[0].color = (0.009, 0.007, 0.013, 1)
    for pos, rgb in [
        (0.23, (0.067, 0.051, 0.063)), (0.34, (0.21, 0.17, 0.16)),
        (0.41, (0.12, 0.029, 0.009)), (0.48, (0.74, 0.045, 0.002)),
        (0.57, (1, 0.22, 0.002)), (0.68, (1, 0.61, 0.02)),
        (0.79, (1, 0.96, 0.33)), (0.93, (1, 1, 0.92)),
    ]:
        colors.new(pos).color = (*rgb, 1)
    emission = node("Emission", 260, 100)
    link(ramp.outputs[0], emission.inputs[0])
    link(emission.outputs[0], node("OutputMaterial", 480, 100).inputs[0])
    return mat


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 4
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.frame_end = frames
    scene.render.fps = 24
    scene.view_settings.view_transform = "Standard"
    bpy.ops.object.camera_add(location=(0, -12, 4.8))
    camera = scene.camera = bpy.context.object
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 7.4
    camera.rotation_euler = (Vector((0, 0, 0.95)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    mat = fire()
    tex = bpy.data.textures.new("Rolling edges", type="CLOUDS")
    tex.noise_scale = 0.48
    tex.noise_depth = 2
    # Each lobe expands fast at ignition, then rolls up and dissipates.
    for i in range(15):
        angle = 2 * pi * i / 9
        dist = rng.uniform(1.12, 1.52) if i < 9 else rng.uniform(0.16, 0.85)
        center = Vector((dist * cos(angle), rng.uniform(-0.75, 0.75), dist * sin(angle) * 0.73))
        radius = rng.uniform(0.66, 0.99) if i < 9 else 1.1
        spin = rng.uniform(-1.8, 1.8)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3)
        p = bpy.context.object
        p.name = "Billow"
        p.data.materials.append(mat)
        bpy.ops.object.shade_smooth()
        displace = p.modifiers.new("Turbulence", "DISPLACE")
        displace.texture, displace.strength = tex, 0.66
        for frame in [1, 3, 6, 10, 14, 18]:
            t = frame / frames
            p.location = center * (1 - exp(-6 * t)) + Vector((0, 0, t * 1.6))
            p.scale = (radius * (1 - exp(-9 * t)) * (1 - 0.9 * t**3),) * 3
            p.rotation_euler = (t * spin, t * spin * 0.67, angle)
            for key in ("location", "scale", "rotation_euler"):
                p.keyframe_insert(key, frame=frame)

    spark = bpy.data.materials.new("Incandescent embers")
    spark.use_nodes = True
    shader = spark.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Emission Color"].default_value = (1, 0.68, 0.052, 1)
    shader.inputs["Emission Strength"].default_value = 1.4
    for i in range(26):
        angle = 2 * pi * (i + rng.random()) / 26
        velocity = Vector((cos(angle), rng.uniform(-0.5, 0.5), sin(angle) + 0.45)) * rng.uniform(8, 12)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1)
        ember = bpy.context.object
        ember.name = "Ember"
        ember.data.materials.append(spark)
        for frame in range(1, 15):
            t = frame / 24
            ember.location = velocity * ((1 - exp(-3.3 * t)) / 3.3) - Vector((0, 0, 4.9 * t**2))
            direction = velocity * exp(-3.3 * t) - Vector((0, 0, 9.8 * t))
            ember.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
            r = 0.061 * max(0, 1 - (frame / 14) ** 2)
            ember.scale = (r, r, r * (1 + 7 * exp(-7 * t)))
            for key in ("location", "scale", "rotation_euler"):
                ember.keyframe_insert(key, frame=frame)
    scene.frame_set(5)
    bpy.context.preferences.filepaths.save_version = 0
    source = Path(environ["BOH_BLENDER"]) / "race/hurdle-blast.blend"
    source.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(source), compress=True)


if not bpy.data.filepath:
    build()
scene = bpy.context.scene
atlas = np.empty((size, frames, size, 4), dtype=np.float32)
with TemporaryDirectory() as tmp:
    for i in range(frames):
        scene.frame_set(i + 1)
        scene.render.filepath = f"{tmp}/{i}.png"
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(scene.render.filepath)
        pixels = np.empty((size, size, 4), dtype=np.float32)
        image.pixels.foreach_get(pixels.ravel())
        if pixels[[0, -1], :, 3].any() or pixels[:, [0, -1], 3].any():
            raise ValueError(f"Clipped blast at frame {i+1}")
        atlas[:, i] = pixels
        bpy.data.images.remove(image)
scene.view_settings.view_transform = "Raw"
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 94
sheet = bpy.data.images.new("Blast", width=frames * size, height=size, alpha=True, float_buffer=True)
sheet.pixels.foreach_set(atlas.ravel())
sheet.save_render(str(root / "assets/sprites/race/hurdle-blast.webp"), scene=scene)
