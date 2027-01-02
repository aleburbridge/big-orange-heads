import { globSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { modelGeometry } from './scripts/genie-geometry.mjs'

const backend = 'http://127.0.0.1:18544'

// These files are selected by name at runtime. Keep their paths relative to
// BASE_URL while letting Vite bundle static imports and inline Temple tiles.
const media = ['assets/audio/*/*.webm', 'assets/sprites/*/**/*.{svg,webm,webp}']
const bundled = [
  'assets/audio/{instruments,temple-run}',
  'assets/sprites/{arcade,chess,genie-hands,portraits,showdown,sky}',
  'assets/sprites/temple/26.2',
]

export default defineConfig({
  plugins: [
    modelGeometry(),
    {
      name: 'runtime-media',
      apply: 'build',
      generateBundle(_, bundle) {
        for (const path of globSync(media, { exclude: bundled })) {
          const fileName = path.replaceAll('\\', '/')
          if (!bundle[fileName]) this.emitFile({ type: 'asset', fileName, source: readFileSync(path) })
        }
      },
    },
  ],
  server: {
    host: '127.0.0.1',
    proxy: {
      '/ws': { target: backend, ws: true },
      '/config.json': backend,
      '/big-orange-heads-options.json': backend,
    },
  },
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        assetFileNames({ originalFileNames }) {
          const source = originalFileNames.find((path) => path.startsWith('assets/'))
          if (!source) return 'assets/[name]-[hash][extname]'
          if (source.startsWith('assets/sprites/')) return source
          return source.slice(0, source.lastIndexOf('/') + 1) + '[name]-[hash][extname]'
        },
      },
    },
  },
})
