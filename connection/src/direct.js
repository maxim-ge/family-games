// The direct link of two devices, by WebRTC. Trystero makes it: the devices are
// introduced to each other by the Nostr relays, and then need no server.
import {joinRoom, roles, getRelaySockets} from 'trystero'
import {nostr} from './nostr.js'

// Watches how far a link gets, to tell why it fails
const attempts = {found: 0, failed: 0, here: new Set(), there: new Set()}
const kinds = (sdp, into) => { for (const [, kind] of (sdp ?? '').matchAll(/ typ (host|srflx|relay)/g)) into.add(kind) }
class WatchedConnection extends (globalThis.RTCPeerConnection ?? Object) {
  constructor(...args) {
    super(...args)
    this.addEventListener('icecandidate', e => kinds(e.candidate?.candidate, attempts.here))
    this.addEventListener('iceconnectionstatechange', () => { if (this.iceConnectionState === 'failed') attempts.failed += 1 })
  }
  setRemoteDescription(description) { attempts.found += 1; kinds(description?.sdp, attempts.there); return super.setRemoteDescription(description) }
  addIceCandidate(candidate) { kinds(candidate?.candidate, attempts.there); return super.addIceCandidate(candidate) }
}
const letters = set => [...set].map(k => k[0]).sort().join('') || '-'

/** Also gives the identity of this device, and the room code, which holds that of the host */
export async function direct({app, room: name, isHost}) {
  const room = joinRoom({appId: app, use: [roles(isHost ? {selfAsAdmin: true} : {})], rtcPolyfill: WatchedConnection,
    relayConfig: {warnOnRelayFailure: false, urls: nostr.urls}}, name)
  const {userId: selfId, roomId: roomCode} = await room.getSelf()
  const hostId = roomCode.split('~')[1]
  if (!hostId) { await room.leave(); throw new Error('bad-room-code') }
  if (!isHost && selfId === hostId) { await room.leave(); throw new Error('same-browser') }

  const up = room.makeAction('up') // from a player to the host
  const down = room.makeAction('down', {roles: ['admin']}) // from the host to a player, which the library verifies
  const on = {item: () => {}, up: () => {}, down: () => {}}
  // A player deals with the host only, though the library links it to other players too
  const relevant = id => isHost || id === hostId
  return {
    selfId, hostId, roomCode, name: 'direct', on,
    start() {
      (isHost ? up : down).onMessage(([what, content], {userId}) => { if (relevant(userId)) on.item(userId, what, content) })
      room.onUserJoin(({userId}) => { if (relevant(userId)) on.up(userId) }, {replay: true})
      room.onUserLeave(({userId}) => { if (relevant(userId)) on.down(userId) })
    },
    stop() {}, // it keeps trying, as it is the best way
    send: (to, what, content) => { (isHost ? down : up).send([what, content ?? null], {target: to}).catch(() => {}) },
    servers: () => { const all = Object.values(getRelaySockets()); return {open: all.filter(s => s.readyState === 1).length, all: all.length} },
    /** The host was found, though maybe not linked; and a code for whoever helps */
    attempts: () => ({found: attempts.found > 0, code: `${attempts.found}.${attempts.failed} ${letters(attempts.here)}/${letters(attempts.there)}`}),
    leave: () => room.leave(),
  }
}
