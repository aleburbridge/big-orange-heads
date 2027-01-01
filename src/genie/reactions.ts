import { facets } from './mask'
import stephane from './pieces/bejeweled.json'
import { drama } from './drama'
import reactions from './pieces/reactions.json'
import { defaultMask, type Mask } from './selection'

export async function heartExpressions(mask: Mask) {
  if (mask === 'drama') return [drama(0), drama(1)]
  const shell = mask === defaultMask ? stephane : (await import(`./models/${mask}.json`)).default
  const poses = reactions[mask]
  const grin = facets(shell, [poses.grin, 1])
  const scowl = facets(shell, [poses.scowl, 1])
  if ('lips' in poses) {
    const { lips } = poses
    grin.push(...facets(lips))
    scowl.push(...facets(lips, [lips.scowl, 1]))
  }
  return [grin, scowl]
}
