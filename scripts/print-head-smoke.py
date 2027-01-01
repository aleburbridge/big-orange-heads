"""Render the head reveal with Blender 4.5, SciPy and FFmpeg. See docs/art.md."""

import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

scene = bpy.context.scene
domain = scene.objects["Smoke volume"]
size = 512


def turbulence():
    """Small, repeating eddies for details finer than a gas cell."""
    rng = np.random.default_rng(224)
    for _ in range(3):
        noise = rng.standard_normal((64, 256, 256), dtype=np.float32)
        field = noise * 0.08
        for sigma, weight in [(1, 0.16), (2.5, 0.3), (6, 0.58), (14, 0.9)]:
            layer = gaussian_filter(noise, (sigma * 0.32, sigma, sigma), mode="wrap")
            field += layer * (weight / layer.std())
        yield field


def render(frame, fields):
    scene.frame_set(frame)
    gas = domain.evaluated_get(bpy.context.evaluated_depsgraph_get()).modifiers[0].domain_settings
    cells = gas.domain_resolution[0]
    grid = np.zeros(cells**3, np.float32)
    gas.density_grid.foreach_get(grid)
    if not grid.any():
        raise RuntimeError(f"No baked smoke at frame {frame}")
    grid = grid.reshape((cells, cells, cells))[::-1]

    # March parallel rays through the baked volume, stretching the eddies with the front.
    y, x = (np.indices((size, size), dtype=np.float32) + 0.5) / size - 0.5
    scale = 384 * (1.5 - frame * 0.018)
    uv = np.array([y * scale + 128 + frame * 1.2, x * scale + 128])
    x = (x + 0.5) * cells - 0.5
    y = (y + 0.5) * cells - 0.5
    image = np.zeros((size, size, 3), np.float32)
    transmittance = np.ones((size, size), np.float32)
    for depth in range(cells // 8, cells * 7 // 8):
        a, b, c = [
            map_coordinates(field[depth % len(field)], uv, order=1, mode="grid-wrap")
            for field in fields
        ]
        density = map_coordinates(grid, [y + a, depth + c * 0.6, x + b], order=1, mode="nearest")
        extinction = np.maximum(0, density - 0.013) * 1.4
        # Warm light overhead and a cool rim from the right, attenuated by the smoke.
        sun = np.exp(-1.25 * np.cumsum(extinction, axis=0) * cells / size)
        rim = np.exp(-1.5 * np.cumsum(extinction[:, ::-1], axis=1)[:, ::-1] * cells / size)
        scatter = (1 - np.exp(-extinction)) * transmittance
        image[:, :, 0] += scatter * (0.27 + sun * 1.05 + rim * 0.56)
        image[:, :, 1] += scatter * (0.25 + sun + rim * 0.7)
        image[:, :, 2] += scatter * (0.34 + sun * 0.9 + rim * 0.98)
        transmittance -= scatter
    return (np.clip(image, 0, 1) ** 0.72 * 255).astype(np.uint8)


def print_movie(directory):
    fields = list(turbulence())
    for frame in range(1, scene.frame_end + 1):
        print("Rendering smoke frame", frame, flush=True)
        pixels = render(frame, fields)
        with (directory / f"{frame:02}.ppm").open("wb") as out:
            out.write(f"P6\n{size} {size}\n255\n".encode())
            out.write(pixels.tobytes())
    movie = Path(__file__).resolve().parents[1] / "public/art/head-smoke.mp4"
    subprocess.run([
        "ffmpeg", "-y", "-loglevel", "error", "-framerate", "20",
        "-i", str(directory / "%02d.ppm"), "-an", "-c:v", "libx264", "-crf", "15",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(movie),
    ], check=True)


with TemporaryDirectory() as tmp:
    domain.modifiers[0].domain_settings.cache_directory = tmp
    bpy.context.view_layer.objects.active = domain
    bpy.ops.fluid.bake_data()
    print_movie(Path(tmp))
