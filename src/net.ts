import type { Delivery } from './types'

// Prefer one direct WebRTC peer per seat. Relay packets over the lobby connection only if needed.
export type Seat = {
  id: string
  name: string
  connected: boolean
  route: string
  rtt: number | null
}
export type HostLink = {
  send(id: string, message: unknown, delivery?: Delivery): void
  lock(locked: boolean): void
  remove(id: string): void
  close(): void
}
export type PhoneLink = {
  send(message: unknown, delivery?: Delivery): void
  close(): void
}
type HostEvents = {
  lobby(room: string, origin: string): void
  seats(seats: Seat[]): void
  input(id: string, message: unknown, delivery: Delivery): void
  error(text: string): void
}
type PhoneEvents = {
  status(text: string): void
  connected(id: string, name: string): void
  disconnected(): void
  receive(message: unknown, delivery: Delivery): void
  error(text: string): void
}

type DirectSignal = { description: RTCSessionDescriptionInit } | { candidate: RTCIceCandidateInit }
export type Signal =
  DirectSignal | { reconnect: true } | { local: 'ready' } | { local: 'packet'; packet: unknown }
export type Wire =
  | { op: 'lobby'; room: string }
  | { op: 'peer'; id: string; name: string; session: string }
  | { op: 'left'; id: string; session: string }
  | { op: 'removed'; id: string }
  | { op: 'seat'; id: string; name: string; token: string }
  | { op: 'signal'; id: string; session: string; data: Signal }
  | { op: 'error'; message: string; code?: 'seat_replaced' }

export type Hello = { op: 'host' } | { op: 'join'; room: string; name: string; token?: string }
export type Command =
  | { op: 'signal'; id?: string; session?: string; data: Signal }
  | { op: 'lock'; roster: string[] | null }
  | { op: 'remove'; id: string }
export type LobbyConnection = { send(message: Command): void; close(): void }

// The standalone transport test imports this module without a Vite environment.
const online = import.meta.env?.MODE === 'pages'
function connectLobby(hello: Hello, receive: (msg: Wire) => void, lost: () => void): LobbyConnection {
  if (online) {
    // Ignore delayed packets and failed writes from a previous phone session.
    const cancel = new AbortController()
    let connection: LobbyConnection | undefined
    void import('./online')
      .then(({ openLobby }) =>
        openLobby(
          hello,
          (message) => {
            if (!cancel.signal.aborted) receive(message)
          },
          () => {
            if (!cancel.signal.aborted) lost()
          },
          cancel.signal,
        ),
      )
      .then((link) => {
        if (cancel.signal.aborted) link.close()
        else connection = link
      })
      .catch((e) => {
        if (!cancel.signal.aborted) {
          console.error('Lobby connection failed', e)
          lost()
        }
      })
    return {
      send: (message) => connection?.send(message),
      close() {
        cancel.abort()
        connection?.close()
      },
    }
  }
  const ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws')
  ws.onopen = () => ws.send(JSON.stringify(hello))
  ws.onmessage = (e) => receive(JSON.parse(e.data))
  ws.onclose = lost
  return {
    send(message) {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message))
    },
    close() {
      ws.onmessage = null
      ws.onclose = null
      ws.close()
    },
  }
}

// Selected pair type is observable even when browsers redact local IP addresses.
async function selectedRoute(pc: RTCPeerConnection) {
  const stats = await pc.getStats()
  const values = Array.from(stats.values())
  const transport = values.find((item) => item.type === 'transport' && item.selectedCandidatePairId)
  const pair = transport
    ? stats.get(transport.selectedCandidatePairId)
    : values.find(
        (item) =>
          item.type === 'candidate-pair' && item.state === 'succeeded' && (item.nominated || item.selected),
      )
  if (!pair) return 'Checking route'
  const local = stats.get(pair.localCandidateId),
    remote = stats.get(pair.remoteCandidateId)
  const types = [local?.candidateType, remote?.candidateType]
  if (types.includes('relay')) return 'RELAY'
  if (types.some((t) => !t)) return 'Route unavailable'
  return (
    (types.every((t) => t === 'host') ? 'Direct · host/host' : 'Direct · ' + types.join('/')) +
    (local.protocol ? ' · ' + String(local.protocol).toUpperCase() : '')
  )
}

