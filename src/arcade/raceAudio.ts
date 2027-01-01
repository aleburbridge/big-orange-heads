import { hostAudioContext } from '../hostAudio'

const levels = { bonk: 0.42, 'hurdle-break': 0.55, explosion: 0.3 }
type Cue = keyof typeof levels

export function hurdleSound() {
  const ctx = hostAudioContext({ latencyHint: 'interactive' })
  if (!ctx) return
  const abort = new AbortController()
  const { signal } = abort
  const clips = new Map<Cue, AudioBuffer>()
  for (const cue of Object.keys(levels) as Cue[]) {
    void fetch(import.meta.env.BASE_URL + 'race/' + cue + '.webm', { signal })
      .then((response) => response.arrayBuffer())
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((buffer) => {
        if (!signal.aborted) clips.set(cue, buffer)
      })
      .catch(() => {}) // Each cue can load independently of the others.
  }

  let paused = false
  const resume = () => {
    if (!paused && ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  window.addEventListener('pointerdown', resume, { signal })
  window.addEventListener('keydown', resume, { signal })
  // Several horses can hit the same rail together.
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -6
  limiter.knee.value = 4
  limiter.connect(ctx.destination)
  function play(cue: Cue, rate = 1) {
    const clip = clips.get(cue)
    if (!clip || paused || ctx?.state !== 'running') return
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    gain.gain.value = levels[cue]
    source.buffer = clip
    source.playbackRate.value = rate
    source.connect(gain).connect(limiter)
    source.start()
  }
  return {
    smash() {
      play('hurdle-break')
      play('explosion')
    },
    bonk(number: number) {
      // Give simultaneous misses distinct pitches without consuming race draws.
      play('bonk', number === 1 ? 1.1 : number === 3 ? 1 : 0.9)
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
