import type { Phone } from '../../types'
import { element } from '../shared'
import { finish } from './course'
import type { createRace } from './match'
export type TargetFrame = ReturnType<ReturnType<typeof createRace>['genieFrame']>

export function targetController(phone: Phone) {
  const root = element(phone.root, 'section', 'temple-targets paper')
  root.hidden = true
  const status = element(root, 'h2', '')
  element(root, 'p', '', 'Pick a runner to drop an anvil on their lane.')
  let last: TargetFrame | undefined,
    seq = 0,
    paused = false
  const targets = new Map<string, { button: HTMLButtonElement; progress: HTMLProgressElement }>()
  function paint() {
    if (!last) return
    root.hidden = false
    status.textContent = last.finished
      ? 'Race over'
      : last.cooldown
        ? 'Anvil in ' + Math.ceil(last.cooldown) + 's'
        : 'Drop an anvil!'
    for (const runner of last.runners) {
      let target = targets.get(runner.id)
      if (!target) {
        const button = element(root, 'button', 'action')
        element(button, 'span', '', runner.name)
        const progress = element(button, 'progress', '')
        progress.max = finish
        button.onclick = () => {
          if (last && !paused && !last.cooldown && !last.finished)
            phone.send({ epoch: last.epoch, seq: ++seq, target: runner.id })
        }
        target = { button, progress }
        targets.set(runner.id, target)
      }
      target.progress.value = runner.distance
      target.button.disabled = paused || !!last.cooldown || last.finished
    }
  }
  return {
    receive(data: unknown) {
      const frame = data as TargetFrame
      if (last && (frame.epoch < last.epoch || frame.tick < last.tick)) return
      last = frame
      paint()
    },
    paused(v: boolean) {
      paused = v
      paint()
    },
    stop() {
      root.remove()
    },
  }
}
