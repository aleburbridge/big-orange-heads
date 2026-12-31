import { drawCat } from './cat'
import { markerPose, type Drop, type Landing } from './respawn'

export function drawMarker(c: CanvasRenderingContext2D, drop: Drop, landing: Landing, small: boolean) {
  if (drop.incoming < 2) return
  // Match the canvas crop and leave room for the seat name or phone controls.
  const { clientWidth, clientHeight } = c.canvas
  const aspect = clientWidth / clientHeight || 480 / 854
  const cover = small || getComputedStyle(c.canvas).objectFit === 'cover'
  const height = cover ? Math.min(854, 480 / aspect) : 854
  const inset = cover ? Math.max(0, (480 - 854 * aspect) / 2) : 0
  const top = (854 - height) * (small ? 0.55 : 0.5) + height * (small ? 0.17 : 0.085)
  const marker = markerPose(drop, landing, top, inset)
  if (!marker) return

  c.save()
  c.imageSmoothingEnabled = true
  c.globalAlpha = marker.alpha
  c.translate(marker.x, marker.y)
  c.scale(marker.radius / 50, marker.radius / 50)
  const ink = '#201013'
  const gold = '#ffcf37'
  const cream = '#fff5cd'
  const start = -Math.PI / 2
  const turn = Math.PI * 2

  // A gold pointer and a dark keyline stay visible over both stone and lava.
  c.lineJoin = 'round'
  c.lineWidth = 5
  c.strokeStyle = ink
  c.fillStyle = gold
  c.beginPath()
  c.moveTo(-21, 41)
  c.lineTo(0, 70)
  c.lineTo(21, 41)
  c.closePath()
  c.fill()
  c.stroke()
  c.beginPath()
  c.arc(0, 0, 48, 0, turn)
  c.fillStyle = ink
  c.fill()
  c.stroke()
  c.strokeStyle = cream
  c.lineWidth = 3
  c.stroke()
  c.beginPath()
  c.arc(0, 0, 41, start, start + marker.progress * turn)
  c.lineWidth = 7
  c.lineCap = 'round'
  c.strokeStyle = gold
  c.stroke()

  // Use the face from the supplied jump, framed tightly enough to read
  // even in the small host panels.
  c.beginPath()
  c.arc(0, 0, 35, 0, turn)
  c.clip()
  c.fillStyle = '#237c85'
  c.fillRect(-35, -35, 70, 70)
  drawCat(c, 0, 115, 151, 'jump', 0.5)
  c.restore()
}
