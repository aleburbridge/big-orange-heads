import type { BonusContext, Bonuses, Relic } from '../bonus'
import type { Options, Player, Stat } from '../types'
import { record } from '../messages'
import { answer, expired, randomKinds, startChallenge, type Challenge, type GameKind } from './challenges'

type RelicKind = keyof Options['relics']
export type ActiveTask = { id: number; kind: RelicKind; start: number; until: number }
type Task = { owner: Player; kind: RelicKind; due: number; active?: ActiveTask }
type Prediction = { event: 'loss' | 'genie'; target: string; multiplier: number }
type Wager = Prediction & { owner: Player; amount: number }
type Offer = { id: number; until: number } & (
  | { kind: 'dragon' }
  | { kind: 'betNow'; prediction: Prediction; label: string }
  | { kind: GameKind; challenge?: Challenge }
)
type Popup = { owner: Player; offer: Offer }
type Notice = { text: string; until: number }
export type BonusView = {
  offer?: Offer
  tasks: ActiveTask[]
  notice?: Notice
  gold: number
  boostUntil?: number
}

export function popupChance(o: Options, luck: number) {
  const p = o.popups
  const bonus = Math.min(
    p.luckMaxBonusPercent,
    p.luckBonusPercentPerPoint * Math.max(0, luck - o.startingStats.luck),
  )
  return Math.min(1, (p.chancePerPlayerPercent * (1 + bonus / 100)) / 100)
}

