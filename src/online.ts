// The public build uses temporary, authenticated mailboxes for WebRTC negotiation
// and for relaying controller packets when a direct link is unavailable.
import { initializeApp } from '@firebase/app'
import { initializeAuth, inMemoryPersistence, signInAnonymously } from '@firebase/auth'
import {
  child,
  get,
  getDatabase,
  onChildAdded,
  onChildChanged,
  onChildRemoved,
  onDisconnect,
  onValue,
  ref,
  remove,
  set,
  type DatabaseReference,
  type DataSnapshot,
} from '@firebase/database'
import config from './firebase.json'
import { maxPlayers } from './gameState'
import type { Hello, LobbyConnection, Signal, Wire } from './net'

const app = initializeApp(config)
// A separate anonymous identity per tab keeps concurrent controllers independent.
// Reclaiming an existing seat requires the token issued by the host.
const auth = initializeAuth(app, { persistence: inMemoryPersistence })
const db = getDatabase(app)
const randomId = () => crypto.randomUUID().replaceAll('-', '')
const closedRoom = 'Lobby closed. Scan a new QR code.'
type Receive = (message: Wire) => void

function parse(snapshot: DataSnapshot) {
  try {
    return JSON.parse(snapshot.val())
  } catch {
    return null
  }
}

// Each direction has a single writer. Sequence keys preserve ordering without
// relying on device clocks. Remove packets as soon as they have been delivered.
function sender<T>(path: DatabaseReference, failed: () => void) {
  let index = 0
  return (packet: T) => {
    void set(child(path, String(++index)), JSON.stringify(packet)).catch(failed)
  }
}
function listen<T>(path: DatabaseReference, receive: (packet: T) => void, failed: () => void) {
  return onChildAdded(
    path,
    (snapshot) => {
      const packet = parse(snapshot)
      void remove(snapshot.ref).catch(failed)
      if (packet && typeof packet === 'object') receive(packet)
    },
    failed,
  )
}

type Seat = {
  id: string
  name: string
  token: string
  line?: {
    uid: string
    session: string
    send: Receive
    stop: () => void
  }
}

function host(room: DatabaseReference, receive: Receive, lost: () => void): LobbyConnection {
  const seats = new Map<string, Seat>()
  let locked = false
  function detach(seat: Seat) {
    if (!seat.line) return
    const { session, stop } = seat.line
    stop()
    seat.line = undefined
    receive({ op: 'left', id: seat.id, session })
  }
  function join(snapshot: DataSnapshot) {
    const uid = snapshot.key!
    const request = parse(snapshot)
    if (!request || typeof request.session !== 'string' || !/^[a-f0-9]{32}$/.test(request.session)) return
    const { session, token } = request
    const mailbox = child(room, 'mail/' + uid + '/' + session)
    const send = sender<Wire>(child(mailbox, 'down'), () => {
      const seat = Array.from(seats.values()).find((s) => s.line?.uid === uid && s.line.session === session)
      if (seat) detach(seat)
    })
    const reject = (message: string) => send({ op: 'error', message })
    const name = typeof request.name === 'string' ? request.name.trim() : ''
    // A new join from an existing connection cannot claim a second seat.
    if (Array.from(seats.values()).some((s) => s.line?.uid === uid && s.token !== token))
      return reject('This phone already has a seat.')
    let seat: Seat
    if (token !== undefined) {
      const previous = Array.from(seats.values()).find((s) => s.token === token)
      if (!previous) return reject('Seat expired. Join again from the lobby.')
      seat = previous
      if (seat.line) {
        seat.line.send({
          op: 'error',
          code: 'seat_replaced',
          message: 'This seat reconnected in another tab.',
        })
        detach(seat)
      }
    } else {
      if (locked) return reject('The game is already in progress.')
      if (seats.size >= maxPlayers) return reject('The lobby is full.')
      if (!name || Array.from(name).length > 24 || /[\p{Cc}]/u.test(name))
        return reject('Enter a name of 1–24 characters.')
      seat = { id: randomId().slice(0, 16), name, token: randomId() }
      seats.set(seat.id, seat)
    }
    const id = seat.id
    const stop = listen(
      child(mailbox, 'up'),
      (data: Signal) => {
        if (seat.line?.session === session) receive({ op: 'signal', id, session, data })
      },
      () => {
        if (seat.line?.session === session) detach(seat)
      },
    )
    seat.line = { session, uid, send, stop }
    send({ op: 'seat', id, name: seat.name, token: seat.token })
    receive({ op: 'peer', id, name: seat.name, session })
  }
  const joins = child(room, 'joins')
  const off = [
    onChildAdded(joins, join, lost),
    onChildChanged(joins, join, lost),
    onChildRemoved(
      joins,
      (snapshot) => {
        for (const seat of seats.values()) if (seat.line?.uid === snapshot.key) detach(seat)
      },
      lost,
    ),
  ]
  receive({ op: 'lobby', room: room.key! })
  return {
    send(cmd) {
      if (cmd.op === 'lock') {
        locked = cmd.roster !== null
      } else if (cmd.op === 'remove' && !locked) {
        const seat = seats.get(cmd.id)
        seat?.line?.send({ op: 'error', message: 'The host removed this seat.' })
        seat?.line?.stop()
        seats.delete(cmd.id)
      } else if (cmd.op === 'signal' && cmd.id) {
        const line = seats.get(cmd.id)?.line
        if (line && line.session === cmd.session)
          line.send({ op: 'signal', id: cmd.id, session: line.session, data: cmd.data })
      }
    },
    close() {
      off.forEach((stop) => stop())
      for (const seat of seats.values()) seat.line?.stop()
      seats.clear()
      void remove(room).catch(() => {})
    },
  }
}

