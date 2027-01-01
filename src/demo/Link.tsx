import { Gamepad2 } from 'lucide-react'
import './link.css'

export function DemoLink() {
  return (
    <button
      className="try-demo"
      title="Play with three bots in a new tab"
      onClick={() => window.open(import.meta.env.BASE_URL + '?demo', '_blank', 'noopener')}
    >
      <Gamepad2 /> <span>Play demo</span>
    </button>
  )
}
