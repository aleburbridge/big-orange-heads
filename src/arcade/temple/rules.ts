import type { Options } from '../../types'
import { requireValue } from '../shared'
export function validateTemple(options: Options) {
  const c = options.minigames.templeRun
  requireValue(
    'templeRun.blocksPerSecond',
    Number.isFinite(c?.blocksPerSecond) && c.blocksPerSecond >= 5 && c.blocksPerSecond <= 8,
  )
  requireValue(
    'templeRun.speedPerLevel',
    Number.isFinite(c.speedPerLevel) && c.speedPerLevel >= 0 && c.speedPerLevel <= 0.05,
  )
}
