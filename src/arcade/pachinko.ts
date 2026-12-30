import type { Game, Phone, Round, Options } from '../types'
import { element, photo, bonus, requireValue, validateLoss, record } from './shared'
import { penalty } from '../roundEffects'
import { WIDTH, HEIGHT, GOAL, STEP, layout, launch, step } from './pinball'

import { colors } from '../colors'
export type Score = {
  number: number
  sent: number
  landed: number
  points: number
  last: number
  credit: number
  boost?: string
}

function validate(o: Options) {
  const c = o.minigames.pachinko
  validateLoss('pachinko', c)
  requireValue('pachinko.ballsPerPlayer', Number.isSafeInteger(c.ballsPerPlayer) && c.ballsPerPlayer > 0)
  const pockets = c.pocketPointsLeftToRight
  requireValue('pachinko.pocketPointsLeftToRight', Array.isArray(pockets) && pockets.length > 0)
  pockets.forEach((value, i) =>
    requireValue('pachinko.pocketPointsLeftToRight[' + i + ']', Number.isSafeInteger(value) && value >= 0),
  )
  for (const key of ['geniePointsPerHuman', 'pointsPerStrength'] as const)
    requireValue('pachinko.' + key, Number.isFinite(c[key]) && c[key] >= 0)
}

function ball(parent: HTMLElement, number: number, className: string) {
  const badge = element(parent, 'b', 'ar-ball ' + className, String(number))
  badge.style.backgroundColor = colors[number - 1]
  return badge
}

