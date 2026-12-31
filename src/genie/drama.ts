import { facets } from './mask'
import face from './pieces/drama.json'

export function drama(sorrow: number) {
  return facets(face, [face.sorrow, sorrow])
}
