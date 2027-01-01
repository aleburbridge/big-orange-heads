import type { Round, RoundPlayer, Side } from '../types'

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

// Live labels often receive many identical packets between visible changes.
export function setText(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value
}

export function photo(parent: HTMLElement, name: string, className: string) {
  return element(parent, 'span', className + ' scrap scrap-' + name)
}

export function side(r: Round, p: RoundPlayer): Side {
  return p.id === r.genieId ? 'genie' : 'humans'
}

export function requireValue(key: string, valid: boolean) {
  if (!valid) throw new Error('Invalid option minigames.' + key)
}

export { record } from '../messages'
