import { berryPhysics } from './berries'
import { arenaFor } from './maps'
import { accept, fly, land, motion, resetInput, run, travel, type Actor } from './motion'
import { across, contact, halfHeight, halfWidth, hz, visible, workerHeight } from './physics'
import type { Character, Field, Setup } from './types'
import { build, respawnTicks, twistRules } from './wishes'

export { hz } from './physics'

export function createMatch(round: Setup) {
  const count = round.players.length
  const arena = arenaFor(count)
  const rules = twistRules(round.twist)
  const downTime = respawnTicks(count, hz)
  let worker = 0
  const actors = round.players.map(({ id, name, wishIds, mask }, index) => {
    const genie = id === round.genieId
    const perks = build(genie, wishIds)
    const spawn = { ...(genie ? arena.queen : arena.workers[worker++]) }
    if (!genie) {
      // The map gives a full-size centre. Keep smaller Workers' feet on the ledge.
      spawn.y += (workerHeight * (1 - perks.size)) / 2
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
        grounded: !genie,
        carrying: false,
        size: perks.size,
        out: 0,
        protection: 0,
        dash: 0,
        dashX: 0,
        dashY: 0,
        cooldown: 0,
        flight: 1,
        epoch: 1,
      },
      spawn,
      perks,
    )
  })
  const queen = actors.find((a) => a.p.genie)!
  const workers = actors.filter((a) => !a.p.genie)
  const q = queen.p
  const dashTime = Math.round(0.3 * hz * queen.perks.distance)
  const dashCooldown = Math.max(1, Math.round(0.3 * hz * queen.perks.cooldown * rules.cooldown))
  const flightTime = Math.round(3 * hz * queen.perks.flight)
  const bombCount = queen.perks.bombs + rules.bombs
  let dropped = 0
  const state: Field = {
    arena,
    tick: 0,
    goal: round.options.minigames.geen.berryGoals[count - 3],
    score: 0,
    players: actors.map((a) => a.p),
    berries: arena.berries.map((b) => ({ ...b, vx: 0, vy: 0 })),
    bombs: [],
    blasts: [],
  }
  const berries = berryPhysics(state, actors, round, rules)

  function input(id: string, data: unknown) {
    const actor = actors.find((a) => a.p.id === id)
    if (actor && !state.winner) accept(actor, data)
  }

  function reset(p: Character) {
    if (!state.winner) resetInput(actors[p.index])
  }

  function die(a: Actor) {
    const { p, perks } = a
    if (p.carrying) berries.release(a)
    p.out = downTime
    p.vx = p.vy = p.cooldown = a.glance = a.coyote = 0
    a.jumping = -1
    resetInput(a)
    if (perks.deathCost) round.adjustIq(p.id, -perks.deathCost)
  }

  function confront(a: Actor) {
    const { p } = a
    if (p.out || p.protection) return
    const dx = across(p.x - q.x, arena.width),
      dy = p.y - q.y
    const overlapX = halfWidth(q) + (0.757 * p.size) / 2 - Math.abs(dx)
    const overlapY = halfHeight(q) + 0.6 * p.size - Math.abs(dy)
    const body = overlapX >= 0 && overlapY >= 0
    if (q.dash) {
      const tip = { x: q.x + 0.6 * q.dashX, y: q.y + 0.6 * q.dashY }
      if ((body || contact(arena, tip, 0.34, p, (0.757 * p.size) / 2, 0.6 * p.size)) && visible(arena, q, p))
        die(a)
    } else if (body && !a.glance && !queen.glance && visible(arena, q, p)) {
      // Ordinary contact only bumps opponents. Separate side hits and
      // exchange vertical speed on head bounces.
      if (overlapX < overlapY && dx * (p.vx - q.vx) < 0) {
        p.vx = Math.sign(dx) * 10
        q.vx = -p.vx
        a.glance = queen.glance = 21
      } else if (overlapY <= overlapX && dy * (p.vy - q.vy) < 0) {
        const vy = q.vy
        q.vy = p.vy
        p.vy = vy
      }
    }
  }

  function dropBombs(elapsed: number) {
    while (dropped < bombCount && Math.floor((dropped * dashTime) / bombCount) <= elapsed) {
      berries.bomb(q)
      dropped++
    }
  }

  function endDash() {
    // A wall or thrown berry can shorten the dash, never the promised bomb count.
    dropBombs(dashTime)
    dropped = 0
    if (!queen.glance) q.vx = q.vy = 0
    q.dash = q.dashX = q.dashY = 0
    q.cooldown = dashCooldown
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
        p.protection = Math.round(2.2 * hz)
        resetInput(a)
      } else if (p.protection) p.protection--
      if (p.cooldown) p.cooldown--
      if (a.glance) a.glance--
      if (p.genie) fly(a, rules.gravity, dashTime)
      else {
        run(a, rules.gravity)
        if (a.stick.throw) {
          berries.release(a, a.stick.throw)
          a.stick.throw = 0
        }
      }
    }
    berries.begin()
    if (q.dash) dropBombs(dashTime - q.dash)
    // Split relative motion into short segments for players and projectiles.
    // Acceleration, timers and action edges advance exactly once per host tick.
    let speed = 20
    for (const p of state.players) speed = Math.max(speed, Math.abs(p.vx), Math.abs(p.vy))
    const parts = Math.ceil(speed / (hz * 0.125))
    for (let part = 0; part < parts; part++) {
      let stopped = false
      for (const a of actors)
        if (!a.p.out) {
          const hit = travel(a, arena, 1 / (hz * parts))
          if (a.p.genie && (hit.wall || hit.vertical)) stopped = true
        }
      berries.advance(1 / (hz * parts))
      // All hive contacts in this slice resolve before sword contacts.
      if (state.score >= state.goal) {
        state.winner = 'humans'
        return
      }
      if (q.dash && queen.glance) endDash()
      for (const a of workers) confront(a)
      if (workers.every((a) => a.p.out)) {
        state.winner = 'genie'
        return
      }
      if (q.dash && stopped) endDash()
    }
    for (const a of actors) if (!a.p.out) land(a, arena)
    q.flight = q.grounded ? 1 : Math.max(0, Math.round(q.flight * flightTime) - 1) / flightTime
    if (q.dash > 0 && --q.dash === 0) endDash()
  }
  return { state, step, input, reset }
}
