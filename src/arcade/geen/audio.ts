import { gameAudio } from '../gameAudio'
import effects from './effects.json'
import type { Cue } from './events'

export function soundBank() {
  const audio = gameAudio(
    'geen',
    Object.values(effects).flatMap((e) => e.clips),
  )
  if (!audio) return
  // Keep sound variation independent of the round's random draws. Repeated
  // references in a source event give that clip extra weight.
  const variation = new Uint32Array(3)
  const next = new Map<string, number>()
  const mono = new Map<string, AudioBufferSourceNode>()
  return {
    cue(event: Cue) {
      if (!audio.active()) return
      const key = event === 'death' ? 'ko' : event === 'kick' ? 'hit' : event
      const now = audio.ctx.currentTime
      if (now < (next.get(key) ?? 0)) return
      const { clips, pitch, volume, monophonic } = effects[key]
      crypto.getRandomValues(variation)
      const voice = audio.play(clips[variation[0] % clips.length], {
        rate: pitch[0] + ((pitch[1] - pitch[0]) * variation[1]) / 2 ** 32,
        volume: 0.55 * (volume[0] + ((volume[1] - volume[0]) * variation[2]) / 2 ** 32),
      })
      if (!voice) return
      // Simultaneous landings or rebounds should not stack identical waveforms.
      next.set(key, now + (key === 'bounce' ? 0.075 : 0.035))
      if (monophonic) {
        mono.get(key)?.stop()
        mono.set(key, voice)
        voice.addEventListener('ended', () => {
          if (mono.get(key) === voice) mono.delete(key)
        })
      }
    },
    pause: audio.pause,
    stop: audio.stop,
  }
}
