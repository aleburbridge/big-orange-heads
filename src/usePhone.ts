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
    // Request only the optional lobby tilt on browsers that require a join gesture.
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

  useScreenLock(!!match && match.view.phase !== 'victory')
  const issue =
    match?.setup === 'failed' ? 'Couldn’t start the controls. Reload this tab to try again.' : error
  return { root, lobby, match, name, setName, join, status, error: issue, send }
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
