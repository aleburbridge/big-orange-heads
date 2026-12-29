import type { Options } from '../types'

type Rock = Options['relics']['rockTheBaby']
type Cry = Options['relics']['battleCry']
type Meter = { status: string; progress: number; complete?: boolean }
type Report = (reading: Meter) => void

// Count two alternating extrema as one cycle. Staying tilted on one side,
// even after a set of very quick movements, cannot finish a cycle.
export function rocking(o: Rock) {
  let started: number | undefined
  let lastDirection = 0
  let swings = 0
  return (angle: number, time: number, source: 'tilt' | 'touch' = 'tilt'): Meter => {
    const half = angle >= o.minimumTiltDegrees ? 1 : angle <= -o.minimumTiltDegrees ? -1 : 0
    const changed = !!half && half !== lastDirection
    if (changed) {
      started ??= time
      swings++
      lastDirection = half
    }
    const fraction = swings / (2 * o.minimumCycles)
    const duration = started === undefined ? 0 : (time - started) / (1000 * o.rockingSeconds)
    const progress = Math.min(1, fraction, duration)
    const hint = source === 'touch' ? 'Drag ↔' : `Rock ±${o.minimumTiltDegrees}° ·`
    return {
      status: `${hint} ${Math.min(o.minimumCycles, Math.floor(swings / 2))}/${o.minimumCycles}`,
      progress,
      complete: changed && progress >= 1,
    }
  }
}

// dBFS over a short frame, using a floor to avoid treating digital silence
// as a vanishingly small reference for the room.
export function rmsDb(frame: Float32Array) {
  let energy = 0
  for (const sample of frame) energy += sample * sample
  return 10 * Math.log10(Math.max(1e-8, energy / frame.length))
}
export function soundBurst(o: Cry) {
  let first: number | undefined, burst: number | undefined, previous: number | undefined
  let room = 0,
    samples = 0
  return (db: number, time: number): Meter => {
    first ??= time
    if (time - first < o.ambientSampleMs) {
      room += db
      samples++
      return { status: 'Listening to room…', progress: 0 }
    }
    // Missing audio while backgrounded is not evidence of a sustained yell.
    if (previous !== undefined && time - previous > 100) burst = undefined
    previous = time
    if (db >= room / samples + o.aboveAmbientDb) burst ??= time
    else burst = undefined
    const progress = burst === undefined ? 0 : Math.min(1, (time - burst) / o.holdMs)
    return { status: 'Yell now!', progress, complete: progress >= 1 }
  }
}

export function startRock(o: Rock, now: () => number, report: Report, detect = rocking(o)) {
  let stopped = false,
    hasRead = false
  const receive = (e: DeviceOrientationEvent) => {
    const landscape = Math.abs(screen.orientation?.angle ?? 0) % 180 === 90
    const tilt = landscape ? e.beta : e.gamma
    if (tilt === null || !Number.isFinite(tilt) || stopped) return
    hasRead = true
    report(detect(tilt, now()))
  }
  const api = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
    requestPermission?: () => Promise<string>
  }
  const unavailable = () => {
    if (!stopped) report({ status: 'Motion unavailable', progress: 0 })
  }
  let timeout: number | undefined
  async function enable() {
    if (!api || (api.requestPermission && (await api.requestPermission()) !== 'granted')) return unavailable()
    if (stopped) return
    window.addEventListener('deviceorientation', receive)
    timeout = window.setTimeout(() => {
      if (!hasRead) unavailable()
    }, 1000)
  }
  void enable().catch(unavailable)
  return () => {
    stopped = true
    clearTimeout(timeout)
    window.removeEventListener('deviceorientation', receive)
  }
}

export function startCry(o: Cry, now: () => number, report: Report, detect = soundBurst(o)) {
  let context: AudioContext | undefined,
    stream: MediaStream | undefined,
    id = 0,
    stopped = false
  function cleanup() {
    stopped = true
    cancelAnimationFrame(id)
    stream?.getTracks().forEach((track) => track.stop())
    if (context && context.state !== 'closed') void context.close().catch(() => {})
  }
  async function enable() {
    if (!navigator.mediaDevices?.getUserMedia) throw Error('No microphone')
    context = new AudioContext()
    const ready = context.resume().catch(() => false)
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { autoGainControl: false, noiseSuppression: false, echoCancellation: false },
      video: false,
    })
    if (stopped) return cleanup()
    if ((await ready) === false) throw Error('Audio suspended')
    if (stopped) return
    const analyser = context.createAnalyser()
    analyser.fftSize = 1024
    context.createMediaStreamSource(stream).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    function sample() {
      if (stopped) return
      analyser.getFloatTimeDomainData(samples)
      report(detect(rmsDb(samples), now()))
      if (!stopped) id = requestAnimationFrame(sample)
    }
    sample()
  }
  void enable().catch(() => {
    if (!stopped) report({ status: 'Mic unavailable', progress: 0 })
    cleanup()
  })
  return cleanup
}
