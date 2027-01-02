import { gameAudio } from './gameAudio'

const levels = { bonk: 0.42, 'hurdle-break': 0.55, explosion: 0.3 }

export function hurdleSound() {
  const audio = gameAudio('race', Object.keys(levels))
  if (!audio) return
  const { ctx, play, pause } = audio
  // Several horses can hit the same rail together.
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -6
  limiter.knee.value = 4
  limiter.connect(ctx.destination)
  return {
    smash() {
      play('hurdle-break', { volume: levels['hurdle-break'], output: limiter })
      play('explosion', { volume: levels.explosion, output: limiter })
    },
    bonk(number: number) {
      // Give simultaneous misses distinct pitches without consuming race draws.
      const rate = number === 1 ? 1.1 : number === 3 ? 1 : 0.9
      play('bonk', { volume: levels.bonk, rate, output: limiter })
    },
    pause,
    stop() {
      audio.stop()
      limiter.disconnect()
    },
  }
}
