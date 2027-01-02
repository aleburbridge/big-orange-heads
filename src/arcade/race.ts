import { muffled, roundTrack } from '../roundTrack'
import './race.css'
import type { Game, Round, Options } from '../types'
import { element, requireValue, record } from './shared'
import { broadcast, showBets } from './raceBroadcast'
import { heat, finishOrder, humanHorses, genieHorse, jumpChance, slowdownAt, standings } from './raceField'
import { controller, paddock, type Ticket } from './racePhone'
import { copies, pick, wish } from '../wishes'

function validate(o: Options) {
  const c = o.minigames.horseRace
  requireValue('horseRace.hurdles', c.hurdles === undefined || typeof c.hurdles === 'boolean')
  for (const key of ['trackUnits', 'strideMs'] as const) {
    requireValue('horseRace.' + key, Number.isSafeInteger(c[key]) && c[key] > 0)
  }
  requireValue(
    'horseRace.genieLeadPercentPerHuman',
    Number.isFinite(c.genieLeadPercentPerHuman) && c.genieLeadPercentPerHuman >= 0,
  )
}

function start(r: Round) {
  const c = r.options.minigames.horseRace
  const screen = element(r.screen, 'div', 'ar ar-host ar-race')
  const tv = broadcast(screen, c.trackUnits, r)
  const card = paddock(screen)
  const picks = new Map<string, number>()
  let prediction: number | undefined
  let race: ReturnType<typeof heat> | undefined
  let bets: HTMLElement | undefined
  let startTime = 0,
    elapsed = 0,
    lastSent = -Infinity,
    frame = 0
  let closed = false,
    paused = false

  function send(id: string) {
    const horse = picks.get(id)
    const predicting = id === r.genieId
    let ticket: Ticket
    if (horse && race) {
      const runner = race.field[horse - 1]
      const power = race.powers.get(id)!
      const slowdown = slowdownAt(runner, elapsed)
      ticket = {
        horse,
        prediction: predicting ? prediction : undefined,
        nitro: closed ? 0 : power.nitro,
        peels: closed ? 0 : power.peels,
        targets:
          !closed && power.peels
            ? race.field.filter((h) => h.crossed === undefined).map((h) => h.number)
            : [],
        rocket: elapsed < runner.nitroUntil,
        banana: elapsed < runner.bananaUntil,
        cause: slowdown?.cause,
        distance: runner.distance,
        slowed: !!slowdown,
        place: 1 + race.field.filter((other) => standings(other, runner) < 0).length,
      }
    } else {
      ticket = {
        choices: humanHorses,
        predicting,
        prediction: predicting ? prediction : undefined,
        horse,
        picked: picks.size,
        seats: r.players.length,
      }
    }
    r.send(id, ticket)
  }
  function notify() {
    if (!race) card.update(picks.size, r.players.length)
    for (const player of r.players) send(player.id)
  }
  function run(now: number) {
    startTime = now
    race = heat(r, picks)
    card.stop()
    bets = showBets(screen, race.field, prediction!)
    notify()
    lastSent = 0
    tv?.update(race.field, 0, race.times)
    frame = requestAnimationFrame(loop)
  }
  function loop() {
    if (paused || closed || !race) return
    elapsed = r.now() - startTime
    const winner = race.advance(elapsed)
    if (winner) {
      closed = true
      bets?.remove()
      // Score the exact finish even if the browser missed several frames.
      elapsed = race.times[0]
      const finish = finishOrder(race.field, elapsed, c.trackUnits, winner, prediction!)
      tv?.update(race.field, elapsed, race.times, finish)
      notify()
      if (finish.bonus) {
        for (const player of r.players)
          if (player.id !== r.genieId) r.adjustIq(player.id, -5, 'Last place predicted')
      }
      r.result?.(
        winner.name +
          ' won in ' +
          (elapsed / 1000).toFixed(1) +
          's' +
          (finish.bonus ? ' · Last place predicted! Humans lose 5 IQ.' : ''),
      )
      r.finish(winner.genie ? 'genie' : 'humans')
      return
    }
    tv?.update(race.field, elapsed, race.times)
    if (elapsed - lastSent >= 125) {
      notify()
      lastSent = elapsed
    }
    frame = requestAnimationFrame(loop)
  }

  notify()
  return {
    reconnect(id: string) {
      if (!closed && r.players.some((p) => p.id === id)) send(id)
    },
    paused(value: boolean) {
      if (closed || value === paused) return
      paused = value
      tv?.pause?.(paused)
      screen.classList.toggle('ar-frozen', paused)
      cancelAnimationFrame(frame)
      if (!value) {
        notify()
        if (race) frame = requestAnimationFrame(loop)
      }
    },
    input(id: string, message: unknown) {
      if (paused || closed || !record(message)) return
      const now = r.now()
      if (race) {
        if (race.use(id, message, now - startTime)) {
          elapsed = now - startTime
          notify()
        }
        return
      }
      if (picks.has(id) || !r.players.some((p) => p.id === id)) return
      const { horse } = message
      if (typeof horse !== 'number' || !humanHorses.includes(horse)) return
      if (id === r.genieId) prediction = horse
      picks.set(id, id === r.genieId ? genieHorse : horse)
      if (picks.size === r.players.length) run(now)
      else notify()
    },
    stop() {
      closed = true
      cancelAnimationFrame(frame)
      tv?.stop()
      screen.remove()
    },
  }
}

