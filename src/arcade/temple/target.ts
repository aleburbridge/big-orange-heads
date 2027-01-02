import type { Phone } from '../../types'
import { element, setText } from '../shared'
import { finish } from './course'
import { laneNames, type createRace } from './match'

export type TargetFrame = ReturnType<ReturnType<typeof createRace>['genieFrame']>

export function targetController(phone: Phone) {
  const root = element(phone.root, 'section', 'temple-targets paper')
  root.hidden = true
  const status = element(root, 'h2', '')
  status.setAttribute('aria-live', 'polite')
  element(root, 'p', '', 'Pick a lane to drop an anvil on every track.')
  const field = element(root, 'div', 'temple-field')
  const controls = element(root, 'div', 'temple-lanes')
  let last: TargetFrame | undefined,
    seq = 0,
    paused = false
  const buttons = laneNames.map((name, i) => {
    const button = element(controls, 'button', 'action')
    button.type = 'button'
    element(button, 'span', '', name)
    button.onclick = () => {
      if (last && !paused && !last.cooldown && !last.finished)
        phone.send({ epoch: last.epoch, seq: ++seq, lane: i - 1 })
    }
    return button
  })
  const runners = new Map<string, { lane: HTMLElement; progress: HTMLProgressElement }>()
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
    for (const [i, button] of buttons.entries()) {
      if (button.disabled !== disabled) button.disabled = disabled
      button.classList.toggle('dropping', last.dropping === i - 1)
    }
    for (const runner of last.runners) {
      let row = runners.get(runner.id)
      if (!row) {
        const line = element(field, 'div', '')
        element(line, 'strong', '', runner.name)
        const progress = element(line, 'progress', '')
        progress.max = finish
        progress.value = runner.distance
        progress.setAttribute('aria-label', runner.name)
        row = { progress, lane: element(line, 'span', '') }
        runners.set(runner.id, row)
      }
      if (row.progress.value !== runner.distance) row.progress.value = runner.distance
      setText(row.lane, laneNames[runner.lane + 1])
    }
  }
  return {
    receive(data: unknown) {
      const frame = data as TargetFrame
      if (
        last &&
        (frame.epoch < last.epoch ||
          frame.tick < last.tick ||
          (frame.tick === last.tick && frame.cooldown < last.cooldown))
      )
        return
      last = frame
      paint()
    },
    paused(v: boolean) {
      paused = v
      paint()
    },
    stop() {
      last = undefined
      root.remove()
    },
  }
}
