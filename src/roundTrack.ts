const waitingMix = { volume: 0.22, cutoff: 1400, reverb: 0 }
export const muffled = { volume: 0.32, cutoff: 360, reverb: 0 }

export function roundTrack(file: string, preview = waitingMix, volume = 0.55) {
  return {
    url: import.meta.env.BASE_URL + 'assets/audio/music/' + file + '.webm',
    digital: false,
    waiting: preview,
    countdown: preview,
    volume,
  }
}

export type RoundTrack = ReturnType<typeof roundTrack>
