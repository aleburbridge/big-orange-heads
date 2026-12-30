import { Session } from '../src/session'

// Only low-level rules tests need to arrange effects or observe internal events.
export class TestSession extends Session {
  get players() {
    return this.match.players
  }
  get bus() {
    return this.match.bus
  }
  get wishes() {
    return this.match.wishes
  }
  get bonus() {
    return this.match.bonus
  }
  get options() {
    return this.match.options
  }
  get leader() {
    return this.match.leader
  }
  get prompts() {
    return this.match.prompts
  }
}
