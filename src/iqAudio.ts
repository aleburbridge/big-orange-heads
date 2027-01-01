import { useLayoutEffect, useRef } from 'react'
import high1 from '../assets/sounds/multihit-high-1.webm'
import high2 from '../assets/sounds/multihit-high-2.webm'
import low1 from '../assets/sounds/multihit-low-1.webm'
import low2 from '../assets/sounds/multihit-low-2.webm'
import { roundAudioContext } from './hostAudio'
import { iqHits, rollMs, type IqRecap } from './iqRecap'

const gains = [high1, high2]
const losses = [low1, low2]
const buffers = new Map<string, AudioBuffer>()

function prepareIqSounds() {
  const ctx = roundAudioContext()
  if (!ctx) return
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  for (const url of [...gains, ...losses]) {
    if (buffers.has(url)) continue
    void fetch(url)
      .then((response) => response.arrayBuffer())
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((buffer) => buffers.set(url, buffer))
      .catch(() => {})
  }
}

// Share simultaneous strikes across seats. A group with both sizes still gets both sounds.
export function iqSounds(humans: readonly { delta: number }[]) {
  const sounds = new Map<string, Set<number>>()
  for (const { delta } of humans) {
    if (!delta) continue
    const { variant, impacts } = iqHits(delta)
    const url = (delta > 0 ? gains : losses)[variant - 1]
    const starts = sounds.get(url) ?? new Set<number>()
    for (const ms of variant === 1 ? impacts : [0]) starts.add(ms)
    sounds.set(url, starts)
  }
  return sounds
}

export function useIqSounds({ humans, progress }: IqRecap, paused: boolean) {
  useLayoutEffect(prepareIqSounds, [])
  const resume = useRef<{ humans: typeof humans; offset: number } | undefined>(undefined)
  // Each cause shares one snapshot across its frames. Schedule once, even on a late first frame.
  const active = progress < 1
  useLayoutEffect(() => {
    if (!active || paused) return
    const ctx = roundAudioContext()
    if (ctx?.state !== 'running') return
    const saved = resume.current
    const offset = Math.max((progress * rollMs) / 1000, saved?.humans === humans ? saved.offset : 0)
    const now = ctx.currentTime
    const start = now - offset
    const end = start + rollMs / 1000
    if (now >= end) return
    // Match the other TV effects and fade the last single strike before the readout switches.
    const mix = ctx.createGain()
    mix.gain.value = 2
    mix.gain.setValueAtTime(2, Math.max(now, end - 0.06))
    mix.gain.linearRampToValueAtTime(0, end)
    mix.connect(ctx.destination)
    const sources: AudioBufferSourceNode[] = []
    for (const [url, strikes] of iqSounds(humans)) {
      const clip = buffers.get(url)
      if (!clip) continue
      for (const ms of strikes) {
        const at = start + ms / 1000
        const skip = Math.max(0, now - at)
        if (skip >= clip.duration) continue
        const source = ctx.createBufferSource()
        source.buffer = clip
        source.connect(mix)
        source.start(Math.max(at, now), skip)
        sources.push(source)
      }
    }
    return () => {
      resume.current = { humans, offset: ctx.currentTime - start }
      for (const source of sources) source.stop()
      mix.disconnect()
    }
  }, [humans, active, paused])
}
