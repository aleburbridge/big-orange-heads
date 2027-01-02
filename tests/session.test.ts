import { shownIq } from '../src/iqRecap'
import { expect, it, vi } from 'vitest'
import { games, showdowns } from '../src/catalog'
import defaults from '../spec/big-orange-heads-options.json'
import { createGame, newReign, gameChoice, type GameState } from '../src/gameState'
import { headRevealMs, Session } from '../src/session'
import type { Round } from '../src/types'
import { flightMs, type Snapshot } from '../src/messages'

const roster = ['g', 'a', 'b'].map((id) => ({ id, name: id, mask: 'oni' as const }))
const all = roster.map((p) => p.id)
function fresh(): GameState {
  return {
    ...createGame(roster, defaults, { games, random: () => 0 }),
    ...newReign(roster, 'g', defaults),
    ...gameChoice('g', games),
    reign: 1,
    until: defaults.choices.timeoutSeconds * 1000,
  }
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
    games: {
      ...games,
      horseRace: { ...games.horseRace, start },
      asyncChess: { ...games.asyncChess, start },
      heartAttack: { ...games.heartAttack, start },
      geen: { ...games.geen, start },
    },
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

it('preserves the opening draw and lets only the winning Genie choose the reign', () => {
  for (const [roll, game] of [
    [0, 'bumperBalls'],
    [1 / 3, 'penguins'],
    [2 / 3, 'templeRun'],
  ] as const) {
    const random = vi.fn(() => roll)
    const state = createGame(roster, defaults, { games, random })
    expect(state).toMatchObject({ phase: 'showdownReady', game, genie: '', reign: 0, hearts: 0, until: 0 })
    expect(state.players.map((p) => p.genieousness)).toEqual([0, 0, 0])
    expect(state).not.toHaveProperty('offers')
    const p = play(state, random)
    for (const [i, id] of all.entries()) {
      expect(p.phones[id].genieMask).toBeUndefined()
      expect(p.phones[id].prompt).toBeUndefined()
      expect(p.phones[id].ball).toBe(game === 'bumperBalls' ? i + 1 : undefined)
      expect(p.phones[id].player.face).toBeTruthy()
    }
    p.go('a')
    const saved = JSON.parse(JSON.stringify(p.save()))
    const resumed = play(saved, random)
    expect(resumed.view().game).toBe(game)
    expect(resumed.view().ready).toEqual(new Set(['a']))
    expect(random).toHaveBeenCalledOnce()
    expect(() => play({ ...saved, genie: 'a' })).toThrow(/Genie/)
    expect(() => play({ ...saved, winner: 'humans' })).toThrow(/opening showdown/)
    expect(() => play({ ...saved, phase: 'ready', game: 'horseRace', twist: 'sprint', hearts: 2 })).toThrow(
      /opening showdown/,
    )
  }

  checkGenieSelection()
})

it('releases a showdown that settles during setup and accepts only its first valid winner', () => {
  for (const [id, game] of Object.entries(showdowns)) {
    const stop = vi.fn()
    using start = vi.spyOn(game, 'start').mockImplementation((round) => {
      round.finish({ winner: 'missing' })
      round.finish({ winner: 'a' })
      round.finish({ winner: 'b' })
      return { stop }
    })
    const state = createGame(roster, defaults, { games })
    const p = play({ ...state, game: id })
    p.begin()
    expect(start).toHaveBeenCalledOnce()
    expect(p.view()).toMatchObject({ phase: 'handoff', genie: 'a', reign: 1 })
    expect(p.save().players.map((p) => p.genieousness)).toEqual([0, 10, 0])
    expect(play(p.save()).phones.a.player.genieousness).toBe(10)
    expect(stop).toHaveBeenCalledOnce()
    p.session.dispose()
    expect(stop).toHaveBeenCalledOnce()
  }
})

function checkGenieSelection() {
  const p = play(fresh())
  const choices = p.phones.g.prompt!
  expect(choices.items.map((item) => item.name)).not.toContain('Penguin’s Arena')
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
    p.round.finish(n === 1 ? 'humans' : 'genie')
    expect(p.phones.g.prompt!.items).toHaveLength(n === 1 ? 5 : 3)
    expect(p.phones.a.prompt!.items).toHaveLength(n === 1 ? 3 : 5)
    const deal = p.save()
    if (deal.phase !== 'wish') throw Error()
    for (const { playerId: id, ids } of deal.offers) {
      const names = p.phones[id].prompt!.items.map((i) => i.name)
      expect(new Set(names).size).toBe(names.length)
      p.pick(id, [ids.indexOf('banana')])
    }
    expect(p.save().phase).toBe('reveal')
    p.advance(3500)
  }
  expect(p.save().hearts).toBe(1)
  expect(p.phones.g.player.wishIds).toEqual(['banana', 'banana'])
  expect(p.phones.a.player.wishIds).toEqual(['banana', 'banana'])
  expect(p.phones.a.wishes).toHaveLength(1)
  expect(p.phones.a.wishes[0].rarity).toBe('common')
  expect(p.phones.g.wishes[0].rarity).toBe('common')
  p.begin()
  p.round.adjustIq('a', 5)
  p.round.finish('genie')
  expect(p.phones.g.player.genieousness).toBe(20)
  expect(p.phones.a.player.iq).toBe(70)
  expect(p.phones.b.player.iq).toBe(65)
  expect(p.phones.g.prompt!.items).toHaveLength(3)
  expect(p.phones.a.prompt!.items).toHaveLength(5)
  expect(p.save().hearts).toBe(1)
}

