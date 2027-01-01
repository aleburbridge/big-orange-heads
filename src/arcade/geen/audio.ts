import { hostAudioContext } from '../../hostAudio'
import effects from './effects.json'
import type { Cue } from './events'

export function soundBank() {
  const ctx = hostAudioContext({ latencyHint: 'interactive' })
  if (!ctx) return
  const abort = new AbortController()
  const { signal } = abort
  const clips = new Map<string, AudioBuffer>()
  const files = new Set(Object.values(effects).flatMap((e) => e.clips))
  for (const file of files) {
    void fetch(import.meta.env.BASE_URL + 'geen/' + file + '.webm', { signal })
      .then((r) => r.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        if (!signal.aborted) clips.set(file, buffer)
      })
      .catch(() => {})
  }
  let paused = false
  const resume = () => {
    if (!paused && !signal.aborted && ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  window.addEventListener('pointerdown', resume, { signal })
  window.addEventListener('keydown', resume, { signal })

  // Keep sound variation independent of the round's random draws. Repeated
  // references in a source event give that clip extra weight.
  const variation = new Uint32Array(3)
  const next = new Map<string, number>()
  const mono = new Map<string, AudioBufferSourceNode>()
  function cue(event: Cue) {
    if (paused || signal.aborted || ctx?.state !== 'running') return
    const key = event === 'death' ? 'ko' : event === 'kick' ? 'hit' : event
    if (ctx.currentTime < (next.get(key) ?? 0)) return
    const { clips: choices, pitch, volume, monophonic } = effects[key]
    crypto.getRandomValues(variation)
    const clip = clips.get(choices[variation[0] % choices.length])
    if (!clip) return
    // Simultaneous landings or rebounds should not stack identical waveforms.
    next.set(key, ctx.currentTime + (key === 'bounce' ? 0.075 : 0.035))
    const voice = ctx.createBufferSource()
    const gain = ctx.createGain()
    voice.buffer = clip
    voice.playbackRate.value = pitch[0] + ((pitch[1] - pitch[0]) * variation[1]) / 2 ** 32
    gain.gain.value = 0.55 * (volume[0] + ((volume[1] - volume[0]) * variation[2]) / 2 ** 32)
    if (monophonic) {
      mono.get(key)?.stop()
      mono.set(key, voice)
      voice.onended = () => {
        if (mono.get(key) === voice) mono.delete(key)
      }
    }
    voice.connect(gain).connect(ctx.destination)
    voice.start()
  }

  return {
    cue,
    pause(value: boolean) {
      paused = value
      if (value)
        void ctx
          .suspend()
          .then(resume)
          .catch(() => {})
      else resume()
    },
    stop() {
      abort.abort()
      clips.clear()
      mono.clear()
      void ctx.close().catch(() => {})
    },
  }
}
