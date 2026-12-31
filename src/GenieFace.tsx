import { useId, type ReactNode } from 'react'
import './genieFace.css'

// Cut the original clippings in their own pixel coordinates, independent of screen size.
function Cut({ path, className, children }: { path: string; className?: string; children: ReactNode }) {
  const id = useId()
  return (
    <>
      <clipPath id={id}>
        <path d={path} />
      </clipPath>
      <g className={className} clipPath={`url(#${id})`}>
        {children}
      </g>
    </>
  )
}

const art = import.meta.env.BASE_URL + 'art/'
const palace = art + 'palace.webp'
const iris = art + 'iris.webp'
const grin = art + 'grin.webp'

export function GenieFace() {
  return (
    <svg className="genie-face" viewBox="0 0 780 688">
      <image
        href={art + 'egg.webp'}
        width="585"
        height="806"
        transform="translate(390 247) scale(.665) translate(-312 -415)"
      />
      <g transform="translate(391 168) scale(.82) rotate(-6) translate(-390 -205)">
        <Cut path="M175 0 H611 V187 L567 201 551 211 528 226 471 215 439 222 397 234 330 225 320 236 290 228 241 217 214 204 178 201Z">
          <image href={palace} width="780" height="688" />
        </Cut>
      </g>
      <Expression />
    </svg>
  )
}

function Expression() {
  return (
    <g transform="translate(392 252) scale(.88) translate(-390 -270)">
      <g transform="translate(252 236) rotate(-7 64 42)">
        <Cut path="M8 35 L29 19 55 11 97 6 115 12 120 39 106 56 76 70 47 69 22 60Z">
          <image href={iris} width="128" height="84" />
          {/* Reuse the halftone paper below the eye and a strip of brow for the lash. */}
          <Cut path="M18 46 Q62 11 110 44 Q65 81 18 46Z">
            <Cut className="eyelid" path="M15 18 H112 V44 Q66 78 15 46Z">
              <image href={iris} y="32" width="128" height="84" />
              <Cut path="M15 18 H112 V43 Q65 62 15 45Z">
                <image href={iris} y="-26" width="128" height="84" />
              </Cut>
            </Cut>
          </Cut>
        </Cut>
      </g>
      {/* Mirror just the printed color eye, then turn its eyebrow upside down for the lid. */}
      <g transform="translate(921 0) scale(-1 1)">
        <Cut path="M402 260 L426 245 455 238 494 240 519 250 516 266 521 283 507 299 481 312 449 312 411 302 406 284Z">
          <image href={palace} width="780" height="688" />
          <Cut path="M414 297 Q477 240 512 290 Q474 320 414 297Z">
            <Cut className="eyelid color-lid" path="M410 263 H514 V290 Q475 323 410 296Z">
              <image href={palace} width="780" height="688" transform="translate(66 737) scale(.86 -1.75)" />
            </Cut>
          </Cut>
        </Cut>
      </g>
      <image href={grin} x="291" y="336" width="200" height="92" />
      {/* Hinge the lower lip at the corners of the smile. */}
      <g className="open-mouth">
        <g transform="matrix(1 0.03 0 1.36 0 -146)">
          <Cut path="M295 381 L320 379 Q393 437 451 367 L484 365 487 390 434 425 399 432 327 422 296 395Z">
            <image href={grin} x="291" y="336" width="200" height="92" />
          </Cut>
        </g>
        {/* Dark brown sampled from the grin in palace.webp at (326, 379). */}
        <path
          fill="#2d1307"
          d="M317 379 L334 390 347 397 358 398 365 402 374 401 383 404 394 402 401 403 411 399 418 397 440 375 453 367 Q421 423 390 423 Q349 423 317 379Z"
        />
      </g>
    </g>
  )
}
