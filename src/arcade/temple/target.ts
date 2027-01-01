import type { Phone } from '../../types'
import { element, setText } from '../shared'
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
    setText(
      status,
      last.finished
        ? 'Race over'
        : last.cooldown
          ? 'Anvil in ' + Math.ceil(last.cooldown) + 's'
          : 'Drop an anvil!',
    )
    const disabled = paused || !!last.cooldown || last.finished
    for (const runner of last.runners) {
      let target = targets.get(runner.id)
      if (!target) {
        const button = element(root, 'button', 'action')
        element(button, 'span', '', runner.name)
        const progress = element(button, 'progress', '')
        progress.max = finish
        progress.value = runner.distance
        button.onclick = () => {
          if (last && !paused && !last.cooldown && !last.finished)
            phone.send({ epoch: last.epoch, seq: ++seq, target: runner.id })
        }
        target = { button, progress }
        targets.set(runner.id, target)
      }
      if (target.progress.value !== runner.distance) target.progress.value = runner.distance
      if (target.button.disabled !== disabled) target.button.disabled = disabled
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
