import { useState } from 'react'
import { GenieArt } from './GenieArt'
import { defaultMask, masks, portrait, type Mask } from './genie/selection'
import './mask-picker.css'

export function MaskPicker({
  label,
  selected,
  choose,
  taken = [],
  preview = false,
}: {
  label: string
  selected?: Mask
  taken?: readonly Mask[]
  choose: (mask: Mask) => void
  preview?: boolean
}) {
  const [candidate, setCandidate] = useState<Mask>()
  const shown = candidate ?? selected ?? defaultMask
  return (
    <fieldset className="mask-picker">
      <legend>{label}</legend>
      {preview && (
        <div className="mask-preview" aria-hidden="true">
          <GenieArt part="face" mask={shown} />
          {masks[shown]}
        </div>
      )}
      {(Object.keys(masks) as Mask[]).map((id) => (
        <button
          key={id}
          disabled={taken.includes(id)}
          title={taken.includes(id) ? 'Already chosen' : undefined}
          aria-label={masks[id]}
          data-selection-sound={id}
          aria-pressed={selected === id}
          onPointerEnter={() => preview && setCandidate(id)}
          onPointerLeave={() => setCandidate(undefined)}
          onFocus={() => preview && setCandidate(id)}
          onBlur={() => setCandidate(undefined)}
          onClick={() => choose(id)}
        >
          <img src={portrait(id)} alt="" />
          {masks[id]}
        </button>
      ))}
    </fieldset>
  )
}
