import { hostAudioContext } from '../../hostAudio'
import { asset } from './draw'
import { casingSounds, hits, impacts, ricochets, steps } from './effects'
import { guns } from './match'

// Group simultaneous pellets and overlapping impacts without truncating a playing sound.
const shots = guns.map((g) => g.sound)
const groups = [
  { ids: shots, level: 0.32, gap: 0.05 },
  { ids: casingSounds.flat(), level: 0.13, gap: 0.047 },
  { ids: impacts, level: 0.1, gap: 0.07 },
  { ids: ricochets, level: 0.095, gap: 0.28 },
  { ids: steps, level: 0.085, gap: 0.1 },
  { ids: hits, level: 0.14, gap: 0.07 },
  { ids: [148, 153], level: 0.22, gap: 0.15 },
  { ids: [95, 121], level: 0.18, gap: 0.15 },
  ...[51, 66, 111, 112, 127, 137, 139].map((id) => ({ ids: [id], level: 0.32, gap: 0.08 })),
]
// DefineSound MP3 seek samples, converted to seconds at each clip's source rate.
function offset(id: number) {
  if (id === 51) return 0.0741
  if ([121, 143, 98, 85, 124, 88, 84, 95].includes(id)) return 0.0759
  return 0.038
}

export function soundBank() {
  const ctx = hostAudioContext({ latencyHint: 'interactive' })
  if (!ctx) return
  const abort = new AbortController()
  const { signal } = abort
  const clips = new Map<number, AudioBuffer>()
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -9
  limiter.knee.value = 6
  limiter.connect(ctx.destination)
  const load = (name: string, ready: (clip: AudioBuffer) => void) => {
    void fetch(asset(name), { signal })
      .then((r) => r.arrayBuffer())
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((clip) => {
        if (!signal.aborted) ready(clip)
      })
      .catch(() => {}) // A missing clip should never interrupt the round.
  }

  // Preload during the countdown. The same context pauses music and effects together.
  const music = ctx.createBufferSource()
  const volume = ctx.createGain()
  volume.gain.value = 0.14
  volume.connect(limiter)
  music.connect(volume)
  music.loop = true
  let playing = false
  load('lasvegas.mp3', (clip) => {
    music.buffer = clip
    if (playing) music.start()
  })

  const channels = groups.map(({ ids, level, gap }) => {
    const gain = ctx.createGain()
    gain.gain.value = level
    gain.connect(limiter)
    for (const id of new Set(ids)) load(id + '.mp3', (clip) => clips.set(id, clip))
    return { gain, ids, gap, next: 0 }
  })
  let paused = false
  const resume = () => {
    if (!paused && ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  window.addEventListener('pointerdown', resume, { signal })
  window.addEventListener('keydown', resume, { signal })
  return {
    startMusic() {
      playing = true
      if (music.buffer) music.start()
    },
    fadeMusic() {
      playing = false
      if (!music.buffer) return
      const end = ctx.currentTime + 0.6
      volume.gain.setValueAtTime(volume.gain.value, ctx.currentTime)
      volume.gain.linearRampToValueAtTime(0, end)
      music.stop(end)
    },
    play(id: number) {
      const buffer = clips.get(id)
      if (!buffer || paused || ctx.state !== 'running') return
      const channel = channels.find((c) => c.ids.includes(id))
      if (!channel) return
      // Keep two rapid shots distinct even when a slow frame delivers them together.
      const now = ctx.currentTime
      if (channel.next > now + (channel.ids === shots ? channel.gap : 0)) return
      const when = Math.max(now, channel.next)
      channel.next = when + channel.gap
      const voice = ctx.createBufferSource()
      voice.buffer = buffer
      voice.connect(channel.gain)
      voice.start(when, offset(id))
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
