import type { Emit } from './events'
import { berryPhysics } from './berries'
import { arenaFor } from './maps'
import { accept, moveQueen, land, motion, resetInput, run, flyWorker, travel, type Actor } from './motion'
import {
  across,
  contact,
  halfHeight,
  halfWidth,
  hz,
  pull,
  queenHeight,
  visible,
  warriorHeight,
  workerHeight,
} from './physics'
import type { Character, Field, Setup } from './types'
import { build, respawnTicks, twistRules } from './wishes'

export { hz } from './physics'
export type { Cue } from './events'

export function createMatch(round: Setup, audio?: Emit) {
  // A failed playback callback must never interrupt a partially resolved tick.
  const emit: Emit | undefined =
    audio &&
    ((cue) => {
      try {
        audio?.(cue)
      } catch {
        audio = undefined
      }
    })
  const count = round.players.length
  const arena = arenaFor(count)
  const rules = twistRules(round.twist)
  const downTime = respawnTicks(count, hz)
  let worker = 0
  const actors = round.players.map(({ id, name, wishIds, mask }, index) => {
    const genie = id === round.genieId
    const perks = build(genie, wishIds)
    const winged = perks.flight > 0
    const canFly = genie ? !rules.grounded : winged
    const spawn = { ...(genie ? arena.queen : arena.workers[worker++]) }
    if (genie) {
      // Leave room for the enlarged body above the hive ledge.
      const ledge = arena.hive.y + arena.hive.h - (queenHeight * perks.size) / 2
      spawn.y = rules.grounded ? ledge : Math.min(spawn.y, ledge)
    } else {
      // Keep both body sizes and Fun Size variants standing on the ledge.
      spawn.y += (workerHeight - (winged ? warriorHeight : workerHeight) * perks.size) / 2
    }
    return motion(
      {
        ...spawn,
        id,
        name,
        index,
        genie,
        mask: genie ? mask : undefined,
        vx: 0,
        vy: 0,
        facing: spawn.x <= arena.width / 2 ? 1 : -1,
        grounded: !genie || rules.grounded,
        carrying: false,
        size: perks.size,
        out: 0,
        protection: 0,
        dash: 0,
        dashX: 0,
        dashY: 0,
        capacity: perks.charges,
        charges: perks.charges,
        cooldown: 0,
        winged,
        flight: winged ? 1 : 0,
        epoch: 1,
      },
      spawn,
      perks,
      canFly,
    )
  })
  const queen = actors.find((a) => a.p.genie)!
  const workers = actors.filter((a) => !a.p.genie)
  const q = queen.p
  const dashTime = Math.round(0.3 * hz * queen.perks.distance)
  const dashCooldown = Math.max(1, Math.round(0.3 * hz * queen.perks.cooldown * rules.cooldown))
  const bombCount = queen.perks.bombs + rules.bombs
  let dropped = 0
  const state: Field = {
    arena,
    tick: 0,
    goal: round.options.minigames.geen.berryGoals[count - 3],
    filled: [],
    get score() {
      return this.filled.length
    },
    players: actors.map((a) => a.p),
    berries: arena.berries.map((b) => ({ ...b, vx: 0, vy: 0 })),
    bombs: [],
    blasts: [],
  }
  const berries = berryPhysics(state, actors, queen, round, rules, emit)

  function input(id: string, data: unknown) {
    const actor = actors.find((a) => a.p.id === id)
    if (actor && !state.winner) accept(actor, data)
  }

  function reset(p: Character) {
    if (!state.winner) resetInput(actors[p.index])
  }

  let firstDeaths: string[] | undefined = []
  function die(a: Actor) {
    const { p, perks } = a
    if (p.carrying) berries.release(a)
    p.out = downTime
    p.vx = p.vy = p.cooldown = a.glance = a.coyote = 0
    a.jumping = -1
    resetInput(a)
    round.adjustIq(p.id, -5 - perks.deathCost - queen.perks.deathCost, 'Worker down')
    firstDeaths?.push(p.id)
    emit?.('death')
  }

  function confront(a: Actor) {
    const { p } = a
    if (p.out || p.protection) return
    const dx = across(p.x - q.x, arena.width),
      dy = p.y - q.y
    const rx = p.winged ? halfWidth(p) : (0.757 * p.size) / 2
    const ry = p.winged ? halfHeight(p) : 0.6 * p.size
    const overlapX = halfWidth(q) + rx - Math.abs(dx)
    const overlapY = halfHeight(q) + ry - Math.abs(dy)
    const body = overlapX >= 0 && overlapY >= 0
    if (q.dash) {
      const tip = { x: q.x + 0.6 * q.size * q.dashX, y: q.y + 0.6 * q.size * q.dashY }
      if ((body || contact(arena, tip, 0.34 * q.size, p, rx, ry)) && visible(arena, q, p)) die(a)
    } else if (body && !a.glance && !queen.glance && visible(arena, q, p)) {
      // Ordinary contact only bumps opponents. Separate side hits and
      // exchange vertical speed on head bounces.
      if (overlapX < overlapY && dx * (p.vx - q.vx) < 0) {
        p.vx = Math.sign(dx) * 10
        q.vx = -p.vx
        a.glance = queen.glance = 21
        emit?.('glance')
      } else if (overlapY <= overlapX && dy * (p.vy - q.vy) < 0) {
        const vy = q.vy
        q.vy = p.vy
        p.vy = vy
        emit?.('glance')
      }
    }
  }

  function dropBombs(elapsed: number) {
    while (dropped < bombCount && Math.floor((dropped * dashTime) / bombCount) <= elapsed) {
      berries.bomb(q, dropped < queen.perks.bombs)
      dropped++
    }
  }

  function endDash() {
    // A wall or berry hit can shorten the dash, never the promised bomb count.
    dropBombs(dashTime)
    dropped = 0
    if (!queen.glance) q.vx = q.vy = 0
    q.dash = q.dashX = q.dashY = 0
    if (!q.cooldown) q.cooldown = dashCooldown
    berries.endDash()
  }

  function step() {
    if (state.winner) return
    state.tick++
    for (const a of actors) {
      const { p } = a
      if (p.out) {
        if (--p.out) continue
        Object.assign(p, a.spawn)
        p.grounded = true
        if (p.winged) p.flight = 1
        p.protection = Math.round(2.2 * hz)
        resetInput(a)
        emit?.('respawn')
      } else if (p.protection) p.protection--
      if (p.cooldown && --p.cooldown === 0 && p.genie) {
        // The active dash starts its own recovery only when it ends.
        p.charges++
        if (p.charges + Number(!!p.dash) < p.capacity) p.cooldown = dashCooldown
      }
      if (a.glance) a.glance--
      if (p.genie) moveQueen(a, rules.gravity, dashTime, emit)
      else {
        if (p.winged) flyWorker(a, rules.gravity, emit)
        else run(a, rules.gravity, emit)
        if (queen.perks.orbit) pull(arena, q, p, queen.perks.orbit)
        if (a.stick.throw) {
          berries.release(a, a.stick.throw)
          a.stick.throw = 0
        }
      }
    }
    berries.begin()
    if (state.score >= state.goal) {
      state.winner = 'humans'
      return
    }
    if (q.dash) dropBombs(dashTime - q.dash)
    // Split relative motion into short segments for players and projectiles.
    // Acceleration, timers and action edges advance exactly once per host tick.
    // A kick can start partway through the tick.
    let speed = berries.speedLimit
    for (const p of state.players) speed = Math.max(speed, Math.abs(p.vx), Math.abs(p.vy))
    const parts = Math.ceil(speed / (hz * 0.125))
    for (let part = 0; part < parts; part++) {
      let stopped = false
      for (const a of actors)
        if (!a.p.out) {
          const hit = travel(a, arena, 1 / (hz * parts))
          if (a.p.genie && (hit.wall || hit.vertical)) stopped = true
        }
      const hits = berries.advance(1 / (hz * parts))
      // All hive contacts in this slice resolve before sword contacts.
      if (state.score >= state.goal) {
        state.winner = 'humans'
        return
      }
      if (q.dash && queen.glance) endDash()
      for (const a of hits) die(a)
      for (const a of workers) confront(a)
      if (firstDeaths?.length) {
        const index = firstDeaths.length === 1 ? 0 : Math.floor(round.random() * firstDeaths.length)
        round.adjustIq(firstDeaths[index], -10, 'First to die')
        firstDeaths = undefined
      }
      if (workers.every((a) => a.p.out)) {
        state.winner = 'genie'
        return
      }
      if (q.dash && stopped) endDash()
    }
    for (const a of actors) if (!a.p.out) land(a, arena, emit)
    if (q.dash > 0 && --q.dash === 0) endDash()
  }
  return { state, step, input, reset }
}
