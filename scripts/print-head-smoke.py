"""Render the head reveal with Blender 4.5, SciPy and FFmpeg. See docs/art.md."""

import subprocess
from collections import deque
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
    rng = np.random.default_rng(400)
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
    # Light the cloud from within as the head breaks through. Clear the center
    # along the camera axis first, leaving rolling banks of smoke on both sides.
    radius = np.hypot(x, y * 0.75)
    opening = max(0, (frame - 17) / 24)
    front = opening * 0.57
    flash = np.exp(-((frame - 4) / 3) ** 2)
    glow = np.exp(-((radius - front) / 0.115) ** 2) * (0.95 * flash + 0.85 * min(1, 4 * opening))
    feather = np.clip((0.49 - np.maximum(abs(x), abs(y))) * 20, 0, 1)
    x = (x + 0.5) * cells - 0.5
    y = (y + 0.5) * cells - 0.5
    image = np.zeros((size, size, 3), np.float32)
    transmittance = np.ones((size, size), np.float32)
    for depth in range(cells // 8, cells * 7 // 8):
        a, b, c = [
            map_coordinates(field[depth % len(field)], uv, order=1, mode="grid-wrap")
            for field in fields
        ]
        # Keep the edge of the expanding opening as turbulent as the outside.
        distance = radius + (a + b) * 0.015 - front
        plume = np.clip(distance * 24 + 0.5, 0, 1) if opening else 1
        density = map_coordinates(grid, [y + a, depth + c * 0.6, x + b], order=1, mode="nearest")
        extinction = np.maximum(0, density - 0.012) * 1.65 * plume
        # Warm light overhead and a cool rim from the right, attenuated by the smoke.
        sun = np.exp(-1.25 * np.cumsum(extinction, axis=0) * cells / size)
        rim = np.exp(-1.5 * np.cumsum(extinction[:, ::-1], axis=1)[:, ::-1] * cells / size)
        scatter = (1 - np.exp(-extinction)) * transmittance
        image[:, :, 0] += scatter * (0.33 + sun * 1.17 + rim * 0.65 + glow * 0.58)
        image[:, :, 1] += scatter * (0.36 + sun * 1.12 + rim * 0.72 + glow * 0.48)
        image[:, :, 2] += scatter * (0.42 + sun + rim * 0.86 + glow * 0.32)
        transmittance -= scatter
    return (np.clip(image * feather[:, :, None], 0, 1) ** 0.72 * 255).astype(np.uint8)


def print_movie(directory):
    fields = list(turbulence())
    history = deque(maxlen=5)
    for frame in range(1, scene.frame_end + 1):
        print("Rendering smoke frame", frame, flush=True)
        # Layer a delayed, mirrored bank behind the main burst in the same video.
        cloud = render(frame, fields)
        history.append(cloud)
        bank = history[0][:, ::-1]
        alpha = np.clip(cloud.max(axis=2, keepdims=True) / 174, 0, 1)
        pixels = np.clip(cloud + bank * (1 - alpha) * 0.8, 0, 255).astype(np.uint8)
        with (directory / f"{frame:02}.ppm").open("wb") as out:
            out.write(f"P6\n{size} {size}\n255\n".encode())
            out.write(pixels.tobytes())
    movie = Path(__file__).resolve().parents[1] / "assets/sprites/art/head-smoke.webm"
    subprocess.run([
        "ffmpeg", "-y", "-loglevel", "error", "-framerate", "20",
        "-i", str(directory / "%02d.ppm"), "-an", "-c:v", "libvpx-vp9", "-crf", "15",
        "-pix_fmt", "yuv420p", "-b:v", "0", "-row-mt", "1", "-cpu-used", "2", str(movie),
    ], check=True)


with TemporaryDirectory() as tmp:
    domain.modifiers[0].domain_settings.cache_directory = tmp
    bpy.context.view_layer.objects.active = domain
    bpy.ops.fluid.bake_data()
    print_movie(Path(tmp))
