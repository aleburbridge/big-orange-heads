import { useCallback, useEffect, useRef, useState } from 'react'
import type { HostPacket } from './messages'
import { createPhone, savedName, type PhoneLink } from './net'
import { phoneSession, type PhoneScreen } from './phoneSession'

export type ControllerProps =
  | { room: string; connect?: never }
  | { room?: never; connect: (receive: (packet: HostPacket) => void) => PhoneLink }

export function usePhone({ room, connect }: ControllerProps) {
  const root = useRef<HTMLDivElement>(null)
  const link = useRef<PhoneLink | undefined>(undefined)
  const [{ lobby, match }, show] = useState<PhoneScreen>({})
  const [name, setName] = useState(() => (room && savedName(room)) || '')
  const [request, setRequest] = useState(() => ({ name, resume: false }))
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const send = useCallback<PhoneLink['send']>(
    (message, delivery) => link.current?.send(message, delivery),
    [],
  )

  function join(name: string, resume = false) {
    if (!name.trim()) return
    // Lobby and victory tilt share the permission granted during the join gesture.
    const orientation = window.DeviceOrientationEvent as
      { requestPermission?: () => Promise<string> } | undefined
    if (window.isSecureContext && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      void orientation?.requestPermission?.().catch(() => {})
    }
    setError('')
    setRequest({ name: name.trim(), resume })
  }

  useEffect(() => {
    if (!connect && !request.name) return
    const phone = phoneSession(root.current!, send, show)
    const connection = connect
      ? connect(phone.receive)
      : createPhone(
          room,
          request.name,
          {
            status: setStatus,
            connected: (_, name) => {
              setName(name)
              setStatus('Connected')
            },
            disconnected: phone.clear,
            error(text) {
              setError(text)
              setStatus('')
            },
            receive: (msg) => phone.receive(msg as HostPacket),
          },
          request.resume,
        )
    link.current = connection
    return () => {
      link.current = undefined
      phone.clear()
      connection.close()
    }
  }, [room, connect, request, send])

  useEffect(() => {
    if (!lobby) return
    let seq = 0
    function sample(event: DeviceOrientationEvent) {
      if (event.gamma !== null) send({ type: 'sample', seq: ++seq, tilt: event.gamma }, 'fast')
    }
    window.addEventListener('deviceorientation', sample)
    return () => window.removeEventListener('deviceorientation', sample)
  }, [lobby?.index, send])

  const view = match?.view
  const victory = view?.phase === 'victory' && view.genie === view.player.id ? view.session : undefined
  useVictoryTilt(victory, send)
  useScreenLock(!!match && (view?.phase !== 'victory' || !!victory))
  const issue =
    match?.setup === 'failed' ? 'Couldn’t start the controls. Reload this tab to try again.' : error
  return { root, lobby, match, name, setName, join, status, error: issue, send }
}

function useVictoryTilt(session: string | undefined, send: PhoneLink['send']) {
  const seq = useRef(0)
  useEffect(() => {
    if (!session) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let timer: number | undefined
    let tilt = 0
    let previous = 0
    function transmit() {
      timer = undefined
      if (tilt === previous) return
      previous = tilt
      send({ type: 'victoryTilt', session, seq: ++seq.current, tilt }, tilt === 0 ? 'reliable' : 'fast')
    }
    function sample({ beta, gamma }: DeviceOrientationEvent) {
      if (document.hidden || reduced.matches || beta === null || gamma === null) return
      if (!Number.isFinite(beta + gamma)) return
      tilt = screenTilt(beta, gamma, screen.orientation?.angle ?? window.orientation ?? 0)
      // Coalesce sensor bursts to the Genie's 20 fps animation rate.
      if (timer === undefined && tilt !== previous) timer = window.setTimeout(transmit, 50)
    }
    function reset() {
      window.clearTimeout(timer)
      tilt = 0
      transmit()
    }
    window.addEventListener('deviceorientation', sample)
    document.addEventListener('visibilitychange', reset)
    reduced.addEventListener('change', reset)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('deviceorientation', sample)
      document.removeEventListener('visibilitychange', reset)
      reduced.removeEventListener('change', reset)
    }
  }, [session, send])
}

function screenTilt(beta: number, gamma: number, angle: number) {
  // Project gravity onto the display. Gamma alone misses an upright phone's roll.
  if (beta === 0 && angle === 0) return Math.round(gamma)
  const rad = Math.PI / 180
  const right = Math.sin(gamma * rad) * Math.cos(beta * rad)
  const up = Math.sin(beta * rad)
  const roll = Math.atan2(right, up) / rad - angle
  return Math.round(Math.atan2(Math.sin(roll * rad), Math.cos(roll * rad)) / rad)
}

function useScreenLock(enabled: boolean) {
  useEffect(() => {
    // A motion round or a quiet vote can outlast the display's idle timer.
    if (!enabled || !navigator.wakeLock) return
    let disposed = false
    let lock: WakeLockSentinel | undefined
    const acquire = async () => {
      if (document.hidden || (lock && !lock.released)) return
      try {
        const handle = await navigator.wakeLock.request('screen')
        if (disposed) void handle.release()
        else lock = handle
      } catch {
        // A device in battery saver can decline. Normal play remains available.
      }
    }
    void acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', acquire)
      void lock?.release()
    }
  }, [enabled])
}
