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
export function unlockRoundAudio() {
  const ctx = roundAudioContext()
  if (ctx?.state === 'suspended') void ctx.resume().catch(() => {})
}

let victoryClips: Promise<AudioBuffer[]> | undefined
export function prepareVictory() {
  const ctx = roundAudioContext()
  if (!ctx) return
  // Decode during the match so the first cue can start as the winner appears.
  return (victoryClips ??= Promise.all(
    ['success', 'invincibility'].map(async (name) => {
      const response = await fetch(import.meta.env.BASE_URL + 'music/' + name + '.mp3')
      return ctx.decodeAudioData(await response.arrayBuffer())
    }),
  ).catch(() => {
    victoryClips = undefined
    return []
  }))
}

export function playVictory(elapsed: { current: number }, onMusic: () => void) {
  const ctx = roundAudioContext()
  if (!ctx) return
  let disposed = false
  let start: number | undefined
  let frame = 0
  const sources: AudioBufferSourceNode[] = []
  void prepareVictory()?.then(([success, music]) => {
    if (disposed || !success || !music) return
    const now = ctx.currentTime
    start = now
    // Resume at the same point in the effect, silence or music after a pause.
    const play = (clip: AudioBuffer, at: number) => {
      const offset = elapsed.current - at
      if (offset >= clip.duration) return
      const source = ctx.createBufferSource()
      source.buffer = clip
      source.connect(ctx.destination)
      source.start(now + Math.max(0, -offset), Math.max(0, offset))
      sources.push(source)
    }
    play(success, 0)
    const musicAt = success.duration + 1
    play(music, musicAt)
    // Follow the audio clock so a suspended context cannot launch the burst early.
    const launch = () => {
      if (ctx.currentTime >= now + musicAt - elapsed.current) onMusic()
      else frame = requestAnimationFrame(launch)
    }
    if (elapsed.current < musicAt) launch()
  })
  return () => {
    disposed = true
    cancelAnimationFrame(frame)
    if (start !== undefined) elapsed.current += ctx.currentTime - start
    for (const source of sources) source.stop()
  }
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
