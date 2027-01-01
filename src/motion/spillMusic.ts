import { lobbyMuted, muteOnLaunch } from '../hostAudio'

export function spillMusic(screen: HTMLElement) {
  if (typeof Audio === 'undefined' || (muteOnLaunch && lobbyMuted())) return
  const track = new Audio(import.meta.env.BASE_URL + 'music/dont-spill.mp3')
  track.loop = true
  screen.append(track)

  let playing = false
  function play() {
    if (playing && track.paused) void track.play().catch(() => {})
  }
  // A host that blocked autoplay can start the music on its next gesture.
  window.addEventListener('click', play)
  window.addEventListener('keydown', play)
  function pause() {
    if (!playing) return
    playing = false
    track.pause()
  }
  return {
    update(remaining: number) {
      if (remaining <= 0) return pause()
      if (remaining < 1) track.volume = remaining
      if (playing) return
      playing = true
      play()
    },
    pause,
    stop() {
      pause()
      window.removeEventListener('click', play)
      window.removeEventListener('keydown', play)
      track.remove()
    },
  }
}
