import { expect, it } from 'vitest'
import { defaultMask } from '../src/genie/selection'
import { applyRoster, lobbyStatus } from '../src/lobby'
import type { Seat } from '../src/net'

const pip: Seat = { id: 'a', name: 'Pip', connected: true, route: 'Direct', rtt: 10 }
const grant: Seat = { ...pip, id: 'b', name: 'Grant' }
const waving = { ...pip, mask: 'drama', waves: 3, tilt: 15, seq: 7 } as const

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
  expect(removed.seats).toEqual([{ ...grant, mask: defaultMask, waves: 0 }])
  const replacement = applyRoster(removed.seats, [grant, { ...pip, id: 'c' }])
  expect(replacement.seats[1].mask).toBe(defaultMask)
})

it('shows only the action still needed to start the game', () => {
  const seats = [pip, grant, { ...pip, id: 'c' }, { ...pip, id: 'd' }]
  expect(lobbyStatus([])).toBe('4–8 players · One phone each')
  expect(lobbyStatus(seats.slice(0, 2))).toBe('2 more players needed')
  expect(lobbyStatus(seats.slice(0, 3))).toBe('1 more player needed')
  expect(lobbyStatus(seats)).toBeUndefined()
  expect(lobbyStatus([...seats, { ...pip, id: 'e', connected: false }])).toBe(
    'Waiting for disconnected phones',
  )
})
