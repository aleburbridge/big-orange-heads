import { useId } from 'react'
import photo from '../assets/sprites/portraits/hash-browns.webp'

// Keep the original photo and isolate the smile at the top of the pile.
export function HashBrown() {
  const clip = useId()
  return (
    <svg className="hash-brown" aria-hidden="true" width="1.4em" height="1.4em" viewBox="110 12 186 186">
      <clipPath id={clip}>
        <path d="M113 104 Q115 64 140 41 Q165 15 201 15 Q239 16 266 42 Q292 69 293 106 Q293 148 265 174 Q244 195 212 194 Q171 193 143 173 Q115 152 113 104Z" />
      </clipPath>
      <image href={photo} width="447" height="447" clipPath={`url(#${clip})`} />
    </svg>
  )
}
