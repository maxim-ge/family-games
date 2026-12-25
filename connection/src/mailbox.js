// A way to the other devices through public servers, the same for every kind of
// them. A message goes to all the servers of the kind, and the copies are dropped.
// It is encrypted with a key made from the room code, which only the devices of
// the room have. Any of them could pose as another one: these are family games.
const ALIVE = 4000, GONE = 14000 // ms: a player says it is there; without that it is away
const bytes = text => new TextEncoder().encode(text)
const hex = data => Array.from(data, b => b.toString(16).padStart(2, '0')).join('')
const through = async (data, stream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer())

export async function mailbox(kind, {app, roomCode, selfId, hostId}) {
  const isHost = selfId === hostId, {gap, urls} = kind
  const base = await crypto.subtle.importKey('raw', bytes(roomCode), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: bytes(app), iterations: 100000}, base, 512))
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt'])
  const topics = [hex(bits.slice(32, 48)), hex(bits.slice(48))], [mine, theirs] = isHost ? topics : [topics[1], topics[0]]

  const on = {item: () => {}, up: () => {}, down: () => {}}
  const links = new Map() // url -> {send, close, ready}
  const heard = new Map() // user id -> when; for a player only the host is here
  const came = new Set() // the messages that came, as each comes from every server
  let active = false, queue = [], timer = null, sentAt = 0, work = Promise.resolve()

  function open(url, delay = 1000) {
    const link = {ready: false}
    links.set(url, link)
    const again = () => {
      const worked = link.ready
      link.ready = false
      if (active && links.get(url) === link) setTimeout(() => { if (active && links.get(url) === link) open(url, worked ? 1000 : Math.min(delay * 2, 30000)) }, delay)
    }
    try {
      Object.assign(link, kind.link(url, theirs, {ready: () => { link.ready = true; if (active && !isHost) here() }, take, closed: again}))
    } catch { again() }
  }

  async function take(data) {
    const mark = hex(data.slice(0, 12))
    if (!active || came.has(mark)) return
    came.add(mark)
    if (came.size > 2000) came.delete(came.values().next().value)
    let batch
    try {
      const zipped = await crypto.subtle.decrypt({name: 'AES-GCM', iv: data.slice(0, 12)}, key, data.slice(12))
      batch = JSON.parse(new TextDecoder().decode(await through(zipped, new DecompressionStream('gzip'))))
    } catch { return } // not from this room
    const {from, items} = batch
    if (!active || from === selfId || !isHost && from !== hostId) return
    for (const [to, what, content] of items) {
      if (to !== selfId) continue
      const known = heard.has(from)
      if (isHost && !known && what !== 'here') { put(from, 'again'); continue } // after a reload of the host
      heard.set(from, Date.now())
      if (what === 'here') { if (!known || content) { put(from, 'welcome'); on.up(from) } }
      else if (what === 'again') { heard.delete(from); here() }
      else if (what === 'welcome') on.up(from)
      else on.item(from, what, content)
    }
  }

  // Says to the host that this player is there; and asks for an answer, while there was none
  const here = () => put(hostId, 'here', !heard.has(hostId), true)

  function put(to, what, content, latest = false) {
    if (!active) return
    if (latest) queue = queue.filter(([id, w, , l]) => !(l && id === to && w === what)) // the newer one is enough
    queue.push([to, what, content, latest])
    timer ??= setTimeout(() => { timer = null; work = work.then(flush).catch(() => {}) }, Math.max(20, sentAt + gap[isHost ? 'host' : 'player'] - Date.now()))
  }

  async function flush() {
    const items = queue.map(item => item.slice(0, 3)); queue = []; sentAt = Date.now()
    if (!items.length) return
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const zipped = await through(bytes(JSON.stringify({from: selfId, items})), new CompressionStream('gzip'))
    const sealed = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, zipped))
    const frame = await kind.pack(new Uint8Array([...iv, ...sealed]), mine)
    for (const link of links.values()) if (link.ready) try { link.send(frame) } catch { /* it is closing */ }
  }

  setInterval(() => {
    for (const [id, at] of heard) if (Date.now() - at > GONE) { heard.delete(id); on.down(id) }
  }, 1000)
  if (!isHost) setInterval(here, ALIVE)

  return {
    name: kind.name, on,
    send: (to, what, content, latest) => put(to, what, content, latest),
    servers: () => ({open: [...links.values()].filter(l => l.ready).length, all: urls.length}),
    start() { if (!active) { active = true; urls.forEach(url => open(url)) } },
    stop() {
      active = false; queue = []; heard.clear()
      for (const link of links.values()) try { link.close?.() } catch { /* not open yet */ }
      links.clear()
    },
  }
}
