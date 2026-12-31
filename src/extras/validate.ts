import type { Options, PlayerState } from '../types'
import type { Phase } from '../messages'
import { check, checkIds, count, time } from '../checkpoint'
import type { BonusState } from './host'
import { bubbleCells, games, gestures, randomKinds } from './challenges'
import { validateRelics } from './relics'
import { validatePopups } from './popups'

export function validateBonusState(
  saved: BonusState,
  players: PlayerState[],
  options: Options,
  phase: Phase,
  genie: string,
) {
  const ended = phase === 'victory'
  if (phase === 'showdownReady') check(!saved.popup, 'outstanding popup during showdown')
  const ids = players.map((p) => p.id)

  check(count(saved.serial), 'bonus serial')
  const attempts = new Set<number>()
  function attempt(id: number, until: number) {
    check(count(id) && id > 0 && id <= saved.serial && !attempts.has(id) && time(until), 'bonus attempt')
    attempts.add(id)
  }
  checkIds(
    'notice owners',
    saved.notices.map(([id]) => id),
    ids,
  )
  for (const [, notice] of saved.notices) check(time(notice.until), 'notice deadline')

  validateRelics(saved, players, options, ended, attempt)
  validatePopups(saved, ids, options, ended, attempt, genie)
}

export function validateBonuses(o: Options) {
  const check = (key: string, ok: boolean) => {
    if (!ok) throw Error('Invalid option ' + key)
  }
  function number(key: string, n: number, max = Number.MAX_SAFE_INTEGER, zero = false, integer = false) {
    check(
      key,
      Number.isFinite(n) && (zero ? n >= 0 : n > 0) && n <= max && (!integer || Number.isSafeInteger(n)),
    )
  }
  const whole = (key: string, n: number, max?: number) => number(key, n, max, false, true)
  const atLeastZero = (key: string, n: number, max?: number) => number(key, n, max, true)
  whole('balance.dragonPriceGold', o.balance?.dragonPriceGold)
  whole('balance.dragonStrengthBonus', o.balance?.dragonStrengthBonus)
  for (const key of ['rockTheBaby', 'battleCry'] as const) {
    const values = o.relics?.[key]
    const range = values?.intervalSeconds
    const path = 'relics.' + key + '.intervalSeconds'
    check(path, Array.isArray(range) && range.length === 2)
    atLeastZero(path + '[0]', range[0])
    atLeastZero(path + '[1]', range[1])
    check(path, range[1] >= range[0])
    number('relics.' + key + '.taskWindowSeconds', values?.taskWindowSeconds)
  }
  const { rockTheBaby: r, battleCry: c } = o.relics
  number('relics.rockTheBaby.rockingSeconds', r.rockingSeconds, r.taskWindowSeconds)
  check('relics.rockTheBaby.rockingSeconds', r.rockingSeconds < r.taskWindowSeconds)
  whole('relics.rockTheBaby.minimumCycles', r.minimumCycles)
  number('relics.rockTheBaby.minimumTiltDegrees', r.minimumTiltDegrees, 90)
  whole('relics.rockTheBaby.iqBonus', r.iqBonus)
  number('relics.battleCry.ambientSampleMs', c.ambientSampleMs, c.taskWindowSeconds * 1000)
  number('relics.battleCry.aboveAmbientDb', c.aboveAmbientDb)
  number('relics.battleCry.holdMs', c.holdMs)
  check('relics.battleCry.holdMs', c.ambientSampleMs + c.holdMs < c.taskWindowSeconds * 1000)
  whole('relics.battleCry.strengthBonus', c.strengthBonus)
  number('relics.battleCry.boostSeconds', c.boostSeconds)
  const p = o.popups
  number('popups.offerSeconds', p?.offerSeconds)
  number('popups.checkIntervalSeconds', p.checkIntervalSeconds)
  atLeastZero('popups.cooldownSeconds', p.cooldownSeconds)
  atLeastZero('popups.chancePerPlayerPercent', p.chancePerPlayerPercent, 100)
  atLeastZero('popups.luckBonusPercentPerPoint', p.luckBonusPercentPerPoint)
  atLeastZero('popups.luckMaxBonusPercent', p.luckMaxBonusPercent)
  for (const kind of randomKinds) atLeastZero('popups.' + kind + '.weight', p[kind]?.weight)
  check(
    'popups.' + randomKinds[0] + '.weight',
    randomKinds.some((kind) => p[kind].weight > 0),
  )
  for (const kind of games) whole('popups.' + kind + '.randomStatBonus', p[kind].randomStatBonus)
  const { betNow: t, simonSays: s, bopIt: b, confusingColorTap: f, popAllTheBubbles: a } = p
  whole('popups.betNow.wagerStepGold', t.wagerStepGold)
  atLeastZero('popups.betNow.doubleWeight', t.doubleWeight)
  atLeastZero('popups.betNow.tripleWeight', t.tripleWeight)
  check('popups.betNow.doubleWeight', t.doubleWeight + t.tripleWeight > 0)
  whole('popups.simonSays.sequenceLength', s.sequenceLength, 128)
  number('popups.simonSays.cueMs', s.cueMs)
  number('popups.simonSays.gapMs', s.gapMs)
  check('popups.simonSays.cueMs', s.cueMs + s.gapMs >= 1000 / 3)
  number('popups.simonSays.responseSeconds', s.responseSeconds)
  whole('popups.bopIt.actionCount', b.actionCount, gestures.length)
  number('popups.bopIt.secondsPerAction', b.secondsPerAction)
  number('popups.bopIt.swipeDistancePx', b.swipeDistancePx)
  number('popups.confusingColorTap.responseSeconds', f.responseSeconds)
  whole('popups.popAllTheBubbles.count', a.count, 256)
  number('popups.popAllTheBubbles.spawnIntervalMs', a.spawnIntervalMs)
  number('popups.popAllTheBubbles.lifetimeSeconds', a.lifetimeSeconds)
  check(
    'popups.popAllTheBubbles.spawnIntervalMs',
    a.count <= bubbleCells || a.spawnIntervalMs * bubbleCells >= a.lifetimeSeconds * 1000,
  )
}
