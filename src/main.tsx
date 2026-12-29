import '@fontsource/alfa-slab-one/latin-400.css'
import '@fontsource/special-elite/latin-400.css'
import '@fontsource-variable/dm-sans/index.css'
import '@fontsource/anton/latin-400.css'
import '@fontsource/noto-sans-symbols-2/400.css'
import './base.css'
import { createRoot } from 'react-dom/client'
import { Host } from './Host'
import { Controller } from './Controller'

const room = location.pathname.match(/^\/join\/([a-zA-Z0-9]+)\/?$/)?.[1]
createRoot(document.getElementById('root')!).render(room ? <Controller room={room} /> : <Host />)
