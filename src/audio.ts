const key = 'big-orange-heads:lobby-muted'
export const muteOnLaunch =
  typeof location !== 'undefined' && new URLSearchParams(location.search).has('muted')
let sessionMuted = muteOnLaunch
let storedMuted = false

export function lobbyMuted() {
  if (muteOnLaunch) return sessionMuted
  try {
    return localStorage.getItem(key) === 'true'
  } catch {
    return storedMuted
  }
}

export function setLobbyMuted(value: boolean) {
  if (muteOnLaunch) {
    sessionMuted = value
    return
  }
  storedMuted = value
  try {
    localStorage.setItem(key, String(value))
  } catch {
    // Keep the control usable when browser storage is disabled.
  }
}

// Share the device's first gesture with every subsequent round, including
// rounds started remotely. Only the native launch flag mutes effects.
let context: AudioContext | undefined
export function roundAudioContext() {
  if (sessionMuted || typeof window === 'undefined' || !window.AudioContext) return
  if (!context || context.state === 'closed') {
    try {
      context = new window.AudioContext({ latencyHint: 'interactive' })
    } catch {
      return
    }
  }
  return context
}

export function unlockRoundAudio() {
  const ctx = roundAudioContext()
  // Safari can also report "interrupted" after an app switch.
  if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {})
}

export async function decodeClip(ctx: AudioContext, url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status})`)
  return ctx.decodeAudioData(await response.arrayBuffer())
}

// Reusable cues only. Long round soundtracks use a separate one-track cache.
const effects = new Map<string, Promise<AudioBuffer | undefined>>()
export function loadEffect(ctx: AudioContext, url: string) {
  let loading = effects.get(url)
  if (!loading) {
    loading = decodeClip(ctx, url).catch(() => {
      effects.delete(url)
      return undefined
    })
    effects.set(url, loading)
  }
  return loading
}

type Playback = {
  at?: number
  offset?: number
  duration?: number
  rate?: number
  volume?: number
  output?: AudioNode
}

export function startClip(ctx: AudioContext, clip: AudioBuffer, options: Playback = {}) {
  const {
    at = ctx.currentTime,
    offset = 0,
    duration,
    rate = 1,
    volume = 1,
    output = ctx.destination,
  } = options
  const source = ctx.createBufferSource()
  source.buffer = clip
  if (rate !== 1) source.playbackRate.value = rate
  if (volume === 1) source.connect(output)
  else {
    const gain = ctx.createGain()
    gain.gain.value = volume
    source.connect(gain).connect(output)
  }
  source.start(at, offset, duration)
  return source
}
