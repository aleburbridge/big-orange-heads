import { useId, type ReactNode } from 'react'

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

export function LobbyEyes() {
  const iris = import.meta.env.BASE_URL + 'art/iris.webp'
  const palace = import.meta.env.BASE_URL + 'art/palace.webp'
  return (
    <svg className="palace-eyes" viewBox="0 0 780 688">
      <g transform="translate(252 236) rotate(-7 64 42)">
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
      </g>
      {/* Mirror just the printed color eye, then turn its eyebrow upside down for the lid. */}
      <g transform="translate(921 0) scale(-1 1)">
        <Cut path="M401 239 L520 239 521 306 399 306Z">
          <image href={palace} width="780" height="688" />
        </Cut>
        <Cut path="M414 297 Q477 240 512 290 Q474 320 414 297Z">
          <Cut className="eyelid color-lid" path="M410 263 H514 V290 Q475 323 410 296Z">
            <image href={palace} width="780" height="688" transform="translate(66 737) scale(.86 -1.75)" />
          </Cut>
        </Cut>
      </g>
    </svg>
  )
}