function start(r: Round) {
  const c = r.options.minigames.pachinko
  const prizes = c.pocketPointsLeftToRight,
    total = c.ballsPerPlayer
  const field = layout(prizes.length)
  const panel = element(r.screen, 'div', 'ar ar-host ar-pachinko')
  const cabinet = element(panel, 'div', 'ar-cabinet')
  const machine = element(cabinet, 'div', 'ar-machine')
  machine.style.aspectRatio = WIDTH + '/' + HEIGHT
  function place(e: HTMLElement, x: number, y: number, size: number) {
    e.style.left = (100 * x) / WIDTH + '%'
    e.style.top = (100 * y) / HEIGHT + '%'
    e.style.width = (100 * size) / WIDTH + '%'
  }
  for (const pin of field.pins) place(element(machine, 'i', 'ar-peg'), pin.x, pin.y, 2 * field.pegRadius)
  const pockets = element(machine, 'div', 'ar-pockets')
  pockets.style.height = (100 * (HEIGHT - GOAL)) / HEIGHT + '%'
  for (const prize of prizes) element(pockets, 'b', '', String(prize))
  const ladder = element(panel, 'div', 'ar-ladder')
  const title = element(ladder, 'div', 'ar-heading')
  element(title, 'b', '', 'High score')
  const remaining = element(title, 'span', 'ar-tag')
  let unsettled = r.players.length * total
  const entries = new Map(
    r.players.map((player, i) => {
      const credit = Math.round(
        (player.id === r.genieId ? (r.players.length - 1) * c.geniePointsPerHuman : 0) +
          Math.max(0, player.stats.strength - r.options.startingStats.strength) * c.pointsPerStrength,
      )
      const state: Score = {
        number: i + 1,
        sent: 0,
        landed: 0,
        points: credit,
        last: 0,
        credit,
        boost: bonus(r, player),
      }
      const row = element(ladder, 'div', 'ar-score')
      ball(row, state.number, '')
      const label = element(row, 'div', 'ar-owner')
      element(label, 'strong', '', player.name)
      const progress = element(label, 'small', '')
      const score = element(row, 'strong', 'ar-points')
      const cursor = ball(machine, state.number, 'ar-cursor')
      cursor.hidden = true
      function update() {
        score.textContent = String(state.points)
        progress.textContent =
          state.landed +
          '/' +
          total +
          ' landed' +
          (state.landed > 0 ? ' · +' + state.last : credit ? ' · +' + credit : '')
        remaining.textContent = unsettled + ' left'
        r.send(player.id, { ...state })
      }
      update()
      const entry = { player, state, update, cursor, aimAt: -1, hideAt: 0 }
      return [player.id, entry] as const
    }),
  )
  type Entry = NonNullable<ReturnType<typeof entries.get>>
  const active = new Set<{
    body: ReturnType<typeof launch>
    item: HTMLElement
    owner: Entry
    turn: number
    first: boolean
  }>()
  let paused = false,
    closed = false,
    frame = 0,
    settledAt = Infinity
  function finish() {
    closed = true
    const players = [...entries.values()]
    const best = Math.max(...players.map((p) => p.state.points))
    const tied = players.filter((p) => p.state.points === best)
    // Multiple leading humans still represent one side of the draw.
    const genie = tied.find((entry) => entry.player.id === r.genieId)
    const human = tied.find((entry) => entry.player.id !== r.genieId)
    const winner = genie && human ? (r.random() < 0.5 ? 'genie' : 'humans') : genie ? 'genie' : 'humans'
    const result =
      genie && human
        ? 'Tied at ' + best + ' · ' + (winner === 'genie' ? 'Genie' : 'Humans') + ' won the coin flip'
        : (tied.length > 1 ? 'Humans tied for first' : tied[0].player.name + ' won') +
          ' with ' +
          best +
          ' points'
    r.result?.(result)
    r.finish(winner, penalty(r, c))
  }
  function tick() {
    if (closed) return
    if (!paused) {
      const now = r.now()
      if (now >= settledAt + 900) return finish()
      for (const entry of entries.values()) if (now >= entry.hideAt) entry.cursor.hidden = true
      for (const shot of active) {
        const { body, owner, item, turn } = shot
        const state = owner.state
        const age = (now - turn) / 1000
        while (body.age + STEP <= age) {
          const pocket = step(body, field)
          if (pocket === undefined) continue
          const points = prizes[pocket]
          state.last =
            state.boost === 'first' && shot.first
              ? 2 * points
              : state.boost === 'floor'
                ? Math.max(points, Math.round(Math.max(...prizes) / 4))
                : points
          state.points += state.last
          state.landed++
          unsettled--
          active.delete(shot)
          item.remove()
          owner.update()
          if (!unsettled) settledAt = now
          break
        }
        if (active.has(shot)) place(item, body.x, body.y, 2 * field.radius)
      }
    }
    frame = requestAnimationFrame(tick)
  }
  tick()
  return {
    paused(value: boolean) {
      paused = value
      if (!value) for (const entry of entries.values()) entry.update()
    },
    reconnect(id: string) {
      entries.get(id)?.update()
    },
    input(id: string, msg: unknown) {
      const entry = entries.get(id)
      if (paused || closed || !entry || !record(msg)) return
      const { x, kind, launchId, at } = msg
      const { state, cursor } = entry
      if (
        typeof x !== 'number' ||
        !Number.isFinite(x) ||
        x < 0 ||
        x > 1 ||
        launchId !== state.sent + 1 ||
        state.sent >= total
      )
        return
      if (kind === 'aim') {
        if (typeof at !== 'number' || !Number.isFinite(at) || at <= entry.aimAt) return
        entry.aimAt = at
        entry.hideAt = r.now() + 1200
        cursor.hidden = false
        place(cursor, x, 24, field.radius * 2)
        return
      }
      if (kind !== 'drop') return
      state.sent++
      cursor.hidden = true
      const body = launch(x, r.random(), r.random())
      const item = ball(machine, state.number, 'ar-falling')
      place(item, body.x, body.y, 2 * field.radius)
      active.add({ body, item, owner: entry, turn: r.now(), first: state.sent === 1 })
      entry.update()
    },
    stop() {
      closed = true
      cancelAnimationFrame(frame)
      active.clear()
      panel.remove()
    },
  }
}

