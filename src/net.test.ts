import { afterEach, expect, it, vi } from 'vitest'
import { createHost, type Command, type Seat, type Wire } from './net'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

// Exercise real seat transitions with only the browser transport and clock faked.
function room() {
  vi.useFakeTimers()
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('location', { origin: 'http://localhost' })
  vi.stubGlobal('fetch', async () => ({ json: async () => ({ origin: location.origin }) }))
  let stalled = 0
  const start = Date.now()
  vi.stubGlobal('performance', { now: () => Date.now() - start + stalled })
  const signals: Command[] = []
  let deliver!: (message: Wire) => void
  vi.stubGlobal(
    'WebSocket',
    class {
      static OPEN = 1
      readyState = 1
      onmessage?: (event: { data: string }) => void
      constructor() {
        deliver = (message) => this.onmessage?.({ data: JSON.stringify(message) })
      }
      send(message: string) {
        signals.push(JSON.parse(message))
      }
      close() {}
    },
  )
  class Channel {
    constructor(readonly label: string) {}
    readyState = 'open'
    onmessage!: (event: { data: string }) => void
    onclose!: () => void
    send = vi.fn()
    receive(...packet: unknown[]) {
      this.onmessage({ data: JSON.stringify(packet) })
    }
  }
  const reliable = new Channel('reliable'),
    fast = new Channel('fast')
  let state!: (value: RTCPeerConnectionState) => void
  vi.stubGlobal(
    'RTCPeerConnection',
    class {
      connectionState: RTCPeerConnectionState = 'connected'
      onconnectionstatechange!: () => void
      constructor() {
        state = (value) => {
          this.connectionState = value
          this.onconnectionstatechange()
        }
      }
      createDataChannel(label: string) {
        return label === 'fast' ? fast : reliable
      }
      async setLocalDescription() {}
      async getStats() {
        return new Map()
      }
      close() {}
    },
  )
  const seats: Seat[] = []
  const host = createHost({
    lobby() {},
    seats: ([seat]) => seats.push(seat),
    error: vi.fn(),
    input: vi.fn(),
  })
  deliver({ op: 'peer', id: 'a', session: 'one', name: 'Alex' })
  const stall = (ms: number) => {
    stalled += ms
    vi.advanceTimersByTime(1500)
  }
  return { host, reliable, fast, state, stall, signals, seats }
}

it('keeps the seat through a temporary WebRTC disconnect, delayed pong and live player input', () => {
  const { host, reliable, fast, state, stall, seats, signals } = room()
  reliable.receive('ready')
  state('disconnected')
  vi.advanceTimersByTime(13500)
  state('connected')
  reliable.receive('pong', 0)
  expect(seats.at(-1)?.rtt).toBe(13500)
  vi.advanceTimersByTime(13500)
  fast.receive('message', { move: 1 })
  vi.advanceTimersByTime(13500)
  expect(seats.slice(1).every((seat) => seat.connected)).toBe(true)
  // A stalled host must allow queued replies to catch up on successive outages.
  for (let i = 0; i < 2; i++) {
    stall(20000)
    reliable.receive('pong', performance.now() - 1000)
    expect(seats.at(-1)).toMatchObject({ connected: true, rtt: 1000 })
  }
  expect(signals).toEqual([])
  host.close()
})

it('expires a silent phone once and ignores late replies', () => {
  const { host, reliable, seats, signals } = room()
  reliable.receive('ready')
  vi.advanceTimersByTime(15000)
  expect(seats.at(-1)?.connected).toBe(true)
  vi.advanceTimersByTime(1500)
  reliable.receive('pong', 0)
  vi.advanceTimersByTime(30000)
  expect(seats.at(-1)?.connected).toBe(false)
  expect(signals).toEqual([{ op: 'signal', id: 'a', session: 'one', data: { reconnect: true } }])
  host.close()
})

it('reports a closed channel without waiting for heartbeats', () => {
  const { host, reliable, seats } = room()
  reliable.receive('ready')
  reliable.onclose()
  expect(seats.at(-1)?.connected).toBe(false)
  host.close()
})
