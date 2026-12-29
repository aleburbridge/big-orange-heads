import { existsSync } from 'node:fs'
import { buildWeb, cargo } from './toolchain.mjs'
if (!existsSync('dist/index.html')) buildWeb()
const args = process.argv.slice(2)
if (!args.some((arg) => ['--http', '--http-lan', '--cert', '--key', '--https'].includes(arg))) {
  args.unshift('--http-lan')
}
cargo('run', '--', ...args.filter((arg) => arg !== '--https'))
