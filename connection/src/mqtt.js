// MQTT brokers: public servers that pass short messages between small devices.
// Only what is needed of MQTT 3.1.1: connect, subscribe, publish once, keep alive.
const text = s => { const b = new TextEncoder().encode(s); return [b.length >> 8, b.length & 255, ...b] }
function packet(head, ...parts) {
  const size = parts.reduce((n, p) => n + p.length, 0), length = []
  let rest = size
  do { const digit = rest % 128; rest = Math.floor(rest / 128); length.push(rest ? digit | 128 : digit) } while (rest)
  const all = new Uint8Array(1 + length.length + size)
  all[0] = head; all.set(length, 1)
  let at = 1 + length.length
  for (const p of parts) { all.set(p, at); at += p.length }
  return all
}
const KEEP_ALIVE = 50 // s

export const mqtt = {
  name: 'mqtt',
  // Tested on 2026-12-25 with 40 messages each: these passed all, five others did not answer
  urls: ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://broker-cn.emqx.io:8084/mqtt'],
  gap: {host: 250, player: 100},
  /** One message, ready for all the brokers */
  pack: async (data, topic) => packet(0x30, text(`games/${topic}`), data),
  /** Opens one broker; calls ready() when it listens, and take(data) for each message */
  link(url, topic, {ready, take, closed}) {
    const socket = new WebSocket(url, 'mqtt')
    socket.binaryType = 'arraybuffer'
    let rest = new Uint8Array(0), alive = null
    socket.onopen = () => socket.send(packet(0x10, text('MQTT'), [4, 2, 0, KEEP_ALIVE], text('g' + Math.random().toString(36).slice(2, 14))))
    socket.onmessage = e => {
      const more = new Uint8Array(e.data), all = new Uint8Array(rest.length + more.length)
      all.set(rest); all.set(more, rest.length); rest = all
      for (;;) { // a packet may come in parts, or several at once
        let at = 1, size = 0, shift = 1
        for (;; at++) { if (at >= rest.length) return; size += (rest[at] & 127) * shift; shift *= 128; if (!(rest[at] & 128)) break }
        at += 1
        if (rest.length < at + size) return
        const kind = rest[0] >> 4, qos = rest[0] >> 1 & 3, body = rest.slice(at, at + size)
        rest = rest.slice(at + size)
        if (kind === 2) { if (body[1]) return socket.close(); socket.send(packet(0x82, [0, 1], text(`games/${topic}`), [0])) }
        else if (kind === 9) {
          if (body[2] > 2) return socket.close()
          alive = setInterval(() => { if (socket.readyState === 1) socket.send(packet(0xc0)) }, KEEP_ALIVE * 500); ready()
        } else if (kind === 3) take(body.slice(2 + (body[0] << 8 | body[1]) + (qos ? 2 : 0)))
      }
    }
    socket.onclose = () => { clearInterval(alive); closed() }
    return {send: frame => socket.send(frame), close: () => socket.close()}
  },
}
