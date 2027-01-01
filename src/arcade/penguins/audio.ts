import { hostAudioContext } from '../../hostAudio'
import type { Cue } from './match'

export const asset = (name: string) => import.meta.env.BASE_URL + 'penguins/' + name

// Skip leading silence on the three original snowball and fall cues. Keep one voice per type per tick batch.
export function soundBank() {
  const ctx = hostAudioContext()
  if (!ctx) return
  const abort = new AbortController()
  const clips = new Map<Cue, AudioBuffer>()
  const next = new Map<Cue, number>()
  let paused = false
  const offsets = {
    fire_bdn: 0.029,
    impact_bdn: 0.018,
    GuiPenguinDeath: 0.05,
    bonus: 0,
    fire_rafale: 0,
    impact_rafale: 0,
    impact_geante: 0,
    explosion: 0,
  } satisfies Record<Cue, number>
  for (const key of Object.keys(offsets) as Cue[]) {
    void fetch(asset(key + '.webm'), { signal: abort.signal })
      .then((r) => r.arrayBuffer())
      .then((b) => ctx.decodeAudioData(b))
      .then((clip) => clips.set(key, clip))
      .catch(() => {})
  }
  const resume = () => {
    if (!paused && ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  window.addEventListener('pointerdown', resume, { signal: abort.signal })
  return {
    play(key: Cue) {
      const buffer = clips.get(key)
      if (!buffer || ctx.state !== 'running' || ctx.currentTime < (next.get(key) ?? 0)) return
      next.set(key, ctx.currentTime + 0.065)
      const source = ctx.createBufferSource(),
        gain = ctx.createGain()
      source.buffer = buffer
      gain.gain.value = key === 'fire_bdn' ? 0.85 : 0.26
      source.connect(gain).connect(ctx.destination)
      source.start(0, offsets[key])
    },
    pause(value: boolean) {
      paused = value
      if (value) void ctx.suspend().catch(() => {})
      else resume()
    },
    stop() {
      abort.abort()
      void ctx.close().catch(() => {})
    },
  }
}
