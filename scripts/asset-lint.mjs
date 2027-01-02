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
    'scripts/asset-lint/target',
    '--manifest-path',
    'scripts/asset-lint/Cargo.toml',
    '--',
    ...process.argv.slice(2),
  ],
  { stdio: 'inherit' },
)

if (result.error) console.error(result.error.message)
process.exitCode = result.status ?? 1
