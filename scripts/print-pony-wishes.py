"""Blender CLI printer for the race's rocket, banana skin and shock ring.

blender -b --factory-startup --python-exit-code 1 -P scripts/print-pony-wishes.py
To render edits, open assets/race/pony-wishes.blend instead of --factory-startup.
"""

from math import cos, pi, sin
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
out = root / "public/race"


def paint(name, color, shine=0, glow=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = shine
    bsdf.inputs["Roughness"].default_value = 0.26
    bsdf.inputs["Emission Color"].default_value = (*color, 1)
    bsdf.inputs["Emission Strength"].default_value = glow
    return mat


def mesh(name, vertices, faces, color):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    data.materials.append(color)
    return obj


def lathe(name, rings, color):
    vertices = []
    faces = []
    sides = 16
    for i, (x, r) in enumerate(rings):
        for j in range(sides):
            a = 2 * pi * j / sides
            vertices.append((x, r * cos(a), r * sin(a)))
            if i:
                a, b = (i - 1) * sides + j, (i - 1) * sides + (j + 1) % sides
                faces.append((a, b, b + sides, a + sides))
    return mesh(name, vertices, faces, color)


def rocket():
    blue = paint("Cobalt enamel", (0.008, 0.09, 0.87), 0.38, 0.3)
    navy = paint("Fin edges", (0.008, 0.016, 0.2), 0.6)
    silver = paint("Polished bands", (0.67, 0.84, 1), 0.55, 0.24)
    ice = paint("Ice", (0.06, 0.85, 1), 0, 2)
    lathe("Fairing", [(-3.6, 0), (-3.19, 0.34), (-2.6, 0.58), (-2, 0.66),
                      (-0.86, 0.62), (-0.42, 0.43), (-0.42, 0)], blue)
    lathe("Racing stripe", [(-2.63, 0.58), (-2.42, 0.63)], silver)
    lathe("Belt", [(-0.95, 0.64), (-0.79, 0.61)], silver)
    lathe("Engine bell", [(-0.55, 0.31), (-0.05, 0.51), (-0.05, 0)], navy)
    lathe("Engine rim", [(-0.2, 0.5), (-0.01, 0.54)], silver)
    for j in range(4):
        fin = mesh("Swept fin", [(-1.87, 0, 0.48), (-0.7, 0, 1.08),
                                 (-0.1, 0, 1.14), (-0.56, 0, 0.36)], [(0, 1, 2, 3)], blue)
        fin.rotation_euler.x = j * pi / 2
        fin.modifiers.new("Thickness", "SOLIDIFY").thickness = 0.14
        fin.modifiers.new("Round edge", "BEVEL").width = 0.065
    for r, y, color in [(0.35, -0.58, navy), (0.275, -0.66, silver), (0.185, -0.74, ice)]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=r, location=(-1.86, y, 0.08))
        window = bpy.context.object
        window.name = "Porthole"
        window.scale.y = 0.39
        window.data.materials.append(color)
    flame = paint("Jet blue", (0.008, 0.11, 1), 0, 1.8)
    for j, (y, r, length, color) in enumerate([(0, 0.53, 3.37, flame),
                                                (-0.27, 0.32, 2.81, ice),
                                                (-0.49, 0.19, 1.83, silver)]):
        jet = lathe("Exhaust", [(0, 0), (0.13, 0.6*r), (0.51, r),
                    (0.6*length, 0.64*r), (length, 0)], color)
        jet.location = (0, y, 0.02)
        for f in range(1, 9):
            phase = 2*pi*(f-1)/8
            jet.scale = (1 + 0.115*sin(3*phase + j), 1, 1 + 0.21*cos(phase*2 + j))
            jet.rotation_euler.y = 0.045*sin(phase + j)
            jet.keyframe_insert("scale", frame=f)
            jet.keyframe_insert("rotation_euler", frame=f)


