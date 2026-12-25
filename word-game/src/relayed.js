// The way round for devices that no direct connection joins: the same public
// relays that introduce them carry the messages, encrypted with a key made from
// the room code, which only the devices of the room have. The relays limit how
// often one may send, so messages are gathered and sent together, zipped.
// Any device of the room could pretend to be another one: it is a family game.
import {schnorr} from '@noble/secp256k1'

const KIND = 21234 // short-lived: relays pass it on, and do not keep it
const ALIVE = 4000, GONE = 14000 // ms: a player says it is there; without that it is away
const GAP = {host: 500, player: 200} // ms between two sendings
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
const bytes = text => new TextEncoder().encode(text)
const sha256 = async data => new Uint8Array(await crypto.subtle.digest('SHA-256', data))
const through = async (data, stream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer())
const toBase64 = data => { let s = ''; for (const b of data) s += String.fromCharCode(b); return btoa(s) }
const fromBase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))

export async function relayed({urls, roomCode, selfId, hostId}) {
  const isHost = selfId === hostId
  const base = await crypto.subtle.importKey('raw', bytes(roomCode), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: bytes('word-game relayed 1'), iterations: 100000}, base, 512))
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt'])
  const topics = {up: hex(bits.slice(32, 48)), down: hex(bits.slice(48))}
  const [mine, theirs] = isHost ? [topics.down, topics.up] : [topics.up, topics.down]
  const secret = crypto.getRandomValues(new Uint8Array(32)), pubkey = hex(schnorr.getPublicKey(secret))

  const on = {message: () => {}, join: () => {}, leave: () => {}}
  const sockets = new Map(), known = new Set() // ids of the events that came, as each comes from every relay
  const heard = new Map() // user id -> when; for a player only the host is here
  const views = new Map() // user id -> the number of the newest view
  const pongs = new Map()
  let active = false, queue = [], timer = null, sentAt = 0, number = 0, work = Promise.resolve()

  function open(url, delay = 1000) {
    const socket = new WebSocket(url)
    let ok = false
    sockets.set(url, socket)
    socket.onopen = () => { ok = true; socket.send(JSON.stringify(['REQ', 'game', {kinds: [KIND], '#x': [theirs], since: Math.floor(Date.now() / 1000) - 5}])) }
    socket.onmessage = e => { let m; try { m = JSON.parse(e.data) } catch { return } if (m[0] === 'EVENT') take(m[2]) }
    socket.onclose = () => { if (active) setTimeout(() => { if (active && sockets.get(url) === socket) open(url, ok ? 1000 : Math.min(delay * 2, 30000)) }, delay) }
  }

  async function take(event) {
    if (!active || typeof event?.content !== 'string' || known.has(event.id)) return
    known.add(event.id)
    if (known.size > 2000) known.delete(known.values().next().value)
    let batch
    try {
      const data = fromBase64(event.content)
      const zipped = await crypto.subtle.decrypt({name: 'AES-GCM', iv: data.slice(0, 12)}, key, data.slice(12))
      batch = JSON.parse(new TextDecoder().decode(await through(zipped, new DecompressionStream('gzip'))))
    } catch { return } // not from this room
    const {from, n, items} = batch
    if (from === selfId || !isHost && from !== hostId) return
    if (Math.abs(Date.now() - event.created_at * 1000) > 3600000) return // a copy of an old one
    for (const [to, what, data] of items) {
      if (to !== selfId) continue
      if (what === 'here') {
        const fresh = !heard.has(from)
        heard.set(from, Date.now())
        if (fresh) { put(from, 'welcome'); on.join(from) }
        continue
      }
      if (isHost && !heard.has(from)) continue // its next 'here' makes it known
      heard.set(from, Date.now())
      if (what === 'welcome') on.join(from)
      else if (what === 'ping') put(from, 'pong', data)
      else if (what === 'pong') { pongs.get(data)?.(); pongs.delete(data) }
      else if (what === 'message') {
        if (data?.type === 'view') { if (n < (views.get(from) ?? 0)) continue; views.set(from, n) } // relays may change the order
        on.message(data, from)
      }
    }
  }

  function put(to, what, data) {
    if (!active) return
    // A newer view replaces one that still waits
    if (data?.type === 'view') queue = queue.filter(([id, , d]) => id !== to || d?.type !== 'view')
    queue.push([to, what, data])
    timer ??= setTimeout(() => { timer = null; work = work.then(flush).catch(() => {}) }, Math.max(20, sentAt + GAP[isHost ? 'host' : 'player'] - Date.now()))
  }

  async function flush() {
    const items = queue; queue = []; sentAt = Date.now()
    if (!items.length) return
    number = Math.max(number + 1, Date.now())
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const zipped = await through(bytes(JSON.stringify({from: selfId, n: number, items})), new CompressionStream('gzip'))
    const sealed = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, zipped))
    const content = toBase64(new Uint8Array([...iv, ...sealed]))
    const event = {pubkey, created_at: Math.floor(Date.now() / 1000), kind: KIND, tags: [['x', mine]], content}
    const id = await sha256(bytes(JSON.stringify([0, pubkey, event.created_at, KIND, event.tags, content])))
    const sig = hex(await schnorr.signAsync(id, secret)), text = JSON.stringify(['EVENT', {...event, id: hex(id), sig}])
    for (const s of sockets.values()) if (s.readyState === 1) s.send(text)
  }

  setInterval(() => {
    for (const [id, at] of heard) if (Date.now() - at > GONE) { heard.delete(id); on.leave(id) }
  }, 1000)
  if (!isHost) setInterval(() => put(hostId, 'here'), ALIVE)

  return {
    on,
    has: id => heard.has(id),
    send: async (data, to) => put(to, 'message', data),
    ping: id => new Promise((ok, no) => {
      const mark = Math.random(), at = performance.now()
      pongs.set(mark, () => ok(performance.now() - at)); put(id, 'ping', mark)
      setTimeout(() => { pongs.delete(mark); no(new Error('no answer')) }, 5000)
    }),
    start() {
      if (active) return
      active = true
      urls.forEach(url => open(url))
      if (!isHost) for (const ms of [400, 1000, 2000]) setTimeout(() => { if (!heard.has(hostId)) put(hostId, 'here') }, ms) // as the relays open
    },
    stop() { active = false; queue = []; heard.clear(); for (const s of sockets.values()) s.close(); sockets.clear() },
  }
}
