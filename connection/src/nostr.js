// Nostr relays: public servers of an open protocol made for social networks,
// which pass short signed messages to those who asked for them.
import {schnorr} from '@noble/secp256k1'

const KIND = 21234 // short-lived: relays pass it on, and are not to keep it
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
const toBase64 = data => { let s = ''; for (const b of data) s += String.fromCharCode(b); return btoa(s) }
const now = () => Math.floor(Date.now() / 1000)
let secret, pubkey // of this page only: there is nobody to register

export const nostr = {
  name: 'nostr',
  // Tested on 2026-12-25 to pass messages, of the 30 that Trystero knows. They have
  // different owners. Trystero uses them too, to introduce devices for a direct link
  urls: [
    'relay.minibolt.info', 'relay.snort.social', 'nostr.sathoarder.com', 'nostrelay.circum.space',
    'relay.primal.net', 'relay.angor.io', 'nostr.azzamo.net', 'nostr.hifish.org',
  ].map(host => `wss://${host}`),
  gap: {host: 500, player: 200}, // relays limit how often one may send
  /** One message, ready for all the relays */
  async pack(data, topic) {
    secret ??= crypto.getRandomValues(new Uint8Array(32)); pubkey ??= hex(schnorr.getPublicKey(secret))
    const event = {pubkey, created_at: now(), kind: KIND, tags: [['x', topic]], content: toBase64(data)}
    const id = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([0, pubkey, event.created_at, KIND, event.tags, event.content]))))
    return JSON.stringify(['EVENT', {...event, id: hex(id), sig: hex(await schnorr.signAsync(id, secret))}])
  },
  /** Opens one relay; calls ready() when it listens, and take(data) for each message */
  link(url, topic, {ready, take, closed}) {
    const socket = new WebSocket(url)
    socket.onopen = () => { socket.send(JSON.stringify(['REQ', 'room', {kinds: [KIND], '#x': [topic], since: now() - 5}])); ready() }
    socket.onmessage = e => {
      try {
        const [type, , event] = JSON.parse(e.data)
        if (type === 'EVENT') take(Uint8Array.from(atob(event.content), c => c.charCodeAt(0)))
        else if (type === 'CLOSED') socket.close() // it stopped listening for us: start anew
      } catch { /* not for us */ }
    }
    socket.onclose = () => closed()
    return {send: frame => socket.send(frame), close: () => socket.close()}
  },
}
