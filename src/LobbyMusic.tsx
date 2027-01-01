import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { lobbyMuted, muteOnLaunch, setLobbyMuted } from './hostAudio'

export function LobbyMusic() {
  const audio = useRef<HTMLAudioElement>(null)
  const [muted, setMuted] = useState(lobbyMuted)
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
    setLobbyMuted(!muted)
  }

  const sound = muteOnLaunch ? 'game audio' : 'lobby music'
  const label = blocked ? 'Play lobby music' : (muted ? 'Unmute ' : 'Mute ') + sound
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
