import { memo, useRef, useLayoutEffect } from 'react'
import './lettering.css'

// Each advance is measured in cap heights. The atlases are composed of
// individually clipped letters from printed type and theatre posters.
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const imprints = letters + '0123456789!?.:%+,-’/$×&'
const posters = ['ABCEGHIKLNOPRSTUW', 'ABCDEGHILNORSTU', 'ABDEGHINORS', 'ABDEGHINORS']
const advances = [
  0.79, 0.836, 0.709, 0.881, 0.81, 0.711, 0.894, 0.824, 0.39, 0.635, 0.72, 0.658, 0.935, 0.73, 0.86, 0.811,
  0.77, 0.822, 0.725, 0.761, 0.748, 0.791, 1.08, 0.715, 0.858, 0.75, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6,
  0.6, 0.6, 0.587, 0.761, 0.478, 0.478, 0.759, 1, 0.449, 0.783, 0.413, 0.765, 0.551, 0.87, 0.808, 0.712,
  0.831, 0.667, 0.887, 0.684, 0.692, 0.839, 0.797, 0.387, 0.55, 0.783, 0.772, 0.884, 0.765, 0.78, 0.694, 0.76,
  0.842, 0.62, 0.752, 0.785, 0.769, 1.016, 0.75, 0.868, 0.683, 0.476, 0.448, 0.444, 0.452, 0.427, 0.411,
  0.478, 0.441, 0.215, 0.46, 0.503, 0.42, 0.609, 0.462, 0.458, 0.439, 0.425, 0.477, 0.459, 0.459, 0.466,
  0.428, 0.698, 0.451, 0.456, 0.442,
]
const posterAdvances = [
  0.6, 0.63, 0.6, 0.6, 0.6, 0.57, 0.28, 0.6, 0.51, 0.56, 0.6, 0.6, 0.6, 0.6, 0.56, 0.6, 0.87, 0.712, 0.677,
  0.627, 0.788, 0.569, 0.702, 0.608, 0.345, 0.491, 0.724, 0.67, 0.672, 0.482, 0.638, 0.627, 0.689, 0.716,
  0.758, 0.715, 0.657, 0.91, 0.421, 0.83, 0.788, 0.607, 0.829, 0.652, 0.94, 0.649, 0.502, 0.802, 0.752, 0.73,
  0.689, 0.783, 0.767, 0.799,
]
const logoWidths = [
  0.716, 0.421, 0.657, 0.783, 0.767, 0.652, 0.689, 0.802, 0.502, 0.608, 0.53, 0.712, 0.788, 0.482,
]
const rotations = [-3, 1.3, -0.8, 2, -2.7, 1.5, -1]
const lifts = [0, 2, -3, 0, 1, -2, 1]
const position = (index: number, cols: number, rows: number) =>
  ((index % cols) * 100) / (cols - 1) + '% ' + (Math.floor(index / cols) * 100) / (rows - 1) + '%'

export const Masthead = memo(function Masthead() {
  return (
    <h1 className="masthead" aria-label="Big Orange Heads">
      {[0, 3, 9].map((start, j) => (
        <span className="cut-word" key={start} aria-hidden="true">
          {logoWidths.slice(start, [3, 9, 14][j]).map((advance, i) => (
            <span
              key={i}
              className="cut-letter"
              style={{
                flexGrow: advance,
                backgroundPosition: position(start + i, 7, 2),
                transform: 'translateY(' + lifts[i] + '%) rotate(' + rotations[(start + i) % 7] + 'deg)',
                animationDelay: (start + i) * 34 + 'ms',
              }}
            />
          ))}
        </span>
      ))}
    </h1>
  )
})

type Style = 'paper' | 'sky' | 'book'
// Letter choices stay the same on every render. Numbers use a single face.
function glyph(c: string, i: number, style: Style) {
  const variant = style === 'sky' ? [0, 0, 3, 0, 2, 1, 0] : style === 'book' ? [1, 1, -1, 1, 2, -1] : [-1]
  const face = variant[i % variant.length]
  const idx = posters[face]?.indexOf(c) ?? -1
  if (idx >= 0 && !(face === 3 && 'NI'.includes(c))) {
    const n = idx + [0, 17, 32, 43][face]
    return { width: posterAdvances[n], className: 'cut-letter poster-letter', position: position(n, 12, 5) }
  }
  const specimen = [0, 1, 2, 0, 1, 0, 2]
  const f = letters.includes(c) ? specimen[i % specimen.length] : 0
  const n = f === 0 ? imprints.indexOf(c) : imprints.length + (f - 1) * letters.length + letters.indexOf(c)
  if (n < 0) return null
  return { width: advances[n], className: 'cut-letter', position: position(n, 16, 7) }
}

// The imperative minigames and React views use the exact same setter.
// Text nodes preserve the real spelling for screen readers, translation and copy.
export function ink(node: HTMLElement, text: string, stock: Style = 'paper') {
  const label = document.createElement('span')
  label.className = 'cut-type'
  const title = document.createElement('span')
  title.className = 'read-title'
  title.textContent = text
  label.append(title)
  let j = 0
  text
    .replaceAll("'", '’')
    .toUpperCase()
    .split(' ')
    .forEach((word, w) => {
      if (w > 0) label.append(' ')
      const block = document.createElement('span')
      block.className = 'cut-word'
      block.ariaHidden = 'true'
      Array.from(word).forEach((c, i) => {
        const g = glyph(c, j++, stock)
        if (!g) {
          block.append(c)
          return
        }
        const cut = document.createElement('span')
        cut.className = g.className
        Object.assign(cut.style, {
          width: g.width + 'em',
          backgroundPosition: g.position,
          rotate: rotations[i % 7] + 'deg',
          translate: '0 ' + lifts[i % 7] + '%',
        })
        block.append(cut)
      })
      label.append(block)
    })
  node.textContent = ''
  node.append(label)
}

export const CutType = memo(function CutType({
  children,
  stock = 'paper',
}: {
  children: string
  stock?: Style
}) {
  const root = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => ink(root.current!, children, stock), [children, stock])
  return <span ref={root} />
})
