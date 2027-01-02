import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import './toolchain.mjs'

const [mode] = process.argv.slice(2)
const stop = mode === '--stop' && JSON.parse(readFileSync(0, 'utf8'))
const result = spawnSync(
  'cargo',
  [
    'run',
    '--quiet',
    '--locked',
    // Avoid waiting for a concurrent build of the game server.
    '--target-dir',
    'scripts/asset-lint/target',
    '--manifest-path',
    'scripts/asset-lint/Cargo.toml',
    '--',
    ...(stop ? [] : process.argv.slice(2)),
  ],
  { encoding: 'utf8' },
)

if (result.status === 0) {
  if (stop) console.log('{}')
} else {
  const errors = result.error?.message ?? result.stderr
  if (stop) {
    // A persistent failure must not keep restarting the same turn.
    const message = `Run npm run asset-lint and resolve the asset errors.\n${errors.slice(0, 4000)}`
    console.log(
      JSON.stringify(
        stop.stop_hook_active ? { systemMessage: message } : { decision: 'block', reason: message },
      ),
    )
  } else {
    console.error(errors.trimEnd())
    process.exitCode = 1
  }
}
