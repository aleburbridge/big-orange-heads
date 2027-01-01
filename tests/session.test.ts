import { shownIq } from '../src/iqRecap'
import { expect, it, vi } from 'vitest'
import { games } from '../src/catalog'
import defaults from '../spec/big-orange-heads-options.json'
import { createGame, type GameState } from '../src/gameState'
import { headRevealMs, Session } from '../src/session'
import type { Round } from '../src/types'
import { flightMs, type Snapshot } from '../src/messages'

const roster = ['g', 'a', 'b'].map((id) => ({ id, name: id, mask: 'oni' as const }))
const all = roster.map((p) => p.id)
function fresh() {
  return createGame(roster, defaults, { games, random: () => 0 })
}
function ready(): GameState {
  const state = fresh()
  if (state.phase !== 'game') throw Error()
  const { phase, offers, ...base } = state
  return { ...base, phase: 'ready', until: 0, game: 'horseRace', twist: 'sprint' }
}
function play(state = ready(), random = () => 0, screens = false) {
  let t = 0
  let round!: Round
  const phones: Record<string, Snapshot> = {}
  const stop = vi.fn(),
    input = vi.fn(),
    reconnect = vi.fn()
  const start = vi.fn((r: Round) => {
    round = r
    return { stop, input, reconnect }
  })
  const session = new Session(state, {
    screen: { replaceChildren() {} } as unknown as HTMLElement,
    games: { ...games, horseRace: { ...games.horseRace, start }, asyncChess: { ...games.asyncChess, start } },
    random,
    clock: () => t,
    roundScreens: screens,
    changed() {},
    send(id, msg) {
      if (msg.type === 'state') phones[id] = msg
    },
  })
  const advance = (ms: number) => {
    t += ms
    session.tick()
  }
  const go = (id: string) => session.input(id, { type: 'ready', roundId: session.view().roundId })
  const pick = (id: string, slots = [0], confirm = true, key = phones[id].prompt!.id) =>
    session.input(id, { type: 'choice', id: key, slots, confirm })
  session.start()
  return {
    session,
    phones,
    get round() {
      return round
    },
    advance,
    pick,
    stop,
    start,
    input,
    reconnect,
    go,
    begin: () => all.forEach(go),
    save: () => session.checkpoint(),
    view: () => session.view(),
  }
}

it('lets only the selected Genie choose, keeping one game and twist across rounds', () => {
  expect(createGame(roster, defaults, { games, random: () => 0.85 }).genie).toBe('b')
  const p = play(fresh())
  const choices = p.phones.g.prompt!
  expect(p.phones.a.prompt).toBeUndefined()
  p.pick('a', [0], true, choices.id)
  expect(p.view().phase).toBe('game')
  p.pick('g', [choices.items.findIndex((c) => c.name === 'Playing the Ponies')])
  expect(p.view().phase).toBe('twist')
  p.pick('g', [1])
  for (let n = 1; n <= 2; n++) {
    expect(p.view()).toMatchObject({ phase: 'ready', number: n, game: 'horseRace', twist: { id: 'sprint' } })
    p.begin()
    expect(p.round.twist).toBe('sprint')
    expect(p.round.players.map((r) => r.mask)).toEqual(['oni', undefined, undefined])
    p.round.finish('humans')
    expect(p.phones.g.prompt!.items).toHaveLength(5)
    expect(p.phones.a.prompt!.items).toHaveLength(3)
    for (const id of all) {
      const names = p.phones[id].prompt!.items.map((i) => i.name)
      expect(new Set(names).size).toBe(names.length)
      p.pick(id, [id === 'g' ? 4 : 2])
    }
    expect(p.save().phase).toBe('reveal')
    p.advance(3500)
  }
  expect(p.save().hearts).toBe(1)
  expect(p.phones.g.player.wishIds).toEqual(['peel', 'peel'])
  expect(p.phones.a.player.wishIds).toEqual(['banana', 'banana'])
  expect(p.phones.a.wishes).toHaveLength(1)
  p.begin()
  p.round.adjustIq('a', 5)
  p.round.finish('genie')
  expect(p.phones.a.player.iq).toBe(85)
  expect(p.phones.b.player.iq).toBe(80)
  expect(p.phones.g.prompt!.items).toHaveLength(3)
  expect(p.phones.a.prompt!.items).toHaveLength(5)
  expect(p.save().hearts).toBe(1)
})

