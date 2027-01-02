import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { MatchView } from '../views'
import { demoFor } from './definitions'
import { exampleCount, playPreview, previewMs } from './preview'

export default function ReadyPreview({ game }: { game: MatchView }) {
  const screen = useRef<HTMLDivElement>(null)
  const player = useRef<ReturnType<typeof playPreview>>(null)
  const [index, setIndex] = useState(0)
  const [hidden, setHidden] = useState(document.hidden)
  const frozen = game.paused || !!game.cue || hidden

  useEffect(() => {
    // A showdown mounts during the return flight. Prepare it paused so it can
    // resume at Ready. Skip a late load only when the palace is leaving.
    if (game.cue?.kind === 'enter') return
    const playing = playPreview(
      screen.current!,
      game.game,
      game.twist?.id,
      game.genieMask,
      setIndex,
      !game.genie,
    )
    player.current = playing
    const visibility = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      playing.stop()
    }
  }, [game.game, game.twist?.id, game.genieMask, game.genie])

  // Keep the last frame in the moving playbill until it clears the camera.
  useEffect(
    () => player.current?.paused(frozen),
    [frozen, game.game, game.twist?.id, game.genieMask, game.genie],
  )

  return (
    <>
      <div className="preview-screen" ref={screen} inert />
      {!demoFor(game.game).hidePreviewLabel && (
        <div
          className="preview-label"
          data-frozen={frozen || undefined}
          style={{ '--preview-ms': previewMs + 'ms' } as CSSProperties}
        >
          Demo
          <span>
            {Array.from({ length: exampleCount }, (_, i) => (
              <i key={i} data-active={i === index || undefined} />
            ))}
          </span>
        </div>
      )}
    </>
  )
}
