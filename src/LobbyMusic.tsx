import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { lobbyMuted, muteOnLaunch, roundAudioContext, setLobbyMuted, unlockRoundAudio } from './hostAudio'
import { useGameMusic } from './gameMusic'
import type { MatchView } from './views'

export function LobbyMusic({ game, demoPhone }: { game?: MatchView; demoPhone?: Document }) {
  const [muted, setMuted] = useState(() => (!demoPhone || muteOnLaunch) && lobbyMuted())
  const [hidden, setHidden] = useState(document.hidden)
  const [blocked, setBlocked] = useState(false)
  const lobby = !game && !demoPhone
  useGameMusic(game, !!demoPhone, muted || hidden)

  useEffect(() => {
    const visibility = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [])

  useEffect(() => {
    if (muted) return
    const ctx = roundAudioContext()
    if (!ctx) return
    const sync = () => setBlocked(ctx.state === 'suspended')
    sync()
    ctx.addEventListener('statechange', sync)
    // A phone can start a match before the TV has received its first gesture.
    document.addEventListener('click', unlockRoundAudio, true)
    demoPhone?.addEventListener('click', unlockRoundAudio, true)
    return () => {
      ctx.removeEventListener('statechange', sync)
      document.removeEventListener('click', unlockRoundAudio, true)
      demoPhone?.removeEventListener('click', unlockRoundAudio, true)
    }
  }, [muted, demoPhone])

  function toggle() {
    if (!muted && blocked) return
    setMuted(!muted)
    setLobbyMuted(!muted)
    if (muted) unlockRoundAudio()
  }

  if (!lobby) return null
  const sound = muteOnLaunch ? 'game audio' : 'lobby music'
  const label = !muted && blocked ? 'Play lobby music' : (muted ? 'Unmute ' : 'Mute ') + sound
  return (
    <button type="button" className="icon" aria-label={label} title={label} onClick={toggle}>
      {muted || blocked ? <VolumeX /> : <Volume2 />}
    </button>
  )
}