function createPeer(
  isHost: boolean,
  events: {
    signal(data: Signal): void
    open(): void
    receive(message: unknown, delivery: Delivery): void
    lost(): void
    metrics?(rtt: number, route: string): void
  },
) {
  // The lobby pairs this connection and session with its
  // opposite endpoint. The fallback reuses that private route, never the room.
  let pc: RTCPeerConnection | undefined
  let local = false
  const channels: Partial<Record<Delivery, RTCDataChannel>> = {}
  const pending: RTCIceCandidateInit[] = []
  let closed = false,
    ready = false,
    remoteReady = false
  let heartbeat: number | undefined,
    lastReply = 0,
    lastPing = 0,
    stallAt = -Infinity,
    route = 'Checking route'
  let deadline = window.setTimeout(fallback, 4500)
  function close() {
    if (closed) return
    closed = true
    clearTimeout(deadline)
    clearInterval(heartbeat)
    pc?.close()
  }
  function fallback() {
    if (closed || local) return
    // Do not change routes during a game. Reconnect and restore the snapshot
    // if an established connection goes down.
    if (ready) return fail()
    local = true
    remoteReady = false
    clearTimeout(deadline)
    deadline = window.setTimeout(fail, 6000)
    pc?.close()
    pc = undefined
    route = online ? 'Firebase · relay' : 'Local server · WebSocket'
    events.signal({ local: 'ready' })
  }
  function rtcFailed() {
    if (closed || local) return
    if (!ready) fallback()
    else fail()
  }
  function fail() {
    if (closed) return
    close()
    // A backgrounded browser may keep its socket open but stop replying to
    // pings. Ask it to rebind once it wakes, including on the fallback route.
    if (isHost) events.signal({ reconnect: true })
    events.lost()
  }
  function packet(delivery: Delivery, kind: string, data?: unknown) {
    if (closed) return
    if (local) {
      events.signal({ local: 'packet', packet: [kind, data, delivery] })
      return
    }
    const channel = channels[delivery]
    if (channel?.readyState !== 'open') return
    if (delivery === 'fast' && channel.bufferedAmount > 16384) return
    try {
      channel.send(JSON.stringify([kind, data]))
    } catch {
      fail()
    }
  }
  function ping() {
    const now = performance.now()
    // Let queued replies catch up after a host stall. Grant this grace only
    // once per outage, even if the host keeps running slow.
    if (now - lastPing > 4500 && lastReply >= stallAt) stallAt = now
    lastPing = now
    if (now - Math.max(lastReply, stallAt) > 15000) {
      fail()
      return
    }
    packet('reliable', 'ping', now)
    if (closed || !pc) return
    void selectedRoute(pc)
      .then((next) => {
        route = next
      })
      .catch(() => {
        route = 'Route unavailable'
      })
  }
  function opened() {
    if (closed || ready) return
    if (!local && (channels.reliable?.readyState !== 'open' || channels.fast?.readyState !== 'open')) return
    if ((local || isHost) && !remoteReady) return
    ready = true
    clearTimeout(deadline)
    if (isHost) {
      lastReply = lastPing = performance.now()
      heartbeat = window.setInterval(ping, 1500)
      ping()
    } else if (!local) packet('reliable', 'ready')
    // The first ping or ready packet can fail synchronously.
    if (!closed) events.open()
  }
  function receive(parsed: unknown, delivery: Delivery) {
    if (closed) return
    if (!Array.isArray(parsed)) return
    const [kind, data] = parsed
    if (kind === 'ready' && isHost) {
      remoteReady = true
      opened()
    }
    if (kind === 'ping' && !isHost) packet('reliable', 'pong', data)
    if (kind === 'pong' && isHost && typeof data === 'number') {
      lastReply = performance.now()
      events.metrics?.(Math.round((lastReply - data) * 10) / 10, route)
    }
    if (kind === 'message' && ready) {
      if (isHost) lastReply = performance.now()
      events.receive(data, delivery)
    }
  }
  function attach(channel: RTCDataChannel) {
    const delivery = channel.label
    if (delivery !== 'fast' && delivery !== 'reliable') return
    channels[delivery] = channel
    channel.onopen = opened
    channel.onclose = channel.onerror = rtcFailed
    channel.onmessage = (e) => {
      if (closed || typeof e.data !== 'string') return
      let parsed: unknown
      try {
        parsed = JSON.parse(e.data)
      } catch {
        return
      }
      if (!local) receive(parsed, delivery)
    }
    opened()
  }
  function startDirect(connection: RTCPeerConnection) {
    connection.onicecandidate = ({ candidate }) => {
      if (!local && !closed && candidate) events.signal({ candidate: candidate.toJSON() })
    }
    connection.onconnectionstatechange = () => {
      // 'disconnected' can recover during a Wi-Fi handover. Let heartbeats
      // detect a persistent outage. Closed channels still fail immediately.
      if (['failed', 'closed'].includes(connection.connectionState)) rtcFailed()
    }
    if (isHost) {
      attach(connection.createDataChannel('reliable', { ordered: true }))
      attach(connection.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }))
      void describe(connection).catch(rtcFailed)
    } else connection.ondatachannel = (e) => attach(e.channel)
  }
  async function describe(connection: RTCPeerConnection) {
    await connection.setLocalDescription()
    if (!closed && !local && connection.localDescription)
      events.signal({ description: connection.localDescription.toJSON() })
  }
  try {
    pc = new RTCPeerConnection({ iceServers: [] })
    startDirect(pc)
  } catch {
    fallback()
  }

  // ICE candidates can precede the offer or arrive while a description is being applied.
  let negotiation = Promise.resolve()
  return {
    close,
    signal(data: Signal) {
      if (closed || !data || typeof data !== 'object') return
      if ('reconnect' in data) {
        if (!isHost) fail()
        return
      }
      if ('local' in data) {
        if (data.local === 'ready') {
          fallback()
          remoteReady = true
          opened()
        } else if (local && ready && data.local === 'packet' && Array.isArray(data.packet)) {
          const delivery = data.packet[2]
          if (delivery === 'fast' || delivery === 'reliable') receive(data.packet, delivery)
        }
        return
      }
      negotiation = negotiation
        .then(async () => {
          if (closed || !pc) return
          if ('candidate' in data) {
            if (pc.remoteDescription) await pc.addIceCandidate(data.candidate)
            else pending.push(data.candidate)
          } else {
            await pc.setRemoteDescription(data.description)
            for (const candidate of pending.splice(0)) await pc.addIceCandidate(candidate)
            if (!isHost) await describe(pc)
          }
        })
        .catch(rtcFailed)
    },
    send(message: unknown, delivery: Delivery = 'reliable') {
      if (ready) packet(delivery, 'message', message)
    },
  }
}

