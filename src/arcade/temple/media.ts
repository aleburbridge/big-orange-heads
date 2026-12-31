import { hz, introTicks, recoveryTicks, type Frame } from './match'

const base = import.meta.env.BASE_URL + 'temple/'

// Only the noninteractive arrival and winning cutaway use footage. Rendering
// the live scene also covers reduced motion, blocked autoplay and slow loads.
export function cutaways(reduced: MediaQueryList) {
  const clip = document.createElement('video')
  clip.muted = true
  clip.playsInline = true
  clip.preload = 'auto'
  if (!reduced.matches) clip.src = base + 'scenes.mp4'
  let playing = false
  function pause() {
    if (playing) clip.pause()
    playing = false
  }
  return {
    image(f: Frame) {
      const intro = f.tick < introTicks
      if (reduced.matches || (!intro && !f.won) || !clip.src || clip.error) {
        pause()
        return
      }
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
export function sound(win: Window) {
  if (!window.AudioContext) return
  const ctx = new AudioContext({ latencyHint: 'interactive' })
  const abort = new AbortController()
  const { signal } = abort
  let buffer: AudioBuffer | undefined
  let paused = false
  let intro = false
  let finale = false
  function resume() {
    if (!paused && ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  win.addEventListener('pointerdown', resume, { signal })
  win.addEventListener('keydown', resume, { signal })
  void fetch(base + 'cues.mp3', { signal })
    .then((response) => response.arrayBuffer())
    .then((data) => ctx.decodeAudioData(data))
    .then((decoded) => {
      if (!signal.aborted) buffer = decoded
    })
    .catch(() => {})

  function play(from: number, length: number, level: number, rate = 1) {
    if (!buffer || ctx.state !== 'running' || length < 0.04) return
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    const now = ctx.currentTime
    source.buffer = buffer
    source.playbackRate.value = rate
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(level, now + 0.004)
    gain.gain.setValueAtTime(level, now + length / rate - 0.025)
    gain.gain.linearRampToValueAtTime(0, now + length / rate)
    source.connect(gain).connect(ctx.destination)
    source.start(now, from, length)
  }
  return {
    update(f: Frame, prev?: Frame) {
      if (paused || !buffer || ctx.state !== 'running') return
      if (f.tick < introTicks && !intro) {
        play(f.tick / hz, (introTicks - f.tick) / hz, 0.75)
        intro = true
      }
      if (f.winner && !finale) {
        play(12.6 + f.ending / hz, 4.8 - f.ending / hz, 0.72)
        finale = true
      }
      if (!prev || prev.epoch !== f.epoch || f.winner) return
      if (f.xp > prev.xp) {
        if (f.xp % 4 === 0) play(1.01, 0.31, 0.6)
        else play(1.631, 0.226, 0.58, 0.9 + (f.xp % 5) * 0.06)
      }
      if (f.jump > prev.jump) play(2.83, 0.32, 0.18)
      if (f.roll > prev.roll) play(2.49, 0.166, 0.58)
      if (f.recovering > prev.recovering && f.recovering > recoveryTicks / 2)
        play(0.67, f.hit === 'lava' ? 0.75 : 0.19, 0.74)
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
