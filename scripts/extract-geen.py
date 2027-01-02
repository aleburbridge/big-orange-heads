"""Pack 2D sprites and sound effects from the supplied Mac app. See docs/art.md."""

import json
import subprocess
import sys
from functools import cache
from pathlib import Path

import UnityPy
from PIL import Image

if len(sys.argv) != 2:
    sys.exit("Usage: python scripts/extract-geen.py /path/to/Contents")

source = Path(sys.argv[1]) / "Resources/Data/StreamingAssets"
root = Path(__file__).resolve().parents[1]
sprite_dir = root / "assets/sprites/geen"
audio_dir = root / "assets/audio/geen"
for directory in (sprite_dir, audio_dir):
    directory.mkdir(exist_ok=True, parents=True)


def save(name, image):
    image.save(sprite_dir / f"{name}.webp", lossless=True, exact=True)


def assets(bundle, kind):
    data = UnityPy.load(str(source / f"assets_{bundle}"))
    return {obj.peek_name(): obj for obj in data.objects if obj.type.name == kind}


@cache
def atlas(texture):
    return texture.deref_parse_as_object().image


def frame(sprite):
    # Read the original packing rectangle with the imported pivot. Unity's
    # m_Rect can include empty padding extending into the neighbouring cell.
    data = sprite.read().m_RD
    texture = atlas(data.texture)
    r, pivot = data.textureRect, data.uvTransform
    left, top = round(r.x), texture.height - round(r.y + r.height)
    crop = texture.crop((left, top, round(r.x + r.width), texture.height - round(r.y)))
    return crop, (round(pivot.y) - left, texture.height - round(pivot.w) - top)


def sheet(name, sprites, rows, size, anchor=None):
    """Place each animation on a row, registering poses on their common origin."""
    w, h = size
    image = Image.new("RGBA", (w * max(map(len, rows)), h * len(rows)))
    for y, row in enumerate(rows):
        for x, key in enumerate(row):
            pose, (px, py) = frame(sprites[key])
            cell = Image.new("RGBA", size)
            if anchor:
                offset = anchor[0] - px, anchor[1] - py
            else:
                pose = pose.crop(pose.getbbox())
                offset = (w - pose.width) // 2, (h - pose.height) // 2
            l, t, r, b = pose.getbbox()
            dx, dy = offset
            if l + dx < 0 or t + dy < 0 or r + dx > w or b + dy > h:
                raise ValueError(f"{key} extends beyond its {w} × {h} animation cell")
            cell.alpha_composite(pose, offset)
            image.paste(cell, (x * w, y * h))
    save(name, image)
    return image


def poses(prefix, count, first=1):
    return [prefix + str(i) for i in range(first, first + count)]


def worker_wings(sprites):
    sheet("wings", sprites, [poses("blue-warrior-wingflap-", 5)], (48, 24), (26, 22))


def players():
    sprites = assets("playersprites", "Sprite")
    worker_wings(sprites)
    workers = sheet(
        "workers",
        sprites,
        [
            poses(f"blue-runner-{skin}-{action}{fruit}-", count)
            for skin in ("abs", "stripes", "skull", "checkers", "bandolier")
            for action, count in (("idle", 18), ("run", 10), ("idlejump", 13))
            for fruit in ("", "-berry")
        ],
        (36, 48),
        (18, 30),
    )
    queens = sheet(
        "queens",
        sprites,
        [
            poses("gold-queen-none-idle-", 20),
            poses("gold-queen-none-run-", 12),
            poses("gold-queen-none-flightdirectional-", 4),
            poses("gold-queen-none-arcadewing-", 3),
            poses("gold-queen-none-dash-", 6, 5),
        ],
        (96, 56),
        (52, 20),
    )
    # Phone cutouts use a running carrier and the two layers of QueenFlyIdle.
    worker = workers.crop((72, 144, 108, 192))
    save("worker", worker.crop(worker.getbbox()))
    queen = queens.crop((0, 168, 96, 224))
    queen.alpha_composite(queens.crop((0, 112, 96, 168)))
    save("queen", queen.crop(queen.getbbox()))


def items():
    sprites = assets("gameplay", "Sprite")
    guard, _ = frame(sprites["shield-idle"])
    save("guard", guard.crop(guard.getbbox()))
    sheet("bombs", sprites, [poses("morningstar select ", 10)], (32, 32))
    sheet("burst", sprites, [poses("gold-laser-muzzleflash-", 8)], (64, 100))
    sheet("shatter", sprites, [poses("shield-shatter-", 18, 3)], (96, 96), (48, 48))


