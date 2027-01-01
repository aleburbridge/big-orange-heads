import { drawCat } from './cat'
import { drawPikachu } from './pikachu'
import { markerPose, type Drop, type Landing } from './respawn'

export function drawMarker(
  c: CanvasRenderingContext2D,
  drop: Drop,
  landing: Landing,
  small: boolean,
  genie: boolean,
) {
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
  c.scale(marker.radius / 35, marker.radius / 35)
  // A single light rim and a small tip keep the face readable over lava.
  c.fillStyle = '#fff8e6'
  c.strokeStyle = '#201013'
  c.lineJoin = 'round'
  c.lineWidth = 3
  c.beginPath()
  c.arc(0, 0, 35, Math.PI * 0.6, Math.PI * 2.4)
  c.lineTo(0, 47)
  c.closePath()
  c.stroke()
  c.fill()
  c.beginPath()
  c.arc(0, 0, 31, 0, Math.PI * 2)
  c.clip()
  c.fillStyle = '#30231f'
  c.fillRect(-31, -31, 62, 62)
  if (genie) drawPikachu(c, 0, 45, 111, 'enter', 0)
  else drawCat(c, 0, 103, 135, 'jump', 0.5)
  c.restore()
}
