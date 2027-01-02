import { facets } from './mask'
import { drama } from './drama'
import { reaction } from './geometry'
import type { Mask } from './selection'

export async function heartExpressions(mask: Mask) {
  if (mask === 'drama') return [drama(0), drama(1)]
  const { shell, lips } = await reaction(mask)
  const grin = facets(shell, [shell.grin, 1])
  const scowl = facets(shell, [shell.scowl, 1])
  if (lips) {
    grin.push(...facets(lips))
    scowl.push(...facets(lips, [lips.scowl, 1]))
  }
  return [grin, scowl]
}
