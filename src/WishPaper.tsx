import type { ReactNode } from 'react'
import type { Choice } from './prompts'
import './wishPaper.css'

export function WishPaper({
  className,
  rarity,
  children,
}: {
  className: string
  rarity: Choice['rarity']
  children: ReactNode
}) {
  return (
    <span className={className} data-rarity={rarity}>
      {rarity === 'legendary' && <span className="sunbeams" aria-hidden />}
      {children}
    </span>
  )
}