it('suspends disconnected matches, keeps the clock and private drafts and rekeys prompts on restore', () => {
  const p = play()
  p.begin()
  p.round.adjustIq('a', -60)
  p.round.finish('humans')
  p.pick('g')
  p.pick('a', [1], false)
  const old = p.phones.a.prompt!
  expect(old.items[0].wingdings).toBe(true)
  expect(p.phones.b.prompt!.items[0].wingdings).toBe(false)
  expect(p.view()).not.toHaveProperty('offers')
  p.advance(500)
  p.session.connections(new Set(['g', 'a']))
  const state = p.save()
  const random = vi.fn(() => 0)
  const resumed = play(state, random)
  resumed.advance(90000)
  expect(resumed.save().elapsed).toBe(state.elapsed)
  expect(resumed.phones.a.prompt).toEqual({ ...old, id: expect.any(String) })
  expect(resumed.phones.a.prompt!.id).not.toBe(old.id)
  expect(resumed.phones.g.prompt!.locked).toBe(true)
  resumed.session.connections(new Set(all))
  resumed.pick('a', [0], true, old.id)
  expect(resumed.phones.a.prompt!.draft).toEqual([1])
  expect(random).not.toHaveBeenCalled()
  resumed.advance(state.until - state.elapsed)
  expect(resumed.save().phase).toBe('reveal')
  expect(resumed.phones.a.player.wishIds).toEqual(['speed'])
  const next = play(resumed.save())
  next.advance(3500)
  expect(next.save().players.map((p) => p.wishIds.length)).toEqual([1, 1, 1])
  expect(next.save().hearts).toBe(2)
})

it('protects the Genie from in-round IQ changes and the round loss', () => {
  const p = play()
  p.begin()
  p.round.adjustIq('g', -50, 'Hit by fist')
  p.round.adjustIq('g', 5)
  p.round.finish('genie')
  expect(p.phones.g.player.iq).toBe(100)
  expect(p.phones.g.iqChange).toBe(0)
  expect(p.phones.a.player.iq).toBe(80)
})

it('only forces heads at the deal, allows recovery, and fills missing picks from different slots', () => {
  const p = play()
  p.begin()
  p.round.adjustIq('a', -110)
  p.round.adjustIq('a', 5)
  p.round.adjustIq('b', -100)
  p.round.finish('humans')
  expect(p.phones.a.player.iq).toBe(5)
  expect(p.phones.a.prompt!.items.every((i) => i.rarity !== 'head')).toBe(true)
  expect(p.phones.b.prompt!.items.every((i) => i.name === 'BIG ORANGE HEAD!!!')).toBe(true)
  p.advance(60000)
  expect(p.phones.b.player.wishIds).toEqual([])
  p.advance(3500)
  p.begin()
  p.round.adjustIq('b', 120)
  p.round.adjustIq('a', 120)
  p.round.finish('genie')
  expect(p.phones.a.player.iq).toBe(105)
  expect(p.phones.b.player.iq).toBe(0)
  expect(p.phones.b.prompt!.picks).toBe(2)
  expect(p.phones.b.prompt!.items.every((i) => i.wingdings)).toBe(true)
  p.pick('b', [1, 1])
  expect(p.phones.b.prompt!.locked).toBe(false)
  p.pick('b', [1], false)
  p.advance(60000)
  expect(p.phones.b.player.wishIds).toEqual(['jump', 'speed'])
  p.advance(3500)
  p.begin()
  p.round.adjustIq('a', -85)
  p.round.finish('genie')
  p.pick('a', [4])
  expect(p.save().phase).toBe('victory')
  expect(play(p.save()).view().phase).toBe('victory')
})