type Peer = ReturnType<typeof createPeer>
export function createHost(events: HostEvents): HostLink {
  const ws = connectLobby({ op: 'host' }, receive, disconnected)
  const seats = new Map<string, Seat>()
  const peers = new Map<string, { session: string; peer: Peer }>()
  let closed = false,
    locked = false
  function publish() {
    events.seats(Array.from(seats.values(), (seat) => ({ ...seat })))
  }
  function offline(id: string) {
    peers.get(id)?.peer.close()
    peers.delete(id)
    const seat = seats.get(id)
    if (seat) {
      Object.assign(seat, {
        connected: false,
        route: 'Disconnected',
        rtt: null,
      })
      publish()
    }
  }
  const origin = online
    ? Promise.resolve(location.origin)
    : fetch('/config.json', { cache: 'no-store' })
        .then((r) => r.json())
        .then((v) => v.origin as string)
        .catch(() => location.origin)
  function receive(msg: Wire) {
    if (closed) return
    switch (msg.op) {
      case 'lobby':
        void origin.then((url) => {
          if (!closed) events.lobby(msg.room, url)
        })
        break
      case 'peer': {
        const { id, name, session } = msg
        if (locked && !seats.has(id)) return
        if (peers.has(id)) offline(id)
        const seat: Seat = {
          id,
          name,
          connected: false,
          route: 'Connecting',
          rtt: null,
        }
        seats.set(id, seat)
        const peer = createPeer(true, {
          signal: (data) => ws.send({ op: 'signal', id, session, data }),
          open() {
            seat.connected = true
            seat.route = 'Checking route'
            publish()
          },
          lost: () => offline(id),
          receive: (message, delivery) => events.input(id, message, delivery),
          metrics(rtt, route) {
            seat.rtt = rtt
            seat.route = route
            publish()
          },
        })
        peers.set(id, { peer, session })
        publish()
        break
      }
      case 'signal':
        if (peers.get(msg.id)?.session === msg.session) peers.get(msg.id)?.peer.signal(msg.data)
        break
      case 'left':
        if (peers.get(msg.id)?.session === msg.session) offline(msg.id)
        break
      case 'removed':
        seats.delete(msg.id)
        offline(msg.id)
        publish()
        break
      case 'error':
        events.error(msg.message)
        break
    }
  }
  function close() {
    closed = true
    ws.close()
    for (const { peer } of peers.values()) peer.close()
    peers.clear()
  }
  function disconnected() {
    if (closed) return
    close()
    for (const seat of seats.values())
      Object.assign(seat, {
        connected: false,
        route: 'Disconnected',
        rtt: null,
      })
    publish()
    events.error('Lobby service disconnected. Reload the host to open a new lobby.')
  }
  return {
    close,
    send(id, message, delivery) {
      peers.get(id)?.peer.send(message, delivery)
    },
    lock(value) {
      locked = value
      ws.send({
        op: 'lock',
        roster: locked ? Array.from(seats.keys()) : null,
      })
    },
    remove(id) {
      if (locked || !seats.delete(id)) return
      // Start and remove may be clicked back to back. The roster snapshot sent
      // with lock must already exclude this seat, even before the WSS reply.
      ws.send({ op: 'remove', id })
      offline(id)
      publish()
    },
  }
}

