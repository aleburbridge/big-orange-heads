import { gameAudio } from '../gameAudio'
import type { Course } from './course'
import { experience, hz, introTicks, recoveryTicks, type Frame } from './match'

const base = import.meta.env.BASE_URL + 'assets/sprites/temple/'

// Only the noninteractive arrival and winning cutaway use footage. Rendering
// the live scene also covers reduced motion, blocked autoplay and slow loads.
export function cutaways(reduced: MediaQueryList, preload = true) {
  const clip = document.createElement('video')
  clip.muted = true
  clip.playsInline = true
  clip.preload = 'auto'
  if (preload && !reduced.matches) clip.src = base + 'scenes.webm'
  let playing = false
  function pause() {
    if (playing) clip.pause()
    playing = false
  }
  return {
    image(f: Frame) {
      const intro = f.tick < introTicks
      if (reduced.matches || (!intro && !f.won) || clip.error) {
        pause()
        return
      }
      if (!clip.src) clip.src = base + 'scenes.webm'
      const time = intro ? f.tick / hz : (introTicks + f.ending) / hz
      if (clip.readyState && Math.abs(clip.currentTime - time) > 0.15 && !clip.seeking)
        clip.currentTime = time
      if (!playing) {
        playing = true
        void clip.play().catch(() => {})
      }
      if (clip.readyState >= 2 && !clip.seeking && Math.abs(clip.currentTime - time) <= 0.15) return clip
    },
    pause,
    stop() {
      pause()
      clip.removeAttribute('src')
      clip.load()
    },
  }
}

// The supplied clip has sound effects only. Play individual events on each
// phone so one player's failed jump never produces a hit on another phone.
export function sound() {
  const audio = gameAudio('temple', ['cues', 'effects', 'levelup'])
  if (!audio) return
  const { ctx, buffer, active, play: start } = audio
  let quietUntil = 0
  let intro = false
  let finale = false

  function play(from: number, length: number, level: number, rate = 1, file = 'cues') {
    if (!buffer(file) || length < 0.04) return
    const gain = ctx.createGain()
    const now = ctx.currentTime
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(level, now + 0.004)
    gain.gain.setValueAtTime(level, now + length / rate - 0.025)
    gain.gain.linearRampToValueAtTime(0, now + length / rate)
    gain.connect(ctx.destination)
    start(file, { at: now, offset: from, duration: length, rate, output: gain })
  }
  return {
    update(course: Course, f: Frame, prev?: Frame) {
      if (!active()) return
      const clip = buffer('cues')
      const effects = buffer('effects')
      const levelUp = buffer('levelup')
      if (clip && f.tick < introTicks && !intro) {
        play(f.tick / hz, (introTicks - f.tick) / hz, 0.75)
        intro = true
      }
      if (clip && f.winner && !finale) {
        play(12.6 + f.ending / hz, 4.8 - f.ending / hz, 0.72)
        finale = true
      }
      if (!prev || prev.epoch !== f.epoch || f.winner) return
      if (f.xp > prev.xp) {
        if (levelUp && experience(f.xp).level > experience(prev.xp).level) {
          play(0, levelUp.duration, 0.5, 1, 'levelup')
          quietUntil = ctx.currentTime + 0.9
        } else if (effects) {
          const volume = ctx.currentTime < quietUntil ? 0.09 : 0.28
          play(6, 0.48, volume, 0.9 + (f.xp % 5) * 0.06, 'effects')
        }
      }
      if (effects) {
        const crossed = (z: number) => prev.distance < z && f.distance >= z
        if (course.volleys.some((z) => crossed(z - 3))) play(0, 0.48, 0.58, 1, 'effects')
        if (course.gaps.some((z) => course.streamAt(z) && crossed(z - 4))) play(10, 0.14, 0.45, 1, 'effects')
        if (f.shatter > prev.shatter) {
          const volume = f.hit === 'anvil' && f.recovering ? 0.5 : 0.22
          play(12, 0.76, 0.35 * volume, 1, 'effects')
          play(4, 1.32, 0.55 * volume, 1, 'effects')
        }
      }
      if (f.jump > prev.jump) play(2.83, 0.32, 0.18)
      if (f.roll > prev.roll) play(2.49, 0.166, 0.58)
      if (f.recovering > prev.recovering && f.recovering > recoveryTicks / 2) {
        if (effects && f.hit === 'arrow') play(2, 0.74, 0.65, 1, 'effects')
        else if (effects && f.hit === 'stream') play(8, 1.52, 0.48, 1, 'effects')
        else play(0.67, f.hit === 'lava' ? 0.75 : 0.19, 0.74)
      }
    },
    pause(value: boolean) {
      audio.pause(value)
      // The next snapshot gives the correct offset into either cutaway.
      if (value) intro = finale = false
    },
    stop: audio.stop,
  }
}