it.each([
  [0, 'bumperBalls'],
  [0.5, 'templeRun'],
] as const)('draws a showdown once at %f', (roll, game) => {
  const state = ready()
  state.hearts = 1
  state.players[0].wishIds = ['shock']
  const random = vi.fn(() => roll)
  const p = play(state, random)
  p.begin()
  p.round.finish('humans')
  p.round.finish('genie')
  expect(p.stop).toHaveBeenCalledOnce()
  expect(p.save()).toMatchObject({ phase: 'showdownReady', game, hearts: 0, twist: '' })
  expect(p.phones.g.prompt).toBeUndefined()
  p.go('a')
  expect(play(p.save(), random).save().ready).toEqual(['a'])
  expect(random).toHaveBeenCalledOnce()
})

it('opens horse selection immediately after the flight and keeps the result screen', () => {
  const p = play(ready(), () => 0, true)
  p.begin()
  const tap = { type: 'control', roundId: p.view().roundId, data: { horse: 1 } }
  p.advance(flightMs - 1)
  expect(p.view().cue?.kind).toBe('enter')
  p.session.input('g', tap)
  expect(p.input).not.toHaveBeenCalled()
  p.advance(1)
  expect(p.view().cue).toBeUndefined()
  p.session.input('g', tap)
  expect(p.input).toHaveBeenCalledOnce()
  p.round.adjustIq('a', -5)
  p.round.finish('genie')
  expect(p.phones.a.player.iq).toBe(75)
  p.advance(5000)
  expect(p.view().cue?.kind).toBe('result')
  p.session.dispose()
})

it('holds the countdown and result, routes live inputs once, and ignores stale callbacks', () => {
  const p = play({ ...ready(), game: 'asyncChess', twist: 'classic' }, () => 0, true)
  p.begin()
  p.session.start()
  expect(p.start).toHaveBeenCalledOnce()
  expect(() => p.save()).toThrow(/running/)
  const r = p.round,
    roundId = p.view().roundId
  const tap = { type: 'control', roundId, data: 123 }
  p.session.input('g', tap)
  p.advance(flightMs)
  p.advance(4999)
  r.finish('genie')
  expect(p.view().cue).toMatchObject({ kind: 'countdown', count: 1 })
  p.advance(1)
  p.session.connections(new Set(['g', 'b']))
  p.advance(9000)
  r.adjustIq('a', 100)
  r.finish('humans')
  expect(r.now()).toBe(0)
  p.session.connections(new Set(all))
  p.go('a')
  expect(p.reconnect).toHaveBeenCalledWith('a')
  p.session.input('g', tap)
  expect(p.input).toHaveBeenCalledOnce()
  expect(p.input).toHaveBeenCalledWith('g', 123)
  r.finish('genie')
  r.finish('genie')
  r.adjustIq('a', 50)
  expect(p.phones.a.player.iq).toBe(80)
  p.advance(5099)
  expect(p.view().cue?.kind).toBe('result')
  p.advance(1)
  expect(p.stop).not.toHaveBeenCalled()
  p.advance(7300) // Only the team deduction and its five-second hold.
  p.advance(flightMs)
  expect(p.stop).toHaveBeenCalledOnce()
  p.advance(60000)
  p.advance(3500)
  p.begin()
  p.advance(flightMs)
  p.advance(5000)
  p.session.input('g', tap)
  expect(p.input).toHaveBeenCalledOnce()
  r.finish('genie')
  expect(p.view().phase).toBe('playing')
  p.session.dispose()
  expect(p.stop).toHaveBeenCalledTimes(2)
})

it('rejects inconsistent checkpoints and does not mutate source data or expose private offers', () => {
  const saved = ready()
  const p = play(saved)
  p.begin()
  p.round.finish('humans')
  expect(saved.hearts).toBe(3)
  p.phones.g.prompt!.items.length = 0
  const state = p.save()
  if (state.phase !== 'wish') throw Error()
  expect(state.offers[0].prompt.items).toHaveLength(5)
  state.offers[0].ids[0] = state.offers[0].ids[1]
  expect(() => play(state)).toThrow(/offered/)
  expect(() => play({ ...saved, twist: 'invalid' })).toThrow(/twist/)
  expect(() => play({ ...saved, ready: all })).toThrow(/ready/)
})

