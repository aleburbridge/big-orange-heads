import type { Options, Player } from '../types'
import type { Services, Saved } from './services'
import { check, count, time } from '../checkpoint'
import { adjustStat, rewardStats } from '../players'
import { createDragons, initialDragons, validateDragons, type DragonState } from './dragons'
import { createWagers, initialWagers, validateWagers, type Prediction, type WagerState } from './wagers'
import {
  answer,
  expired,
  validateChallenge,
  randomKinds,
  startChallenge,
  type Challenge,
  type GameKind,
} from './challenges'

export type Offer = { id: number; until: number } & (
  | { kind: 'dragon' }
  | { kind: 'betNow'; prediction: Prediction; label: string }
  | { kind: GameKind; challenge?: Challenge }
)
type Popup = { owner: Player; offer: Offer }

export type PopupState = DragonState &
  WagerState & {
    popup?: Saved<Popup>
    nextCheck: number
    lastTime: number
    cooldown: number
    playing: boolean
  }

export function initialPopups(options: Options, time: number): PopupState {
  return {
    ...initialWagers(),
    ...initialDragons(),
    nextCheck: options.popups.checkIntervalSeconds * 1000,
    lastTime: time,
    cooldown: 0,
    playing: false,
  }
}
export function validatePopups(
  saved: PopupState,
  ids: string[],
  options: Options,
  ended: boolean,
  serial: number,
  genie: string,
) {
  const { popup } = saved
  check(
    time(saved.cooldown) &&
      time(saved.lastTime) &&
      Number.isFinite(saved.nextCheck) &&
      (ended || saved.playing === false),
    'bonus clock',
  )

  validateDragons(saved, ids, popup?.offer.kind === 'dragon' ? popup.owner : undefined)
  validateWagers(
    saved,
    ids,
    options,
    ended,
    genie,
    popup?.offer.kind === 'betNow' ? popup.offer.prediction : undefined,
  )
  if (popup?.offer.kind === 'betNow') check(popup.offer.prediction, 'bet prediction')
  if (ended) check(!popup, 'outstanding popup after victory')
  if (!popup) return
  const { offer, owner } = popup
  check(ids.includes(owner) && (offer.kind === 'dragon' || randomKinds.includes(offer.kind)), 'popup')
  check(count(offer.id) && offer.id > 0 && offer.id <= serial && time(offer.until), 'bonus attempt')
  if ('challenge' in offer && offer.challenge) validateChallenge(offer.challenge, offer.kind, options.popups)
}

export function popupChance(o: Options, luck: number) {
  const p = o.popups
  const bonus = Math.min(
    p.luckMaxBonusPercent,
    p.luckBonusPercentPerPoint * Math.max(0, luck - o.startingStats.luck),
  )
  return Math.min(1, (p.chancePerPlayerPercent * (1 + bonus / 100)) / 100)
}

