import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// A rotating preview can reuse downloaded files until it unmounts. Each display
// owns its parsed models, textures and clones, even if two displays overlap.
const sources = new WeakMap<HTMLElement, Map<string, Blob>>()

export function worldAssets(signal: AbortSignal, reuseFor?: HTMLElement) {
  signal.throwIfAborted()
  const world = new T.Scene()
  const roots: T.Object3D[] = [world]
  const textures: T.Texture[] = []
  signal.addEventListener('abort', () => release(roots, textures), { once: true })
  const files = reuseFor && (sources.get(reuseFor) ?? new Map<string, Blob>())
  if (reuseFor && files) sources.set(reuseFor, files)

  async function read(url: string) {
    signal.throwIfAborted()
    const cached = files?.get(url)
    if (cached) return cached
    const response = await fetch(url, { signal, cache: 'no-cache' })
    if (!response.ok) throw Error(url + ' HTTP ' + response.status)
    return response.blob()
  }

  async function model(url: string) {
    const file = await read(url)
    const bytes = await file.arrayBuffer()
    signal.throwIfAborted()
    const gltf = await new GLTFLoader().parseAsync(bytes, '')
    // GLTFLoader and createImageBitmap can finish after their display stops.
    if (signal.aborted) release(gltf.scenes, [])
    signal.throwIfAborted()
    roots.push(...gltf.scenes)
    files?.set(url, file)
    return gltf
  }

  async function texture(url: string, kind: 'color' | 'data' = 'color') {
    const file = await read(url)
    // Data maps store independent values in all channels, even at zero alpha.
    const bitmap = await createImageBitmap(
      file,
      kind === 'data' ? { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } : undefined,
    )
    if (signal.aborted) bitmap.close()
    signal.throwIfAborted()
    const map = new T.Texture(bitmap)
    if (kind === 'color') {
      map.colorSpace = T.SRGBColorSpace
      map.wrapS = map.wrapT = T.RepeatWrapping
    }
    map.needsUpdate = true
    textures.push(map)
    files?.set(url, file)
    return map
  }

  return { world, model, texture }
}

// Mesh clones share geometry and materials. Even distinct texture maps can
// share a decoded bitmap. Release each resource once across all the roots.
function release(roots: T.Object3D[], textures: T.Texture[]) {
  const resources = new Set<{ dispose(): void }>(textures)
  const images = new Set<ImageBitmap>()
  for (const root of roots) {
    root.traverse((part) => {
      if (!(part instanceof T.Mesh || part instanceof T.Sprite)) return
      if (part instanceof T.Mesh) resources.add(part.geometry)
      if (part instanceof T.SkinnedMesh) resources.add(part.skeleton)
      for (const material of [part.material].flat()) {
        resources.add(material)
        for (const value of Object.values(material)) {
          if (value instanceof T.Texture) resources.add(value)
        }
      }
    })
  }
  for (const resource of resources) {
    resource.dispose()
    if (resource instanceof T.Texture && resource.image?.close) images.add(resource.image)
  }
  for (const image of images) image.close()
}