it('makes timeout choices and restores the same twist list with no new draws', () => {
  const p = play(fresh(), () => 0.99)
  p.advance(30000)
  expect(p.view()).toMatchObject({ phase: 'twist', game: 'horseRace' })
  const saved = JSON.parse(JSON.stringify(p.save()))
  const random = vi.fn(() => 0.99)
  const q = play(saved, random)
  expect(random).not.toHaveBeenCalled()
  q.advance(30000)
  expect(q.save()).toMatchObject({ phase: 'ready', game: 'horseRace', twist: 'sprint' })
  expect(random).toHaveBeenCalledOnce()
})
it('never replaces the Genie’s choices with a forced head', () => {
  const state = ready()
  state.players[0].iq = 0
  const p = play(state)
  p.begin()
  p.round.finish('genie')
  expect(p.phones.g.prompt!.items.every((i) => i.wingdings && !i.rarity)).toBe(true)
  p.advance(30000)
  expect(p.phones.g.player).toMatchObject({ iq: 0, hasOrangeHead: false, wishIds: ['shock'] })
})
it('ends on timeout if every remaining human gets a head', () => {
  const state = ready()
  state.players[1].iq = 20
  state.players[2].iq = 0
  const p = play(state)
  p.begin()
  p.round.finish('genie')
  p.pick('a')
  expect(p.save().phase).toBe('wish')
  const resume = play(p.save())
  resume.advance(30000)
  expect(resume.save().phase).toBe('victory')
  expect(
    resume
      .save()
      .players.slice(1)
      .every((h) => h.hasOrangeHead && !h.wishIds.length),
  ).toBe(true)
})

it('reaches the same showdown with or without JSON restores at each intermission', () => {
  function run(restore: boolean) {
    let draws = 0
    const random = () => ((++draws * 943) % 997) / 997
    let p = play(fresh(), random)
    const history: unknown[] = []
    function boundary() {
      const state = JSON.parse(JSON.stringify(p.save())) as GameState
      if (restore) {
        p.session.dispose()
        p = play(state, random)
      }
      if ('offers' in state) for (const o of state.offers) o.prompt.id = ''
      history.push({ draws, state })
    }
    boundary()
    p.pick('g', [Object.keys(games).indexOf('horseRace')])
    boundary()
    p.pick('g', [1])
    boundary()
    for (const side of ['genie', 'humans', 'genie', 'humans', 'humans'] as const) {
      p.go('g')
      boundary()
      p.go('a')
      p.go('b')
      p.round.adjustIq('b', -22)
      p.round.finish(side)
      boundary()
      if (p.view().phase === 'showdownReady') break
      p.pick('a')
      p.pick('g', [2], false)
      p.advance(500)
      boundary()
      p.advance(30000)
      boundary()
      p.advance(3500)
      boundary()
    }
    expect(p.save().phase).toBe('showdownReady')
    return history
  }
  expect(run(true)).toEqual(run(false))
})

function headDeal(both = false) {
  const p = play()
  p.begin()
  p.round.adjustIq('a', -100)
  if (both) p.round.adjustIq('b', -100)
  p.round.finish('genie')
  return play(p.save(), () => 0, true)
}

