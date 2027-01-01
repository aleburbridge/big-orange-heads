import { arsenal, gunCost, modesFor } from './arsenal'
import type { Phone } from '../../types'
import { element } from '../shared'
import type { Frame } from './match'
import { clamp } from './rules'

function instruction(f: Frame) {
  if (f.winner) return f.winner === 'genie' ? 'Genie wins' : 'Humans win'
  if (!f.hp) return 'You’re out'
  if (f.cue) return f.cue
  if (!f.genie) {
    if (f.insured) return 'Unlimited · ' + f.insured + 's'
    if (f.chamber) return f.chamber === 'armed' ? 'Double damage' : 'Jump for ×2'
    if (f.loan) return 'Double-tap Shoot · 20 IQ'
    if (f.spending) return 'Firing with IQ'
    if (f.hover) return 'Hovering'
    if (f.cannon) return 'Move to fire!'
    if (f.bank) return f.bank + ' rounds banked'
    if (f.echo) return (f.echo === 'locked' ? 'Laser' : f.echo === 'slam' ? 'Slam' : 'Wave') + ' ready!'

    if (f.stuck) return 'Goo! Move to jump'
    if (f.burning) return 'On fire!'
    return f.dash ? 'Double-tap to dash' : 'Hold Shoot to fire'
  }
  if (f.error) return f.error
  if (f.ready) return f.action === 'goo' ? 'Release goo' : 'Release laser'
  switch (f.action) {
    case 'special':
      return 'Release to cast'
    case 'sweeping':
      return 'Drag to sweep'
    case 'locked':
      return 'Locked'
    case 'goo':
    case 'blast':
      return 'Hold to aim'
    case 'gun':
      return 'Drag to steer'
    case 'slam':
      return 'Slamming…'
    default:
      return f.heated ? 'Gun on fire!' : 'Hold & drag to aim'
  }
}

