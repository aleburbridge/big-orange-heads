import { useLayoutEffect, useRef } from 'react'

// Curl back from the cuff, then sweep behind the portrait to the lamp spout.
function trail(
  x: number,
  y: number,
  lampX: number,
  lampY: number,
  size: number,
  right: boolean,
  stacked: boolean,
) {
  const start = `M ${x} ${y}`
  if (stacked) {
    const mid = (y + lampY) / 2
    return right
      ? `${start} C ${x - size} ${y - size} ${x + size} ${mid} ${x} ${lampY + size * 3}
           S ${lampX - size} ${lampY - size} ${lampX} ${lampY}`
      : `${start} C ${x + size} ${y - size} ${lampX - size} ${lampY - size} ${lampX} ${lampY}`
  }

  const dx = right ? -size : size
  const dy = right ? Math.min(size, (lampY - y) * 0.38) : size
  return `${start}
    c ${1.5 * dx} ${-0.35 * size} ${0.2 * dx} ${dy + size} ${1.35 * dx} ${dy + 0.8 * size}
    c ${0.85 * dx} ${-0.2 * size} ${0.1 * dx} ${-1.2 * size} ${-0.37 * dx} ${-0.45 * size}
    C ${x - 0.55 * dx} ${y + dy + 3 * size} ${lampX - size} ${lampY - 1.4 * size} ${lampX} ${lampY}`
}

export function LobbySmoke({ players }: { players: number }) {
  const ref = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => {
    const svg = ref.current!
    const hero = svg.parentElement!
    const scene = hero.querySelector('.genie-scene')!
    const lineup = hero.querySelector('.lineup')!
    const cuffs = [hero.querySelector('.pointer-hand i')!, hero.querySelector('.palm-hand i')!]
    const palm = cuffs[1].parentElement!
    const paths = svg.querySelectorAll('path')
    const grain = svg.querySelector('feDisplacementMap')!
    let frame = 0

    // Measure in the shared hero coordinates, including card rotation and the
    // changing offset of the palm. Idle hand motion pivots around each cuff.
    function draw() {
      const bounds = svg.getBoundingClientRect()
      const lamp = scene.getBoundingClientRect()
      const x = lamp.left + lamp.width * 0.325 - bounds.left
      const y = lamp.top + lamp.height * 0.795 - bounds.top
      const size = lamp.width * 0.092
      const stacked = lamp.bottom < lineup.getBoundingClientRect().top
      svg.style.strokeWidth = String(size * 0.42)
      grain.setAttribute('scale', String(size * 0.48))
      cuffs.forEach((cuff, i) => {
        const wrist = cuff.getBoundingClientRect()
        paths[i].setAttribute(
          'd',
          trail(wrist.left - bounds.left, wrist.top - bounds.top, x, y, size, i === 1, stacked),
        )
      })
    }

    function follow() {
      draw()
      if (palm.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running'))
        frame = requestAnimationFrame(follow)
    }
    const observer = new ResizeObserver(draw)
    for (const element of [hero, scene, lineup, palm, hero.querySelector('.invitation h2')!])
      observer.observe(element)
    follow()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [players])

  return (
    <svg className="lobby-smoke" ref={ref} aria-hidden="true" fill="none" strokeLinecap="round">
      <defs>
        <filter
          id="smoke-grain"
          x="-15%"
          y="-15%"
          width="130%"
          height="130%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="3" seed="10" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <pattern id="smoke-paper" patternUnits="userSpaceOnUse" width="224" height="154">
          <rect width="224" height="154" fill="#174689" />
          <image
            x="-15"
            y="-11"
            width="254"
            height="176"
            opacity=".55"
            href={import.meta.env.BASE_URL + 'art/clouds.webp'}
          />
        </pattern>
        <g id="smoke-trails">
          <path />
          <path />
        </g>
      </defs>
      <g filter="url(#smoke-grain)">
        <use href="#smoke-trails" stroke="#23528e" opacity=".5" x="-5" y="4" />
        <use href="#smoke-trails" stroke="url(#smoke-paper)" opacity=".88" />
        <use
          href="#smoke-trails"
          stroke="#b1d4ff"
          opacity=".52"
          strokeWidth="1.8"
          strokeDasharray="29 16 4 5 64 13 5 2"
          y="-4"
        />
        <use href="#smoke-trails" stroke="#4e80ba" opacity=".7" strokeWidth="3" y="6" />
      </g>
    </svg>
  )
}