// Per-tab storage lets several controllers play in separate tabs on a test device.
type Identity = { token: string; name: string }
const key = (room: string) => 'orange-seat:' + room
// Same tab reconnects automatically. A fresh scan offers an explicit way
// back to this browser's last seat without sending the credential in a URL.
const resumeKey = 'orange-resume'
function identity(room: string, resume = false): Identity | undefined {
  try {
    const saved = JSON.parse(
      (resume ? localStorage.getItem(resumeKey) : sessionStorage.getItem(key(room))) || 'null',
    )
    if (resume && (saved?.room !== room || !(saved.until > Date.now()))) return
    if (
      typeof saved?.name === 'string' &&
      saved.name.trim() &&
      typeof saved.token === 'string' &&
      /^[0-9a-f]{32}$/.test(saved.token)
    )
      return saved
    if (!resume) sessionStorage.removeItem(key(room))
  } catch {
    return undefined
  }
}
export function savedName(room: string, resume = false) {
  return identity(room, resume)?.name
}

export function createPhone(room: string, name: string, events: PhoneEvents, resume = false): PhoneLink {
  let saved = identity(room, resume)
  let peer: Peer | undefined, ws: LobbyConnection
  let closed = false,
    connected = false,
    retry: number | undefined
  function drop() {
    peer?.close()
    peer = undefined
    if (connected) {
      connected = false
      events.disconnected()
    }
  }
  function close() {
    closed = true
    clearTimeout(retry)
    ws?.close()
    drop()
  }
  function again() {
    if (closed || retry !== undefined) return
    drop()
    events.status('Retrying · Check Wi-Fi or rescan in this browser')
    retry = window.setTimeout(() => {
      ws.close()
      retry = undefined
      connect()
    }, 1250)
  }
  function connect() {
    events.status(saved ? 'Rejoining seat' : 'Joining lobby')
    ws = connectLobby({ op: 'join', room, name, token: saved?.token }, receive, again)
  }
  function receive(msg: Wire) {
    // The peer can close before the lobby tells this tab its seat was replaced.
    if (closed || (retry !== undefined && msg.op !== 'error')) return
    if (msg.op === 'error') {
      close()
      if (saved?.token === identity(room)?.token) {
        try {
          sessionStorage.removeItem(key(room))
        } catch {
          /* storage unavailable */
        }
      }
      if (saved && saved.token === identity(room, true)?.token && msg.code !== 'seat_replaced') {
        try {
          localStorage.removeItem(resumeKey)
        } catch {
          /* storage unavailable */
        }
      }
      events.error(msg.message)
    } else if (msg.op === 'seat') {
      saved = { name: msg.name, token: msg.token }
      try {
        sessionStorage.setItem(key(room), JSON.stringify(saved))
        localStorage.setItem(resumeKey, JSON.stringify({ ...saved, room, until: Date.now() + 86400000 }))
      } catch {
        /* in-memory reconnect still works */
      }
      events.status('Connecting directly')
      peer = createPeer(false, {
        signal: (data) => ws.send({ op: 'signal', data }),
        open() {
          connected = true
          events.connected(msg.id, msg.name)
        },
        lost: again,
        receive: events.receive,
      })
    } else if (msg.op === 'signal') peer?.signal(msg.data)
  }
  connect()
  return {
    close,
    send(message, delivery) {
      peer?.send(message, delivery)
    },
  }
}
