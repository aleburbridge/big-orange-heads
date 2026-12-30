// Deadlines use elapsed play time. Construction and time spent paused cost nothing.
export class MatchClock {
  private origin?: number

  constructor(
    private elapsed: number,
    private stopped: boolean,
    private read = () => performance.now(),
  ) {}

  start() {
    if (!this.stopped && this.origin === undefined) this.origin = this.read() - this.elapsed
  }
  now = () => (this.origin === undefined ? this.elapsed : this.read() - this.origin)
  get paused() {
    return this.stopped
  }
  setPaused(paused: boolean) {
    if (paused === this.stopped) return
    this.stopped = paused
    if (paused) {
      this.elapsed = this.now()
      this.origin = undefined
    } else this.start()
  }
}
