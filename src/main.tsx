import '@fontsource/alfa-slab-one/latin-400.css'
import '@fontsource/special-elite/latin-400.css'
import '@fontsource/anton/latin-400.css'
import '@fontsource/noto-sans-symbols-2/400.css'
import './base.css'
import './sky/drift.css'
import { createRoot } from 'react-dom/client'
import { lazy } from 'react'
import { DemoLink } from './demo/Link'
import './demo/preview.css'
import { installButtonSounds } from './hostAudio'

installButtonSounds()
const room =
  import.meta.env.MODE === 'pages'
    ? location.hash.match(/^#join=([a-zA-Z0-9_-]+)$/)?.[1]
    : location.pathname.match(/^\/join\/([a-zA-Z0-9]+)\/?$/)?.[1]
const root = createRoot(document.getElementById('root')!)
if (room) {
  const { Controller } = await import('./Controller')
  root.render(<Controller room={room} />)
} else {
  const demo = new URLSearchParams(location.search).has('demo')
  const [{ ReadyIllustration }, stage] = await Promise.all([
    import('./Arena'),
    demo
      ? import('./demo/Demo').then(({ default: Demo }) => <Demo />)
      : import('./Host').then(({ Host }) => <Host lobbyActions={<DemoLink />} />),
  ])
  const ReadyPreview = lazy(() => import('./demo/ReadyPreview'))
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  function render() {
    root.render(<ReadyIllustration value={reduced.matches ? null : ReadyPreview}>{stage}</ReadyIllustration>)
  }
  reduced.addEventListener('change', render)
  render()
}
