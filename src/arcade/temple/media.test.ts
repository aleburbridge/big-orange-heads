import { afterEach, expect, it, vi } from 'vitest'
import { createCourse } from './course'
import { introTicks, type Frame } from './match'
import { sound } from './media'

afterEach(() => vi.unstubAllGlobals())

it('plays the level chime once instead of the orb sound, including skipped frames', async () => {
  const played: string[] = []
  class Audio {
    state = 'running'
    currentTime = 1
    async decodeAudioData(url: string) {
      return { url, duration: 1.75 }
    }
    createBufferSource() {
      return {
        buffer: { url: '' },
        playbackRate: { value: 1 },
        connect: (gain: unknown) => gain,
        stop() {},
        start() {
          played.push(this.buffer.url.split('/').pop()!)
        },
      }
    }
    createGain() {
      return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }
    }
    async close() {}
  }
  vi.stubGlobal('AudioContext', Audio)
  vi.stubGlobal('window', { AudioContext: Audio })
  vi.stubGlobal('fetch', async (url: string) => ({ ok: true, arrayBuffer: async () => url }))
  const mixer = sound()!
  await new Promise((resolve) => setTimeout(resolve, 0))
  const course = createCourse(42)
  const frame = (xp: number, epoch = 0) => ({ tick: introTicks + 50, xp, epoch, distance: 1 }) as Frame
  mixer.update(course, frame(5))
  mixer.update(course, frame(6), frame(5))
  mixer.update(course, frame(7), frame(6))
  mixer.update(course, frame(7), frame(7))
  mixer.update(course, frame(17), frame(15))
  mixer.update(course, frame(27, 1), frame(26))
  mixer.stop()
  expect(played).toEqual(['effects.webm', 'levelup.webm', 'levelup.webm'])
})
