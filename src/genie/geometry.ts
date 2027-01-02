import faceModel from '../../assets/models/genie/pieces/bejeweled.glb?geometry'
import dramaModel from '../../assets/models/genie/pieces/drama.glb?geometry'
import lampModel from '../../assets/models/genie/pieces/lamp.glb?geometry'
import jewelModels from '../../assets/models/genie/pieces/gems.glb?geometry'
import handModels from '../../assets/models/genie/pieces/hands.glb?geometry'
import type { Mask } from './selection'

export type Mesh = { vertices: number[][]; faces: (number | string)[][] }
type Offsets = number[][]
type Digit = 'thumb' | 'index' | 'middle' | 'ring' | 'little'
type Pose =
  | 'point'
  | 'palm'
  | 'flinch'
  | 'grip'
  | 'snowCup'
  | 'snowCurl'
  | 'snowRelease'
  | 'pinch'
  | 'brim'
  | 'spell'
  | 'cast'
  | 'slam'
  | `count${0 | 1 | 2 | 3 | 4 | 5}`

export const face = faceModel as Mesh & { blink: Offsets; smile: Offsets }
export const dramaFace = dramaModel as Mesh & { sorrow: Offsets }
export const lamp = lampModel as Mesh
export const gems = jewelModels as Record<
  Exclude<Mask, 'bejeweled'>,
  Mesh & { center: number[]; scale: number }
>
export const hands = handModels as {
  faces: Mesh['faces']
  poses: Record<Pose, { vertices: number[][]; mirror: boolean; shade: number[] }>
  digits: Record<Digit, number[]>
  layers: Record<Digit, number[]>
}

// Load alternate shells on demand. Reactions include their own rest meshes
// so a heart loss never needs to wait for a second request.
const shells = import.meta.glob<Mesh>('../../assets/models/genie/models/*.glb', {
  query: '?geometry',
  import: 'default',
})

export function shell(id: Exclude<Mask, 'bejeweled' | 'drama'>) {
  return shells[`../../assets/models/genie/models/${id}.glb`]()
}

type Reaction = Mesh & { grin: Offsets; scowl: Offsets }
type Reactions = Record<Exclude<Mask, 'drama'>, Reaction> &
  Record<'plague-lips' | 'majora-lips', Mesh & { scowl: Offsets }>

export async function reaction(id: Exclude<Mask, 'drama'>) {
  const { default: model } = await import('../../assets/models/genie/pieces/reactions.glb?geometry')
  const poses = model as Reactions
  const lips = id === 'plague' || id === 'majora' ? poses[`${id}-lips`] : undefined
  return { shell: poses[id], lips }
}
