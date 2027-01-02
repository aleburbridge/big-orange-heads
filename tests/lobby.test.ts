import { expect, it } from 'vitest'
import { applyRoster, canStartLobby, lobbyStatus } from '../src/lobby'
import type { Seat } from '../src/net'
import { masks } from '../src/genie/selection'

const pip: Seat = { id: 'a', name: 'Pip', connected: true, route: 'Direct', rtt: 10 }
const grant: Seat = { ...pip, id: 'b', name: 'Grant' }
const waving = { ...pip, mask: 'drama', waves: 3, tilt: 15, seq: 7 } as const

it('counts each new connected seat once, even when several arrive together', () => {
  const connecting = applyRoster(
    [],
    [pip, grant].map((seat) => ({ ...seat, connected: false })),
  )
  expect(connecting.joined).toBe(0)
  expect(connecting.seats.every((seat) => !seat.mask)).toBe(true)
  const first = applyRoster(connecting.seats, [pip, grant])
  expect(first.joined).toBe(2)
  expect(first.seats.map((seat) => seat.mask)).toEqual(['tiki', 'drama'])
  expect(applyRoster(first.seats, [{ ...pip, rtt: 20 }, grant]).joined).toBe(0)
  const offline = applyRoster(first.seats, [{ ...pip, connected: false }, grant])
  expect(offline.joined).toBe(0)
  const reconnecting = applyRoster(offline.seats, [{ ...pip, connected: false, route: 'Connecting' }, grant])
  expect(applyRoster(reconnecting.seats, [pip, grant]).joined).toBe(0)
  expect(applyRoster(first.seats, [grant, { ...pip, id: 'c' }]).joined).toBe(1)
})

it('treats a heartbeat as a metrics update, keeping the current mask, waves and motion sequence', () => {
  const update = applyRoster([waving], [{ ...pip, rtt: 17, route: 'Relay' }])
  expect(update.changed).toBe(false)
  expect(update.seats).toEqual([{ ...waving, rtt: 17, route: 'Relay' }])
})

it('assigns every mask once in a full lobby', () => {
  const players = Object.keys(masks).map((id) => ({ ...pip, id }))
  const { seats } = applyRoster([], players)
  expect(seats.map((seat) => seat.mask)).toEqual(Object.keys(masks))
  expect(canStartLobby(seats)).toBe(true)
})

it('reserves a disconnected player’s choice until removal', () => {
  const offline = applyRoster([waving], [{ ...pip, connected: false }])
  expect(offline.changed).toBe(true)
  expect(offline.seats).toEqual([{ ...pip, connected: false, mask: 'drama', waves: 0 }])
  const incoming = [grant, { ...pip, connected: false }, { ...pip, id: 'c' }]
  const waiting = applyRoster(offline.seats, incoming)
  expect(waiting.seats.map((seat) => seat.mask)).toEqual(['tiki', 'drama', 'oni'])
  const rejoined = applyRoster(waiting.seats, [grant, pip, incoming[2]])
  expect(rejoined.seats[1]).toEqual({ ...pip, mask: 'drama', waves: 0 })
  const removed = applyRoster(rejoined.seats, [grant, incoming[2]])
  const replacement = applyRoster(removed.seats, [grant, incoming[2], { ...pip, id: 'd' }])
  expect(replacement.seats[2].mask).toBe('drama')
})

it('shows only the action still needed to start the game', () => {
  const { seats } = applyRoster([], [pip, grant, { ...pip, id: 'c' }])
  expect(lobbyStatus([])).toBeUndefined()
  expect(lobbyStatus(seats.slice(0, 1))).toBe('2 more players needed')
  expect(lobbyStatus(seats.slice(0, 2))).toBe('1 more player needed')
  expect(lobbyStatus(seats)).toBeUndefined()
  expect(canStartLobby(seats)).toBe(true)
  expect(canStartLobby(seats.slice(0, 2))).toBe(false)
  seats[0].connected = false
  expect(lobbyStatus(seats)).toBe('Waiting for disconnected phones')
  expect(canStartLobby(seats)).toBe(false)
})
