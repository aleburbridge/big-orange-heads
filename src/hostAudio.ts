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