it('restores valid checkpoints without losing deadlines, drafts or showdown state', () => {
  checkResumeDraft()
  checkInvalidCheckpoint()
  checkIntermissions()
})

function checkResumeDraft() {
  const p = play()
  p.begin()
  p.round.adjustIq('a', -60)
  p.round.finish('humans')
  p.pick('g')
  p.pick('a', [1], false)
  const old = p.phones.a.prompt!
  expect(old.items[0].wingdings).toBe(false)
  expect(old.items[0].rarity).toBe('common')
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
  expect(next.save().hearts).toBe(1)
}

it('freezes introductions and countdowns and routes live input only during play', () => {
  checkRunnerIntro()
  checkRoundTiming()
})

function checkRunnerIntro() {
  const p = play({ ...ready(), game: 'heartAttack', twist: 'classic' }, () => 0, true)
  p.begin()
  const { introElapsed, now } = p.round
  const fire = () => p.session.input('a', { type: 'control', roundId: p.view().roundId, data: 'fire' })
  expect(introElapsed!()).toBeUndefined()
  p.advance(flightMs)
  expect(p.phones.a.cue).toEqual({ kind: 'intro', durationMs: 1600 })
  expect(introElapsed!()).toBe(0)
  p.advance(800)
  p.session.connections(new Set(['a', 'g']))
  p.advance(14000)
  expect(introElapsed!()).toBe(800)
  p.session.connections(new Set(all))
  p.go('b')
  p.advance(799)
  expect(introElapsed!()).toBe(1599)
  fire()
  p.advance(1)
  expect(introElapsed!()).toBeUndefined()
  expect(p.phones.g.cue).toEqual({ kind: 'countdown', count: 5 })
  p.advance(4999)
  expect(p.view().cue).toEqual({ kind: 'countdown', count: 1 })
  fire()
  expect(p.input).not.toHaveBeenCalled()
  expect(now()).toBe(0)
  p.advance(1)
  expect(p.phones.a.cue).toBeUndefined()
  fire()
  expect(p.input).toHaveBeenCalledExactlyOnceWith('a', 'fire')
  p.advance(50)
  expect(now()).toBe(50)
  expect(introElapsed!()).toBeUndefined()
}

function checkRoundTiming() {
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
  expect(p.phones.a.player.iq).toBe(85)
  expect(p.phones.g.player.genieousness).toBe(15)
  p.advance(5099)
  expect(p.view().genieProgress).toBeUndefined()
  p.advance(1)
  expect(p.view().genieProgress).toBe('hover')
  p.advance(999)
  expect(p.view().genieProgress).toBe('hover')
  p.advance(1)
  expect(p.view().genieProgress).toBe(0)
  p.advance(400)
  const progress = p.view().genieProgress
  expect(progress).toBe(0.5)
  p.session.connections(new Set(['g', 'a']))
  p.advance(5000)
  expect(p.view().genieProgress).toBe(progress)
  p.session.connections(new Set(all))
  p.advance(399)
  expect(p.view().genieProgress).toBeLessThan(1)
  p.advance(1)
  expect(p.view().genieProgress).toBe(1)
  p.advance(999)
  expect(p.view().iqRecap).toBeUndefined()
  p.advance(1)
  expect(p.view().iqRecap?.stage).toBe('opening')
  expect(p.stop).not.toHaveBeenCalled()
  p.advance(8400) // Only the team deduction and its five-second hold.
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
}

