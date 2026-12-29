// Build a complete offline distribution for the current operating system.
// No Node, Rust, external fonts, or package manager needed on the host computer.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { binary, buildWeb, cargo, cargoHome, root, run, windows } from './toolchain.mjs'

const mac = process.platform === 'darwin'
const universal = process.argv.includes('--universal')
const platform = mac ? 'macos' : windows ? 'windows' : 'linux'
if (universal && !mac) throw Error('--universal requires macOS with Apple command line tools')
const id = 'big-orange-heads-' + platform + '-' + (universal ? 'universal' : process.arch)
const releaseDir = path.join(root, 'release')
mkdirSync(releaseDir, { recursive: true })
const stage = mkdtempSync(path.join(releaseDir, '.building-'))
const product = 'Big Orange Heads'
const folder = path.join(stage, product)
const dest = path.join(folder, 'bin', binary)
const launcher = windows ? 'Play Big Orange Heads.cmd' : mac ? 'Play Big Orange Heads.command' : 'play.sh'

function buildServer() {
  mkdirSync(path.dirname(dest), { recursive: true })
  if (universal) {
    const targets = ['aarch64-apple-darwin', 'x86_64-apple-darwin']
    run('rustup', ['target', 'add', ...targets])
    for (const target of targets) cargo('build', '--release', '--target', target)
    run('lipo', [
      '-create',
      ...targets.map((t) => path.join('server/target', t, 'release', binary)),
      '-output',
      dest,
    ])
    for (const arch of ['arm64', 'x86_64']) run('lipo', [dest, '-verify_arch', arch])
  } else {
    cargo('build', '--release')
    cpSync(path.join('server/target/release', binary), dest)
  }
  if (mac) {
    run('codesign', ['--force', '--sign', '-', dest])
    run('codesign', ['--verify', '--strict', dest])
  }
  const launch = windows
    ? '@echo off\r\ncd /d "%~dp0"\r\nbin\\orange-host.exe --open --http-lan\r\nif errorlevel 1 pause\r\n'
    : '#!/bin/sh\ncd "$(dirname "$0")" || exit 1\nexec ./bin/orange-host --open --http-lan\n'
  const entry = path.join(folder, launcher)
  writeFileSync(entry, launch)
  if (!windows) {
    chmodSync(entry, 0o755)
    chmodSync(dest, 0o755)
  }
}

// Keep shipped dependency licenses with the app, including locally bundled fonts.
function notices() {
  const sections = []
  function add(label, dir) {
    if (!existsSync(dir)) return
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      if (file.isFile() && /^(license|licence|copyright|notice|ofl)(\b|\.)/i.test(file.name))
        sections.push(label + ' · ' + file.name + '\n\n' + readFileSync(path.join(dir, file.name), 'utf8'))
    }
  }
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  for (const [dir, p] of Object.entries(lock.packages))
    if (dir && !p.dev) add(dir.split('node_modules/').at(-1) + ' ' + p.version, dir)
  const registry = path.join(cargoHome, 'registry', 'src')
  const tree = execFileSync(
    'cargo',
    [
      'tree',
      '--locked',
      '--manifest-path',
      'server/Cargo.toml',
      '--prefix',
      'none',
      '-e',
      'normal',
      '--format',
      '{p}',
    ],
    { encoding: 'utf8' },
  )
  const crates = new Set(
    Array.from(tree.matchAll(/^(\S+) v(\S+)/gm), ([, id, version]) => id + '-' + version),
  )
  if (existsSync(registry)) {
    for (const registryId of readdirSync(registry))
      for (const id of [...crates].sort()) add(id, path.join(registry, registryId, id))
  }
  writeFileSync(path.join(folder, 'Third-party notices.txt'), sections.join('\n\n' + '='.repeat(72) + '\n\n'))
}

async function smoke() {
  // Launch from outside the bundle. Port 0 asks the OS for an unused local port.
  const child = spawn(dest, ['--http', '--port', '0'], { cwd: stage, stdio: ['ignore', 'pipe', 'inherit'] })
  const done = once(child, 'exit')
  const timer = setTimeout(() => child.kill(), 20000)
  try {
    const [line] = await Promise.race([
      once(child.stdout, 'data'),
      done.then(([code]) => {
        throw Error('Server exited before startup (' + code + ')')
      }),
    ])
    const url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
    assert.ok(url, 'Rust server must print its live URL')
    async function read(route) {
      const response = await fetch(url + route, { signal: AbortSignal.timeout(5000) })
      assert.equal(response.status, 200, route)
      return response.text()
    }
    assert.equal(JSON.parse(await read('/config.json')).origin, url)
    const html = await read('/')
    assert.equal(html, readFileSync('dist/index.html', 'utf8'))
    assert.equal(await read('/join/ABCD1234'), html)
    const script = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
    assert.ok(script)
    assert.ok((await read(script)).length > 0)
    const settings = '/big-orange-heads-options.json'
    assert.deepEqual(JSON.parse(await read(settings)), JSON.parse(readFileSync('spec' + settings, 'utf8')))
    console.log('Packaged server verified with host, controller, JavaScript and settings.')
  } finally {
    clearTimeout(timer)
    child.kill()
    await done
  }
}

try {
  buildWeb()
  buildServer()
  for (const name of ['dist', 'spec', 'docs', 'README.md', 'LICENSE']) {
    if (existsSync(name))
      cpSync(name, path.join(folder, name), {
        recursive: true,
        filter: (file) => !file.endsWith('.DS_Store'),
      })
  }
  notices()
  writeFileSync(
    path.join(folder, 'START HERE.txt'),
    [
      'Big Orange Heads',
      '',
      '1. Extract the full folder. Connect the host and 2–8 phones to trusted private Wi-Fi.',
      '2. Run ' + launcher + ' and keep its window open. Allow local connections on your private network.',
      '3. Open the printed address if the browser does not start. Scan the QR code on each phone.',
      '4. Stop the server with Ctrl+C. Reloading the shared screen ends the room.',
      '',
      'The launcher uses unencrypted touch mode. For optional motion and microphone input, see docs/network.md.',
      'Never throw a phone. Use a swipe or gentle lift while keeping hold of the device.',
      '',
      'The server binary is built in Rust. No build tools are needed to play.',
      'See spec/big-orange-heads-game.md for the rules and docs/packaging.md for platform guidance.',
      '',
    ].join(windows ? '\r\n' : '\n'),
  )
  await smoke()
  const zip = id + '.zip'
  if (windows) {
    run(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "$ErrorActionPreference='Stop'; Compress-Archive -LiteralPath 'Big Orange Heads' -DestinationPath 'bundle.zip'",
      ],
      stage,
    )
  } else run('zip', ['-q', '-r', 'bundle.zip', product], stage)
  // Stage completely before replacing the generated artifact. Do not overwrite extracted games.
  renameSync(path.join(stage, 'bundle.zip'), path.join(releaseDir, zip))
  console.log('Built release/' + zip)
} finally {
  rmSync(stage, { recursive: true, force: true })
}
