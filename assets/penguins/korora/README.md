# Kororā Genie

[Little Blue Penguin / Kororā](https://sketchfab.com/3d-models/little-blue-penguin-korora-8a58020139cf43bc821bfdfa01e13208) by [Auckland Museum](https://sketchfab.com/aucklandmuseum), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The supplied GLB contains a static scan and its 1024 × 1024 diffuse texture. The converted file retains the source credit, licence and a record of the changes in `asset.extras`.

[The converter](convert.mjs) combines three batches into one skinned mesh, simplifies 318,670 triangles to 18,000 and embeds the original PNG unchanged as the base colour of a matte material. It straightens the head and sets the bird on the ground at 1.8 world units tall, facing −Z with +Y up.

Both feet pivot independently under `Root`. The pelvis (`Body`) carries `Head`, `FlipperL` and `FlipperR`. Left and right follow the bird, with left at −X. The scan joins each upper flipper to the torso at a different height. Skin weights follow those contours and blend along the surface across texture seams. The [game](../../../src/arcade/penguins/korora.ts) poses the skeleton at runtime. The crown is a separate asset.

## Rebuild

From the repository root after `npm ci`, pass the original Sketchfab export to the converter. It uses the copy of `meshoptimizer` in the lockfile. The input digest check protects the scan-specific joint placements and buffer layout.

```sh
node assets/penguins/korora/convert.mjs ~/Downloads/little_blue_penguin__korora.glb
```

The output replaces [the game model](../../../public/penguins/korora.glb). Keep the original download outside the public asset directory.
