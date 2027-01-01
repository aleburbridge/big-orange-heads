import { afterEach, expect, it, vi } from 'vitest'
import options from '../spec/big-orange-heads-options.json'
import { games } from '../src/catalog'
import type { Snapshot } from '../src/messages'
import { phoneSession, type PhoneScreen } from '../src/phoneSession'
import type { Phone } from '../src/types'

afterEach(() => vi.restoreAllMocks())

const init = { type: 'init', session: 'room', options } as const
const view: Snapshot = {
  type: 'state',
  session: init.session,
  phase: 'ready',
  game: 'phoneThrow',
  roundId: 'round',
  number: 1,
  genie: 'a',
  genieName: 'Ana',
  humanity: 0,
  genieousness: 0,
  wishes: [],
  player: { id: 'a', name: 'Ana', stats: options.startingStats, hasOrangeHead: false, wishIds: [] },
  now: 100,
  roundStart: 100,
  until: 0,
  paused: false,
  ready: false,
}
const live = { ...view, phase: 'playing', ready: true } as const

function setup() {
  const send = vi.fn()
  const clear = vi.fn()
  const show = vi.fn<(screen: PhoneScreen) => void>()
  const root = { replaceChildren: clear } as unknown as HTMLElement
  const session = phoneSession(root, send, show)
  const mount = vi.spyOn(games.phoneThrow, 'controller').mockImplementation((phone: Phone) => ({
    receive: vi.fn(),
    paused: vi.fn(),
    stop: vi.fn(() => phone.send('late')),
  }))
  session.receive(init)
  return { ...session, send, show, mount, clearRoot: clear, screen: () => show.mock.lastCall![0] }
}

it('mounts once, freezes the clock and blocks input while waiting, counting down or paused', async () => {
  const timer = vi.spyOn(performance, 'now').mockReturnValue(10)
  const { receive, send, mount, screen } = setup()
  receive(view)
  const [phone] = mount.mock.calls[0]
  const handle = mount.mock.results[0].value
  await Promise.resolve()
  expect(screen().match?.setup).toBe('ready')
  phone.send('too soon')
  receive({ ...live, cue: { kind: 'countdown', count: 5 } })
  timer.mockReturnValue(90)
  expect(phone.now()).toBe(0)
  phone.send('countdown')
  receive({ ...live, paused: true, now: 112 })
  timer.mockReturnValue(300)
  expect(phone.now()).toBe(12)
  phone.send('paused')
  expect(send).not.toHaveBeenCalled()
  receive({ ...live, now: 112 })
  timer.mockReturnValue(304)
  expect(phone.now()).toBe(16)
  expect(handle.paused.mock.calls).toEqual([[true], [false]])
  expect(mount).toHaveBeenCalledOnce()
  phone.send('move', 'fast')
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'control', roundId: 'round', data: 'move' }, 'fast')
  receive({ type: 'control', roundId: 'old', data: 'late' })
  receive({ type: 'control', roundId: 'round', data: 'frame' })
  expect(handle.receive).toHaveBeenCalledExactlyOnceWith('frame')
})

it('retires the old input callbacks even when the new seat uses the same session and round', async () => {
  const { receive, mount, send, clear, clearRoot } = setup()
  receive(view)
  await Promise.resolve()
  const [old] = mount.mock.calls[0]
  receive(init)
  receive({ ...live, player: { ...view.player, id: 'b', name: 'Ben' } })
  await Promise.resolve()
  const [current] = mount.mock.calls[1]
  expect(current.playerId).toBe('b')
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'ready', roundId: live.roundId })
  old.send('stale')
  current.send('new')
  clear()
  clear()
  current.send('after disconnect')
  expect(send.mock.calls.map(([packet]) => packet.data)).toEqual([undefined, 'new'])
  for (const { value } of mount.mock.results) expect(value.stop).toHaveBeenCalledOnce()
  expect(clearRoot).toHaveBeenCalledTimes(2)
})

it.each(['resolve', 'reject'])(
  'ignores a late setup %s and requires a new init after lobby',
  async (outcome) => {
    const { receive, send, mount, screen, show } = setup()
    let complete!: () => void
    const ready = new Promise<void>((resolve, reject) => {
      complete = outcome === 'resolve' ? resolve : reject
    })
    mount.mockReturnValueOnce({ ready })
    receive(live)
    expect(screen().match?.setup).toBe('waiting')
    const lobby = { type: 'lobby', count: 4, index: 1 } as const
    receive(lobby)
    receive(live)
    expect(screen()).toEqual({ lobby })
    expect(mount).toHaveBeenCalledOnce()
    receive(init)
    receive({ ...live, session: 'stale' })
    expect(mount).toHaveBeenCalledOnce()
    receive(view)
    await Promise.resolve()
    show.mockClear()
    complete()
    await Promise.resolve()
    expect(send).not.toHaveBeenCalled()
    expect(show).not.toHaveBeenCalled()
  },
)

it('keeps a setup failure local to its round', async () => {
  const { receive, send, mount, screen } = setup()
  mount.mockReturnValueOnce({ ready: Promise.reject(new Error('permission denied')) })
  receive(live)
  await Promise.resolve()
  expect(screen().match?.setup).toBe('failed')
  receive({ ...view, roundId: 'next' })
  await Promise.resolve()
  expect(screen().match?.setup).toBe('ready')
  expect(send).not.toHaveBeenCalled()
})
