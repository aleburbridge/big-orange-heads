// Shared entry points for development, CI and the native bundler.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../', import.meta.url))
export const windows = process.platform === 'win32'
export const binary = windows ? 'orange-host.exe' : 'orange-host'
export const cargoHome = process.env.CARGO_HOME || path.join(homedir(), '.cargo')
process.chdir(root)
process.env.PATH = path.join(cargoHome, 'bin') + path.delimiter + process.env.PATH
// Integration checks load the same local debug binary even with a global Cargo config.
process.env.CARGO_TARGET_DIR = path.join(root, 'server', 'target')

export function run(program, args, cwd = root) {
  execFileSync(program, args, { stdio: 'inherit', cwd })
}

export function cargo(action, ...args) {
  run('cargo', [action, '--locked', '--manifest-path', 'server/Cargo.toml', ...args])
}

export function buildWeb() {
  function npm(args) {
    // cmd.exe only sees the fixed npm commands below, never launcher options.
    if (windows) run('cmd.exe', ['/d', '/c', 'npm.cmd', ...args])
    else run('npm', args)
  }
  if (!existsSync('node_modules/vite/package.json')) npm(['ci'])
  npm(['run', 'build'])
}

export function runLinter(name) {
  const result = spawnSync(
    'cargo',
    [
      'run',
      '--quiet',
      '--locked',
      // Avoid waiting for a concurrent build of the game server.
      '--target-dir',
      'scripts/lint-big-orange-heads/target',
      '--manifest-path',
      'scripts/lint-big-orange-heads/Cargo.toml',
      '--bin',
      name,
      '--',
      ...process.argv.slice(2),
    ],
    { stdio: 'inherit' },
  )

  if (result.error) console.error(result.error.message)
  process.exitCode = result.status ?? 1
}
