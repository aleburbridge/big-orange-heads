import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { lobbyMuted, muteOnLaunch, roundAudioContext, setLobbyMuted } from './hostAudio'
import type { MatchView } from './views'

function connectTrack(track: HTMLAudioElement, ctx: AudioContext) {
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  filter.frequency.value = 900
  gain.gain.value = 0.32
  ctx.createMediaElementSource(track).connect(filter).connect(gain).connect(ctx.destination)
  return { filter, gain }
}

export function LobbyMusic({ game, demoPhone }: { game?: MatchView; demoPhone?: Document }) {
  const audio = useRef<HTMLAudioElement>(null)
  const mix = useRef<ReturnType<typeof connectTrack> | undefined>(undefined)
  const [muted, setMuted] = useState(() => (!demoPhone || muteOnLaunch) && lobbyMuted())
  const [blocked, setBlocked] = useState(false)

  const lobby = !game && !demoPhone
  const ponies = game?.game === 'horseRace' && ['twist', 'ready', 'playing'].includes(game.phase)
  const playing = ponies && game.phase === 'playing' && !game.cue
  const enabled = !muted && !game?.paused && (lobby || game?.phase === 'game' || ponies)

  // Keep the same media element and playback position across the entrance.
  useEffect(() => {
    if (!enabled) return
    const track = audio.current!
    const ctx = roundAudioContext()
    if (!ctx) {
      track.volume = playing ? 1 : 0.32
      return
    }
    const { filter, gain } = (mix.current ??= connectTrack(track, ctx))
    filter.frequency.setTargetAtTime(playing ? ctx.sampleRate / 2 : 900, ctx.currentTime, 0.06)
    gain.gain.setTargetAtTime(playing ? 1 : 0.32, ctx.currentTime, 0.06)
  }, [enabled, playing])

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
