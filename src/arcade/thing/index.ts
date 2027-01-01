import type { Game, Round } from '../../types'
import { penalty } from '../../roundEffects'
import { element, requireValue, validateLoss } from '../shared'
import { soundBank } from './audio'
import { createArena, endingTicks } from './match'
import { renderer } from './draw'
import { controller } from './phone'
import './style.css'

function start(round: Round) {
  const arena = createArena(round)
  const { state: s } = arena
  const canvas = element(round.screen, 'canvas', 'thing-canvas')
  canvas.setAttribute('aria-label', 'The Boiler · Find the keycard and escape')
  const draw = renderer(canvas, round.players.find((p) => p.id === round.genieId)?.mask)
  const audio = soundBank()
  let stopped = false,
    paused = false,
    raf = 0,
    lastSent = 0
  function send(p: typeof s.hero, fast = false) {
    round.send(p.id, arena.frame(p), fast ? 'fast' : 'reliable')
  }
  function advance() {
    if (stopped || paused) return
    const until = Math.floor((round.now() * 60) / 1000)
    if (s.tick === 0 && until > 0) audio?.startMusic()
    const playing = !s.winner
    while (s.tick + s.ending < until && s.ending < endingTicks) arena.step()
    for (const id of s.effects.sounds) audio?.play(id)
    s.effects.sounds.length = 0
    if (playing && s.winner) {
      audio?.fadeMusic()
      for (const p of s.seats) send(p)
    }
  }
  function loop() {
    advance()
    if (stopped || paused) return
    if (s.winner && s.ending === endingTicks) {
      const summary =
        s.winner === 'genie'
          ? s.hero.name + ' escaped in ' + (s.tick / 60).toFixed(1) + 's'
          : s.hero.hp
            ? 'Time ran out'
            : 'Zombies caught ' + s.hero.name
      round.result?.(summary)
      round.finish(s.winner, penalty(round, round.options.minigames.thingThing))
      return
    }
    if (!s.winner && s.tick - lastSent >= 4) {
      for (const p of s.seats) send(p, s.tick % 60 >= 4)
      lastSent = s.tick
    }
    draw(s)
    raf = requestAnimationFrame(loop)
  }
  for (const p of s.seats) send(p)
  raf = requestAnimationFrame(loop)
  return {
    input(id: string, data: unknown) {
      if (paused || stopped) return
      advance()
      arena.input(id, data)
    },
    reconnect(id: string) {
      const p = s.seats.find((a) => a.id === id)
      if (p) {
        arena.reset(p)
        send(p)
      }
    },
    paused(value: boolean) {
      if (stopped || paused === value) return
      paused = value
      cancelAnimationFrame(raf)
      for (const p of s.seats) {
        arena.reset(p)
        send(p)
      }
      if (!value) raf = requestAnimationFrame(loop)
      audio?.pause(value)
    },
    stop() {
      stopped = true
      cancelAnimationFrame(raf)
      audio?.stop()
      canvas.remove()
    },
  }
}

export const thingThing: Game = {
  title: 'Thing-Thing Arena Classic',
  wheelLabel: 'Arena',
  bestOf: 1,
  instructions: 'Genie, find the keycard and escape. Zombies, touch the Genie to attack.',
  phoneReady: {
    landscape: true,
    genie: 'Find the keycard and escape.',
    humans: 'Touch the Genie to attack.',
  },
  readyCue: ({ minigames: { thingThing: c } }) =>
    c.durationSeconds + 's · Genie gets +' + c.healthPerExtraHuman + ' HP per zombie above three',
  validate(options) {
    const c = options.minigames.thingThing
    validateLoss('thingThing', c)
    for (const key of [
      'durationSeconds',
      'genieHealth',
      'zombieHealth',
      'contactDamage',
      'contactSeconds',
      'respawnSeconds',
      'healthPack',
    ] as const)
      requireValue('thingThing.' + key, Number.isFinite(c[key]) && c[key] >= 1 / 60)
    for (const key of ['healthPerExtraHuman', 'damagePercentPerStrength'] as const)
      requireValue('thingThing.' + key, Number.isFinite(c[key]) && c[key] >= 0)
  },
  start,
  controller,
}
