import { useCallback, useEffect, useRef, useState } from 'react'
import { Maximize, Minimize } from 'lucide-react'
import { Modal } from './common'

const enter = () => document.documentElement.requestFullscreen({ navigationUI: 'hide' })

export function useFullscreen(autoStart = true) {
  const available = document.fullscreenEnabled && !!document.documentElement.requestFullscreen
  const [full, setFull] = useState(!!document.fullscreenElement)
  const [notice, setNotice] = useState<'ask' | 'blocked'>()
  const attempted = useRef(false)
  const close = () => setNotice(undefined)

  useEffect(() => {
    function sync() {
      setFull(!!document.fullscreenElement)
      setNotice(undefined)
    }
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  const enterOnMobile = useCallback(async () => {
    if (attempted.current || !available) return
    attempted.current = true
    if (
      document.fullscreenElement ||
      !matchMedia('(pointer: coarse) and (hover: none)').matches ||
      matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
    )
      return
    try {
      await enter()
    } catch {
      setNotice('ask')
    }
  }, [available])

  // A saved seat can reconnect without ever showing a Join button.
  useEffect(() => {
    if (autoStart) void enterOnMobile()
  }, [autoStart, enterOnMobile])

  async function toggle() {
    close()
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await enter()
    } catch {
      setNotice('blocked')
    }
  }

  const label = full ? 'Exit fullscreen' : 'Fullscreen'
  return {
    enterOnMobile,
    button: available && (
      <button type="button" title={label} aria-label={label} className="icon" onClick={toggle}>
        {full ? <Minimize /> : <Maximize />}
      </button>
    ),
    prompt: notice && (
      <Modal title="Display" close={close}>
        {notice === 'ask' ? (
          <>
            <p>Play in fullscreen?</p>
            <button className="action" onClick={toggle}>
              <Maximize /> Go fullscreen
            </button>
          </>
        ) : (
          <p>This browser blocked the fullscreen change.</p>
        )}
        <button className="action secondary" onClick={close}>
          {notice === 'ask' ? 'Not now' : 'Continue'}
        </button>
      </Modal>
    ),
  }
}