function clearTheRail(owned: number, offering: boolean) {
  const next = offering || owned === 0
  const from = jumpChance(next ? owned : 0)
  const to = jumpChance(next ? owned + 1 : owned)
  const change = from === to ? '100% (max)' : from + '% → ' + to + '%'
  return wish('common', 'jump', ['hurdle'], 'Clear the Rail', 'Jump chance: ' + change + '.')
}

export const horseRace: Game = {
  title: 'Playing the Ponies',
  music: roundTrack('baiana', muffled, 1),
  ready: { sticker: 'silks', hidePreviewSticker: true, butterflies: true },
  wishMarks: { 'Banana Peel': 'peel', 'Top Speed': 'point' },
  countdown: 'skip',
  instructions: 'Humans pick a winner. The Genie rides #2 and predicts last place. First backed horse wins.',
  twists: [
    pick('classic', 'Classic', 'Race the full distance.'),
    pick('sprint', 'Sprint', 'Every stride covers double distance.'),
  ],
  wishes: (side, _twist, { owned, offering } = { owned: [], offering: true }) => [
    side === 'genie'
      ? wish(
          'rare',
          'shock',
          ['hurdle', 'slow'],
          'Shockwave',
          'Smash a hurdle to halve speed within 5 m for 1s. Extra copies add 5 m.',
        )
      : clearTheRail(copies(owned, 'jump'), offering),
    wish('common', 'speed', ['speed'], 'Top Speed', 'Raise your horse’s top speed by 15%.'),
    wish(
      'common',
      'banana',
      ['banana', 'speed'],
      'Banana Boost',
      'Peels give 50% more speed for 1s per copy.',
    ),
    wish(
      'rare',
      'nitro',
      ['speed', 'hurdle'],
      'Nitro Boost',
      'Go 50% faster and break through hurdles for 2s. One charge per copy.',
    ),
    wish(
      'legendary',
      'peel',
      ['banana', 'slow'],
      'Banana Peel',
      'Slow any horse to half speed for 1s. One throw per copy each race.',
    ),
    ...(side === 'genie'
      ? [
          wish(
            'common',
            'hurdles',
            ['hurdle'],
            'More Hurdles',
            'Each copy has an 80% chance to add a hurdle for all horses.',
          ),
        ]
      : []),
  ],
  validate,
  start,
  controller,
}
