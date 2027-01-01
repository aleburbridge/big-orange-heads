import { roundAudioContext } from '../hostAudio'

// The saved puzzle effects include lead-ins. Use the landing portion for piece clicks.
const clips = {
  human: { offset: 0.54, volume: 0.5 },
  genie: { offset: 0.6, volume: 0.5 },
  capture: { offset: 0.34, volume: 0.65 },
  guard: { offset: 0, volume: 0.7 },
  check: { offset: 0, volume: 0.52 },
  checkmate: { offset: 0, volume: 0.85 },
  promote: { offset: 0, volume: 0.55 },
  illegal: { offset: 0, volume: 0.24 },
  start: { offset: 0.1, volume: 0.55 },
  defend: { offset: 0, volume: 0.65 },
  tenseconds: { offset: 0.16, volume: 1 },
}
type Cue = keyof typeof clips

export function chessAudio() {
  if (typeof window === 'undefined') return
  const ctx = roundAudioContext()
  if (!ctx) return
  const abort = new AbortController()
  const { signal } = abort
  const buffers = new Map<Cue, AudioBuffer>()
  const playing = new Set<AudioBufferSourceNode>()
  const next = new Map<Cue, number>()
  for (const cue of Object.keys(clips) as Cue[]) {
    void fetch(import.meta.env.BASE_URL + 'chess/' + cue + '.webm', { signal })
      .then((response) => response.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        if (!signal.aborted) buffers.set(cue, buffer)
      })
      .catch(() => {}) // A missing clip must not silence the others.
  }

  const resume = () => {
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  window.addEventListener('pointerdown', resume, { signal })
  window.addEventListener('keydown', resume, { signal })

  function silence() {
    for (const source of playing) source.stop()
    playing.clear()
    next.clear()
  }

  return {
    play(cue: Cue, delay = 0) {
      const buffer = buffers.get(cue)
      if (!buffer || ctx.state !== 'running' || signal.aborted) return
      const when = ctx.currentTime + delay
      // Simultaneous phone inputs can otherwise stack the same waveform.
      if (when < (next.get(cue) ?? 0)) return
      next.set(cue, when + (cue === 'illegal' ? 0.35 : 0.03))
      const source = ctx.createBufferSource()
      const gain = ctx.createGain()
      gain.gain.value = clips[cue].volume
      source.buffer = buffer
      source.connect(gain).connect(ctx.destination)
      playing.add(source)
      source.onended = () => playing.delete(source)
      source.start(when, clips[cue].offset)
    },
    silence,
    stop() {
      abort.abort()
      silence()
      buffers.clear()
    },
  }
}