export function createPopups(services: Services, saved: PopupState) {
  const { players, options, player, random, emit, notify, now, nextId } = services
  const { popups } = options
  const dragons = createDragons(services, saved)
  const wagers = createWagers(services, saved)
  const pick = <T>(values: T[]) => values[Math.floor(random() * values.length)]
  const interval = popups.checkIntervalSeconds * 1000
  let { nextCheck, lastTime, cooldown, playing } = saved
  let popup: Popup | undefined = saved.popup && {
    ...structuredClone(saved.popup),
    owner: player(saved.popup.owner),
  }

  // Both the next check and any outstanding cooldown count only time outside Bumper Balls 64.
  function shiftedClock(ms: number) {
    return { lastTime: lastTime + ms, cooldown: cooldown > lastTime ? cooldown + ms : cooldown }
  }
  function checkpoint(frozenMs: number): PopupState {
    return {
      ...dragons.checkpoint(),
      ...wagers.checkpoint(),
      popup: popup && { owner: popup.owner.id, offer: structuredClone(popup.offer) },
      nextCheck,
      ...shiftedClock(frozenMs),
      playing,
    }
  }
  function drawOffer(owner: Player): Offer {
    const until = now() + popups.offerSeconds * 1000,
      id = nextId()
    const choices = randomKinds.filter((k) => popups[k].weight > 0)
    let n = random() * choices.reduce((sum, k) => sum + popups[k].weight, 0)
    const kind = choices.find((k) => (n -= popups[k].weight) < 0) ?? choices[choices.length - 1]
    if (kind !== 'betNow') return { id, until, kind }

    return { id, until, kind, ...wagers.predict(owner) }
  }
  function close() {
    if (popup && popup.offer.kind !== 'dragon') {
      cooldown = now() + popups.cooldownSeconds * 1000
      nextCheck = interval
    }
    popup = undefined
    lastTime = now()
  }
  function isExpired(o: Offer, time: number) {
    return 'challenge' in o && o.challenge ? expired(o.challenge, popups, time) : time >= o.until
  }

  function tick(inPlay: boolean, time: number) {
    dragons.update(popup?.offer.kind === 'dragon' ? popup.owner : undefined)
    if (!popup && !playing && !inPlay) nextCheck -= time - lastTime
    playing = inPlay
    lastTime = time
    if (playing) {
      if (!popup) return false
      close()
      return true
    }
    if (popup) {
      const { owner, offer } = popup
      if (!isExpired(offer, time)) return false
      if (offer.kind === 'dragon') dragons.decline(owner)
      if ('challenge' in offer && offer.challenge) notify(owner, 'Time’s up!')
      close()
      return true
    }
    const dragon = dragons.next()
    if (dragon) {
      popup = {
        owner: dragon,
        offer: { kind: 'dragon', id: nextId(), until: time + popups.offerSeconds * 1000 },
      }
      return true
    }
    if (nextCheck > 0 || time < cooldown) return false
    nextCheck = interval
    const candidates = players.filter((p) => random() < popupChance(options, p.stats.luck))
    if (!candidates.length) return false
    const owner = pick(candidates)
    popup = { owner, offer: drawOffer(owner) }
    return true
  }

  function input(owner: Player, message: Record<string, unknown>) {
    if (!popup || owner !== popup.owner || popup.offer.id !== message.id || playing) return false
    const { offer } = popup
    if (isExpired(offer, now())) return false
    if (message.op === 'decline') {
      if (offer.kind === 'dragon') dragons.decline(owner)
      close()
    } else if (offer.kind === 'dragon') {
      if (message.op !== 'buy' || !dragons.buy(owner)) return false
      close()
    } else if (offer.kind === 'betNow') {
      if (message.op !== 'bet' || !wagers.place(owner, offer.prediction, message.value)) return false
      close()
    } else if (message.op === 'start' && !offer.challenge) {
      offer.challenge = startChallenge(offer.kind, popups, now(), random)
    } else if (message.op === 'answer' && offer.challenge) {
      const result = answer(offer.challenge, popups, now(), message.step, message.value)
      if (!result) return false
      if (result === 'progress') return true
      close()
      if (result === 'won') {
        const stat = pick(rewardStats(owner))
        const amount = popups[offer.kind].randomStatBonus
        adjustStat(owner, emit, stat, amount)
        notify(owner, `You won · +${amount} ${stat === 'iq' ? 'IQ' : stat}`)
      } else notify(owner, 'Missed it!')
    } else return false
    return true
  }

  function settle(event: Prediction['event'], targets: string[]) {
    if (popup?.offer.kind === 'betNow' && popup.offer.prediction.event === event) close()
    wagers.settle(event, targets)
  }
  function dispose() {
    popup = undefined
    wagers.dispose()
    dragons.dispose()
  }
  return {
    tick,
    interrupt() {
      if (popup) close()
    },
    resume(ms: number) {
      ;({ lastTime, cooldown } = shiftedClock(ms))
    },
    input,
    checkpoint,
    dispose,
    popupOwner: () => popup?.owner.id,
    view: (owner: Player) => (popup?.owner === owner ? popup.offer : undefined),
    roundEnded: (losers: string[]) => {
      dragons.roundEnded()
      settle('loss', losers)
    },
    nextGenie: (id: string) => settle('genie', [id]),
  }
}
