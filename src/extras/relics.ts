import type { Options, Player, PlayerState } from '../types'
import type { Relic } from '../bonus'
import type { Services, Saved, CheckAttempt } from './services'
import { check, checkIds, time } from '../checkpoint'
import { adjustStat } from '../players'

type RelicKind = keyof Options['relics']
export type ActiveTask = { id: number; kind: RelicKind; start: number; until: number }
type Task = { owner: Player; kind: RelicKind; due: number; active?: ActiveTask }

export type RelicState = { tasks: Saved<Task>[]; boosts: [string, number[]][] }
export function initialRelics(): RelicState {
  return { tasks: [], boosts: [] }
}
export function validateRelics(
  saved: RelicState,
  players: PlayerState[],
  options: Options,
  ended: boolean,
  attempt: CheckAttempt,
) {
  const ids = players.map((p) => p.id)
  const { tasks } = saved
  const kinds = Object.keys(options.relics)
  for (const p of players) {
    checkIds('relic inventory', p.relicIds, kinds)
    checkIds(
      'relic schedule for ' + p.id,
      tasks.filter((t) => t.owner === p.id).map((t) => t.kind),
      ended ? [] : p.relicIds,
      true,
    )
  }
  for (const task of tasks) {
    check(ids.includes(task.owner) && time(task.due), 'relic task')
    if (task.active) {
      const a = task.active
      check(a.kind === task.kind && time(a.start) && a.start < a.until, 'active relic')
      attempt(a.id, a.until)
    }
  }
  checkIds(
    'boost owners',
    saved.boosts.map(([id]) => id),
    ids,
  )
  for (const [, ends] of saved.boosts)
    check(
      ends.every((end, i) => time(end) && (!i || ends[i - 1] <= end)),
      'boost deadlines',
    )
  if (ended) check(!saved.boosts.length, 'outstanding boosts after victory')
}

export function createRelics(
  { options, players, player, now, random, emit, nextId, notify }: Services,
  saved: RelicState,
) {
  const settings = options.relics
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
  const tasks: Task[] = structuredClone(saved.tasks).map((t) => ({ ...t, owner: player(t.owner) }))
  const boosts = new Map(saved.boosts.map(([id, ends]) => [player(id), [...ends]]))

  // Shift both ends of a task window so elapsed progress survives a showdown or restore.
  function delay(tasks: RelicState['tasks'] | Task[], ms: number) {
    for (const task of tasks) {
      task.due += ms
      if (task.active) {
        task.active.start += ms
        task.active.until += ms
      }
    }
  }
  function checkpoint(frozenMs = 0): RelicState {
    const state = structuredClone<RelicState>({
      tasks: tasks.map((t) => ({ ...t, owner: t.owner.id })),
      boosts: Array.from(boosts, ([p, ends]) => [p.id, ends]),
    })
    delay(state.tasks, frozenMs)
    return state
  }
  function schedule(kind: RelicKind) {
    const [min, max] = settings[kind].intervalSeconds
    return now() + (min + random() * (max - min)) * 1000
  }
  function acquire(owner: Player, id: string) {
    if (!players.includes(owner) || owner.relicIds.includes(id) || !relics.some((r) => r.id === id)) return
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
    if (!active || now() >= active.until) return false
    const min = kind === 'rockTheBaby' ? rock.rockingSeconds * 1000 : cry.ambientSampleMs + cry.holdMs
    if (now() - active.start < min) return false
    resetTask(task)
    if (kind === 'rockTheBaby') {
      adjustStat(owner, emit, 'iq', rock.iqBonus)
      notify(owner, owner.hasOrangeHead ? 'Baby asleep · IQ locked' : `Baby asleep · +${rock.iqBonus} IQ`)
    } else {
      const ends = boosts.get(owner) ?? []
      ends.push(now() + cry.boostSeconds * 1000)
      boosts.set(owner, ends)
      adjustStat(owner, emit, 'strength', cry.strengthBonus)
      notify(owner, `Battle Cry · +${cry.strengthBonus} strength`)
    }
    emit('relic.completed', { playerId: owner.id, relicId: kind })
    return true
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
          id: nextId(),
          kind: task.kind,
          start: time,
          until: time + settings[task.kind].taskWindowSeconds * 1000,
        }
        changed = true
      }
    }
    return changed
  }
  function expireBoosts(time: number) {
    let changed = false
    for (const [owner, ends] of boosts) {
      while (ends.length && ends[0] <= time) {
        ends.shift()
        owner.stats.strength -= cry.strengthBonus
        changed = true
      }
      if (!ends.length) boosts.delete(owner)
    }

    return changed
  }
  function dispose() {
    for (const [owner, ends] of boosts) owner.stats.strength -= ends.length * cry.strengthBonus

    tasks.length = 0
    boosts.clear()
  }
  function view(owner: Player) {
    return {
      tasks: tasks.flatMap((t) => (t.owner === owner && t.active ? [t.active] : [])),
      boostUntil: boosts.get(owner)?.at(-1),
    }
  }
  function submit(owner: Player, id: number) {
    const task = tasks.find((t) => t.owner === owner && t.active?.id === id)
    return task ? complete(task) : false
  }
  return {
    resume: (ms: number) => delay(tasks, ms),
    relics,
    acquire,
    submit,
    tick: updateTasks,
    expireBoosts,
    view,
    checkpoint,
    dispose,
  }
}
