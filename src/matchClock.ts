// Deadlines use elapsed play time. Construction and time spent paused cost nothing.
export class MatchClock {
  private origin?: number
  private heldAt?: number

  constructor(
    private elapsed: number,
    private stopped: boolean,
    private read = () => performance.now(),
  ) {}

  start() {
    if (!this.stopped && this.origin === undefined) this.origin = this.read() - this.elapsed
  }
  private reading() {
    return this.origin === undefined ? this.elapsed : this.read() - this.origin
  }
  now = () => this.heldAt ?? this.reading()

  // Round screens consume presentation time only. A disconnect stops both clocks.
  hold() {
    this.heldAt = this.now()
  }
  get heldFor() {
    return this.heldAt === undefined ? 0 : this.reading() - this.heldAt
  }
  release() {
    if (this.heldAt === undefined) return
    this.elapsed = this.heldAt
    this.heldAt = this.origin = undefined
    this.start()
  }
  get paused() {
    return this.stopped
  }
  setPaused(paused: boolean) {
    if (paused === this.stopped) return
    this.stopped = paused
    if (paused) {
      this.elapsed = this.reading()
      this.origin = undefined
    } else this.start()
  }
}
