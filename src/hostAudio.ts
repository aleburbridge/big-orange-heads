import { loadEffect, lobbyMuted, roundAudioContext, startClip, unlockRoundAudio } from './audio'
import { selectionSound } from './selectionSounds'
import highlight from '../assets/audio/highlight-1.webm'
import tarot1 from '../assets/audio/tarot-1.webm'
import tarot2 from '../assets/audio/tarot-2.webm'
import tarot3 from '../assets/audio/tarot-3.webm'
import foil1 from '../assets/audio/instruments/foil-1.webm'
import foil2 from '../assets/audio/instruments/foil-2.webm'
import foil3 from '../assets/audio/instruments/foil-3.webm'
import foil4 from '../assets/audio/instruments/foil-4.webm'
import foil5 from '../assets/audio/instruments/foil-5.webm'
import trumpet1 from '../assets/audio/instruments/trumpet-1.webm'
import trumpet2 from '../assets/audio/instruments/trumpet-2.webm'
import trumpet3 from '../assets/audio/instruments/trumpet-3.webm'
import trumpet4 from '../assets/audio/instruments/trumpet-4.webm'

// Cancel a late decode as well as a playing voice when its owner goes away.
function oneShot(url: string, gesture = false) {
  const ctx = roundAudioContext()
  if (!ctx || (!gesture && ctx.state !== 'running')) return
  let stopped = false
  let source: AudioBufferSourceNode | undefined
  void loadEffect(ctx, url).then((clip) => {
    if (!stopped && clip && ctx === roundAudioContext()) source = startClip(ctx, clip)
  })
  return () => {
    stopped = true
    source?.stop()
  }
}

export function playPauseSound() {
  return oneShot(highlight)
}

const buttonClips = [tarot1, tarot2, tarot3]

export function installButtonSounds(doc = document) {
  const win = doc.defaultView!
  let stopSelection: (() => void) | undefined
  let nextButton = 0

  // Installed once per document, including the embedded demo phone. Resume
  // synchronously inside the gesture, before waiting for any media to load.
  for (const event of ['pointerdown', 'touchend', 'keydown', 'click'])
    doc.addEventListener(event, unlockRoundAudio, true)
  doc.addEventListener(
    'click',
    (event) => {
      // WebKit can keep the parent window's prototypes on nodes portaled into the demo phone.
      const target = event.target
      if (!(target instanceof Element || target instanceof win.Element)) return
      const button = target.closest<HTMLButtonElement>('button:enabled')
      if (!button || !roundAudioContext()) return
      let url = selectionSound(button.dataset.selectionSound)
      if (!url) {
        url = buttonClips[nextButton]
        nextButton = (nextButton + 1) % buttonClips.length
      }
      stopSelection?.()
      stopSelection = oneShot(url, true)
    },
    true,
  )
}

const trumpets = [trumpet1, trumpet2, trumpet3, trumpet4]
export function lobbyJoinSound() {
  const playing: Array<(() => void) | undefined> = []
  let next = 0
  return {
    play() {
      if (lobbyMuted() || document.hidden) return
      playing[next]?.()
      playing[next] = oneShot(trumpets[next])
      next = (next + 1) % trumpets.length
    },
    stop() {
      for (const stop of playing) stop?.()
    },
  }
}

export function prepareVictory() {
  const ctx = roundAudioContext()
  if (!ctx) return
  // Each cue can retry independently if it failed to load during the match.
  return Promise.all(
    ['success.webm', 'invincibility.webm'].map((file) =>
      loadEffect(ctx, import.meta.env.BASE_URL + 'assets/audio/music/' + file),
    ),
  )
}

export function playVictory(elapsed: { current: number }, finalWin: boolean, onMusic: () => void) {
  const ctx = roundAudioContext()
  if (!ctx) return
  let disposed = false
  let start: number | undefined
  let frame = 0
  const sources: AudioBufferSourceNode[] = []
  void prepareVictory()?.then(([success, music]) => {
    if (disposed) return
    const now = ctx.currentTime
    start = now
    // Resume at the same point in the effect, silence or music after a pause.
    const play = (clip: AudioBuffer, at: number) => {
      const offset = elapsed.current - at
      if (offset >= clip.duration) return
      sources.push(startClip(ctx, clip, { at: now + Math.max(0, -offset), offset: Math.max(0, offset) }))
    }
    if (finalWin && success) play(success, 0)
    const musicAt = finalWin && success ? success.duration + 1 : 1
    if (music) play(music, musicAt)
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

export function prepareHostSounds() {
  const ctx = roundAudioContext()
  if (!ctx) return
  for (const url of [...foils, ...trumpets, highlight]) void loadEffect(ctx, url)
}

export function playCountdown(count: number) {
  const url = foils[count - 1]
  if (url) return oneShot(url)
}
