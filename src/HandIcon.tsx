// The seven drawings occupy the same private-use slots in both Orange Hand weights.
const glyphs = {
  narrowHouse: '\uE000',
  restart: '\uE001',
  house: '\uE002',
  turn: '\uE003',
  gem: '\uE004',
  shadedGem: '\uE005',
  gamepad: '\uE006',
}

export function HandIcon({ name }: { name: keyof typeof glyphs }) {
  return (
    <span className="hand-icon" aria-hidden="true">
      {glyphs[name]}
    </span>
  )
}
