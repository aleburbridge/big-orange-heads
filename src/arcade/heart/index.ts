import { penaltyWish, pick } from '../../wishes'
import type { Game, Round } from '../../types'
import { element } from '../shared'
import { battle } from './match'
import { hz, validate } from './rules'
import { renderer } from './draw'
import { controller } from './phone'
import { effects } from './audio'
import './style.css'

function start(round: Round) {
  const fight = battle(round)
  const s = fight.state
  const canvas = element(round.screen, 'canvas', 'heart-field')
  canvas.setAttribute('aria-label', 'Heart Attack · Shoot the eyes and heart')
  const draw = renderer(canvas, round.players.find((p) => p.id === round.genieId)?.mask)
  const audio = effects()
  let stopped = false,
    paused = false,
    raf = 0,
    last = -1,
    done = false
  function send(fast = false) {
    for (const p of fight.actors) round.send(p.id, fight.frame(p), fast ? 'fast' : 'reliable')
    last = s.tick
  }
  function advance() {
    const until = Math.floor((round.now() * hz) / 1000)
    while (!s.winner && s.tick < until) fight.step()
  }
  function loop() {
    if (stopped || paused || done) return
    advance()
    draw(s)
    for (const id of s.sounds) audio?.play(id)
    s.sounds.clear()
    if (s.winner) {
      done = true
      send()
      round.result?.(s.winner === 'humans' ? 'The heart gave out' : 'No survivors')
      round.finish(s.winner)
      return
    }
    if (s.tick - last >= 4) send(Math.floor(last / hz) === Math.floor(s.tick / hz))
    raf = requestAnimationFrame(loop)
  }
  send()
  draw(s)
  raf = requestAnimationFrame(loop)
  return {
    input(id: string, data: unknown) {
      if (stopped || paused || done) return
      advance()
      fight.input(id, data)
    },
    reconnect(id: string) {
      const p = fight.actors.find((p) => p.id === id)
      if (!p || stopped) return
      fight.clear(p)
      round.send(id, fight.frame(p))
    },
    paused(value: boolean) {
      if (stopped || paused === value) return
      paused = value
      cancelAnimationFrame(raf)
      audio?.pause(value)
      for (const p of fight.actors) fight.clear(p)
      send()
      if (!value && !done) raf = requestAnimationFrame(loop)
    },
    stop() {
      stopped = true
      cancelAnimationFrame(raf)
      audio?.stop()
      canvas.remove()
    },
  }
}
export const heartAttack: Game = {
  title: 'Heart Attack',
  twists: [
    pick('classic', 'Watchful', 'Shoot the eyes until the heart opens.'),
    pick('storm', 'Storm Giant', 'Larger weak spots, faster waves and a wider slam.'),
    pick('laser', 'Glass Cannon', 'Heart opens at half health. Blasts hit a wider area.'),
  ],
  wishes: (side) => [
    pick('power', 'Heartbreaker', 'Deal 20% more damage.'),
    pick('shield', 'Iron Skin', 'Take 15% less damage.'),
    pick('haste', 'Overdrive', side === 'genie' ? 'Recharge energy 15% faster.' : 'Fire 15% faster.'),
    pick('hybrid', 'Double Beat', 'Deal 7% more damage and take 7% less.'),
    ...(side === 'genie'
      ? [
          penaltyWish('burn', 'Heartburn', 'Deal 7% more damage.'),
          pick('beam', 'Stupid Beam', 'Every runner hit by Mega Blast loses 5 IQ.'),
        ]
      : [pick('jump', 'Hurdle Scholar', 'Earn 5 IQ the first time you jump a shockwave each round.')]),
  ],

  instructions: 'Shoot up at the eyes and heart. Jump the waves. Genie, take out every runner.',
  phoneReady: {
    landscape: true,
    genie: 'Hold and drag to aim. Release Mega Blast to fire. Slam either side.',
    humans: 'Hold Shoot under the eyes and heart. Jump the shockwaves.',
  },
  readyCue: ({ minigames: { heartAttack: c } }) =>
    'Genie gets +' +
    c.healthPerExtraHuman +
    ' HP per extra runner · ' +
    c.weakSpotMultiplier +
    '× weak spots',
  validate,
  start,
  controller,
}
