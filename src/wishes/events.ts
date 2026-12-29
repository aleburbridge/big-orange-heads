import type { Emit, On } from '../types'

export type Bus = { on: On; emit: Emit }

/** One synchronous queue per game. Events raised by a listener wait their turn. */
export function createBus(): Bus {
  type Entry = { receive: (value: unknown) => void; label: string }
  const listeners = new Map<string, Set<Entry>>()
  const queue: { name: string; data: unknown }[] = []
  let serial = 0

  const on: On = (name, listener) => {
    const group = listeners.get(name) ?? new Set<Entry>()
    listeners.set(name, group)
    const entry = {
      receive: listener as Entry['receive'],
      label: (listener.name || 'listener') + '#' + ++serial,
    }
    group.add(entry)
    return () => {
      if (group.delete(entry) && !group.size) listeners.delete(name)
    }
  }

  const emit: Emit = (name, data) => {
    queue.push({ name, data })
    if (queue.length > 1) return
    const recent: string[] = []
    try {
      for (let index = 0; index < queue.length; index++) {
        const event = queue[index]
        if (import.meta.env.DEV && index >= 10000) {
          throw new Error('Runaway event chain at ' + event.name + ' after ' + recent.join(' → '))
        }
        const group = listeners.get(event.name)
        if (!group) continue
        for (const entry of [...group]) {
          if (!group.has(entry)) continue
          if (import.meta.env.DEV) {
            recent.push(event.name + '/' + entry.label)
            if (recent.length > 12) recent.shift()
          }
          entry.receive(event.data)
        }
      }
    } finally {
      queue.length = 0
    }
  }
  return { on, emit }
}
