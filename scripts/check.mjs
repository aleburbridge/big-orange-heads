import { spawn } from 'node:child_process'
import { once } from 'node:events'
import './toolchain.mjs'

async function run(command, ...args) {
  const child = spawn(command, args, { stdio: 'inherit' })
  const [code, signal] = await once(child, 'close')
  if (code !== 0) throw new Error(`${args.join(' ')} failed (${signal ?? code})`)
}

const npm = (script, ...args) => run(process.execPath, process.env.npm_execpath, 'run', script, '--', ...args)
const node = (file) => run(process.execPath, file)
const cargo = (task) => run('cargo', task, '--locked', '--manifest-path', 'server/Cargo.toml')

// Keep assertions and overflow checks. These disposable binaries need no debug symbols.
process.env.CARGO_PROFILE_DEV_DEBUG ??= '0'
process.env.CARGO_PROFILE_TEST_DEBUG ??= '0'
// The preview needs only dist. Transport and multiplayer use separate ports.
const full = !process.argv.includes('--e2e')
const web = full ? npm('build') : Promise.resolve()
const server = full ? cargo('build') : Promise.resolve()
// Let every started process finish cleanup even when another check fails.
const results = await Promise.allSettled([
  full && npm('test', '--maxWorkers=4'),
  full && server.then(() => cargo('test')),
  full && Promise.all([web, server]).then(() => node('server/test-network.mjs')),
  node('tests/gameSound.mjs'),
  node('tests/roundContracts.mjs'),
  web.then(() => node('tests/controller.mjs')),
  Promise.all([web, server]).then(() => node('tests/play.mjs')),
])
const failures = new Set(
  results.filter((result) => result.status === 'rejected').map((result) => result.reason),
)
if (failures.size) throw new AggregateError([...failures], 'Checks failed')
