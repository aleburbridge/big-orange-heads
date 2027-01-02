import { facets } from './mask'
import { dramaFace } from './geometry'

export function drama(sorrow: number) {
  return facets(dramaFace, [dramaFace.sorrow, sorrow])
}
