# Assets

Keep only the four directories below and `AGENTS.md` directly under `assets/`. Subdirectories are allowed inside each listed directory.

| Asset     | Directory         | Allowed format                                       |
| --------- | ----------------- | ---------------------------------------------------- |
| 3D models | `assets/models/`  | Binary glTF (`.glb`)                                 |
| Audio     | `assets/audio/`   | WebM with Opus audio (`.webm`)                       |
| Sprites   | `assets/sprites/` | WebM video (`.webm`), WebP (`.webp`) or SVG (`.svg`) |
| Fonts     | `assets/fonts/`   | `.woff2`, `.woff`, `.ttf` or `.otf`                  |

`assets/AGENTS.md` is the only exception inside `assets/`. Keep all files with the extensions listed above in their assigned directories. Keep credits and licenses outside `assets/`.

The repository prohibits `.blend`, `.mp3`, `.wav`, `.ogg`, `.png`, `.jpg` and `.jpeg` files. Run `npm run lint-assets` to check the checkout.
