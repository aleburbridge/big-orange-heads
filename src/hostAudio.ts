import highlight from '../assets/sound/highlight-1.wav'
import trumpet1 from '../assets/sound/instruments/trumpet-1.wav'
import trumpet2 from '../assets/sound/instruments/trumpet-2.wav'
import trumpet3 from '../assets/sound/instruments/trumpet-3.wav'
import trumpet4 from '../assets/sound/instruments/trumpet-4.wav'

const key = 'big-orange-heads:lobby-muted'
export const muteOnLaunch =
  typeof location !== 'undefined' && new URLSearchParams(location.search).has('muted')
let sessionMuted = muteOnLaunch

export function lobbyMuted() {
  if (muteOnLaunch) return sessionMuted
  try {
    return localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

export function setLobbyMuted(value: boolean) {
  if (muteOnLaunch) {
    sessionMuted = value
    return
  }
  try {
    localStorage.setItem(key, String(value))
  } catch {
    // Keep the control usable when browser storage is disabled.
  }
}

export function hostAudioContext(options?: AudioContextOptions) {
  if (sessionMuted || !window.AudioContext) return
  return new AudioContext(options)
}

export function playPauseSound() {
  if (sessionMuted) return
  const clip = new Audio(highlight)
  void clip.play().catch(() => {})
  return () => clip.pause()
}

export function lobbyJoinSound() {
  const clips = [trumpet1, trumpet2, trumpet3, trumpet4].map((url) => new Audio(url))
  let next = 0
  return {
    play() {
      if (lobbyMuted() || document.hidden) return
      const clip = clips[next]
      next = (next + 1) % clips.length
      clip.currentTime = 0
      void clip.play().catch(() => {})
    },
    stop() {
      for (const clip of clips) clip.pause()
    },
  }
}

// Use one context unlocked by a host gesture. A remote start alone cannot
// override the browser's autoplay setting.
let roundAudio: AudioContext | undefined
export function roundAudioContext() {
  if (sessionMuted) return
  return (roundAudio ??= hostAudioContext())
}
export function unlockCountdown() {
  const ctx = roundAudioContext()
  if (ctx?.state === 'suspended') void ctx.resume().catch(() => {})
}
export function countdownBeep(count: number) {
  const ctx = roundAudioContext()
  if (!ctx || ctx.state !== 'running') return
  const tone = ctx.createOscillator(),
    level = ctx.createGain(),
    start = ctx.currentTime
  tone.frequency.value = count === 1 ? 1040 : 660
  level.gain.setValueAtTime(0, start)
  level.gain.linearRampToValueAtTime(0.12, start + 0.005)
  level.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
  tone.connect(level).connect(ctx.destination)
  tone.start(start)
  tone.stop(start + 0.19)
}
