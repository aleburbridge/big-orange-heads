import { hostAudioContext } from './hostAudio'

export function wheelSpin(step: number, winner: number, durationMs: number) {
  const start = step / 2
  const end = 360 * 5 - step * (winner + 0.5)
  const travelMs = durationMs * 0.96
  const power = 2.5
  // Invert the easing curve once. Audio and the finger share the exact times
  // when each peg reaches twelve o'clock, independent of the display rate.
  const contacts = Array.from({ length: Math.floor(end / step) }, (_, i) => {
    const peg = step * (i + 1)
    return travelMs * (1 - ((end - peg) / (end - start)) ** (1 / power))
  })

  function pose(elapsedMs: number) {
    const remaining = Math.max(0, 1 - elapsedMs / travelMs)
    const angle = end - (end - start) * remaining ** power
    const gap = angle % step
    // Push the fingertip right, then let it spring back even at a crawl.
    if (gap > step - 3) return { angle, kick: -9 * (1 - (step - gap) / 3) }
    const contact = contacts[Math.floor(angle / step) - 1]
    if (contact === undefined || remaining === 0) return { angle, kick: 0 }
    const rebound = Math.min(1, Math.max(0, (elapsedMs - contact) / 130))
    const kick = -9 * Math.cos(rebound * Math.PI * 1.5) * (1 - rebound) ** 2
    return { angle, kick }
  }
  return { contacts, pose }
}

export function wheelClicks(contacts: number[], elapsed: () => number) {
  const ctx = hostAudioContext({ latencyHint: 'interactive' })
  if (!ctx) return

  // A sharp attack with a short, hollow knock. Reuse the same sample for every peg.
  const clip = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.045), ctx.sampleRate)
  const samples = clip.getChannelData(0)
  for (let i = 0; i < samples.length; i++) {
    const t = i / ctx.sampleRate
    const phase = t * 2 * Math.PI
    samples[i] =
      0.28 * Math.sin(phase * 840) * Math.exp(-155 * t) +
      0.21 * Math.sin(phase * 1870) * Math.exp(-300 * t) +
      0.19 * Math.sin(phase * 3620) * Math.exp(-760 * t)
  }

  // A demo opened in a fresh tab may need a gesture. Never replay missed pegs.
  function schedule() {
    if (ctx?.state !== 'running') return
    ctx.onstatechange = null
    const start = ctx.currentTime - elapsed() / 1000
    for (const contact of contacts) {
      const when = start + contact / 1000
      if (when < ctx.currentTime) continue
      const source = ctx.createBufferSource()
      source.buffer = clip
      source.connect(ctx.destination)
      source.start(when)
    }
  }
  const resume = () => {
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  ctx.onstatechange = schedule
  window.addEventListener('pointerdown', resume)
  window.addEventListener('keydown', resume)
  schedule()
  return () => {
    window.removeEventListener('pointerdown', resume)
    window.removeEventListener('keydown', resume)
    ctx.onstatechange = null
    void ctx.close().catch(() => {})
  }
}
