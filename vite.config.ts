import { defineConfig } from 'vite'
const backend = 'http://127.0.0.1:18544'
export default defineConfig({
  server: {
    host: '127.0.0.1',
    proxy: {
      '/ws': { target: backend, ws: true },
      '/config.json': backend,
      '/big-orange-heads-options.json': backend,
    },
  },
  build: { target: 'es2022' },
})
