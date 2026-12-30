// Checkpoints come from the same build. Check the relationships TypeScript cannot express.
export function check(condition: unknown, detail: string): asserts condition {
  if (!condition) throw Error('Invalid checkpoint: ' + detail)
}

export function checkIds(label: string, ids: readonly string[], allowed: readonly string[], exact = false) {
  check(
    new Set(ids).size === ids.length &&
      ids.every((id) => allowed.includes(id)) &&
      (!exact || ids.length === allowed.length),
    label,
  )
}

export const count = (n: number) => Number.isSafeInteger(n) && n >= 0
export const time = (n: number) => Number.isFinite(n) && n >= 0
