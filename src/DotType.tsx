import { genieHearts } from './messages'
import { memo, type ReactNode } from 'react'

// Five lamps per row, high bit at the left. The display never rasterizes a system font.
const rows: Record<string, number[]> = {
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 16, 30, 1, 1, 30],
  '6': [6, 8, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 2, 12],
  '+': [0, 4, 4, 31, 4, 4, 0],
  '-': [0, 0, 0, 31, 0, 0, 0],
  '/': [1, 1, 2, 4, 8, 16, 16],
  S: [15, 16, 16, 14, 1, 1, 30],
  V: [17, 17, 17, 17, 17, 10, 4],
}

// The two message rows use shorter glyphs on the same physical grid.
const compact: Record<string, number[]> = {
  '0': [7, 5, 5, 5, 7],
  '1': [2, 6, 2, 2, 7],
  '2': [7, 1, 7, 4, 7],
  '3': [7, 1, 7, 1, 7],
  '4': [5, 5, 7, 1, 1],
  '5': [7, 4, 7, 1, 7],
  '6': [7, 4, 7, 5, 7],
  '7': [7, 1, 2, 2, 2],
  '8': [7, 5, 7, 5, 7],
  '9': [7, 5, 7, 1, 7],
  '/': [1, 1, 2, 4, 4],
  ' ': [],
  A: [2, 5, 7, 5, 5],
  B: [6, 5, 6, 5, 6],
  C: [3, 4, 4, 4, 3],
  D: [6, 5, 5, 5, 6],
  E: [7, 4, 6, 4, 7],
  F: [7, 4, 6, 4, 4],
  G: [3, 4, 5, 5, 3],
  H: [5, 5, 7, 5, 5],
  I: [1, 1, 1, 1, 1],
  J: [1, 1, 1, 5, 2],
  K: [5, 5, 6, 5, 5],
  L: [4, 4, 4, 4, 7],
  M: [17, 27, 21, 17, 17],
  N: [17, 25, 21, 19, 17],
  O: [2, 5, 5, 5, 2],
  P: [6, 5, 6, 4, 4],
  Q: [2, 5, 5, 7, 3],
  R: [6, 5, 6, 5, 5],
  S: [3, 4, 2, 1, 6],
  T: [7, 2, 2, 2, 2],
  U: [5, 5, 5, 5, 7],
  V: [5, 5, 5, 5, 2],
  W: [17, 17, 21, 21, 10],
  X: [5, 5, 2, 5, 5],
  Y: [5, 5, 2, 2, 2],
  Z: [7, 1, 2, 4, 7],
}

// The Humans counter originally filled 118 cabinet units with 17 lamps.
export const pitch = 118 / 17
export const lampWidth = 0.81

function Matrix({ label, children }: { label: string; children: ReactNode }) {
  return (
    <g
      className="dot-type"
      transform={'scale(' + pitch + ')'}
      strokeWidth={lampWidth}
      fill="none"
      strokeLinecap="round"
    >
      <title>{label}</title>
      {children}
    </g>
  )
}

// Round zero-length strokes are the lit bulbs. Use the same lamps for icons and text.
function lamps(rows: number[], width: number, offset = 0) {
  let path = ''
  rows.forEach((row, y) => {
    for (let x = 0; x < width; x++)
      if (row & (1 << (width - x - 1))) path += 'M' + (offset + x) + ' ' + y + 'h0'
  })
  return path
}

const heart = lamps([10, 31, 31, 14, 4], 5)
const empty = lamps([10, 21, 17, 10, 4], 5)

export function DotHearts({ hearts, lostHeart }: { hearts: number; lostHeart: boolean }) {
  return (
    <Matrix label={hearts + ' of ' + genieHearts + ' hearts'}>
      {Array.from({ length: genieHearts }, (_, i) => (
        <g key={i} transform={'translate(' + (i * 6 - (genieHearts - 1) * 3 - 2) + ' -2)'}>
          <path d={i < hearts ? heart : empty} className={i < hearts ? 'heart-on' : 'heart-off'} />
          {lostHeart && i === hearts && <path d={heart} className="heart-lost" />}
        </g>
      ))}
    </Matrix>
  )
}

// Results and the Forum fill the same 20-by-5 bank, one column at a time.
function bank(bulb: 'round' | 'square') {
  return Array.from({ length: 100 }, (_, i) => {
    const x = Math.floor(i / 5)
    const y = 4.5 - (i % 5)
    return bulb === 'round' ? 'M' + (x + 0.5) + ' ' + y + 'h0' : 'M' + (x + 0.1) + ' ' + y + 'h.8'
  })
}
const round = bank('round')
const square = bank('square')

export function IqLights({ value, dots = false }: { value: number; dots?: boolean }) {
  const bulbs = dots ? round : square
  // Start the green pass at 101, so exact hundreds fill the whole bank.
  const overflow = value > 100 ? ((value - 1) % 100) + 1 : 0
  return (
    <>
      <path d={bulbs.join('')} stroke="#392826" />
      <path d={bulbs.slice(overflow, value).join('')} stroke="#ffae26" />
      {overflow > 0 && (
        <path className="iq-overflow" d={bulbs.slice(0, overflow).join('')} stroke="#38ef78" />
      )}
    </>
  )
}

export function DotIq({ value }: { value: number }) {
  return (
    <Matrix label={value + ' average IQ'}>
      <g transform="translate(-9.5 -2.5)">
        <IqLights value={value} dots />
      </g>
    </Matrix>
  )
}

// Position glyphs in whole lamp steps. Never stretch a readout to fill its box.
export const DotType = memo(function DotType({
  children,
  message = false,
}: {
  children: string | number
  message?: boolean
}) {
  const text = String(children)
  let path = ''
  let cursor = 0
  for (const letter of text.toUpperCase()) {
    const glyph = (message ? compact : rows)[letter]
    if (!glyph) return <text>{text}</text>
    const width = !message || 'MNW'.includes(letter) ? 5 : ' I'.includes(letter) ? 1 : 3
    path += lamps(glyph, width, cursor)
    cursor += width + 1
  }
  return (
    <Matrix label={text}>
      <path
        d={path}
        transform={'translate(' + (1 - cursor / 2) + ' ' + (message ? -2 : -3) + ')'}
        stroke="currentColor"
      />
    </Matrix>
  )
})
