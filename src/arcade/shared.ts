import type { Round, Player, Side } from '../types'

export function element<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  className: string,
  text?: string,
) {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  parent.append(node)
  return node
}

export function photo(parent: HTMLElement, name: string, className: string) {
  return element(parent, 'span', className + ' scrap scrap-' + name)
}

export function side(r: Round, p: Player): Side {
  return p.id === r.genieId ? 'genie' : 'humans'
}

export function bonus(r: Round, p: Player) {
  return r.modifier?.side === side(r, p) ? r.modifier.id : undefined
}

export function requireValue(key: string, valid: boolean) {
  if (!valid) throw new Error('Invalid option minigames.' + key)
}

export function validateLoss(
  id: string,
  config: { baseIqLoss: number; iqLossGrowthPercentPerRound: number },
) {
  requireValue(id + '.baseIqLoss', Number.isSafeInteger(config?.baseIqLoss) && config.baseIqLoss >= 0)
  const growth = config.iqLossGrowthPercentPerRound
  requireValue(id + '.iqLossGrowthPercentPerRound', Number.isFinite(growth) && growth >= 0)
}

export function loseIQ(r: Round, config: { baseIqLoss: number; iqLossGrowthPercentPerRound: number }) {
  const loss = Math.round(
    (config.baseIqLoss * (100 + (r.roundNumber - 1) * config.iqLossGrowthPercentPerRound)) / 100,
  )
  for (const p of r.players) p.stats.iq = Math.max(0, p.stats.iq - loss)
}

export function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
