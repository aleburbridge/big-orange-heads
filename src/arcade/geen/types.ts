import type { Round, Side } from '../../types'
import type { Mask } from '../../genie/selection'

export type Point = { x: number; y: number }
export type Rect = Point & { w: number; h: number }
export type Arena = {
  name: string
  width: number
  height: number
  platforms: Rect[]
  hive: Rect
  queen: Point
  workers: Point[]
  berries: Point[]
}
export type Build = {
  speed: number
  jump: number
  size: number
  kickSpeed: number
  kickPower: number
  kickBounce: number
  throwSpeed: number
  throwBounce: number
  power: number
  hitIq: number
  deathCost: number
  flight: number
  airspeed: number
  fall: number
  cooldown: number
  distance: number
  bombs: number
  resistance: number
  charges: number
  orbit: number
  fireball: boolean
}
export type Action = 'jump' | 'throw' | 'dash'
export type Control = Point & { epoch: number; seq: number; action?: Action; jumpHeld?: boolean }
export type Setup = Pick<Round, 'options' | 'players' | 'genieId' | 'adjustIq' | 'random' | 'twist'>
// Top-left origin, positive y down. Rectangles start at their top left,
// moving bodies and spawn points use their centre. Timers are in ticks.
export type Body = Point & { vx: number; vy: number }
export type Character = Body & {
  id: string
  index: number
  name: string
  mask?: Mask
  genie: boolean
  facing: number
  grounded: boolean
  carrying: boolean
  size: number
  out: number // remaining ticks
  protection: number // remaining ticks
  dashX: number
  dashY: number
  dash: number // remaining ticks
  charges: number
  capacity: number
  cooldown: number // remaining ticks
  winged: boolean
  flight: number // winged Worker's remaining flight fraction 0..1
  epoch: number
}
export type Field = {
  arena: Arena
  tick: number
  goal: number
  filled: number[]
  readonly score: number
  winner?: Side
  players: Character[]
  berries: (Body & { carrier?: string; burning?: boolean })[]
  bombs: (Body & { fuse: number; large?: boolean })[]
  blasts: (Point & { age: number })[]
}
export type Frame = {
  genieMask?: Mask
  twist: string
  self: number
  epoch: number
  tick: number
  goal: number
  score: number
  filled: number[]
  winner?: Side
  players: Omit<Character, 'id' | 'index' | 'epoch' | 'mask' | 'name'>[]
  berries: (Body & { burning?: boolean })[]
  bombs: Field['bombs']
  blasts: Field['blasts']
}
