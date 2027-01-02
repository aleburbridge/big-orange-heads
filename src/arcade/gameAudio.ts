import { loadEffect, roundAudioContext, startClip } from '../audio'

// A round owns only its voices. Pausing or disposing it must leave the
// soundtrack, result cues and the demo controller's audio clock alone.
export function gameAudio(folder = '', files: Iterable<string> = []) {
  const ctx = roundAudioContext()
  if (!ctx) return
  let stopped = false
  let paused = false
  const voices = new Set<AudioScheduledSourceNode>()
  const clips = new Map<string, AudioBuffer>()
  for (const file of new Set(files)) {
    void loadEffect(ctx, import.meta.env.BASE_URL + 'assets/audio/' + folder + '/' + file + '.webm').then(
      (buffer) => {
        if (buffer && !stopped) clips.set(file, buffer)
      },
    )
  }

  function track<T extends AudioScheduledSourceNode>(voice: T) {
    voices.add(voice)
    voice.onended = () => voices.delete(voice)
    return voice
  }

  function silence() {
    for (const voice of voices) voice.stop()
    voices.clear()
  }

  function active() {
    return !paused && !stopped && ctx?.state === 'running'
  }

  return {
    ctx,
    active,
    track,
    play(file: string, options?: Parameters<typeof startClip>[2]) {
      const clip = clips.get(file)
      if (clip && active()) return track(startClip(ctx, clip, options))
    },
    buffer: (file: string) => clips.get(file),
    silence,
    pause(value: boolean) {
      paused = value
      if (paused) silence()
    },
    stop() {
      stopped = true
      silence()
      clips.clear()
    },
  }
}
