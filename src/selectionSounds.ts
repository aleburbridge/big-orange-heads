import { isMask, type Mask } from './genie/selection'
import mask1 from '../assets/audio/mask-select-1.webm'
import mask2 from '../assets/audio/mask-select-2.webm'
import mask3 from '../assets/audio/mask-select-3.webm'
import mask4 from '../assets/audio/mask-select-4.webm'
import mask5 from '../assets/audio/mask-select-5.webm'
import mask6 from '../assets/audio/mask-select-6.webm'
import mask7 from '../assets/audio/mask-select-7.webm'
import mask8 from '../assets/audio/mask-select-8.webm'
import ready1 from '../assets/audio/ready-select-1.webm'
import ready2 from '../assets/audio/ready-select-2.webm'
import ready3 from '../assets/audio/ready-select-3.webm'
import ready4 from '../assets/audio/ready-select-4.webm'
import ready5 from '../assets/audio/ready-select-5.webm'
import click from '../assets/audio/wish-click.webm'
import wish1 from '../assets/audio/wish-select-1.webm'
import wish2 from '../assets/audio/wish-select-2.webm'
import wish3 from '../assets/audio/wish-select-3.webm'
import wish4 from '../assets/audio/wish-select-4.webm'
import wish5 from '../assets/audio/wish-select-5.webm'
import rare from '../assets/audio/wish-select-rare.webm'
import legendary from '../assets/audio/wish-select-legendary.webm'

const maskClips: Record<Mask, string> = {
  tiki: mask1,
  drama: mask2,
  oni: mask3,
  bejeweled: mask4,
  plague: mask5,
  cat: mask6,
  majora: mask7,
  bat: mask8,
}
const ready = [ready1, ready2, ready3, ready4, ready5]
const wishes = [wish1, wish2, wish3, wish4, wish5]

export function selectionSound(key: string | undefined) {
  if (isMask(key)) return maskClips[key]
  if (key === 'wish-click') return click
  if (key === 'rare') return rare
  if (key === 'legendary') return legendary
  if (key === 'ready') return ready[Math.floor(Math.random() * ready.length)]
  if (key === 'common' || key === 'head') return wishes[Math.floor(Math.random() * wishes.length)]
}
