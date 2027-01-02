import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'

if (!existsSync('.git')) process.exit(0)

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const configured = spawnSync('git', ['config', '--get', 'core.hooksPath'], { encoding: 'utf8' })
if (configured.status === 0 && configured.stdout.trim() === '.githooks') process.exit(0)
const hooks = git('rev-parse', '--git-path', 'hooks')
if (
  configured.status !== 1 ||
  (existsSync(hooks) && readdirSync(hooks).some((name) => !name.endsWith('.sample')))
) {
  console.warn(
    'Existing Git hooks preserved. Run .githooks/pre-commit from your pre-commit hook and propagate its exit status.',
  )
  process.exit(0)
}
git('config', '--local', 'core.hooksPath', '.githooks')
