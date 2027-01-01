import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { lobbyMuted, muteOnLaunch, setLobbyMuted } from './hostAudio'
import { gameMusic, mixMusic } from './gameMusic'
import type { MatchView } from './views'

export function LobbyMusic({ game, demoPhone }: { game?: MatchView; demoPhone?: Document }) {
  const baiana = useRef<HTMLAudioElement>(null)
  const penguins = useRef<HTMLAudioElement>(null)
  const wishes = useRef<HTMLAudioElement>(null)
  const [muted, setMuted] = useState(() => (!demoPhone || muteOnLaunch) && lobbyMuted())
  const [blocked, setBlocked] = useState(false)

  const lobby = !game && !demoPhone
  const music = gameMusic(game, !!demoPhone)
  const tracks = { baiana, 'metallic-madness': penguins, 'sacred-springs': wishes }
  const audio = music && !muted && !game?.paused ? tracks[music.song] : undefined
  const muffled = music?.muffled ?? false

  useEffect(() => {
    if (audio) mixMusic(audio.current!, muffled)
  }, [audio, muffled])

  useEffect(() => {
    if (!audio) return
    const track = audio.current!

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
  }, [audio, demoPhone])

  function toggle() {
    if (blocked) {
      void audio?.current?.play().catch(() => {})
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
      {Object.entries(tracks).map(([song, ref]) => (
        <audio
          key={song}
          ref={ref}
          src={import.meta.env.BASE_URL + 'music/' + song + '.webm'}
          loop
          preload="none"
          onPlaying={() => setBlocked(false)}
        />
      ))}
    </>
  )
}
