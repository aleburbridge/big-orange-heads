import { afterEach, expect, it, vi } from 'vitest'
import { createPhone, savedName, type Hello, type Wire } from '../src/net'

function restoreTab() {
  vi.useRealTimers()
  vi.unstubAllGlobals()
}
afterEach(restoreTab)

function connectedTab() {
  vi.useFakeTimers()
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('location', { origin: 'http://localhost' })
  for (const key of ['sessionStorage', 'localStorage']) {
    const values = new Map<string, string>()
    vi.stubGlobal(key, {
      getItem: (k: string) => values.get(k),
      setItem: (k: string, v: string) => values.set(k, v),
      removeItem: (k: string) => values.delete(k),
    })
  }

  const joins: Hello[] = []
  let socket: Socket
  class Socket {
    onopen!: () => void
    onmessage?: (event: { data: string }) => void
    constructor() {
      socket = this
      setTimeout(() => this.onopen(), 0)
    }
    send(data: string) {
      joins.push(JSON.parse(data))
    }
    receive(packet: Wire) {
      this.onmessage?.({ data: JSON.stringify(packet) })
    }
    close() {}
  }
  vi.stubGlobal('WebSocket', Socket)
  let peer: Peer
  class Peer {
    ondatachannel!: (event: { channel: { label: string; readyState: string } }) => void
    constructor() {
      peer = this
    }
    close() {}
  }
  vi.stubGlobal('RTCPeerConnection', Peer)
  const error = vi.fn(),
    connected = vi.fn(),
    disconnected = vi.fn()
  const phone = createPhone('room', 'Pip', { connected, disconnected, error, receive() {}, status() {} })
  vi.advanceTimersByTime(0)
  const token = 'a'.repeat(32)
  socket!.receive({ op: 'seat', id: 'p', name: 'Pip', token })
  const reliable = { label: 'reliable', readyState: 'open', send() {}, onclose() {} }
  peer!.ondatachannel({ channel: reliable })
  peer!.ondatachannel({ channel: { label: 'fast', readyState: 'open' } })
  expect(connected).toHaveBeenCalledOnce()
  return { phone, socket: socket!, losePeer: () => reliable.onclose(), joins, error, disconnected, token }
}

it('stops a replaced tab in either callback order', () => {
  for (const first of ['peer', 'notice']) {
    const { socket, losePeer, joins, error, disconnected } = connectedTab()
    if (first === 'peer') losePeer()
    socket.receive({ op: 'error', code: 'seat_replaced', message: 'Replaced' })
    if (first === 'notice') losePeer()
    vi.advanceTimersByTime(10000)
    expect(joins).toHaveLength(1)
    expect(error).toHaveBeenCalledExactlyOnceWith('Replaced')
    expect(disconnected).toHaveBeenCalledOnce()
    expect(savedName('room')).toBeUndefined()
    expect(savedName('room', true), first).toBe('Pip')
    restoreTab()
  }
})

it('rejoins after ordinary peer loss with the same identity and ignores stale lobby traffic', () => {
  const { phone, socket, losePeer, joins, error, token } = connectedTab()
  losePeer()
  socket.receive({ op: 'seat', id: 'other', name: 'Other', token: 'b'.repeat(32) })
  vi.advanceTimersByTime(2000)
  socket.receive({ op: 'error', code: 'seat_replaced', message: 'Late' })
  expect(joins).toHaveLength(2)
  expect(joins[1]).toEqual({ op: 'join', room: 'room', name: 'Pip', token })
  expect(error).not.toHaveBeenCalled()
  expect(savedName('room')).toBe('Pip')
  phone.close()
})
