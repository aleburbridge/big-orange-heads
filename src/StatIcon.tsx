import type { Stat } from './types'

export const statOrder: readonly Stat[] = ['iq', 'strength', 'gold', 'piousness', 'love', 'respect', 'luck']

export function statIconUrl(stat: Stat) {
  return import.meta.env.BASE_URL + 'art/stats/' + stat + '.svg'
}

export function StatIcon({ stat }: { stat: Stat }) {
  const label = stat === 'iq' ? 'IQ' : stat[0].toUpperCase() + stat.slice(1)
  return <img className="stat-icon" src={statIconUrl(stat)} alt={label} title={label} />
}
