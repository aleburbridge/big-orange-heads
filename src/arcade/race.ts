import './race.css'
import type { Game, Round, Options } from '../types'
import { element, requireValue, record } from './shared'
import { broadcast } from './raceBroadcast'
import { heat, humanHorses, genieHorse, slowdownAt, standings } from './raceField'
import { controller, paddock, type Ticket } from './racePhone'
import { pick } from '../wishes'

function validate(o: Options) {
  const c = o.minigames.horseRace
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
  const tv = broadcast(screen, c.trackUnits, r.roundNumber)
  const card = paddock(screen)
  const picks = new Map<string, number>()
  const deadline = r.options.choices.timeoutSeconds * 1000
  const choices = (id: string) => (id === r.genieId ? [genieHorse] : humanHorses)
  let race: ReturnType<typeof heat> | undefined
  let startTime = 0,
    elapsed = 0,
    seconds = Math.ceil(deadline / 1000),
    lastSent = -Infinity,
    frame = 0
  let closed = false,
    paused = false

  function send(id: string) {
    const horse = picks.get(id)
    let ticket: Ticket
    if (horse && race) {
      const runner = race.field[horse - 1]
      const power = race.powers.get(id)!
      ticket = {
        horse,
        nitro: closed ? 0 : power.nitro,
        targets:
          !closed && power.peel ? race.field.filter((h) => h.crossed === undefined).map((h) => h.number) : [],
        rocket: elapsed < runner.nitroUntil,
        banana: elapsed < runner.bananaUntil,
        cause: slowdownAt(runner, elapsed)?.cause,
        distance: runner.distance,
        slowed: !!slowdownAt(runner, elapsed),
        place: 1 + race.field.filter((other) => standings(other, runner) < 0).length,
      }
    } else {
      ticket = { choices: choices(id), horse, picked: picks.size, seats: r.players.length, seconds }
    }
    r.send(id, ticket)
  }
  function notify() {
    if (!race) card.update(picks.size, r.players.length, seconds)
    for (const player of r.players) send(player.id)
  }
  function run(now: number) {
    startTime = now
    race = heat(r, picks)
    card.stop()
    notify()
    lastSent = 0
    tv?.update(race.field, 0, race.times)
  }
  function loop() {
    if (paused || closed) return
    const now = r.now()
    if (!race && now >= deadline) {
      for (const { id } of r.players) {
        if (picks.has(id)) continue
        const options = choices(id)
        picks.set(id, options.length === 1 ? options[0] : options[Math.floor(r.random() * options.length)])
      }
      run(deadline)
    }
    if (race) {
      elapsed = now - startTime
      const winner = race.advance(elapsed)
      tv?.update(race.field, elapsed, race.times, winner)
      if (winner) closed = true
      if (winner || elapsed - lastSent >= 125) {
        notify()
        lastSent = elapsed
      }
      if (winner) {
        r.result?.(winner.name + ' won in ' + (race.times[0] / 1000).toFixed(1) + 's')
        r.finish(winner.genie ? 'genie' : 'humans')
        return
      }
    } else {
      const remaining = Math.ceil((deadline - now) / 1000)
      if (remaining !== seconds) {
        seconds = remaining
        notify()
      }
    }
    frame = requestAnimationFrame(loop)
  }

  notify()
  frame = requestAnimationFrame(loop)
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
        frame = requestAnimationFrame(loop)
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
      if (picks.has(id) || now >= deadline || !r.players.some((p) => p.id === id)) return
      const { horse } = message
      if (typeof horse !== 'number' || !choices(id).includes(horse)) return
      picks.set(id, horse)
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

export const horseRace: Game = {
  title: 'Playing the Ponies',
  instructions: 'Pick a horse and watch it run. The first picked horse across the line wins.',
  twists: [
    pick('classic', 'Classic', 'Race the full distance.'),
    pick('sprint', 'Sprint', 'Every stride covers double distance.'),
  ],
  wishes: (side) => [
    side === 'genie'
      ? pick('shock', 'Shockwave', 'Smash a hurdle to halve speed within 10 m for 1s. Extra copies add 5 m.')
      : pick('jump', 'Clear the Rail', 'Add 15 percentage points to your horse’s jump chance.'),
    pick('speed', 'Top Speed', 'Raise your horse’s top speed by 15%.'),
    pick('resist', 'Peel Resistance', 'Ignore banana peel slowdowns.'),
    pick('nitro', 'Nitro Boost', 'Fire a blue rocket for 50% more speed for 2s. One charge per copy.'),
    pick('peel', 'Banana Peel', 'Throw one peel per race at any horse. It runs at half speed for 1s.'),
    {
      ...pick(
        'banana',
        'Banana Boost (Rare)',
        'Peels give 50% more speed for 1s per copy, even with resistance.',
      ),
      rare: true,
    },
  ],
  validate,
  start,
  controller,
}
