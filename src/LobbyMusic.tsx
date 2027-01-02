import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { lobbyMuted, muteOnLaunch, roundAudioContext, setLobbyMuted, unlockRoundAudio } from './audio'
import { prepareHostSounds } from './hostAudio'
import { useGameMusic } from './gameMusic'
import type { MatchView } from './views'

export function LobbyMusic({ game, demo = false }: { game?: MatchView; demo?: boolean }) {
  const [muted, setMuted] = useState(() => (!demo || muteOnLaunch) && lobbyMuted())
  const [hidden, setHidden] = useState(document.hidden)
  const [blocked, setBlocked] = useState(false)
  const lobby = !game && !demo
  useGameMusic(game, demo, muted || hidden)

  useEffect(() => {
    const visibility = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [])

  useEffect(() => {
    prepareHostSounds()
    if (muted) return
    const ctx = roundAudioContext()
    if (!ctx) return
    const sync = () => setBlocked(ctx.state === 'suspended')
    sync()
    ctx.addEventListener('statechange', sync)
    return () => ctx.removeEventListener('statechange', sync)
  }, [muted])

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
