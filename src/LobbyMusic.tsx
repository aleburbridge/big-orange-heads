import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { lobbyMuted, muteOnLaunch, setLobbyMuted } from './hostAudio'
import { createGameMusic, gameMusicMode } from './gameMusic'
import type { MatchView } from './views'

export function LobbyMusic({ game, demoPhone }: { game?: MatchView; demoPhone?: Document }) {
  const audio = useRef<HTMLAudioElement>(null)
  const mix = useRef<ReturnType<typeof createGameMusic> | undefined>(undefined)
  const [muted, setMuted] = useState(() => (!demoPhone || muteOnLaunch) && lobbyMuted())
  const [blocked, setBlocked] = useState(false)

  const lobby = !game && !demoPhone
  const mode = gameMusicMode(game, !!demoPhone)
  const enabled = !muted && mode !== 'off'

  useEffect(() => {
    if (!enabled) return
    const setMix = (mix.current ??= createGameMusic(audio.current!))
    setMix(mode === 'playing')
  }, [enabled, mode])

  useEffect(() => {
    const track = audio.current!
    if (!enabled) return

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
    demoPhone?.addEventListener('click', sync, true)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      document.removeEventListener('click', sync)
      demoPhone?.removeEventListener('click', sync, true)
      track.pause()
    }
  }, [enabled, demoPhone])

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
      {lobby && (
        <button type="button" className="icon" aria-label={label} title={label} onClick={toggle}>
          {muted || blocked ? <VolumeX /> : <Volume2 />}
        </button>
      )}
      <audio
        ref={audio}
        src={import.meta.env.BASE_URL + 'music/baiana.mp3'}
        loop
        preload="none"
        onPlaying={() => setBlocked(false)}
      />
    </>
  )
}