function checkInvalidCheckpoint() {
  const saved = ready()
  expect(() => play({ ...saved, hearts: 3 })).toThrow(/hearts/)
  for (const genieousness of [-1, 1.5, NaN, undefined]) {
    const invalid = structuredClone(saved)
    Object.assign(invalid.players[1], { genieousness })
    expect(() => play(invalid)).toThrow(/Genieousness/)
  }
  const p = play(saved)
  p.begin()
  p.round.finish('humans')
  expect(saved.hearts).toBe(2)
  p.phones.g.prompt!.items.length = 0
  const state = p.save()
  if (state.phase !== 'wish') throw Error()
  expect(state.offers[0].prompt.items).toHaveLength(5)
  const invalid = structuredClone(state)
  invalid.offers[0].prompt.items[0].rarity = 'head'
  expect(() => play(invalid)).toThrow(/wish rarity/)
  state.offers[0].ids[0] = state.offers[0].ids[1]
  expect(() => play(state)).toThrow(/offered/)
  expect(() => play({ ...saved, twist: 'invalid' })).toThrow(/twist/)
  expect(() => play({ ...saved, ready: all })).toThrow(/ready/)
}

function checkIntermissions() {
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
    for (const side of ['genie', 'humans', 'genie', 'humans'] as const) {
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
}

it('credits former Genies on human wins and carries their points into a later reign', () => {
  let winner = 'a'
  using start = vi.spyOn(showdowns.bumperBalls, 'start').mockImplementation((round) => {
    round.finish({ winner })
    return {}
  })
  const p = play()
  for (const result of ['genie', 'humans', 'humans'] as const) {
    p.begin()
    p.round.finish(result)
    if (p.view().phase === 'wish') {
      all.forEach((id) => p.pick(id))
      p.advance(3500)
    }
  }
  expect(p.view().phase).toBe('showdownReady')
  expect(p.phones.g.player.genieousness).toBe(15)
  p.begin()
  expect(p.view()).toMatchObject({ phase: 'handoff', genie: 'a', reign: 2 })
  const next = play(JSON.parse(JSON.stringify(p.save())))
  expect(next.phones.g.player).toMatchObject({ iq: 100, genieousness: 15 })
  expect(next.phones.a.player).toMatchObject({ iq: 100, genieousness: 10 })
  next.advance(3600)
  const race = next.phones.a.prompt!.items.findIndex((c) => c.name === 'Playing the Ponies')
  next.pick('a', [race])
  next.pick('a')
  next.begin()
  next.round.finish('humans')
  expect(next.phones.g.player.iq).toBe(115)
  expect(next.phones.g.iqChange).toBe(15)
  expect(next.phones.a.player.iq).toBe(100)
  expect(next.phones.b.player.iq).toBe(100)
  const restored = play(JSON.parse(JSON.stringify(next.save())))
  expect(restored.phones.g.player.iq).toBe(115)
  all.forEach((id) => restored.pick(id))
  restored.advance(3500)
  restored.begin()
  restored.round.finish('genie')
  expect(restored.phones.g.player.iq).toBe(100)
  expect(restored.phones.g.iqChange).toBe(-15)
  expect(restored.phones.a.player.genieousness).toBe(15)
  expect(restored.phones.b.player.iq).toBe(85)
  all.forEach((id) => restored.pick(id))
  restored.advance(3500)
  restored.begin()
  restored.round.finish('humans')
  expect(restored.phones.g.player.iq).toBe(115)
  winner = 'g'
  restored.begin()
  expect(restored.view()).toMatchObject({ phase: 'handoff', genie: 'g', reign: 3 })
  expect(restored.save().players.map((p) => p.genieousness)).toEqual([25, 15, 0])
  expect(start).toHaveBeenCalledTimes(2)
})

it('uses the updated Genie total in later rounds and credits gains once across restores', () => {
  const state = ready()
  state.players[0].genieousness = 25
  const p = play({ ...state, reign: 6, number: 4 })
  p.begin()
  p.round.finish('genie')
  expect(all.map((id) => p.phones[id].iqChange)).toEqual([0, -30, -30])
  expect(play(p.save()).phones.g.player.genieousness).toBe(30)

  checkForcedHeads()
  checkGainOnly()
  checkBrainFood()
})

it('adds each penalty wish to the IQ loss without adding to Genieousness', () => {
  for (const [game, wish] of [
    ['asyncChess', 'gambit'],
    ['heartAttack', 'burn'],
  ]) {
    const state = ready()
    state.players[0].wishIds = [wish, wish]
    const p = play({ ...state, game, twist: 'classic' })
    p.begin()
    p.round.finish('genie')
    expect(p.phones.g.player.genieousness).toBe(15)
    expect(all.map((id) => p.phones[id].iqChange)).toEqual([0, -25, -25])
  }
})

function checkForcedHeads() {
  const p = play()
  expect(p.save().hearts).toBe(2)
  for (const iq of [85, 65, 40, 10, 0]) {
    p.begin()
    p.round.finish('genie')
    for (const id of ['a', 'b']) {
      const { player, prompt } = p.phones[id]
      expect(player.iq).toBe(iq)
      for (const item of prompt!.items) {
        expect(item.rarity === 'head').toBe(iq === 0)
        expect(item.wingdings).toBeFalsy()
      }
    }
    for (const id of all) p.pick(id)
    if (iq) p.advance(3500)
  }
  expect(p.view().phase).toBe('victory')
}

it('restores private wish draws and keeps their displayed text consistent', () => {
  checkPrivateTags()
  checkWingdings()
})

function checkPrivateTags() {
  const state = ready()
  state.players[1].wishIds = ['speed', 'speed', 'banana']
  const p = play(state)
  expect(p.phones.a.wishes).toHaveLength(2)
  expect(JSON.stringify(p.phones.a.wishes)).not.toContain('"tags"')
  p.begin()
  p.round.finish('genie')
  const saved = p.save()
  if (saved.phase !== 'wish') throw Error()
  const restored = play(saved, () => {
    throw Error('unexpected redraw')
  })
  expect(restored.phones.a.prompt!.items).toEqual(p.phones.a.prompt!.items)
  expect(JSON.stringify(restored.phones.a)).not.toContain('"tags"')
}

function checkWingdings() {
  const state = ready()
  Object.assign(state.players[1], { iq: 0, hasOrangeHead: true, wishIds: ['speed'] })
  const p = play(state)
  const [owned] = p.phones.a.wishes
  expect(owned.name + owned.text).toContain('\uFE0E')
  p.begin()
  p.round.finish('genie')
  const deal = p.save()
  if (deal.phase !== 'wish') throw Error()
  const hand = deal.offers.find((o) => o.playerId === 'a')!
  expect(hand.prompt.picks).toBe(2)
  expect(hand.prompt.items[hand.ids.indexOf('speed')]).toMatchObject({
    name: owned.name,
    text: owned.text,
    wingdings: true,
  })
  expect(p.phones.a.wishes[0]).toEqual(owned)
}

it('replaces wishes with a locked showdown announcement on the second loss', () => {
  checkSecondLoss()

  for (const [roll, game] of [
    [0, 'bumperBalls'],
    [0.5, 'penguins'],
    [0.9, 'templeRun'],
  ] as const) {
    const state = ready()
    state.hearts = 1
    state.players[1].wishIds = ['speed']
    const random = vi.fn(() => roll)
    const p = play(state, random, true)
    p.begin()
    p.advance(flightMs)
    p.round.finish('humans')
    expect(p.view()).toMatchObject({ phase: 'showdownReady', game, hearts: 0, cue: { kind: 'result' } })
    expect(p.view().locks.size).toBe(0)
    for (const phone of Object.values(p.phones)) {
      expect(phone.prompt).toBeUndefined()
      expect(phone.wishes).toEqual([])
    }
    p.advance(5100)
    p.advance(3999)
    expect(p.view().heartLoss).toBe(true)
    p.advance(1)
    expect(p.view().heartLoss).toBe(false)
    expect(p.view().iqRecap).toBeUndefined()
    expect(p.view().cue?.kind).toBe('announce')
    p.begin()
    expect(p.view().ready.size).toBe(0)
    p.session.connections(new Set(['a', 'g']))
    p.advance(12000)
    p.session.connections(new Set(all))
    p.advance(2999)
    expect(p.phones.b.cue?.kind).toBe('announce')
    p.advance(1)
    expect(p.view().cue?.kind).toBe('return')
    p.advance(flightMs)
    expect(p.view().cue).toBeUndefined()
    expect(p.phones.a.phase).toBe('showdownReady')
    expect(random).toHaveBeenCalledOnce()
    expect(p.stop).toHaveBeenCalledOnce()
  }
})

function checkSecondLoss() {
  const next = play()
  next.begin()
  next.round.finish('humans')
  expect(next.save()).toMatchObject({ phase: 'wish', hearts: 1 })
  for (const id of all) next.pick(id)
  next.advance(3500)
  next.begin()
  next.round.finish('humans')
  expect(next.save()).toMatchObject({ phase: 'showdownReady', hearts: 0 })
  expect(next.save()).not.toHaveProperty('offers')
}

function headDeal(both = false) {
  const p = play()
  p.begin()
  p.round.adjustIq('a', -100)
  if (both) p.round.adjustIq('b', -100)
  p.round.finish('genie')
  return play(p.save(), () => 0, true)
}

it('reveals new heads once and accepts only the winner pose at victory', () => {
  checkPausedReveal()
  checkTimeoutAwards()
  checkVictoryPose()
})

function checkPausedReveal() {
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
  expect(restored.view().reveal[1].cards).toEqual([{ name: 'BIG ORANGE HEAD!!!', rarity: 'head' }])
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
  p.advance(7900)
  // Nobody has IQ left for the team deduction. Keep the ordinary two-second hold.
  p.advance(3400)
  expect(p.view().iqRecap).toMatchObject({ label: 'IQ spent', progress: 1 })
  p.advance(1999)
  expect(p.view().cue?.kind).toBe('result')
  p.advance(1)
  expect(p.view().cue?.kind).toBe('return')
  p.advance(flightMs)
  p.pick('b')
  expect(p.view().phase).toBe('victory')
  expect(p.view().newHeads?.map((p) => p.id)).toEqual(['b'])
}

function checkTimeoutAwards() {
  const p = headDeal(true)
  p.advance(30000)
  expect(p.view().phase).toBe('victory')
  expect(p.view().newHeads?.map((p) => p.id)).toEqual(['a', 'b'])
  p.session.connections(new Set(['g']))
  p.advance(headRevealMs)
  expect(p.view().newHeads).toBeUndefined()
  expect(play(p.save(), () => 0, true).view().newHeads).toBeUndefined()
}

function checkVictoryPose() {
  const p = headDeal(true)
  const pose = { type: 'victoryTilt', session: p.view().id, seq: 1, tilt: 32 }
  p.session.input('g', pose)
  expect(p.view().victoryPose.tilt).toBe(0)
  p.advance(30000)
  p.advance(headRevealMs)
  const spin = { type: 'spin', session: p.view().id }
  p.session.input('a', spin)
  p.session.input('g', { ...spin, session: 'old' })
  expect(p.view().victoryPose.spin).toBe(0)
  p.session.input('g', spin)
  expect(p.view().victoryPose.spin).toBe(1)
  p.session.input('a', pose)
  p.session.input('g', { ...pose, session: 'old' })
  p.session.input('g', { ...pose, tilt: Infinity })
  p.session.input('g', { ...pose, seq: 2.5 })
  p.session.input('g', { ...pose, seq: Number.MAX_SAFE_INTEGER + 1 })
  expect(p.view().victoryPose.tilt).toBe(0)
  p.session.input('g', { ...pose, seq: 2 })
  p.session.input('g', { ...pose, tilt: -30 })
  expect(p.view().victoryPose.tilt).toBe(32)
  expect(p.phones.a).not.toHaveProperty('victoryPose')
  expect(p.save()).not.toHaveProperty('victoryPose')
  p.session.connections(new Set(['a', 'b']))
  p.session.input('g', { ...pose, seq: 3 })
  expect(p.view().victoryPose.tilt).toBe(0)
  p.session.connections(new Set(all))
  p.session.input('g', pose)
  expect(p.view().victoryPose.tilt).toBe(32)
}

it('announces deposits before earlier Bullseyes and losses, with the same timing for every change', () => {
  const state = { ...ready(), game: 'geen', twist: 'classic' }
  state.players[1].iq = 8
  const p = play(state, () => 0, true)
  p.begin()
  p.advance(flightMs)
  p.advance(5000)
  const r = p.round
  r.adjustIq('g', -5, 'Genie')
  r.adjustIq('g', 5)
  r.adjustIq('a', -5, 'Hit by lazer')
  r.adjustIq('a', -5, 'Hit by lazer')
  r.adjustIq('a', -20, 'Hit by fist') // Already at zero.
  r.adjustIq('b', 5, 'Bullseye')
  r.adjustIq('a', 2, 'Berries Deposited')
  r.adjustIq('a', 2, 'Berries Deposited')
  r.adjustIq('b', -5, 'Hit by lazer')
  r.adjustIq('b', -10, 'First to die')
  r.finish('genie')
  r.finish('genie')
  r.adjustIq('b', -1, 'Late')
  expect(p.phones.g.player.iq).toBe(100)
  expect(p.phones.g.iqChange).toBe(0)
  const remaining = p.view().until - p.view().now()
  p.advance(7899)
  expect(p.view().iqRecap).toBeUndefined()
  p.advance(1)
  expect(p.phones.a).not.toHaveProperty('iqRecap')
  expect(p.phones.b.cue?.kind).toBe('result')
  p.pick('a')
  expect(p.phones.a.prompt?.locked).toBe(false)
  const results = () => p.view().iqRecap!
  const scores = () => results().humans.map(({ current, delta }) => [current, delta])
  const displayed = () => results().humans.map((p) => shownIq(p, results().progress))
  expect(results()).toMatchObject({ stage: 'opening', maximum: 105 })
  expect(scores()).toEqual([
    [8, 0],
    [100, 0],
  ])
  const opening = results()
  p.advance(500) // Drop and rebound.
  p.session.connections(new Set(['g', 'b']))
  p.advance(9000)
  p.session.connections(new Set(all))
  p.advance(1499)
  expect(results()).toBe(opening)
  p.advance(1)
  expect(results()).toMatchObject({ stage: 'reason', label: 'Berries Deposited' })
  p.advance(600)
  expect(results()).toMatchObject({
    stage: 'hit',
    label: 'Berries Deposited',
    progress: 0,
    humans: [
      { delta: 4, count: 2 },
      { delta: 0, count: 0 },
    ],
  })
  expect(displayed()).toEqual([9, 100])
  p.advance(149)
  expect(displayed()).toEqual([9, 100])
  p.advance(1)
  expect(displayed()).toEqual([10, 100])
  p.advance(250)
  expect(displayed()).toEqual([11, 100])
  p.advance(400)
  expect(displayed()).toEqual([12, 100])
  p.advance(500)
  expect(results()).toMatchObject({ stage: 'reason', label: 'Bullseye' })
  p.advance(600)
  expect(results()).toMatchObject({ stage: 'hit', label: 'Bullseye', humans: [{ delta: 0 }, { delta: 5 }] })
  p.advance(800)
  expect(displayed()).toEqual([12, 105])
  p.advance(500)
  expect(results()).toMatchObject({ stage: 'reason', label: 'Hit by lazer' })
  p.advance(599)
  p.session.connections(new Set(['g', 'b']))
  p.advance(9000)
  p.session.connections(new Set(all))
  expect(scores()).toEqual([
    [12, 0],
    [105, 0],
  ])
  p.advance(1)
  expect(results()).toMatchObject({ stage: 'hit', label: 'Hit by lazer' })
  expect(scores()).toEqual([
    [4, -8],
    [100, -5],
  ])
  expect(results().humans.map((p) => p.count)).toEqual([2, 1])
  expect(displayed()).toEqual([10, 104])
  p.advance(400)
  expect(displayed()).toEqual([6, 102])
  p.session.connections(new Set(['g', 'b']))
  p.advance(2000)
  p.session.connections(new Set(all))
  expect(displayed()).toEqual([6, 102])
  p.advance(400)
  expect(displayed()).toEqual([4, 100])
  p.advance(500)
  expect(results()).toMatchObject({ stage: 'reason', label: 'First to die' })
  p.advance(600)
  expect(scores()).toEqual([
    [4, 0],
    [90, -10],
  ])
  p.advance(1900)
  expect(results()).toMatchObject({ stage: 'hit', label: 'Humans lost' })
  expect(scores()).toEqual([
    [0, -4],
    [75, -15],
  ])
  p.advance(799)
  expect(results().progress).toBeLessThan(1)
  p.advance(1)
  const final = results()
  expect(final).toMatchObject({ stage: 'hit', label: 'Humans lost', progress: 1 })
  expect(displayed()).toEqual([0, 75])
  p.advance(4999)
  expect(results()).toBe(final)
  expect(p.view().cue?.kind).toBe('result')
  expect(p.phones.a.player.iq).toBe(0)
  expect(p.phones.b.player.iq).toBe(75)
  expect(p.save()).not.toHaveProperty('changes')
  p.advance(1)
  expect(p.view().cue?.kind).toBe('return')
  p.advance(flightMs)
  expect(p.view().iqRecap).toBeUndefined()
  expect(p.view().until - p.view().now()).toBe(remaining)
  expect(play(p.save(), () => 0, true).view().iqRecap).toBeUndefined()
})

function checkGainOnly() {
  const state = ready()
  state.players[1].genieousness = 15
  Object.assign(state.players[2], { iq: 0, hasOrangeHead: true, genieousness: 10 })
  const p = play(state, () => 0, true)
  p.begin()
  p.advance(flightMs)
  p.round.adjustIq('a', 2)
  p.round.finish('humans')
  p.advance(5100)
  expect(p.view().heartLoss).toBe(true)
  expect(p.phones.a).not.toHaveProperty('heartLoss')
  expect(p.phones.a.cue?.kind).toBe('result')
  p.advance(3999)
  expect(p.view().iqRecap).toBeUndefined()
  p.advance(1)
  expect(p.view().heartLoss).toBe(false)
  expect(p.view().iqRecap).toMatchObject({
    stage: 'opening',
    humans: [
      { current: 100, delta: 0 },
      { current: 0, delta: 0 },
    ],
  })
  p.advance(3400)
  expect(p.view().iqRecap).toMatchObject({
    progress: 1,
    stage: 'hit',
    label: 'IQ earned',
    humans: [
      { current: 102, delta: 2 },
      { current: 0, delta: 0 },
    ],
  })
  p.advance(1900)
  expect(p.view().iqRecap).toMatchObject({
    label: 'Genieousness',
    progress: 1,
    humans: [
      { current: 117, delta: 15 },
      { current: 0, delta: 0 },
    ],
  })
  expect(p.phones.a.iqChange).toBe(17)
  expect(p.phones.b.iqChange).toBe(0)
  p.advance(2000)
  p.advance(flightMs)
  p.pick('g')
  p.pick('a')
  p.pick('b', [0, 1])
  p.advance(3500)
  p.begin()
  p.advance(flightMs)
  p.round.adjustIq('a', -5, 'Horse lost')
  p.round.finish('humans')
  p.advance(5100)
  p.advance(4000)
  expect(p.phones.a.player.iq).toBe(127)
  expect(p.phones.b.player.iq).toBe(0)
  expect(p.view().iqRecap).toBeUndefined()
  expect(p.view().cue?.kind).toBe('announce')
}

function checkBrainFood() {
  const p = play(ready(), () => 0.75)
  p.begin()
  p.round.finish('humans')
  const slot = p.phones.a.prompt!.items.findIndex((w) => w.name === 'Brain Food')
  expect(p.phones.a.prompt!.items[slot]).toMatchObject({ rarity: 'rare' })
  p.pick('a', [slot])
  expect(p.phones.a.player.iq).toBe(100)
  const resumed = play(p.save(), () => 0.75)
  resumed.advance(30000)
  expect(resumed.phones.a.player.iq).toBe(110)
  expect(resumed.phones.a.wishes).toMatchObject([{ name: 'Brain Food' }])
  const next = play(resumed.save(), () => 0.75)
  next.advance(3500)
  next.begin()
  expect(next.round.players[1].iq).toBe(110)
  next.round.finish('genie')
  expect(next.phones.a.player.iq).toBe(95)
  const again = next.phones.a.prompt!.items.findIndex((w) => w.name === 'Brain Food')
  next.pick('a', [again], false)
  next.advance(30000)
  expect(next.phones.a.player.iq).toBe(105)
}