export function createBonuses({ options, players, random, emit, now }: BonusContext): Bonuses {
  const { popups, balance, relics: settings } = options
  const rock = settings.rockTheBaby,
    cry = settings.battleCry
  const relics: Relic[] = [
    {
      id: 'rockTheBaby',
      name: 'Rock the Baby',
      text: `Drag or rock ${rock.minimumCycles} times over ${rock.rockingSeconds}s for +${rock.iqBonus} IQ.`,
    },
    {
      id: 'battleCry',
      name: 'Battle Cry',
      text: `Hold or cheer into your mic for +${cry.strengthBonus} strength for ${cry.boostSeconds}s. Sound stays on this phone.`,
    },
  ]
  const pick = <T>(values: T[]) => values[Math.floor(random() * values.length)]
  const tasks: Task[] = []
  const boosts = new Map<Player, number[]>()
  const notices = new Map<Player, Notice>()
  const dragons = new Set<Player>()
  const declined = new Set<Player>()
  const waitingForDragon = new Set<Player>()
  const wagers = new Set<Wager>()
  const interval = popups.checkIntervalSeconds * 1000
  let nextCheck = interval
  let lastTime = now()
  let cooldown = 0
  let playing = false,
    done = false
  let serial = 0
  let popup: Popup | undefined

  function notify(owner: Player, text: string) {
    notices.set(owner, { text, until: now() + 2600 })
  }
  function schedule(kind: RelicKind) {
    const [min, max] = settings[kind].intervalSeconds
    return now() + (min + random() * (max - min)) * 1000
  }
  function acquire(owner: Player, id: string) {
    if (done || !players.includes(owner) || owner.relicIds.includes(id) || !relics.some((r) => r.id === id))
      return
    const kind = id as RelicKind
    owner.relicIds.push(kind)
    tasks.push({ owner, kind, due: schedule(kind) })
  }
  function resetTask(task: Task) {
    task.active = undefined
    task.due = schedule(task.kind)
  }
  function complete(task: Task) {
    const { owner, kind, active } = task
    if (!active || now() >= active.until) return
    const min = kind === 'rockTheBaby' ? rock.rockingSeconds * 1000 : cry.ambientSampleMs + cry.holdMs
    if (now() - active.start < min) return
    resetTask(task)
    if (kind === 'rockTheBaby') {
      if (!owner.hasOrangeHead) owner.stats.iq += rock.iqBonus
      notify(owner, owner.hasOrangeHead ? 'Baby asleep · IQ locked' : `Baby asleep · +${rock.iqBonus} IQ`)
    } else {
      owner.stats.strength += cry.strengthBonus
      const ends = boosts.get(owner) ?? []
      ends.push(now() + cry.boostSeconds * 1000)
      boosts.set(owner, ends)
      notify(owner, `Battle Cry · +${cry.strengthBonus} strength`)
    }
    emit('relic.completed', { playerId: owner.id, relicId: kind })
  }
  function updateTasks(time: number) {
    let changed = false
    for (const task of tasks) {
      if (task.active) {
        if (time >= task.active.until) {
          resetTask(task)
          changed = true
        }
      } else if (time >= task.due) {
        task.active = {
          id: ++serial,
          kind: task.kind,
          start: time,
          until: time + settings[task.kind].taskWindowSeconds * 1000,
        }
        changed = true
      }
    }
    for (const [owner, ends] of boosts) {
      while (ends.length && ends[0] <= time) {
        ends.shift()
        owner.stats.strength -= cry.strengthBonus
        changed = true
      }
      if (!ends.length) boosts.delete(owner)
    }
    for (const [owner, n] of notices) {
      if (time >= n.until) {
        notices.delete(owner)
        changed = true
      }
    }
    return changed
  }

  function drawOffer(owner: Player): Offer {
    const until = now() + popups.offerSeconds * 1000,
      id = ++serial
    const choices = randomKinds.filter((k) => popups[k].weight > 0)
    let n = random() * choices.reduce((sum, k) => sum + popups[k].weight, 0)
    const kind = choices.find((k) => (n -= popups[k].weight) < 0) ?? choices[choices.length - 1]
    if (kind !== 'betNow') return { id, until, kind }
    const { doubleWeight, tripleWeight } = popups.betNow
    const multiplier = random() * (doubleWeight + tripleWeight) < doubleWeight ? 2 : 3
    const target = pick(players)
    const event = random() < 0.5 ? 'loss' : 'genie'
    const who = target === owner ? 'You' : target.name
    const label = who + (event === 'loss' ? ' will lose the next minigame.' : ' will be Genie next set.')
    return { id, until, kind, label, prediction: { event, target: target.id, multiplier } }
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
  function tick(inPlay: boolean) {
    if (done) return false
    const time = now()
    const changed = updateTasks(time)
    // Preserve the order players crossed the threshold, even during play or
    // another popup. An interrupted purchase goes to the back of the queue.
    for (const p of players) {
      const pending = popup?.offer.kind === 'dragon' && popup.owner === p
      if (!pending && !dragons.has(p) && !declined.has(p) && p.stats.gold >= balance.dragonPriceGold)
        waitingForDragon.add(p)
      else waitingForDragon.delete(p)
    }
    if (!popup && !playing && !inPlay) nextCheck -= time - lastTime
    playing = inPlay
    lastTime = time
    if (playing) {
      if (!popup) return changed
      close()
      return true
    }
    if (popup) {
      const { owner, offer } = popup
      if (!isExpired(offer, time)) return changed
      if (offer.kind === 'dragon') declined.add(owner)
      if ('challenge' in offer && offer.challenge) notify(owner, 'Time’s up!')
      close()
      return true
    }
    const dragon = waitingForDragon.values().next().value
    if (dragon) {
      waitingForDragon.delete(dragon)
      popup = {
        owner: dragon,
        offer: { kind: 'dragon', id: ++serial, until: time + popups.offerSeconds * 1000 },
      }
      return true
    }
    if (nextCheck > 0 || time < cooldown) return changed
    nextCheck = interval
    const candidates = players.filter((p) => random() < popupChance(options, p.stats.luck))
    if (!candidates.length) return changed
    const owner = pick(candidates)
    popup = { owner, offer: drawOffer(owner) }
    return true
  }
  function input(owner: Player, message: unknown) {
    if (done || !record(message) || typeof message.id !== 'number') return
    if (message.op === 'complete') {
      const task = tasks.find((t) => t.owner === owner && t.active?.id === message.id)
      if (task) complete(task)
      return
    }
    if (!popup || owner !== popup.owner || popup.offer.id !== message.id || playing) return
    const { offer } = popup
    if (isExpired(offer, now())) return
    if (message.op === 'decline') {
      if (offer.kind === 'dragon') declined.add(owner)
      close()
    } else if (offer.kind === 'dragon') {
      if (message.op !== 'buy' || dragons.has(owner) || owner.stats.gold < balance.dragonPriceGold) return
      dragons.add(owner)
      owner.stats.gold -= balance.dragonPriceGold
      owner.stats.strength += balance.dragonStrengthBonus
      notify(owner, `Dragon hired · +${balance.dragonStrengthBonus} strength`)
      close()
    } else if (offer.kind === 'betNow') {
      const amount = message.value
      if (
        message.op !== 'bet' ||
        typeof amount !== 'number' ||
        !Number.isSafeInteger(amount) ||
        amount <= 0 ||
        amount > owner.stats.gold ||
        amount % popups.betNow.wagerStepGold !== 0
      )
        return
      owner.stats.gold -= amount
      wagers.add({ ...offer.prediction, owner, amount })
      notify(owner, `Bet placed · ${amount} gold`)
      close()
    } else if (message.op === 'start' && !offer.challenge) {
      offer.challenge = startChallenge(offer.kind, popups, now(), random)
    } else if (message.op === 'answer' && offer.challenge) {
      const result = answer(offer.challenge, popups, now(), message.step, message.value)
      if (!result) return
      close()
      if (result === 'won') {
        const stats = Object.keys(options.startingStats) as Stat[]
        const stat = pick(stats.filter((s) => s !== 'iq' || !owner.hasOrangeHead))
        const amount = popups[offer.kind].randomStatBonus
        owner.stats[stat] += amount
        notify(owner, `You won · +${amount} ${stat === 'iq' ? 'IQ' : stat}`)
      } else notify(owner, 'Missed it!')
    }
  }

  function settle(event: Prediction['event'], targets: string[]) {
    if (popup?.offer.kind === 'betNow' && popup.offer.prediction.event === event) close()
    for (const wager of wagers) {
      if (wager.event !== event) continue
      wagers.delete(wager)
      const { owner, target, amount, multiplier } = wager
      if (targets.includes(target)) {
        owner.stats.gold += amount * multiplier
        notify(owner, `Bet won · ${amount * multiplier} gold paid`)
      } else notify(owner, `Bet lost · ${amount} gold`)
    }
  }
  function view(owner: Player): BonusView | undefined {
    if (done) return
    const active = tasks.flatMap((t) => (t.owner === owner && t.active ? [t.active] : []))
    const offer = popup?.owner === owner ? popup.offer : undefined
    const notice = notices.get(owner)
    const boostUntil = boosts.get(owner)?.at(-1)
    if (!active.length && !offer && !notice && !boostUntil) return
    return { gold: owner.stats.gold, tasks: active, offer, notice, boostUntil }
  }
  function dispose() {
    if (done) return
    done = true
    for (const [owner, ends] of boosts) owner.stats.strength -= ends.length * cry.strengthBonus
    for (const { owner, amount } of wagers) owner.stats.gold += amount
    tasks.length = 0
    popup = undefined
    boosts.clear()
    wagers.clear()
    notices.clear()
    declined.clear()
    waitingForDragon.clear()
    dragons.clear()
  }
  return {
    relics,
    view,
    tick,
    input,
    dispose,
    acquire,
    roundEnded: (losers) => {
      declined.clear()
      settle('loss', losers)
    },
    nextGenie: (id) => settle('genie', [id]),
  }
}
