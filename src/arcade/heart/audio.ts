import { hostAudioContext } from '../../hostAudio'

// Short, independent effects. One voice per sound per frame even for a volley.
const cues = {
  shot: [1100, 120, 0.055, 0.035],
  gun: [450, 60, 0.09, 0.09],
  jump: [230, 630, 0.13, 0.05],
  tear: [700, 28, 0.65, 0.14],
  slam: [135, 32, 0.4, 0.21],
  beam: [1500, 45, 0.45, 0.12],
  warn: [170, 390, 0.25, 0.065],
  hit: [170, 47, 0.12, 0.08],
  out: [330, 55, 0.32, 0.09],
}
export function effects() {
  const ctx = hostAudioContext()
  if (!ctx) return
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  return {
    play(id: keyof typeof cues) {
      const [start, end, duration, gain] = cues[id],
        t = ctx.currentTime
      const volume = ctx.createGain(),
        tone = ctx.createOscillator()
      volume.gain.setValueAtTime(gain, t)
      volume.gain.exponentialRampToValueAtTime(0.0001, t + duration)
      volume.connect(ctx.destination)
      tone.type = id === 'beam' ? 'sawtooth' : 'triangle'
      tone.frequency.setValueAtTime(start, t)
      tone.frequency.exponentialRampToValueAtTime(end, t + duration)
      tone.connect(volume)
      tone.start(t)
      tone.stop(t + duration)
      if (['shot', 'gun', 'slam', 'tear', 'hit'].includes(id)) {
        const burst = ctx.createBufferSource()
        burst.buffer = noise
        burst.playbackRate.value = id === 'slam' ? 0.22 : 1
        burst.connect(volume)
        burst.start(t)
        burst.stop(t + duration)
      }
    },
    pause(value: boolean) {
      void (value ? ctx.suspend() : ctx.resume())
    },
    stop() {
      void ctx.close()
    },
  }
}
