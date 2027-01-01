import { hostAudioContext } from '../../hostAudio'
import type { Field } from './types'

const levels = { dash: 0.24, throw: 0.16, ko: 0.24, score: 0.32 }
type Cue = keyof typeof levels

export function soundBank() {
  const ctx = hostAudioContext({ latencyHint: 'interactive' })
  if (!ctx) return
  const abort = new AbortController()
  const { signal } = abort
  const clips = new Map<Cue, AudioBuffer>()
  for (const cue of Object.keys(levels) as Cue[]) {
    void fetch(import.meta.env.BASE_URL + 'geen/' + cue + '.wav', { signal })
      .then((r) => r.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        if (!signal.aborted) clips.set(cue, buffer)
      })
      .catch(() => {})
  }
  let paused = false
  const resume = () => {
    if (!paused && ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  window.addEventListener('pointerdown', resume, { signal })
  window.addEventListener('keydown', resume, { signal })
  function play(cue: Cue) {
    const clip = clips.get(cue)
    if (!clip || ctx?.state !== 'running') return
    const voice = ctx.createBufferSource()
    const volume = ctx.createGain()
    volume.gain.value = levels[cue]
    voice.buffer = clip
    voice.connect(volume).connect(ctx.destination)
    voice.start()
  }

  // One voice per kind per frame, even for simultaneous throws or a multi-KO.
  let score = 0
  const cooldowns: number[] = [],
    down: boolean[] = []
  return {
    update(field: Field) {
      const sounds = new Set<Cue>()
      if (field.score > score) sounds.add('score')
      score = field.score
      for (const p of field.players) {
        const i = p.index
        const time = p.genie ? p.dash : p.cooldown
        if (time > (cooldowns[i] ?? 0)) sounds.add(p.genie ? 'dash' : 'throw')
        if (p.out && !down[i]) sounds.add('ko')
        cooldowns[i] = time
        down[i] = !!p.out
      }
      for (const cue of sounds) play(cue)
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