it('shows newly awarded heads only on the host and preserves the entire wish reveal across a pause', () => {
  const p = headDeal()
  const original = p.phones.a.player.face
  p.pick('a')
  expect(p.view().newHeads).toBeUndefined()
  p.pick('b')
  p.pick('g')
  expect(p.view().newHeads).toEqual([{ id: 'a', name: 'a', face: original }])
  expect(p.phones.b).not.toHaveProperty('newHeads')
  expect(p.phones.a.player.face).toBe('human-orange')
  expect(p.view().players[1].face).toBe('human-orange')
  expect(p.save().players[1].face).toBe(original)
  const restored = play(p.save(), () => 0, true)
  expect(restored.view().newHeads).toBeUndefined()
  expect(restored.phones.a.player.face).toBe('human-orange')
  p.advance(1100)
  p.session.connections(new Set(['g', 'b']))
  p.advance(30000)
  p.session.connections(new Set(all))
  p.advance(headRevealMs - 1101)
  expect(p.view().newHeads).toHaveLength(1)
  p.advance(1)
  expect(p.view().newHeads).toBeUndefined()
  p.advance(3499)
  expect(p.view().phase).toBe('reveal')
  p.advance(1)
  expect(p.view().phase).toBe('ready')
  p.begin()
  expect(p.round.players[1].face).toBe('human-orange')
  expect(p.round.players[2].face).toBe('human-sign')
  p.advance(flightMs)
  p.round.adjustIq('b', -100)
  p.round.finish('genie')
  p.advance(5100)
  // Nobody has IQ left for the team deduction. Keep the ordinary two-second hold.
  p.advance(2300)
  expect(p.view().iqRecap).toMatchObject({ label: 'IQ spent', progress: 1 })
  p.advance(1999)
  expect(p.view().cue?.kind).toBe('result')
  p.advance(1)
  expect(p.view().cue?.kind).toBe('return')
  p.advance(flightMs)
  p.pick('b')
  expect(p.view().phase).toBe('victory')
  expect(p.view().newHeads?.map((p) => p.id)).toEqual(['b'])
})

it('celebrates simultaneous timeout awards together once before displaying the win', () => {
  const p = headDeal(true)
  p.advance(30000)
  expect(p.view().phase).toBe('victory')
  expect(p.view().newHeads?.map((p) => p.id)).toEqual(['a', 'b'])
  p.session.connections(new Set(['g']))
  p.advance(headRevealMs)
  expect(p.view().newHeads).toBeUndefined()
  expect(play(p.save(), () => 0, true).view().newHeads).toBeUndefined()
})

it('shows actual human IQ changes without using the wish timer or showing private choices', () => {
  const state = ready()
  state.players[1].iq = 12
  const p = play(state, () => 0, true)
  p.begin()
  p.advance(flightMs)
  p.round.adjustIq('b', -5)
  p.round.finish('genie')
  const remaining = p.view().until - p.view().now()
  p.advance(5099)
  expect(p.view().iqRecap).toBeUndefined()
  p.advance(1)
  expect(p.view().iqRecap).toMatchObject({
    maximum: 100,
    humans: [
      { id: 'a', before: 12, after: 0 },
      { id: 'b', before: 100, after: 75 },
    ],
  })
  expect(p.phones.a).not.toHaveProperty('iqRecap')
  expect(p.phones.b.cue?.kind).toBe('result')
  p.pick('a')
  expect(p.phones.a.prompt?.locked).toBe(false)
  p.advance(500)
  p.session.connections(new Set(['g', 'a']))
  p.advance(20000)
  p.session.connections(new Set(all))
  p.advance(9200 - 501)
  expect(p.view().cue?.kind).toBe('result')
  p.advance(1)
  expect(p.view().cue?.kind).toBe('return')
  p.advance(flightMs)
  expect(p.view().iqRecap).toBeUndefined()
  expect(p.view().until - p.view().now()).toBe(remaining)
  expect(play(p.save(), () => 0, true).view().iqRecap).toBeUndefined()
})

it('shows gains above the starting IQ and locked heads even when the final heart skips wishes', () => {
  const state = ready()
  state.hearts = 1
  Object.assign(state.players[1], { iq: 0, hasOrangeHead: true })
  const p = play(state, () => 0, true)
  p.begin()
  p.advance(flightMs)
  p.round.adjustIq('b', 5)
  p.round.finish('humans')
  p.advance(5100)
  expect(p.view().iqRecap).toMatchObject({
    maximum: 105,
    humans: [
      { id: 'a', face: 'human-orange', before: 0, after: 0 },
      { id: 'b', before: 100, after: 105 },
    ],
  })
  p.advance(3300)
  p.advance(flightMs)
  expect(p.view().phase).toBe('showdownReady')
  expect(p.view().iqRecap).toBeUndefined()
})

