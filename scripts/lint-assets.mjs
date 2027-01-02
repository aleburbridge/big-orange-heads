import { spawnSync } from 'node:child_process'
import './toolchain.mjs'

const result = spawnSync(
  'cargo',
  [
    'run',
    '--quiet',
    '--locked',
    // Avoid waiting for a concurrent build of the game server.
    '--target-dir',
    'scripts/lint-assets/target',
    '--manifest-path',
    'scripts/lint-assets/Cargo.toml',
    '--',
    ...process.argv.slice(2),
  ],
  { stdio: 'inherit' },
)

if (result.error) console.error(result.error.message)
process.exitCode = result.status ?? 1
