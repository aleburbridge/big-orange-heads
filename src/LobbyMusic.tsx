import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

const key = 'big-orange-heads:lobby-muted'

function savedMute() {
  try {
    return localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

export function LobbyMusic() {
  const audio = useRef<HTMLAudioElement>(null)
  const [muted, setMuted] = useState(savedMute)
  const [blocked, setBlocked] = useState(false)

  useEffect(() => {
    const track = audio.current!
    if (muted) return

    function sync() {
      if (document.hidden) track.pause()
      else if (track.paused)
        void track.play().catch((error) => {
          if (error.name === 'NotAllowedError') setBlocked(true)
        })
    }

    sync()
    document.addEventListener('visibilitychange', sync)
    // A fresh browser may require a gesture before playing audible media.
    document.addEventListener('click', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      document.removeEventListener('click', sync)
      track.pause()
    }
  }, [muted])

  function toggle() {
    if (blocked) {
      void audio.current!.play().catch(() => {})
      return
    }
    setMuted(!muted)
    try {
      localStorage.setItem(key, String(!muted))
    } catch {
      // Keep the control usable when browser storage is disabled.
    }
  }

  const label = blocked ? 'Play lobby music' : muted ? 'Unmute lobby music' : 'Mute lobby music'
  return (
    <>
      <button type="button" className="icon" aria-label={label} title={label} onClick={toggle}>
        {muted || blocked ? <VolumeX /> : <Volume2 />}
      </button>
      <audio
        ref={audio}
        src={import.meta.env.BASE_URL + 'music/lobby.mp3'}
        loop
        preload="none"
        onPlaying={() => setBlocked(false)}
      />
    </>
  )
}