# Original PNG coordinates (left, top, right, bottom) for the small & large
# ledges and continuous ground. Row order follows the player counts 3 to 8.
arenas = [
    ("canopy", "snail temple background", "snail temple tileset",
     [(286, 988, 500, 1048), (280, 1318, 494, 1378), (78, 1106, 710, 1174)]),
    ("keep", "bg_fortress", "fortress tileset",
     [(328, 716, 582, 786), (618, 716, 862, 786), (258, 300, 942, 380)]),
    ("ruins", "bg_city", "city map tileset",
     [(348, 1338, 556, 1378), (348, 1208, 634, 1250), (16, 1036, 684, 1080)]),
    ("arches", "tally field no plates", "tally field tileset",
     [(155, 1544, 354, 1608), (705, 1544, 904, 1608), (8, 1618, 1512, 1680)]),
    ("reef", "beetle bg2", "beetle tileset ver4",
     [(8, 710, 220, 740), (288, 710, 734, 740), (8, 590, 1132, 620)]),
    ("orbit", "throneroom", "throne tileset",
     [(50, 510, 305, 570), (642, 595, 928, 647), (320, 318, 800, 370)]),
]


def scenery():
    textures = assets("gameplay", "Texture2D")
    for color in ("Gold", "Blue"):
        arrow = textures[f"Arrow_{color}"].read().image
        save(f"arrow-{color.lower()}", arrow.transpose(Image.Transpose.ROTATE_270))
    save("berry", textures["Berry"].read().image)
    save("hole", textures["blue-nest-hole"].read().image)
    save("hive", textures["refined tiles with moss"].read().image.crop((0, 858, 260, 1100)))
    tiles = Image.new("RGBA", (1536, len(arenas) * 3 * 80))
    for row, (name, background, sheet_name, cuts) in enumerate(arenas):
        backdrop = textures[background].read().image
        # bg_fortress has two stray columns at each edge of the 1920px field.
        margin = (backdrop.width - 1920) // 2
        save(name, backdrop.crop((margin, 0, margin + 1920, 1080)))
        src = textures[sheet_name].read().image
        for index, cut in enumerate(cuts):
            tile = src.crop(cut)
            tile = tile.crop(tile.getbbox())
            tiles.alpha_composite(tile, (0, (3 * row + index) * 80))
            print(name, index, tile.size)
    save("tiles", tiles)


def effects():
    # Resolve the same AudioEvent objects as the supplied AudioEventConfig.
    # Ignore unrelated sound banks, music and UI stingers.
    bundle = UnityPy.load(str(source / "assets_sharedui"))
    clips = {o.path_id: o for o in bundle.objects if o.type.name == "AudioClip"}
    events = {o.peek_name(): o for o in bundle.objects if o.type.name == "MonoBehaviour"}
    settings = {}
    for name, event in {
        "dash": "dash",
        "throw": "throwBerry",
        "ko": "death",
        "score": "depositBerry",
        "pickup": "pickUpBerry",
        "jump": "jump",
        "land": "workerLanding",
        "hit": "berryGlance",
        "flap": "wingFlap",
        "glance": "glance",
        "respawn": "respawnBlue",
        "bounce": "warriorBump",
        "bomb": "laserShotExplosion",
    }.items():
        obj = events["snd_" + event].read_typetree()
        # Repeated references give some variations a greater weight.
        files = {}
        choices = []
        for ref in obj["clips"]:
            key = ref["m_PathID"]
            if key not in files:
                file = name if not files else f"{name}-{len(files) + 1}"
                clip = clips[key].read()
                sample = clip.samples[clip.m_Name + ".wav"]
                subprocess.run(
                    [
                        "ffmpeg", "-loglevel", "error", "-y", "-i", "pipe:0",
                        "-map_metadata", "-1", "-c:a", "libopus", "-b:a", "80k",
                        audio_dir / f"{file}.webm",
                    ],
                    input=sample,
                    check=True,
                )
                files[key] = file
                print(file, event, clip.m_Name)
            choices.append(files[key])
        settings[name] = {
            "clips": choices,
            "volume": [round(obj["volume"][k], 6) for k in ("minValue", "maxValue")],
            "pitch": [round(obj["pitch"][k], 6) for k in ("minValue", "maxValue")],
            "monophonic": bool(obj["monophonic"]),
        }
    path = root / "src/arcade/geen/effects.json"
    prettier = root / "node_modules/.bin/prettier"
    formatted = subprocess.run(
        [prettier, "--parser", "json"], input=json.dumps(settings).encode(), stdout=subprocess.PIPE, check=True
    )
    path.write_bytes(formatted.stdout)


if __name__ == "__main__":
    effects()
    players()
    items()
    scenery()
