import { useEffect, useState } from 'react'
import { Check, Copy, Wifi } from 'lucide-react'
import QRCode from 'qrcode'
import { Modal } from './common'
import { CutType } from './Lettering'
import { GenieArt } from './GenieArt'
import type { Mask } from './genie/selection'
import { playerRange } from './gameState'
import { hosted, type LobbySeat } from './lobby'

type InvitationProps = { link: string } & (
  | { rejoin: true; mask?: never; openConnections?: never }
  | { rejoin?: false; mask: Mask; openConnections: () => void }
)

export function Invitation({ link, rejoin, mask, openConnections }: InvitationProps) {
  const [src, setSrc] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (link)
      void QRCode.toDataURL(link, {
        width: 680,
        margin: 4,
        errorCorrectionLevel: 'M',
        color: { dark: '#151318' },
      }).then(setSrc)
  }, [link])
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])
  const code = src ? <img src={src} alt="Scan this QR code with your phone" /> : <b>Opening room…</b>
  return (
    <div className="invitation">
      <h2>
        <CutType stock="book">{rejoin ? 'Scan to rejoin' : 'Scan to join'}</CutType>
        {!rejoin && (
          <span aria-hidden="true" className="lobby-hand pointer-hand">
            <GenieArt part="point" mask={mask} />
            <span className="cuff" />
          </span>
        )}
      </h2>
      {rejoin ? (
        <div className="qr">{code}</div>
      ) : (
        <button className="qr" aria-label="Connections" title="Connections" onClick={openConnections}>
          {code}
        </button>
      )}
      {!hosted && !rejoin && <small className="join-address">{link}</small>}
      {rejoin && (
        <>
          <p>
            <Wifi /> {hosted ? 'Same Wi-Fi works best' : 'Join on the same Wi-Fi'}
          </p>
          <button
            className="copy"
            disabled={!link}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link)
                setCopied(true)
              } catch {
                window.prompt('Copy this link', link)
              }
            }}
          >
            {copied ? (
              <>
                <Check /> Copied
              </>
            ) : (
              <>
                <Copy /> Copy join link
              </>
            )}
          </button>
        </>
      )}
    </div>
  )
}

export function HowToPlay({ close }: { close: () => void }) {
  return (
    <Modal title="How to play" close={close}>
      <div className="rules">
        <h3>One Genie against the humans</h3>
        <p>{playerRange} players. Watch the big screen and play on your phone.</p>
        <p>
          The Genie chooses the game and twist for their reign. Three losses cost them all three hearts. Each
          Genie win costs every human 20 IQ, plus any wish penalties.
        </p>
        <p>
          <b>Make a wish.</b> Pick from three options after a win or five after a loss. Your wishes stack
          until the next reign.
        </p>
        <p>
          <b>Protect your IQ.</b> Low IQ scrambles wishes. At zero, a human’s next wish gives them a big
          orange head. Then they pick two wishes in symbols.
        </p>
        <p>
          <b>Only the Genie can win.</b> Every human must have a big orange head at the same time.
        </p>
        <p>
          <b>Steal the role.</b> Take the last heart to trigger a showdown. The winning human becomes Genie
          and everyone starts fresh.
        </p>{' '}
        <button className="action" onClick={close}>
          <span>Got it</span> <Check />
        </button>
      </div>
    </Modal>
  )
}

export function Connections({
  room,
  link,
  seats,
  playing,
  close,
}: {
  room: string
  link: string
  seats: LobbySeat[]
  playing: boolean
  close: () => void
}) {
  return (
    <Modal title="Connections" close={close}>
      <div className="connections">
        <div className="connection-info">
          <p>
            Room <b>{room}</b>
          </p>
          <p className="join-link">{link}</p>
          <p>Keep this tab open. Refreshing ends the game.</p>
          <p>{playing ? 'Scan with the browser you used to join.' : connectionHint(link)}</p>
          {!seats.length && <p>No phones connected yet.</p>}
        </div>
        {playing && <Invitation link={link} rejoin />}
        {seats.map(({ id, name, rtt, route, waves, tilt }) => (
          <p key={id} className="network-row">
            <b>
              {name} · {rtt === null ? '—' : rtt + ' ms RTT'}
            </b>
            <br />
            {route} · {waves} {waves === 1 ? 'wave' : 'waves'}
            {tilt !== undefined && ' · ' + Math.round(tilt) + '°'}
          </p>
        ))}
      </div>
    </Modal>
  )
}

function connectionHint(link: string) {
  if (hosted) return 'Join with the link or scan the code.'
  if (link.startsWith('https:')) return 'Each phone must trust the certificate for motion.'
  return 'Join on the same Wi-Fi. Motion controls require trusted HTTPS.'
}
