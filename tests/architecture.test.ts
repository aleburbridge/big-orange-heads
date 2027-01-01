import { readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import { parseSync } from 'vite'
import { expect, it } from 'vitest'

// Parse TS and TSX before transpilation so type-only dependencies count too.
function dependencies(file: string, code: string) {
  const { module, errors } = parseSync(file, code)
  expect(errors, file).toEqual([])
  return [
    ...module.staticImports.map((i) => i.moduleRequest.value),
    ...module.staticExports.flatMap((e) =>
      e.entries.flatMap((i) => (i.moduleRequest ? [i.moduleRequest.value] : [])),
    ),
    ...module.dynamicImports.map(({ moduleRequest: r }) => code.slice(r.start, r.end).slice(1, -1)),
  ]
}

it('allows only the entry point to import demo code from the regular application', () => {
  const violations: string[] = []
  const demo = resolve('src/demo') + sep
  for (const name of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
    const file = resolve('src', name)
    if (file.startsWith(demo) || name === 'main.tsx' || !/\.[tj]sx?$/.test(name) || name.includes('.test.'))
      continue
    for (const dependency of dependencies(file, readFileSync(file, 'utf8'))) {
      const target = dependency.startsWith('/')
        ? resolve('.' + dependency)
        : resolve(dirname(file), dependency)
      if ((target + sep).startsWith(demo)) violations.push(name + ' imports ' + dependency)
    }
  }
  expect(violations).toEqual([])
})
