// The eight drawings occupy the same private-use slots in both Orange Hand weights.
const glyphs = {
  narrowHouse: '\uE000',
  restart: '\uE001',
  house: '\uE002',
  turn: '\uE003',
  gem: '\uE004',
  gamepad: '\uE005',
  backpack: '\uE006',
  phone: '\uE007',
}

export function HandIcon({ name }: { name: keyof typeof glyphs }) {
  return (
    <span className="hand-icon" aria-hidden="true">
      {glyphs[name]}
    </span>
  )
}
