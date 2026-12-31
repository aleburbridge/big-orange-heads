import { facets } from './mask'
import glove from './pieces/glove.json'
import lamp from './pieces/lamp.json'
import palm from './pieces/palm.json'
import point from './pieces/point.json'
import prisms from './pieces/prisms.json'

export const props = {
  prisms: { width: 300, height: 300, mesh: facets(prisms) },
  glove: { width: 200, height: 240, mesh: facets(glove) },
  lamp: { width: 600, height: 340, mesh: facets(lamp) },
  point: { width: 510, height: 190, mesh: facets(point) },
  palm: { width: 460, height: 256, mesh: facets(palm) },
}
