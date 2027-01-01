import type { Object3D } from 'three'

// Each drawing holds until the next exposure. Times are in sixtieths of a
// second, angles in degrees and offsets in centimetres on the 1.8 m rig.
type Foot = [lift: number, reach: number, toeUp: number]
type Movement = { left?: Foot; right?: Foot; hop?: number; dive?: number }

function key(
  at: number,
  body: [pitch: number, yaw: number, roll: number, lift?: number],
  head: [pitch: number, yaw: number, roll: number],
  wings: [leftSpread: number, leftSwing: number, rightSpread: number, rightSwing: number],
  movement: Movement = {},
) {
  return { at, body, head, wings, ...movement }
}

const rest = key(0, [0, 0, 0], [2, 0, 0], [6, 0, 6, 0])
const clips = {
  idle: [
    rest,
    key(12, [1, 0, 0, 1], [4, 0, 0], [8, 1, 8, 1]),
    key(23, [1, 0, 1, 2], [3, 0, -1], [10, 2, 9, 1]),
    key(34, [0, 0, 1], [0, 8, -3], [7, 1, 6, 0]),
    key(39, [0, 2, 1], [4, 19, -7], [7, 1, 8, 1]),
    key(56, [1, 2, 1, 1], [3, 16, -4], [9, 1, 9, 1]),
    key(65, [0, 1, 0], [-2, 6, 0], [7, 1, 6, 0]),
    { ...rest, at: 70 },
    key(90, [1, 0, 0, 1], [4, 0, 0], [9, 1, 8, 0]),
    key(104, [0, 0, 0], [1, 0, 0], [7, 0, 7, 0]),
    key(122, [-1, -2, -1], [-7, -17, 4], [5, 0, 6, 0]),
    key(130, [0, -2, -1], [2, -15, 7], [7, 0, 8, 1]),
    key(142, [1, 0, 0, 1], [3, -5, 1], [8, 1, 8, 0]),
  ],
  // Transfer the weight over the planted foot. As the feet pass, the
  // chin stays level and the flipper on the light side swings up.
  run: [
    key(0, [-9, 6, -11, 1], [10, -6, 6], [35, -16, 9, 19], { left: [9, -9, -12], right: [0, 10, 0] }),
    key(4, [-13, 4, -12, 2], [11, -3, 7], [42, -6, 7, 14], { left: [12, -3, -7], right: [0, 4, 0] }),
    key(8, [-11, 0, -4, 5], [14, 1, 4], [30, 8, 18, 4], { left: [10, 7, 13], right: [0, -3, 0] }),
    key(12, [-8, -5, 6, 2], [10, 5, -2], [12, 18, 28, -9], { left: [3, 12, 9], right: [0, -9, 0] }),
    key(16, [-9, -6, 11, 1], [10, 6, -6], [9, 19, 35, -16], { left: [0, 10, 0], right: [9, -9, -12] }),
    key(20, [-13, -4, 12, 2], [11, 3, -7], [7, 14, 42, -6], { left: [0, 4, 0], right: [12, -3, -7] }),
    key(24, [-11, 0, 4, 5], [14, -1, -4], [18, 4, 30, 8], { left: [0, -3, 0], right: [10, 7, 13] }),
    key(28, [-8, 5, -6, 2], [10, -5, 2], [28, -9, 12, 18], { left: [0, -9, 0], right: [3, 12, 9] }),
  ],
  // The snowball is already moving. Hold the cocked flipper for just two
  // ticks before pitching the right shoulder forward over the left foot.
  fire: [
    key(0, [7, -16, -8, 2], [-6, 15, 4], [21, 25, 42, -19], { left: [9, 6, 14] }),
    key(2, [-8, 10, 4, 2], [10, -10, -2], [30, -12, 39, 34], { left: [0, 10, 0] }),
    key(6, [-19, 18, 9], [12, -17, -6], [40, -22, 14, 36], { left: [0, 9, 0], right: [6, -6, -8] }),
    key(11, [-12, 12, 6], [9, -11, -3], [29, -14, 8, 21], { left: [0, 5, 0] }),
    key(16, [2, 1, -2, 2], [4, -1, 1], [13, 1, 11, -8]),
    { ...rest, at: 21 },
  ],
  hit: [
    key(0, [11, -4, -9, 1], [10, 6, 4], [44, 20, 33, 17]),
    key(4, [17, -6, -7], [-4, 7, 6], [54, 10, 48, 16], { hop: 12, left: [4, 8, 23], right: [2, 6, 15] }),
    key(9, [6, 2, 6], [-9, -3, -9], [24, -12, 40, -8], { hop: 6, right: [3, 2, 7] }),
    key(14, [-7, 2, 3, -3], [-5, -2, -2], [10, -3, 12, -7]),
    key(19, [1, 0, 0, 1], [4, 0, 0], [10, 0, 9, 0]),
  ],
  // The scene owns the downward trajectory. Tip the entire skeleton,
  // including the trailing feet, as the frantic flaps lose altitude.
  fall: [
    key(0, [-6, 0, -5], [12, 0, 3], [49, 6, 44, 4]),
    key(4, [-8, 0, 0], [15, 0, 0], [31, 4, 23, 3], { dive: 7 }),
    key(8, [-7, 4, 8], [18, -4, -6], [4, -12, 12, -8], { dive: 13 }),
    key(12, [-6, 5, 3], [16, -5, -1], [29, 3, 40, 1], { dive: 17 }),
    key(16, [-4, 1, -6], [15, 0, 5], [55, 15, 52, 18], { dive: 20 }),
    key(20, [-4, -4, -9], [19, 4, 6], [24, 4, 14, 1], { dive: 23 }),
    key(24, [-5, -5, -3], [15, 4, 2], [4, -10, 9, -7], { dive: 28 }),
    key(28, [-5, -3, 5], [10, 3, -4], [34, 7, 49, 10], { dive: 35 }),
    key(32, [-5, 0, 8], [6, 0, -5], [53, 14, 51, 10], { dive: 44 }),
  ],
  // Two pairs of side kicks, then wind up for a jump and stick the landing.
  danse: [
    key(0, [-7, 0, 0, -3], [-3, 0, 0], [4, -4, 4, -4]),
    key(5, [2, -5, -9, 2], [7, -5, 6], [33, 4, 10, 0], { left: [7, 4, 5] }),
    key(9, [6, -8, -14, 5], [9, -6, 10], [55, 9, 8, 3], { left: [14, 10, 20] }),
    key(15, [3, -6, -11, 2], [4, -2, 9], [43, 3, 16, 1], { left: [9, 8, 12] }),
    key(20, [-5, 0, -3, -2], [-3, 0, 1], [15, -5, 10, -6]),
    key(24, [-7, 0, 2, -3], [-3, 0, 0], [5, -4, 5, -4]),
    key(29, [2, 5, 9, 2], [7, 5, -6], [10, 0, 33, 4], { right: [7, 4, 5] }),
    key(33, [6, 8, 14, 5], [9, 6, -10], [8, 3, 55, 9], { right: [14, 10, 20] }),
    key(39, [3, 6, 11, 2], [4, 2, -9], [16, 1, 43, 3], { right: [9, 8, 12] }),
    key(44, [-5, 0, 3, -2], [-3, 0, -1], [10, -6, 15, -5]),
    key(48, [2, -4, -8, 1], [4, -3, 5], [33, 10, 18, 6], { left: [7, 6, 8] }),
    key(54, [5, -7, -13, 4], [7, -6, 8], [50, 6, 13, 0], { left: [13, 9, 18] }),
    key(60, [-4, 0, 0, -2], [-3, 0, 0], [10, 0, 10, 0]),
    key(66, [5, 7, 13, 4], [7, 6, -8], [13, 0, 50, 6], { right: [13, 9, 18] }),
    key(72, [2, 4, 8, 1], [4, 3, -5], [18, 6, 33, 10], { right: [7, 6, 8] }),
    key(77, [-4, 0, 0, -2], [-4, 0, 0], [9, -3, 9, -3]),
    key(82, [-12, 0, 0, -4], [-7, 0, 0], [3, -15, 3, -15]),
    key(86, [0, 0, 0, 3], [8, 0, 0], [32, 5, 32, 5], { hop: 7 }),
    key(90, [6, 0, -4], [12, 0, 3], [56, 12, 54, 10], { hop: 20, left: [4, 4, 7], right: [3, 4, 8] }),
    key(95, [2, 0, 3], [8, 0, -2], [44, 6, 47, 6], { hop: 14 }),
    key(99, [-9, 0, 0, -4], [-8, 0, 0], [15, -5, 15, -5]),
    key(104, [3, 0, 0, 2], [6, 0, 0], [34, 1, 34, 1]),
    key(109, [5, 0, -3, 3], [11, 0, 6], [54, 8, 53, 8]),
  ],
}

