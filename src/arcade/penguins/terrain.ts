import * as T from 'three'
import flow from './flow.json'
import { coast, fromMission, mapScale } from './ice'

// Retain the mission's painted snow and dark ice. Its height field determines
// the blend into glacier E, the shelf under the southern end of the floe.
// Level the playable surface so all players share a horizontal line of fire.
export function terrain(snow: T.Texture, drifts: T.Texture, rock: T.Texture, wall: T.Texture) {
  const depth = 2.3
  const outline = new T.Shape(coast.map((p) => new T.Vector2(p.x, -p.y)))
  const shape = new T.ExtrudeGeometry(outline, { depth, bevelEnabled: false })
  const { paint } = flow
  const weights = new T.DataTexture(new Uint8Array(paint.flat(2)), paint[0].length, paint.length)
  weights.magFilter = weights.minFilter = T.LinearFilter
  weights.needsUpdate = true
  const first = fromMission(240, 136)
  const lid = new T.ShaderMaterial({
    uniforms: {
      snow: { value: snow },
      drifts: { value: drifts },
      rock: { value: rock },
      layers: { value: weights },
      origin: { value: new T.Vector2(first.x, first.y) },
      cell: { value: 8 * mapScale },
    },
    vertexShader: `
      varying vec2 pos;
      void main() {
        pos = vec2(position.x, -position.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }`,
    fragmentShader: `
      uniform sampler2D snow, drifts, rock, layers;
      uniform vec2 origin;
      uniform float cell;
      varying vec2 pos;
      void main() {
        vec2 uv = pos / (cell * 3.0);
        vec4 layer = texture2D(layers, ((pos - origin) / cell + 0.5) / vec2(textureSize(layers, 0)));
        vec3 ice = texture2D(snow, uv).rgb;
        vec3 powder = texture2D(drifts, uv).rgb;
        vec3 blue = texture2D(rock, uv).rgb;
        vec3 glacier = mix(ice, powder, 0.57);
        vec3 ground = ice * layer.r + powder * layer.g + mix(ice, blue, 0.88) * layer.b;
        ground += glacier * max(0.0, 1.0 - layer.r - layer.g - layer.b);
        gl_FragColor = vec4(mix(glacier, ground, smoothstep(0.05,0.65,layer.a)),1.0);
        #include <colorspace_fragment>
      }`,
  })
  lid.addEventListener('dispose', () => weights.dispose())
  const rim = wall.clone()
  rim.repeat.set(0.075, 1 / depth)
  const sides = new T.MeshBasicMaterial({ map: rim, color: 0x8ad7ff })
  sides.addEventListener('dispose', () => rim.dispose())
  const floe = new T.Mesh(shape, [lid, sides])
  floe.rotation.x = -Math.PI / 2
  floe.position.y = -depth
  // A thin band of shadow between the ice and water keeps the back
  // edge visible at the low camera angle and on smaller displays.
  const waterline = new T.Mesh(
    new T.ShapeGeometry(outline),
    new T.MeshBasicMaterial({ color: 0x003c71, transparent: true, opacity: 0.4, depthWrite: false }),
  )
  waterline.scale.setScalar(1.055)
  waterline.position.z = 0.21
  // Trace the collision polygon at ice level, including its narrow inlets.
  const path = new T.CurvePath<T.Vector3>()
  const edge = coast.map((p) => new T.Vector3(p.x, -p.y, depth + 0.03))
  edge.forEach((point, i) => path.add(new T.LineCurve3(point, edge[(i + 1) % edge.length])))
  const boundary = new T.Mesh(
    new T.TubeGeometry(path, edge.length * 4, 0.115, 5, true),
    new T.MeshBasicMaterial({ color: 0x084478 }),
  )
  floe.add(waterline, boundary)
  return floe
}
