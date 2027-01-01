const key = 'big-orange-heads:lobby-muted'
export const muteOnLaunch =
  typeof location !== 'undefined' && new URLSearchParams(location.search).has('muted')
let sessionMuted = muteOnLaunch

export function lobbyMuted() {
  if (muteOnLaunch) return sessionMuted
  try {
    return localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

export function setLobbyMuted(value: boolean) {
  if (muteOnLaunch) {
    sessionMuted = value
    return
  }
  try {
    localStorage.setItem(key, String(value))
  } catch {
    // Keep the control usable when browser storage is disabled.
  }
}

export function hostAudioContext(options?: AudioContextOptions) {
  if (sessionMuted || !window.AudioContext) return
  return new AudioContext(options)
}
