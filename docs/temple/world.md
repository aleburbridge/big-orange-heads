# Temple Run scenery

The reference is the supplied 480 × 854 video `rapidsave.com_fihhhhhhhhhh_runnnnnnnnnnn_pawcore-yxqpiuwdviai1.mov`. The live course projects the supplied [26.2 block textures](../../assets/sprites/temple/26.2/textures/block/) onto geometry based on the video’s proportions, colors and timing.

| Clip time   | Details used for the live scene                                        |
| ----------- | ---------------------------------------------------------------------- |
| 0–1 s       | Opening angle, stone posts, dispenser faces and orange haze            |
| 2.1 s       | Recessed squares in the wall behind the fish                           |
| 3.4–7.2 s   | Torch spill, arrow lamps, height of the broken bridges and lava colors |
| 9.7–13.4 s  | Lanterns on the landing and the size of the paving stones              |
| 16.5–17.2 s | Moss, exposed supports and the opening under the cat                   |

[The material builder](../../src/arcade/temple/worldTextures.ts) tiles regular, cracked, mossy and chiseled stone bricks. It follows the supplied frame order and timing for the river below the bridge and the flowing lava streams. [The renderer](../../src/arcade/temple/world.ts) projects these surfaces into a 480 × 854 view. The cat’s paws meet the center lane at (240, 635) during a straight run. The host draws scenery at one-third of that resolution, then paints the actors at the host canvas resolution. Runners with the same camera at the same tick share a background.

The [block renderer](../../src/arcade/temple/blocks.ts) uses the course camera to project every corner of the supplied oak fence and anvil models. It checks depth per pixel and samples textures in perspective. Each pair of fence posts faces inward along the bridge, ending before gaps and lava. Torches and lanterns sit on the posts. Watch the anvil turn from an underside view to a view of its iron top as it drops past eye level. Reduced motion keeps its orientation fixed.

[Lava crossings](../../src/arcade/temple/stream.ts) use the supplied `lava_flow` animation. Its pixels already move downward. A quarter turn runs that same animation along the sloped surface between the two vertical falls. Small pops use [the lava particle](../../assets/sprites/temple/26.2/textures/particle/lava.webp). The warning under a falling anvil uses [the supplied shadow](../../assets/sprites/temple/26.2/textures/misc/shadow.webp) with a soft alpha mask so the stone remains visible.

The camera follows a three-lane course built by [the course generator](../../src/arcade/temple/course.ts). Lane changes and jumps use the same gaps on both screens. The renderer approximates the clip’s camera moves and individual temple blocks. Reduced motion keeps the chase view level, stops the floating embers and holds the lights steady. The disappearance of the landing remains visible.

The [cat sprites](cat.md) and filmed cutaways use the supplied footage directly. Confirm rights to that footage before redistributing the game.
