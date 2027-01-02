"""Run with Blender in background mode on genie.blend."""
import sys
from pathlib import Path

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from genie_glb import export, write_glb

MASKS = ("tiki", "oni", "plague", "cat", "majora", "bat")
PIECES = ("bejeweled", "drama", "lamp")


for name in MASKS + PIECES:
    data = export(bpy.context.scene.objects[name])
    path = Path("models" if name in MASKS else "pieces") / (name + ".glb")
    write_glb(path, {name: data})
    print(name, sum(len(face) - 3 for face in data["faces"]), "triangles")

# Each alternate shell has a fitted copy of Stephane's setting.
# Bake each mount's tilt and scale into mask coordinates for the canvas.
jewels = {}
for name in MASKS + ("drama",):
    mount = bpy.context.scene.objects[name + "-gem"]
    gem = export(mount)
    x, y, z = mount.location * 100
    cx, cy, cz = mount.parent["origin"]
    gem["center"] = [round(v, 2) for v in (cx + x, cy - z, cz - y)]
    gem["scale"] = round(mount.scale.x, 3)
    jewels[name] = gem
write_glb("pieces/gems.glb", jewels)