export async function openLobby(
  hello: Hello,
  receive: Receive,
  lost: () => void,
  cancel: AbortSignal,
): Promise<LobbyConnection> {
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user
  cancel.throwIfAborted()
  const uid = user.uid
  const room = ref(db, 'rooms/' + (hello.op === 'host' ? uid : hello.room))
  const open = child(room, 'open')
  const error = () => receive({ op: 'error', message: closedRoom })
  let link: LobbyConnection
  if (hello.op === 'host') {
    await onDisconnect(room).remove()
    cancel.throwIfAborted()
    await set(open, true)
    link = host(room, receive, lost)
  } else {
    if (!(await get(open)).exists()) {
      error()
      return { send() {}, close() {} }
    }
    const session = randomId()
    const request = child(room, 'joins/' + uid)
    const mail = child(room, 'mail/' + uid)
    const mailbox = child(mail, session)
    await Promise.all([onDisconnect(request).remove(), onDisconnect(mail).remove()])
    cancel.throwIfAborted()
    const send = sender<Signal>(child(mailbox, 'up'), lost)
    let lastSample = -Infinity
    const stop = listen(child(mailbox, 'down'), receive, lost)
    const watch = onValue(
      open,
      (s) => {
        if (!s.exists()) error()
      },
      lost,
    )
    void set(request, JSON.stringify({ name: hello.name, token: hello.token, session })).catch(error)
    link = {
      send(cmd) {
        if (cmd.op !== 'signal') return
        // Motion samples are replaceable. Keep the relay clear for reliable input.
        const signal = cmd.data
        if (
          'local' in signal &&
          signal.local === 'packet' &&
          Array.isArray(signal.packet) &&
          signal.packet[2] === 'fast'
        ) {
          const now = performance.now()
          if (now - lastSample < 50) return
          lastSample = now
        }
        send(signal)
      },
      close() {
        stop()
        watch()
        void remove(request).catch(() => {})
        void remove(mail).catch(() => {})
      },
    }
  }
  const offline = onValue(ref(db, '.info/connected'), (snapshot) => {
    if (!snapshot.val()) lost()
  })
  return {
    send: link.send,
    close() {
      offline()
      link.close()
    },
  }
}
