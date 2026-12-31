import type { BonusContext, Bonuses } from '../bonus'
import type { Options, Player } from '../types'
import { record } from '../messages'
import { createRelics, initialRelics, type ActiveTask, type RelicState } from './relics'
import { createPopups, initialPopups, type Offer, type PopupState } from './popups'
export { popupChance } from './popups'
export type { ActiveTask } from './relics'

type Notice = { text: string; until: number }
export type BonusView = {
  offer?: Offer
  tasks: ActiveTask[]
  notice?: Notice
  gold: number
  boostUntil?: number
}

// A single clock, attempt sequence and notice per seat span all bonus mechanics.
export type BonusState = RelicState & PopupState & { notices: [string, Notice][]; serial: number }
export function initialBonuses(options: Options, time = 0): BonusState {
  return { ...initialRelics(), ...initialPopups(options, time), notices: [], serial: 0 }
}

export function createBonuses(
  context: BonusContext,
  saved = initialBonuses(context.options, context.now()),
): Bonuses & { checkpoint(frozenMs?: number): BonusState; resumeTasks(ms: number): void } {
  const { players, now } = context
  let { serial } = saved
  let done = false
  function player(id: string) {
    const owner = players.find((p) => p.id === id)
    if (!owner) throw Error('Unknown bonus owner ' + id)
    return owner
  }
  const notices = new Map(saved.notices.map(([id, notice]) => [player(id), { ...notice }]))
  function notify(owner: Player, text: string) {
    notices.set(owner, { text, until: now() + 2600 })
  }

  const services = { ...context, player, notify, nextId: () => ++serial }
  const tasks = createRelics(services, saved)
  const popups = createPopups(services, saved)

  function checkpoint(frozenMs = 0): BonusState {
    return {
      ...tasks.checkpoint(frozenMs),
      ...popups.checkpoint(),
      serial,
      notices: Array.from(notices, ([p, n]) => [p.id, { ...n }]),
    }
  }
  function tick(inPlay: boolean) {
    if (done) return false
    const time = now()
    let changed = tasks.tick(time)
    for (const [owner, n] of notices) {
      if (time >= n.until) {
        notices.delete(owner)
        changed = true
      }
    }

    return popups.tick(inPlay, time) || changed
  }
  function input(owner: Player, message: unknown) {
    if (done || !record(message) || typeof message.id !== 'number') return
    if (message.op === 'complete') tasks.submit(owner, message.id)
    else popups.input(owner, message)
  }
  function view(owner: Player): BonusView | undefined {
    if (done) return
    const { tasks: active, boostUntil } = tasks.view(owner)
    const offer = popups.view(owner)
    const notice = notices.get(owner)
    if (!active.length && !offer && !notice && !boostUntil) return
    return { gold: owner.stats.gold, tasks: active, offer, notice, boostUntil }
  }
  function dispose() {
    if (done) return
    done = true
    tasks.dispose()
    popups.dispose()
    notices.clear()
  }
  return {
    resumeTasks: tasks.resume,
    relics: tasks.relics,
    checkpoint,
    view,
    tick,
    input,
    dispose,
    acquire(owner, id) {
      if (!done) tasks.acquire(owner, id)
    },
    roundEnded: popups.roundEnded,
    nextGenie: popups.nextGenie,
  }
}