it('announces each real loss once, pauses before impact and settles gains and the floor exactly', () => {
  const state = ready()
  state.players[1].iq = 8
  const p = play(state, () => 0, true)
  p.begin()
  p.advance(flightMs)
  const r = p.round
  r.adjustIq('g', -5, 'Genie')
  r.adjustIq('a', -5, 'Hit by lazer')
  r.adjustIq('a', -5, 'Hit by lazer')
  r.adjustIq('a', -20, 'Hit by fist') // Already at zero.
  r.adjustIq('a', 2)
  r.adjustIq('b', 5)
  r.adjustIq('b', -5, 'Hit by lazer')
  r.adjustIq('b', -10, 'First to die')
  r.finish('genie')
  r.finish('genie')
  r.adjustIq('b', -1, 'Late')
  p.advance(5100)
  const results = () => p.view().iqRecap!
  const scores = () => results().humans.map(({ current, delta }) => [current, delta])
  const displayed = () => results().humans.map((p) => shownIq(p, results().progress))
  expect(results()).toMatchObject({ stage: 'opening', maximum: 105 })
  expect(scores()).toEqual([
    [8, 0],
    [100, 0],
  ])
  p.advance(900)
  expect(displayed()).toEqual([8, 100])
  p.advance(400)
  expect(displayed()).toEqual([10, 105])
  p.advance(400)
  expect(results()).toMatchObject({ stage: 'reason', label: 'Hit by lazer' })
  p.advance(599)
  p.session.connections(new Set(['g', 'b']))
  p.advance(9000)
  p.session.connections(new Set(all))
  expect(scores()).toEqual([
    [10, 0],
    [105, 0],
  ])
  p.advance(1)
  expect(results()).toMatchObject({ stage: 'hit', label: 'Hit by lazer' })
  expect(scores()).toEqual([
    [2, -8],
    [100, -5],
  ])
  expect(results().humans.map((p) => p.count)).toEqual([2, 1])
  expect(displayed()).toEqual([10, 105])
  p.advance(400)
  expect(displayed()).toEqual([6, 102])
  p.session.connections(new Set(['g', 'b']))
  p.advance(2000)
  p.session.connections(new Set(all))
  expect(displayed()).toEqual([6, 102])
  p.advance(400)
  expect(displayed()).toEqual([2, 100])
  p.advance(500)
  expect(results()).toMatchObject({ stage: 'reason', label: 'First to die' })
  p.advance(600)
  expect(scores()).toEqual([
    [2, 0],
    [90, -10],
  ])
  p.advance(1900)
  expect(results()).toMatchObject({ stage: 'hit', label: 'Humans lost' })
  expect(scores()).toEqual([
    [0, -2],
    [70, -20],
  ])
  p.advance(799)
  expect(results().progress).toBeLessThan(1)
  p.advance(1)
  const final = results()
  expect(final).toMatchObject({ stage: 'hit', label: 'Humans lost', progress: 1 })
  expect(displayed()).toEqual([0, 70])
  p.advance(4999)
  expect(results()).toBe(final)
  expect(p.view().cue?.kind).toBe('result')
  expect(p.phones.a.player.iq).toBe(0)
  expect(p.phones.b.player.iq).toBe(70)
  expect(p.save()).not.toHaveProperty('losses')
  p.advance(1)
  expect(p.view().cue?.kind).toBe('return')
})

it('skips all deduction beats on a gains-only win and carries no results into the next round', () => {
  const p = play(ready(), () => 0, true)
  p.begin()
  p.advance(flightMs)
  p.round.adjustIq('a', 2)
  p.round.finish('humans')
  p.advance(5100)
  expect(p.view().iqRecap).toMatchObject({
    stage: 'opening',
    humans: [
      { current: 100, delta: 0 },
      { current: 100, delta: 0 },
    ],
  })
  p.advance(1300)
  expect(p.view().iqRecap).toMatchObject({
    progress: 1,
    stage: 'opening',
    humans: [
      { current: 102, delta: 2 },
      { current: 100, delta: 0 },
    ],
  })
  p.advance(2000)
  p.advance(flightMs)
  for (const id of all) p.pick(id)
  p.advance(3500)
  p.begin()
  p.advance(flightMs)
  p.round.adjustIq('a', -5, 'Horse lost')
  p.round.finish('humans')
  p.advance(5100)
  expect(p.view().iqRecap?.humans[0]).toMatchObject({ before: 102, earned: 0, after: 97 })
})
