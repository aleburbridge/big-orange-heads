import { isLive, type Snapshot } from '../messages'
import type { Options, Random } from '../types'
import { demoFor } from './definitions'
import type { BotMove } from './moves'

export class DemoBot {
  private move?: BotMove
  private next = 0
  private step = 0
  private stage = ''
  private control?: { roundId: string; data: unknown }

  constructor(
    private index: number,
    private example?: number,
    private random: Random = () => Math.random(),
  ) {}

  receive(roundId: string, data: unknown) {
    this.control = { roundId, data }
  }

  tick(view: Snapshot, options: Options, now: number, send: (input: unknown) => void) {
    if (view.cue) return
    const stage = view.prompt?.id || view.roundId + '/' + view.phase
    if (stage !== this.stage) {
      this.stage = stage
      this.step = 0
      const demo = isLive(view.phase) ? demoFor(view.game) : undefined
      this.move = demo?.bot(this.random)
      const delay =
        this.example !== undefined
          ? (demo?.previewDelay?.(this.index) ?? 50)
          : (demo?.soloDelay?.(this.random) ?? 800 + this.index * 160)
      this.next = now + delay
    }
    if (now < this.next || view.paused) return
    const { prompt, roundId } = view
    if (prompt && !prompt.locked) {
      const start = Math.floor(this.random() * prompt.items.length)
      const slots = Array.from({ length: prompt.picks }, (_, n) => (start + n) % prompt.items.length)
      this.next = Infinity
      send({ type: 'choice', id: prompt.id, slots, confirm: true })
      return
    }
    if (!this.move || this.control?.roundId !== roundId) return
    const delay = this.move({
      player: view.player,
      data: this.control.data,
      elapsed: now - view.roundStart,
      options,
      index: this.index,
      example: this.example,
      random: this.random,
      step: this.step++,
      send: (data) => send({ type: 'control', roundId, data }),
    })
    this.next = delay === undefined ? Infinity : now + delay
  }
}
