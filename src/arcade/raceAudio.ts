import { hostAudioContext } from '../hostAudio'

export function hurdleSound() {
  const ctx = hostAudioContext({ latencyHint: 'interactive' })
  if (!ctx) return
  const abort = new AbortController()
  const { signal } = abort
  const volume = ctx.createGain()
  volume.gain.value = 0.55
  volume.connect(ctx.destination)
  let clip: AudioBuffer | undefined
  void fetch(import.meta.env.BASE_URL + 'race/hurdle-break.wav', { signal })
    .then((response) => response.arrayBuffer())
    .then((bytes) => ctx.decodeAudioData(bytes))
    .then((buffer) => {
      if (!signal.aborted) clip = buffer
    })
    .catch(() => {}) // The race can run without sound.

  let lastFence = 0
  let paused = false
  const resume = () => {
    if (!paused && ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  window.addEventListener('pointerdown', resume, { signal })
  window.addEventListener('keydown', resume, { signal })
  return {
    hit(fence: number) {
      // Impact stays positive after the rail breaks. Never replay it on a
      // redraw or when the browser unlocks audio later in the lap.
      if (fence <= lastFence) return
      lastFence = fence
      if (!clip || paused || ctx.state !== 'running') return
      const source = ctx.createBufferSource()
      source.buffer = clip
      source.connect(volume)
      source.start()
    },
    pause(value: boolean) {
      paused = value
      if (paused) void ctx.suspend().catch(() => {})
      else resume()
    },
    stop() {
      abort.abort()
      void ctx.close().catch(() => {})
    },
  }
}
