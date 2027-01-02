import { roundTrack } from '../../roundTrack'
import { wishes } from './wishes'
import { pick } from '../../wishes'
import type { Delivery, Game, Round } from '../../types'
import { fixedSteps, periodicDelivery, reconnectSeat, runRound } from '../../roundLoop'
import { battle } from './match'
import { hz, introMs, validate } from './rules'
import { renderer } from './draw'
import { controller } from './phone'
import { effects } from './audio'
import './style.css'

function start(round: Round) {
  const fight = battle(round)
  const s = fight.state
  const view = renderer(
    round.screen,
    s,
    round.players.find((p) => p.id === round.genieId)?.mask,
    round.introElapsed,
  )
  const audio = round.silent ? undefined : effects()
  const advance = fixedSteps(round, hz, s, fight.step)
  let last = -1
  function send(delivery: Delivery = 'reliable') {
    for (const p of fight.actors) round.send(p.id, fight.frame(p), delivery)
    last = s.tick
  }
  send()
  return runRound({
    syncAfterFinish: true,
    frame() {
      advance()
      view.draw()
      for (const id of s.sounds) audio?.play(id)
      s.sounds.clear()
      if (s.winner) return s.winner
      const delivery = periodicDelivery(s.tick, last, hz, 4)
      if (delivery) send(delivery)
    },
    finish(winner) {
      send()
      round.result?.(winner === 'humans' ? 'The heart gave out' : 'No survivors')
      round.finish(winner)
    },
    input(id, data) {
      advance()
      fight.input(id, data)
    },
    reconnect: reconnectSeat(fight.actors, fight.clear, (p) => round.send(p.id, fight.frame(p))),
    paused(value) {
      audio?.pause(value)
      for (const p of fight.actors) fight.clear(p)
      send()
    },
    stop() {
      audio?.stop()
      view.stop()
    },
  })
}
export const heartAttack: Game = {
  title: 'Omega Genie',
  music: roundTrack('omega-genie'),
  countdown: 'phone-header',
  introMs,
  twists: [
    pick('classic', 'Watchful', 'Shoot the eyes until the heart opens.'),
    pick('storm', 'Storm Giant', 'Larger weak spots, faster waves and a wider slam.'),
    pick('laser', 'Glass Cannon', 'Heart opens at half health. The laser hits a wider area.'),
  ],
  wishes,
  instructions: 'Shoot the eyes, then the exposed heart. Jump the waves. Genie, take out every runner.',
  ready: {
    sticker: 'gesture',
    landscape: 'all',
    genie: 'Hold and drag to aim. Release the laser to fire. Slam either side.',
    humans: 'Hold Shoot under an eye. Move to the heart when the eyes close. Jump the waves.',
  },
  readyCue: ({ minigames: { heartAttack: c } }) =>
    'Genie gets +' + c.healthPerExtraHuman + ' HP per extra runner · Dodge the raised fist',
  validate,
  start,
  controller,
}
