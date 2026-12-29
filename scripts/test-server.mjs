import { cargo, run } from './toolchain.mjs'
cargo('test')
cargo('build')
run(process.execPath, ['server/test-network.mjs'])