export function controller(phone: Phone) {
  const win = phone.root.ownerDocument.defaultView!
  const life = new AbortController()
  const panel = element(phone.root, 'div', 'heart-pad')
  panel.hidden = true
  const c = phone.options.minigames.heartAttack
  const status = element(panel, 'div', 'ha-status')
  const health = element(status, 'strong', '')
  const meter = element(status, 'b', '')
  const hint = element(status, 'span', '')
  hint.setAttribute('role', 'status')
  const keys: Record<string, string> = {}
  const held = new Set<string>()
  const buttons = new Map<string, HTMLButtonElement>()
  let f: Frame | undefined,
    paused = false,
    seq = 0,
    aim = 0.5
  const choices = new Map<string, HTMLSelectElement>()
  const selected = (key: string) =>
    choices.get(key === 'left' || key === 'right' ? 'slam' : key)?.value || undefined
  function choose(frame: Frame) {
    const owned = modesFor(frame.modes ?? [])
    if (!owned.some((m) => m.slot !== 'passive')) return
    const menu = element(panel, 'div', 'ha-options')
    for (const [slot, name] of [
      ['slam', 'Slam'],
      ['blast', 'Laser'],
      ['gun', 'Gun'],
      ['special', 'Special'],
    ]) {
      const list = owned.filter((m) => m.slot === slot)
      if (!list.length) continue
      const wrap = element(menu, 'label', 'ha-mode')
      element(wrap, 'small', '', name + ' ▾')
      const current = element(wrap, 'span', '')
      const select = element(wrap, 'select', 'ha-pick-' + slot)
      select.setAttribute('aria-label', name + ' variant')
      for (const item of list) element(select, 'option', '', item.name).value = item.id
      if (slot !== 'special') element(select, 'option', '', 'Original').value = ''
      const sync = () => {
        current.textContent = select.selectedOptions[0]?.textContent ?? ''
        select.blur()
      }
      sync()
      select.onchange = sync
      choices.set(slot, select)
    }
  }
  function send(type: string, fast = false) {
    if (!f || !f.hp || paused || f.winner) return
    const base = { seq: ++seq, epoch: f.epoch }
    phone.send(
      f.genie
        ? { ...base, type, aim, mode: selected(type) }
        : {
            ...base,
            type: 'run',
            move: Number(held.has('right')) - Number(held.has('left')),
            fire: held.has('shoot'),
            jump: type === 'jump',
          },
      fast ? 'fast' : 'reliable',
    )
  }
  const captures = new Map<number, string>()
  function reset() {
    for (const key of held) buttons.get(key)?.classList.remove('held')
    held.clear()
    captures.clear()
  }
  function press(key: string) {
    if (!f || paused || f.winner || !f.hp || held.has(key) || (f.genie && held.size)) return false
    held.add(key)
    buttons.get(key)?.classList.add('held')
    if (f.genie) aim = 0.5
    send(key)
    return true
  }
  function lift(key: string, cancel = false) {
    if (!held.delete(key)) return
    buttons.get(key)?.classList.remove('held')
    if (!f?.genie || canAim(key) || selected(key) === 'feint') send(cancel ? 'cancel' : 'release')
  }
  const canAim = (key: string) => key === 'gun' || key === 'blast' || key === 'goo' || key === 'special'
  function button(key: string, label: string, shortcut: string) {
    const b = element(panel, 'button', 'ha-' + key, label)
    buttons.set(key, b)
    keys[shortcut] = key
    if (panel.classList.contains('ha-genie')) element(b, 'small', '')
    b.setAttribute('aria-label', label)
    let origin = 0,
      vertical = false
    const drag = (e: PointerEvent) => {
      aim = clamp(
        0.5 +
          (vertical
            ? (origin - e.clientY) / Math.min(220, panel.clientHeight * 0.7)
            : (e.clientX - origin) / Math.min(400, panel.clientWidth * 0.64)),
        0,
        1,
      )
    }
    b.onpointerdown = (e) => {
      if (e.button !== 0 || !press(key)) return
      e.preventDefault()
      vertical = selected(key) === 'guillotine'
      origin = vertical ? e.clientY : e.clientX
      captures.set(e.pointerId, key)
      b.setPointerCapture(e.pointerId)
    }
    b.onpointermove = (e) => {
      if (!canAim(key) || captures.get(e.pointerId) !== key) return
      drag(e)
      send('aim', true)
    }
    b.onlostpointercapture =
      b.onpointercancel =
      b.onpointerup =
        (e) => {
          if (!captures.delete(e.pointerId)) return
          if (canAim(key)) drag(e)
          lift(key, e.type !== 'pointerup')
        }
    b.oncontextmenu = (e) => e.preventDefault()
  }
  function setup(frame: Frame) {
    if (frame.genie) {
      panel.classList.add('ha-genie')
      choose(frame)
      if (choices.has('special')) button('special', 'Cast', 'KeyR')
      button('left', 'Slam left', 'KeyQ')
      button('blast', 'Laser', 'Space')
      if (frame.goo) button('goo', 'Goo Blob', 'KeyG')
      button('gun', 'Machine Gun', 'KeyF')
      button('right', 'Slam right', 'KeyE')
    } else {
      button('left', 'Left', 'ArrowLeft')
      button('right', 'Right', 'ArrowRight')
      button('jump', 'Jump', 'Space')
      button('shoot', 'Shoot', 'KeyF')
    }
  }
  function key(e: KeyboardEvent) {
    if (!f || paused || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
    if (
      f.genie &&
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) &&
      [...held].some(canAim)
    ) {
      if (e.type === 'keydown') {
        aim = clamp(aim + (e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -0.045 : 0.045), 0, 1)
        send('aim', true)
      }
      e.preventDefault()
      return
    }
    const name = keys[e.code]
    if (!name) return
    e.preventDefault()
    if (e.type === 'keyup') lift(name)
    else if (!e.repeat) press(name)
  }
  win.addEventListener('keydown', key, { signal: life.signal })
  win.addEventListener('keyup', key, { signal: life.signal })
  win.addEventListener(
    'blur',
    () => {
      reset()
      send('cancel')
    },
    { signal: life.signal },
  )
  return {
    receive(data: unknown) {
      const next = data as Frame
      if (f && (next.epoch < f.epoch || next.tick < f.tick || f.winner)) return
      if (!f) setup(next)
      if (f?.epoch !== next.epoch || !next.hp || next.winner) reset()
      f = next
      panel.hidden = false
      panel.classList.toggle('ha-out', !f.hp || !!f.winner)
      health.textContent = f.hp + ' HP'
      meter.textContent = f.genie
        ? Math.floor(f.energy) + ' / ' + f.maxEnergy + ' ENERGY'
        : f.reload
          ? 'Reload ' + f.reload.toFixed(1) + 's'
          : f.ammo + ' / ' + (f.capacity ?? c.magazine)
      hint.textContent = instruction(f)
      if (f.genie && !f.error && !f.cue && !f.action) {
        if (f.spell) hint.textContent = arsenal.find((m) => m.id === f!.spell)?.name ?? ''
        else if (selected('blast') === 'guillotine') hint.textContent = 'Laser: drag vertically'
        else if (selected('left') === 'feint') hint.textContent = 'Hold to feint'
      }
      buttons.get('shoot')?.classList.toggle('ha-ready', !!f.quick)
      if (!f.genie && f.iq !== undefined) health.textContent = f.hp + ' HP · ' + f.iq + ' IQ'

      if (!f.genie) {
        buttons.get('jump')!.classList.toggle('ha-low', !!f.stuck)
        const shoot = buttons.get('shoot')!
        shoot.classList.toggle('ha-reload', !!f.reload)
        if (f.reload)
          shoot.style.setProperty('--loaded', clamp(1 - f.reload / c.reloadSeconds, 0, 1).toString())
        shoot.textContent = f.quick
          ? 'Tap now'
          : f.reload
            ? 'Reloading'
            : f.bonus
              ? 'Shoot +' + f.bonus + '%'
              : 'Shoot'
      } else
        for (const [key, button] of buttons) {
          const cost =
            key === 'gun'
              ? gunCost(c.gunCost, selected(key))
              : key === 'blast'
                ? f.blastCost
                : key === 'goo'
                  ? c.gooCost
                  : key === 'special'
                    ? arsenal.find((m) => m.id === selected(key))!.cost
                    : f.slamCost
          button.querySelector('small')!.textContent =
            key === 'special' && f.spell
              ? 'Active'
              : key === 'special' && !cost
                ? '12% HP'
                : cost + (key === 'gun' ? ' / shot' : ' energy')
          button.classList.toggle('ha-hot', key === 'gun' && f.heated)
          button.classList.toggle('ha-low', f.energy < cost && !held.has(key))
          button.classList.toggle('ha-ready', key === f.action && f.ready)
        }
    },
    paused(value: boolean) {
      paused = value
      reset()
    },
    stop() {
      life.abort()
      panel.remove()
    },
  }
}