function controller(phone: Phone) {
  const c = phone.options.minigames.pachinko
  const panel = element(phone.root, 'div', 'ar ar-pad')
  panel.hidden = true
  const banner = element(panel, 'div', 'ar-heading')
  const label = element(banner, 'b', '', 'Get ready')
  const score = element(banner, 'span', 'ar-tag', '0 points')
  const pad = element(panel, 'button', 'ar-touch')
  pad.type = 'button'
  pad.ariaLabel = 'Aim with left and right arrows and release with space, or slide then lift'
  const arrow = element(pad, 'span', 'ar-guide')
  photo(arrow, 'coin', 'ar-aim')
  const hint = element(pad, 'span', 'ar-hint', 'Slide to aim')
  const prizes = element(panel, 'div', 'ar-pockets')
  for (const value of c.pocketPointsLeftToRight) element(prizes, 'b', '', String(value))
  const detail = element(panel, 'p', 'ar-note')
  let state: Score | undefined,
    paused = false,
    stopped = false,
    sent = -1
  let pointer = -1,
    x = 0.5,
    lastAim = -Infinity
  const active = () => state && !paused && !stopped && state.sent < c.ballsPerPlayer && state.sent !== sent
  function aim(value: number, force = false) {
    x = Math.max(0, Math.min(1, value))
    arrow.style.left = 100 * x + '%'
    const now = phone.now()
    if (active() && state && (force || now - lastAim >= 40)) {
      phone.send({ kind: 'aim', x, at: now, launchId: state.sent + 1 }, 'fast')
      lastAim = now
    }
  }
  function release() {
    pointer = -1
    if (!active() || !state) return
    sent = state.sent
    hint.textContent = 'Dropped!'
    phone.send({ kind: 'drop', x, launchId: sent + 1 })
  }
  function locate(e: PointerEvent) {
    const rect = pad.getBoundingClientRect()
    return (e.clientX - rect.left) / rect.width
  }
  pad.onpointerdown = (e) => {
    if (!active() || pointer !== -1 || e.button !== 0) return
    pointer = e.pointerId
    pad.setPointerCapture(pointer)
    aim(locate(e), true)
    hint.textContent = 'Lift to drop'
  }
  pad.onpointermove = (e) => {
    if (pointer === e.pointerId) aim(locate(e))
  }
  pad.onpointerup = (e) => {
    if (pointer === e.pointerId) {
      aim(locate(e))
      release()
    }
  }
  pad.onpointercancel = (e) => {
    if (pointer === e.pointerId) {
      pointer = -1
      hint.textContent = 'Slide to aim'
    }
  }
  pad.onkeydown = (e) => {
    if (active() && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      aim(x + (e.key === 'ArrowLeft' ? -0.04 : 0.04), true)
    }
  }
  pad.onclick = (e) => {
    if (e.detail === 0) release()
  }
  return {
    paused(value: boolean) {
      paused = value
      pointer = -1
      sent = -1
    },
    receive(message: unknown) {
      if (stopped || !record(message)) return
      panel.hidden = false
      state = message as Score
      const left = c.ballsPerPlayer - state.sent
      const badge = ball(label, state.number, '')
      label.replaceChildren(badge, left + (left === 1 ? ' ball left' : ' balls left'))
      score.textContent = state.points + ' pts'
      if (pointer === -1)
        hint.textContent = left ? 'Slide to aim' : state.sent === state.landed ? 'All in!' : 'Watch the board'
      pad.disabled = !left
      const perk =
        state.boost === 'first'
          ? 'First ball pays double.'
          : state.boost === 'floor'
            ? 'Minimum ' + Math.round(Math.max(...c.pocketPointsLeftToRight) / 4) + ' per ball.'
            : ''
      detail.textContent =
        (state.landed
          ? 'Last pocket +' + state.last + '. '
          : state.credit
            ? 'Starting bonus +' + state.credit + '. '
            : '') +
        (left ? 'Lift your finger to drop. ' : 'Waiting for other players. ') +
        perk
    },
    stop() {
      stopped = true
      panel.remove()
    },
  }
}

export const pachinko: Game = {
  title: 'Pachinko',
  instructions: 'Slide to aim and lift to drop. The highest individual total wins. Tied leaders draw lots.',
  modifierOptions: () => [
    { id: 'first', label: 'Double your first ball' },
    { id: 'floor', label: 'At least ¼ of top pay per ball' },
  ],
  validate,
  start,
  controller,
}