type Pose = keyof typeof clips
const rad = Math.PI / 180

function foot(bone: Object3D) {
  const neutral = bone.position.clone()
  return ([lift, reach, toe]: Foot = [0, 0, 0]) => {
    bone.position.set(neutral.x, neutral.y + lift / 100, neutral.z - reach / 100)
    bone.rotation.x = toe * rad
  }
}

export function animateKorora(model: Object3D) {
  const root = model.getObjectByName('Root')!
  const body = model.getObjectByName('Body')!
  const head = model.getObjectByName('Head')!
  const left = model.getObjectByName('FlipperL')!
  const right = model.getObjectByName('FlipperR')!
  const stepLeft = foot(model.getObjectByName('FootL')!)
  const stepRight = foot(model.getObjectByName('FootR')!)
  const ground = root.position.y
  const pelvis = body.position.y
  let previous: ReturnType<typeof key> | undefined

  return (pose: Pose, seconds: number, reduced: boolean) => {
    let tick = Math.floor(seconds * 60 + 1e-6)
    if (pose === 'idle') tick %= 156
    if (pose === 'run') tick %= 32
    let drawing = rest
    if (!reduced) {
      for (const candidate of clips[pose]) {
        if (candidate.at > tick) break
        drawing = candidate
      }
    }
    if (previous === drawing) return
    previous = drawing
    const [pitch, yaw, roll, lift = 0] = drawing.body
    const [nod, look, tilt] = drawing.head
    const [spreadL, swingL, spreadR, swingR] = drawing.wings
    root.rotation.x = -(drawing.dive ?? 0) * rad
    root.position.y = ground + (drawing.hop ?? 0) / 100
    body.position.y = pelvis + lift / 100
    body.rotation.set(pitch * rad, yaw * rad, roll * rad, 'YXZ')
    head.rotation.set(nod * rad, look * rad, tilt * rad, 'YXZ')
    left.rotation.set(swingL * rad, 0, -spreadL * rad, 'ZXY')
    right.rotation.set(swingR * rad, 0, spreadR * rad, 'ZXY')
    stepLeft(drawing.left)
    stepRight(drawing.right)
  }
}
