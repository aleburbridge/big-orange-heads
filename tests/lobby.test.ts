import { expect, it } from 'vitest'
import { defaultMask } from '../src/genie/selection'
import { applyRoster, lobbyStatus } from '../src/lobby'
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

it('retains a mask across reconnection and forgets it on removal, even for the same name', () => {
  const offline = applyRoster([waving], [{ ...pip, connected: false }])
  expect(offline.changed).toBe(true)
  expect(offline.seats).toEqual([{ ...pip, connected: false, mask: 'drama', waves: 0 }])
  const rejoined = applyRoster(offline.seats, [grant, pip])
  expect(rejoined.seats[1]).toEqual({ ...pip, mask: 'drama', waves: 0 })
  const removed = applyRoster(rejoined.seats, [grant])
  expect(removed.seats).toEqual([{ ...grant, mask: defaultMask, waves: 0 }])
  const replacement = applyRoster(removed.seats, [grant, { ...pip, id: 'c' }])
  expect(replacement.seats[1].mask).not.toBe(defaultMask)
})

it('shows only the action still needed to start the game', () => {
  const seats = [pip, grant, { ...pip, id: 'c' }]
  expect(lobbyStatus([])).toBeUndefined()
  expect(lobbyStatus([pip])).toBe('2 more players needed')
  expect(lobbyStatus([pip, grant])).toBe('1 more player needed')
  expect(lobbyStatus(seats)).toBeUndefined()
  expect(lobbyStatus([...seats, { ...pip, id: 'e', connected: false }])).toBe(
    'Waiting for disconnected phones',
  )
})
