import type { BonusContext, Bonuses } from '../bonus'
import type { Options, Player } from '../types'
import { record } from '../messages'
import { createPopups, initialPopups, type Offer, type PopupState } from './popups'
export { popupChance } from './popups'

type Notice = { text: string; until: number }
export type BonusView = {
  offer?: Offer
  notice?: Notice
  gold: number
}

export type BonusState = PopupState & { notices: [string, Notice][]; serial: number }
export function initialBonuses(options: Options, time = 0): BonusState {
  return { ...initialPopups(options, time), notices: [], serial: 0 }
}

export function createBonuses(
  context: BonusContext,
  saved = initialBonuses(context.options, context.now()),
): Bonuses & { checkpoint(time?: number): BonusState } {
  const { players, now } = context
  let { serial } = saved
  let done = false
  let showdownAt: number | undefined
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
  const popups = createPopups(services, saved)

  function enterShowdown() {
    if (done || showdownAt !== undefined) return
    showdownAt = now()
    popups.interrupt()
  }
  function leaveShowdown() {
    if (done || showdownAt === undefined) return
    const time = now()
    popups.resume(time - showdownAt)
    showdownAt = undefined
  }
  function checkpoint(time = now()): BonusState {
    const frozenMs = showdownAt === undefined ? 0 : time - showdownAt
    return {
      ...popups.checkpoint(frozenMs),
      serial,
      notices: Array.from(notices, ([p, n]) => [p.id, { ...n }]),
    }
  }
  function tick(inPlay: boolean) {
    if (done) return false
    const time = now()
    let changed = false
    for (const [owner, n] of notices) {
      if (time >= n.until) {
        notices.delete(owner)
        changed = true
      }
    }

    return (showdownAt === undefined && popups.tick(inPlay, time)) || changed
  }
  function input(owner: Player, message: unknown) {
    if (done || showdownAt !== undefined || !record(message) || typeof message.id !== 'number') return false
    return popups.input(owner, message)
  }
  function view(owner: Player): BonusView | undefined {
    if (done || showdownAt !== undefined) return
    const offer = popups.view(owner)
    const notice = notices.get(owner)
    if (!offer && !notice) return
    return { gold: owner.stats.gold, offer, notice }
  }
  function dispose() {
    if (done) return
    done = true
    popups.dispose()
    notices.clear()
  }
  return {
    enterShowdown,
    leaveShowdown,
    popupOwner: popups.popupOwner,
    checkpoint,
    view,
    tick,
    input,
    dispose,
    roundEnded: popups.roundEnded,
    nextGenie: popups.nextGenie,
  }
}
