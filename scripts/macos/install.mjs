import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { root, run } from '../toolchain.mjs'

if (process.platform !== 'darwin') throw Error('The development app requires macOS.')
const source = path.resolve(process.argv[2] ?? root)
for (const file of ['scripts/toolchain.mjs', 'package.json', 'server/Cargo.toml']) {
  if (!existsSync(path.join(source, file))) throw Error('Missing ' + file + ' in ' + source)
}
const applications = path.join(homedir(), 'Applications')
const destination = path.join(applications, 'Big Orange Heads.app')
const replacing = existsSync(destination)
if (replacing) {
  const id = execFileSync(
    'plutil',
    ['-extract', 'CFBundleIdentifier', 'raw', '-o', '-', path.join(destination, 'Contents/Info.plist')],
    { encoding: 'utf8' },
  ).trim()
  if (id !== 'net.stuffbyalex.big-orange-heads.dev')
    throw Error('Another app already exists at ' + destination)
}
mkdirSync(applications, { recursive: true })
const stage = mkdtempSync(path.join(applications, '.orange-'))
const app = path.join(stage, 'Big Orange Heads.app')
const contents = path.join(app, 'Contents')
const resources = path.join(contents, 'Resources')
const plist = path.join(contents, 'Info.plist')
try {
  mkdirSync(path.join(contents, 'MacOS'), { recursive: true })
  mkdirSync(resources)
  cpSync('scripts/macos/Info.plist', plist)
  for (const [key, value] of Object.entries({
    Checkout: source,
    Node: process.execPath,
    BuildPath: process.env.PATH,
  })) {
    run('plutil', ['-insert', key, '-string', value, plist])
  }
  run('swiftc', [
    '-parse-as-library',
    '-target',
    (process.arch === 'x64' ? 'x86_64' : 'arm64') + '-apple-macosx13.0',
    'scripts/macos/Launcher.swift',
    '-o',
    path.join(contents, 'MacOS', 'Big Orange Heads'),
  ])
  const icons = path.join(stage, 'Orange.iconset')
  mkdirSync(icons)
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const name = `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`
      run('sips', [
        '-s',
        'format',
        'png',
        '-Z',
        String(size * scale),
        'assets/sprites/art/orange.webp',
        '--out',
        path.join(icons, name),
      ])
    }
  }
  run('iconutil', ['-c', 'icns', icons, '-o', path.join(resources, 'Orange.icns')])
  run('codesign', ['--force', '--sign', '-', app])
  run('codesign', ['--verify', '--strict', app])
  const previous = path.join(stage, 'Previous.app')
  if (replacing) renameSync(destination, previous)
  try {
    renameSync(app, destination)
  } catch (error) {
    if (replacing) renameSync(previous, destination)
    throw error
  }
  console.log('Installed ' + destination + ' for ' + source)
} finally {
  rmSync(stage, { recursive: true, force: true })
}
