import type { Game, Round } from '../../types'
import { penalty } from '../../roundEffects'
import { element, requireValue, validateLoss } from '../shared'
import { createArena } from './match'
import { asset, renderer } from './draw'
import { controller } from './phone'
import './style.css'

function start(round: Round) {
  const arena = createArena(round)
  const { state: s } = arena
  const canvas = element(round.screen, 'canvas', 'thing-canvas')
  canvas.setAttribute('aria-label', 'The Boiler · Find the keycard and escape')
  const draw = renderer(canvas)
  const effects = new Map<number, HTMLAudioElement>()
  let stopped = false,
    paused = false,
    raf = 0,
    lastSent = 0
  function sound(id: number) {
    let clip = effects.get(id)
    if (!clip) {
      clip = new Audio(asset(id + '.mp3'))
      clip.volume = 0.24
      effects.set(id, clip)
    }
    clip.currentTime = 0
    void clip.play().catch(() => {})
  }
  function send(p: typeof s.hero, fast = false) {
    round.send(p.id, arena.frame(p), fast ? 'fast' : 'reliable')
  }
  function advance() {
    if (stopped || paused || s.winner) return
    const until = Math.floor((round.now() * 60) / 1000)
    while (s.tick < until && !s.winner) arena.step()
    for (const id of new Set(s.sounds)) sound(id)
    s.sounds.length = 0
    if (s.winner) {
      const summary =
        s.winner === 'genie'
          ? s.hero.name + ' escaped in ' + (s.tick / 60).toFixed(1) + 's'
          : s.hero.hp
            ? 'Time ran out'
            : 'Zombies caught ' + s.hero.name
      round.result?.(summary)
      round.finish(s.winner, penalty(round, round.options.minigames.thingThing))
    }
  }
  function loop() {
    advance()
    if (stopped || paused || s.winner) return
    if (s.tick - lastSent >= 4) {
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
      else for (const clip of effects.values()) clip.pause()
    },
    stop() {
      stopped = true
      cancelAnimationFrame(raf)
      for (const clip of effects.values()) clip.pause()
      canvas.remove()
    },
  }
}

export const thingThing: Game = {
  title: 'Thing-Thing Arena Classic',
  wheelLabel: 'Arena',
  bestOf: 1,
  instructions: 'Genie, find the keycard and escape. Zombies, touch the Genie to attack.',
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
