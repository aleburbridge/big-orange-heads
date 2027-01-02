import { expect, it } from 'vitest'
import { applyRoster, canStartLobby, lobbyStatus } from '../src/lobby'
import type { Seat } from '../src/net'
import { masks } from '../src/genie/selection'

const pip: Seat = { id: 'a', name: 'Pip', connected: true, route: 'Direct', rtt: 10 }
const grant: Seat = { ...pip, id: 'b', name: 'Grant' }
const waving = { ...pip, mask: 'drama', waves: 3, tilt: 15, seq: 7 } as const

it('counts first joins, reserves disconnected masks and updates lobby readiness', () => {
  expect(lobbyStatus([])).toBeUndefined()
  const connecting = applyRoster(
    [],
    [pip, grant].map((seat) => ({ ...seat, connected: false })),
  )
  expect(connecting.joined).toBe(0)
  expect(connecting.seats.every((seat) => !seat.mask)).toBe(true)
  const first = applyRoster(connecting.seats, [grant, pip])
  expect(first.joined).toBe(2)
  expect(first.seats.map((seat) => seat.mask)).toEqual(['tiki', 'drama'])
  expect(lobbyStatus(first.seats.slice(0, 1))).toBe('2 more players needed')
  expect(lobbyStatus(first.seats)).toBe('1 more player needed')
  expect(canStartLobby(first.seats)).toBe(false)

  const heartbeat = applyRoster([first.seats[0], waving], [grant, { ...pip, rtt: 17, route: 'Relay' }])
  expect(heartbeat.changed).toBe(false)
  expect(heartbeat.joined).toBe(0)
  expect(heartbeat.seats[1]).toEqual({ ...waving, rtt: 17, route: 'Relay' })

  const offline = applyRoster(heartbeat.seats, [grant, { ...pip, connected: false }])
  expect(offline.changed).toBe(true)
  expect(offline.joined).toBe(0)
  expect(offline.seats[1]).toEqual({ ...pip, connected: false, mask: 'drama', waves: 0 })
  const third = { ...pip, id: 'c' }
  const waiting = applyRoster(offline.seats, [
    grant,
    { ...pip, connected: false, route: 'Connecting' },
    third,
  ])
  expect(waiting.joined).toBe(1)
  expect(waiting.seats.map((seat) => seat.mask)).toEqual(['tiki', 'drama', 'oni'])
  expect(lobbyStatus(waiting.seats)).toBe('Waiting for disconnected phones')
  expect(canStartLobby(waiting.seats)).toBe(false)

  const rejoined = applyRoster(waiting.seats, [grant, pip, third])
  expect(rejoined.joined).toBe(0)
  expect(rejoined.seats[1]).toEqual({ ...pip, mask: 'drama', waves: 0 })
  expect(lobbyStatus(rejoined.seats)).toBeUndefined()
  expect(canStartLobby(rejoined.seats)).toBe(true)
  const removed = applyRoster(rejoined.seats, [grant, third])
  const replacement = applyRoster(removed.seats, [grant, third, { ...pip, id: 'd' }])
  expect(replacement.seats[2].mask).toBe('drama')

  const players = Object.keys(masks).map((id) => ({ ...pip, id }))
  const { seats } = applyRoster([], players)
  expect(seats.map((seat) => seat.mask)).toEqual(Object.keys(masks))
  expect(canStartLobby(seats)).toBe(true)
})
