# Temple Run cat sprites

The ginger cat comes from the supplied 480 × 854 video `rapidsave.com_fihhhhhhhhhh_runnnnnnnnnnn_pawcore-yxqpiuwdviai1.mov`. The original clip stays outside the repository. These sprites have separate rights from the public-domain collage art. Check permission before redistributing them.

[The sticker](../../assets/sprites/temple/cat.webp) is the front-facing jump from frame 345. [The animation sheet](../../assets/sprites/temple/cat-poses.webp) holds 64 cells in eight columns. Frame and cell numbers start at zero. Read cells across each row, then down.

| Action       | Cells | Decoded video frames in playback order                |
| ------------ | ----- | ----------------------------------------------------- |
| Run          | 0–8   | 120–128, aligned straight ahead                       |
| Left         | 9–17  | 99–107                                                |
| Right        | 18–26 | 120–128, angled right                                 |
| Jump         | 27–37 | 321, 325, 145, 335, 338, 345, 347, 160, 353, 170, 358 |
| Roll         | 38–49 | 219, 221–228, 230–232                                 |
| Fall         | 50–57 | 498, 501–504, 208, 209, 211                           |
| Fish landing | 58–63 | 494, 485, 479, 467, 464, 461                          |

FFmpeg decoded the original frames in presentation order. Apple Vision isolated the foreground between rows 137 and 686. Manual contours recovered missing ears and paws and removed parts of the scenery, arrows and pickups. Edge cleanup reduced color spill, and nearby fur colors filled small spots covered by debris. Some motion blur and compression remain. The jump and fall combine repeated actions from different parts of the clip to avoid occlusions. The roll rotates the cutouts to keep the body low, and the landing plays the camera turn in reverse.

The hurt animation combines the run, right turn and roll frames into a 21-frame tumble. The cat kicks onto its back and scrambles upright as the red tint fades. A fall uses the start of the same sequence before the cat drops out of view. Reduced motion holds the first frame.

[The Canvas renderer](../../src/arcade/temple/cat.ts) places each 272 × 272 cell at a shared ground anchor of (136, 259). The nominal running height is 248 pixels. The game supplies position, scale and progress from 0 to 1. The final frame holds at 1 so pausing or redrawing a result cannot restart the action.
