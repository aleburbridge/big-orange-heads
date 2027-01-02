import { execFileSync } from 'node:child_process'
import { lstatSync, readdirSync } from 'node:fs'
import { posix } from 'node:path'

const args = process.argv.slice(2)
if (args.length && (args.length !== 1 || args[0] !== '--staged')) {
  console.error('Usage: lint-docs [--staged]')
  process.exit(1)
}

function check(path, regular) {
  if (regular && posix.extname(path) === '.md') return
  console.error(
    `lint-docs: ${JSON.stringify(path)} — Only regular .md files belong in docs/. Put artwork in assets/ per assets/AGENTS.md.`,
  )
  process.exitCode = 1
}

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = dir + '/' + entry.name
    if (entry.isDirectory()) walk(path)
    else check(path, entry.isFile())
  }
}

if (args[0] === '--staged') {
  // Read the full index, including files removed from disk after staging.
  const index = execFileSync('git', ['ls-files', '--stage', '-z', '--', 'docs'], { encoding: 'utf8' })
  for (const entry of index.split('\0')) {
    if (entry) check(entry.slice(entry.indexOf('\t') + 1), entry.startsWith('100'))
  }
} else {
  const docs = lstatSync('docs', { throwIfNoEntry: false })
  if (docs?.isDirectory()) walk('docs')
  else if (docs) check('docs', false)
}
