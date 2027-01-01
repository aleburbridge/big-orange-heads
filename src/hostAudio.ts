import { selectionSound } from './selectionSounds'
import highlight from '../assets/sound/highlight-1.wav'
import hover from '../assets/sound/hover-2.wav'
import click from '../assets/sound/click-1.wav'
import foil1 from '../assets/sound/instruments/foil-1.wav'
import foil2 from '../assets/sound/instruments/foil-2.wav'
import foil3 from '../assets/sound/instruments/foil-3.wav'
import foil4 from '../assets/sound/instruments/foil-4.wav'
import foil5 from '../assets/sound/instruments/foil-5.wav'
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

export function installButtonSounds(doc = document) {
  const win = doc.defaultView!
  const hoverSound = new Audio(hover)
  const clickSound = new Audio(click)
  const selection = new Audio()

  function buttonFor(target: EventTarget | null) {
    // WebKit can keep the parent window's prototypes on nodes portaled into the demo phone.
    if (sessionMuted || !(target instanceof Element || target instanceof win.Element)) return
    return target.closest<HTMLButtonElement>('button:enabled')
  }

  function play(sound: HTMLAudioElement) {
    sound.currentTime = 0
    // Browsers may block hover audio until the first user gesture.
    void sound.play().catch(() => {})
  }

  doc.addEventListener(
    'pointerover',
    (event) => {
      if (event.pointerType === 'touch') return
      const button = buttonFor(event.target)
      if (!button || button === buttonFor(event.relatedTarget)) return
      play(hoverSound)
    },
    true,
  )

  doc.addEventListener(
    'click',
    (event) => {
      const button = buttonFor(event.target)
      if (!button) return
      const url = selectionSound(button.dataset.selectionSound)
      if (!url) return play(clickSound)
      // Reuse one player so rapidly browsing masks or wishes doesn't stack their tails.
      if (selection.getAttribute('src') !== url) selection.src = url
      play(selection)
    },
    true,
  )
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
export function unlockRoundAudio() {
  const ctx = roundAudioContext()
  if (ctx?.state === 'suspended') void ctx.resume().catch(() => {})
}
async function loadMusic(ctx: AudioContext, name: string) {
  const response = await fetch(import.meta.env.BASE_URL + 'music/' + name + '.mp3')
  return ctx.decodeAudioData(await response.arrayBuffer())
}

let showdownMusic: Promise<AudioBuffer | undefined> | undefined
export function prepareShowdownMusic() {
  const ctx = roundAudioContext()
  if (!ctx) return
  return (showdownMusic ??= loadMusic(ctx, 'lasvegas').catch(() => {
    showdownMusic = undefined
    return undefined
  }))
}

export function playShowdownMusic(elapsed: { current: number }) {
  const ctx = roundAudioContext()
  if (!ctx) return
  let disposed = false
  let source: AudioBufferSourceNode | undefined
  let start = 0
  void prepareShowdownMusic()?.then((clip) => {
    if (disposed || !clip) return
    source = ctx.createBufferSource()
    source.buffer = clip
    source.loop = true
    source.connect(ctx.destination)
    start = ctx.currentTime
    source.start(start, elapsed.current % clip.duration)
  })
  return () => {
    disposed = true
    if (!source) return
    elapsed.current += ctx.currentTime - start
    source.stop()
  }
}

let victoryClips: Promise<AudioBuffer[]> | undefined
export function prepareVictory() {
  const ctx = roundAudioContext()
  if (!ctx) return
  // Decode during the match so the first cue can start as the winner appears.
  return (victoryClips ??= Promise.all(
    ['success', 'invincibility'].map((name) => loadMusic(ctx, name)),
  ).catch(() => {
    victoryClips = undefined
    return []
  }))
}

export function playVictory(elapsed: { current: number }, finalWin: boolean, onMusic: () => void) {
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
    if (finalWin) play(success, 0)
    const musicAt = finalWin ? success.duration + 1 : 1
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

const foils = [foil1, foil2, foil3, foil4, foil5]
const countdownClips = new Map<number, AudioBuffer>()

export function prepareCountdown() {
  const ctx = roundAudioContext()
  if (!ctx) return
  foils.forEach((url, index) => {
    void fetch(url)
      .then((response) => response.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => countdownClips.set(index + 1, buffer))
      .catch(() => {})
  })
}

export function playCountdown(count: number) {
  const ctx = roundAudioContext()
  const clip = countdownClips.get(count)
  if (!clip || ctx?.state !== 'running') return
  const source = ctx.createBufferSource()
  source.buffer = clip
  source.connect(ctx.destination)
  source.start()
}