def banana():
    gold = paint("Golden peel", (1, 0.51, 0.004), 0, 0.27)
    pale = paint("Pith", (1, 0.87, 0.31), 0, 0.22)
    brown = paint("Stem", (0.14, 0.036, 0.002))
    for j in range(4):
        a = 0.34 + pi*j/2
        vertices, faces = [], []
        for i, (d, w, z) in enumerate([(0, 0.08, 1.51), (0.08, 0.28, 1.09),
                                      (0.39, 0.51, 0.52), (0.95, 0.52, 0.09),
                                      (1.49, 0.39, 0.12), (1.89, 0.22, 0.32),
                                      (2.06, 0.035, 0.61)]):
            for k in [-1, 0, 1]:
                u = k*w + d*d*0.065
                vertices.append((14 + d*cos(a)-u*sin(a), d*sin(a)+u*cos(a), z + abs(k)*w*0.42))
            if i:
                for k in range(2):
                    p = (i-1)*3 + k
                    faces.append((p, p+3, p+4, p+1))
        skin = mesh("Curled peel", vertices, faces, pale)
        skin.data.materials.append(gold)
        shell = skin.modifiers.new("Rind", "SOLIDIFY")
        shell.thickness = 0.17
        shell.material_offset = shell.material_offset_rim = 1
        skin.modifiers.new("Soft lip", "BEVEL").width = 0.05
    for z, height, r, color in [(1.8, 1.04, 0.26, gold), (2.37, 0.18, 0.17, brown)]:
        bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=r, radius2=r*0.73, depth=height,
                                      location=(14 + (z-1.33)*0.25, 0, z), rotation=(0, 0.25, 0))
        bpy.context.object.data.materials.append(color)


def shockwave():
    for r, width, color in [(2.16, 0.096, (0.27, 0.022, 0.86)), (2.1, 0.052, (1, 0.65, 1)),
                             (1.86, 0.036, (0.51, 0.13, 1))]:
        bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=width,
                                        major_segments=96, minor_segments=8, location=(28, 0, 0))
        bpy.context.object.data.materials.append(paint("Shock front", color, 0, 1.7))


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_percentage = 100
    scene.frame_end = 8
    scene.render.fps = 16
    scene.view_settings.view_transform = "Standard"
    for name, x, z, tilt, scale in [("nitro", 0, 0, 0.13, 8), ("banana", 14, 0.92, 0.55, 4.66),
                                    ("shock", 28, 0, 1.51, 4.7)]:
        focus = Vector((x, 0, z))
        bpy.ops.object.camera_add(location=focus + Vector((0, -12*cos(tilt), 12*sin(tilt))))
        cam = bpy.context.object
        cam.name = name
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = scale
        cam.rotation_euler = (focus - cam.location).to_track_quat("-Z", "Y").to_euler()
        for offset, energy in [((-3, -5, 7), 950), ((2, 3, 5), 700)]:
            bpy.ops.object.light_add(type="AREA", location=focus + Vector(offset))
            lamp = bpy.context.object
            lamp.data.energy = energy
            lamp.data.size = 4
            lamp.rotation_euler = (focus - lamp.location).to_track_quat("-Z", "Y").to_euler()
    rocket()
    banana()
    shockwave()
    scene.camera = bpy.data.objects["nitro"]
    scene.render.resolution_x, scene.render.resolution_y = 128, 64
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(root / "assets/race/pony-wishes.blend"), compress=True)


if not bpy.data.filepath:
    build()
scene = bpy.context.scene
with TemporaryDirectory() as tmp:
    for name, w, h, count in [("nitro", 128, 64, 8), ("banana", 96, 96, 1), ("shock", 160, 160, 1)]:
        scene.camera = bpy.data.objects[name]
        scene.render.resolution_x, scene.render.resolution_y = w, h
        scene.render.image_settings.file_format = "PNG"
        scene.view_settings.view_transform = "Standard"
        atlas = np.empty((h, count, w, 4), dtype=np.float32)
        for f in range(count):
            scene.frame_set(f + 1)
            scene.render.filepath = f"{tmp}/{name}{f}.png"
            bpy.ops.render.render(write_still=True)
            image = bpy.data.images.load(scene.render.filepath)
            pixels = np.empty((h, w, 4), dtype=np.float32)
            image.pixels.foreach_get(pixels.ravel())
            if pixels[[0, -1], :, 3].any() or pixels[:, [0, -1], 3].any():
                raise ValueError(f"Clipped {name} at frame {f+1}")
            atlas[:, f] = pixels
            bpy.data.images.remove(image)
        scene.view_settings.view_transform = "Raw"
        scene.render.image_settings.file_format = "WEBP"
        scene.render.image_settings.quality = 98
        sheet = bpy.data.images.new(name, width=w*count, height=h, alpha=True, float_buffer=True)
        sheet.pixels.foreach_set(atlas.ravel())
        sheet.save_render(str(out / (name + ".webp")), scene=scene)
