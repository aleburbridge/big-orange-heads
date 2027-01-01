import { strict as assert } from 'node:assert'

export async function checkDrift(sky) {
  // Seek both copies together so the test can cross a full loop without waiting minutes.
  const samples = await sky.evaluate(async (el) => {
    const layers = document.getAnimations().filter((a) => a.animationName === 'sky-drift')
    for (const layer of layers) layer.pause()
    await Promise.all(layers.map((layer) => layer.ready))
    const duration = layers[0].effect.getTiming().duration
    const tile = parseFloat(getComputedStyle(el, '::after').backgroundSize)
    const offsets = [10000, duration + 10000].map((time) => {
      for (const layer of layers) layer.currentTime = time
      return ['::before', '::after'].map((part) => getComputedStyle(el, part).translate)
    })
    for (const layer of layers) layer.play()
    return { duration, tile, offsets }
  })
  assert.ok(Math.abs(samples.tile - samples.duration / 500) < 0.01)
  assert.deepEqual(samples.offsets, [
    ['-20px', '-20px'],
    ['-20px', '-20px'],
  ])
}
