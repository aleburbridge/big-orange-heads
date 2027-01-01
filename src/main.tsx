import '@fontsource/alfa-slab-one/latin-400.css'
import '@fontsource/special-elite/latin-400.css'
import '@fontsource/anton/latin-400.css'
import '@fontsource/noto-sans-symbols-2/400.css'
import './base.css'
import './sky/drift.css'
import { createRoot } from 'react-dom/client'
import { Host } from './Host'
import { Controller } from './Controller'
import { lazy, Suspense } from 'react'
import { DemoLink } from './demo/Link'
import { ReadyIllustration } from './Arena'
import './demo/preview.css'
import { installButtonSounds } from './hostAudio'

installButtonSounds()
const room =
  import.meta.env.MODE === 'pages'
    ? location.hash.match(/^#join=([a-zA-Z0-9_-]+)$/)?.[1]
    : location.pathname.match(/^\/join\/([a-zA-Z0-9]+)\/?$/)?.[1]
const demo = new URLSearchParams(location.search).has('demo')
const Demo = lazy(() => import('./demo/Demo'))
const ReadyPreview = lazy(() => import('./demo/ReadyPreview'))
createRoot(document.getElementById('root')!).render(
  room ? (
    <Controller room={room} />
  ) : (
    <ReadyIllustration value={ReadyPreview}>
      {demo ? (
        <Suspense fallback={null}>
          <Demo />
        </Suspense>
      ) : (
        <Host lobbyActions={<DemoLink />} />
      )}
    </ReadyIllustration>
  ),
)
