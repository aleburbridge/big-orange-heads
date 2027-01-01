import { expect, it } from 'vitest'
import { applyRoster, canStartLobby, lobbyStatus } from '../src/lobby'
import type { Seat } from '../src/net'

const pip: Seat = { id: 'a', name: 'Pip', connected: true, route: 'Direct', rtt: 10 }
const grant: Seat = { ...pip, id: 'b', name: 'Grant' }
const waving = { ...pip, mask: 'drama', waves: 3, tilt: 15, seq: 7 } as const

it('counts each new connected seat once, even when several arrive together', () => {
  const connecting = applyRoster(
    [],
    [pip, grant].map((seat) => ({ ...seat, connected: false })),
  )
  expect(connecting.joined).toBe(0)
  const first = applyRoster(connecting.seats, [pip, grant])
  expect(first.joined).toBe(2)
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

it('retains a mask across reconnection and forgets it on removal, even for the same name', () => {
  const offline = applyRoster([waving], [{ ...pip, connected: false }])
  expect(offline.changed).toBe(true)
  expect(offline.seats).toEqual([{ ...pip, connected: false, mask: 'drama', waves: 0 }])
  const rejoined = applyRoster(offline.seats, [grant, pip])
  expect(rejoined.seats[1]).toEqual({ ...pip, mask: 'drama', waves: 0 })
  const removed = applyRoster(rejoined.seats, [grant])
  expect(removed.seats[0].mask).toBeUndefined()
  const replacement = applyRoster(removed.seats, [grant, { ...pip, id: 'c' }])
  expect(replacement.seats[1].mask).toBeUndefined()
})

it('shows only the action still needed to start the game', () => {
  const { seats } = applyRoster([], [pip, grant, { ...pip, id: 'c' }])
  expect(lobbyStatus([])).toBeUndefined()
  expect(lobbyStatus(seats.slice(0, 1))).toBe('2 more players needed')
  expect(lobbyStatus(seats.slice(0, 2))).toBe('1 more player needed')
  expect(lobbyStatus(seats)).toBe('Waiting for 3 players to choose a Genie mask')
  expect(canStartLobby(seats)).toBe(false)
  seats[0].mask = 'bejeweled'
  seats[1].mask = 'oni'
  expect(lobbyStatus(seats)).toBe('Waiting for 1 player to choose a Genie mask')
  expect(canStartLobby(seats)).toBe(false)
  seats[2].mask = 'drama'
  expect(lobbyStatus(seats)).toBeUndefined()
  expect(canStartLobby(seats)).toBe(true)
  expect(canStartLobby(seats.slice(0, 2))).toBe(false)
  seats[0].connected = false
  expect(lobbyStatus(seats)).toBe('Waiting for disconnected phones')
  expect(canStartLobby(seats)).toBe(false)
})
