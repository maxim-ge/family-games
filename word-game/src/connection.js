// The connection between the devices of a room. The rest of the page knows only
// what is exported here, so the library under it can be replaced.
import {joinRoom, roles, getRelaySockets} from 'trystero'
import {relayed} from './relayed.js'

const APP_ID = 'maximge-labs.github.io/games/word-game'

// Public relays that introduce the devices to each other. The library's own choice
// held relays that were down, so these were tested on 2026-12-25 to pass messages.
// They have different owners; all devices of a room must use the same list.
const RELAYS = [
  'relay.minibolt.info', 'relay.snort.social', 'nostr.sathoarder.com', 'nostrelay.circum.space',
  'relay.primal.net', 'relay.angor.io', 'nostr.azzamo.net', 'nostr.hifish.org',
].map(host => `wss://${host}`)
const DIRECT_WAIT = 4000 // ms a player waits for a direct connection, then goes through the relays

// Watches how far a connection gets, to tell why it fails: the other side was
// not found, or it was, and the network lets no direct connection through.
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
const relays = () => {
  const all = Object.values(getRelaySockets())
  return {open: all.filter(s => s.readyState === 1).length, all: all.length}
}
/** What is wrong so far: 'relays', 'host', or 'direct'; and a short code to read out to who helps */
export function diagnose() {
  const {open, all} = relays(), {found, failed, here, there} = attempts, list = set => [...set].map(k => k[0]).sort().join('') || '-'
  return {problem: !open ? 'relays' : !found ? 'host' : 'direct', code: `${open}/${all} ${found}.${failed} ${list(here)}/${list(there)}`}
}

export const newRoomName = () => {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'
  let name = ''
  while (name.length < 12) {
    const [n] = crypto.getRandomValues(new Uint8Array(1))
    if (n < 248) name += abc[n % 31] // 248 = 8 * 31, so every letter is as likely
  }
  return name
}

/**
 * The host calls it with the name of its room, and gets a `roomCode` to share.
 * A player calls it with that code, which also proves who the host is.
 * @returns {Promise<{roomCode, selfId, hostId, send, onMessage, onJoin, onLeave, onError, ping, route, relays, leave}>}
 */
export async function join({room: name, isHost}) {
  const room = joinRoom(
    {appId: APP_ID, use: [roles(isHost ? {selfAsAdmin: true} : {})], rtcPolyfill: WatchedConnection,
      relayConfig: {warnOnRelayFailure: false, urls: RELAYS}},
    name,
  )
  const {userId: selfId, roomId: roomCode} = await room.getSelf()
  const hostId = roomCode.split('~')[1]
  if (!hostId) { await room.leave(); throw new Error('bad-room-code') }
  if (!isHost && selfId === hostId) { await room.leave(); throw new Error('same-browser') }

  const up = room.makeAction('up') // from a player to the host
  const down = room.makeAction('down', {roles: ['admin']}) // from the host to a player

  // A player deals with the host only, though the library connects it to other players too
  const relevant = userId => isHost || userId === hostId
  const direct = new Set() // the users with a direct connection; it is preferred
  const way = await relayed({urls: RELAYS, roomCode, selfId, hostId}) // for the others
  const on = {join: () => {}, leave: () => {}}
  let aloneSince = Date.now()
  room.onUserJoin(({userId}) => { if (relevant(userId)) { direct.add(userId); on.join(userId) } }, {replay: true})
  room.onUserLeave(({userId}) => { if (direct.delete(userId)) { aloneSince = Date.now(); if (!way.has(userId)) on.leave(userId) } })
  way.on.join = id => { if (!direct.has(id)) on.join(id) }
  way.on.leave = id => { if (!direct.has(id)) on.leave(id) }
  if (isHost) way.start()
  else setInterval(() => { if (direct.has(hostId)) way.stop(); else if (Date.now() - aloneSince > DIRECT_WAIT) way.start() }, 500)

  return {
    roomCode, selfId, hostId,
    send: (data, to = hostId) => !direct.has(to) && way.has(to) ? way.send(data, to) : (isHost ? down : up).send(data, {target: to}),
    onMessage: fn => {
      (isHost ? up : down).onMessage((data, {userId}) => { if (relevant(userId)) fn(data, userId) })
      way.on.message = fn
    },
    onJoin: fn => { on.join = fn; for (const id of direct) fn(id) },
    onLeave: fn => { on.leave = fn },
    onError: fn => room.onError(e => fn(e.code, e.message)),
    ping: id => !direct.has(id) && way.has(id) ? way.ping(id) : room.ping(id),
    route: async id => {
      if (!direct.has(id) && way.has(id)) return 'through the public relays, encrypted'
      const peer = Object.values(room.getPeers()).find(p => p.userId === id && p.connection)
      return peer ? describeRoute(await peer.connection.getStats()) : 'not connected'
    },
    relays,
    leave: () => { way.stop(); return room.leave() },
  }
}

function describeRoute(stats) {
  const all = [...stats.values()]
  const chosen = all.find(s => s.type === 'transport')?.selectedCandidatePairId
  const pair = stats.get(chosen) ?? all.find(s => s.type === 'candidate-pair' && s.state === 'succeeded' && s.nominated)
  if (!pair) return 'unknown'
  const types = [stats.get(pair.localCandidateId), stats.get(pair.remoteCandidateId)].map(c => c?.candidateType)
  if (types.includes('relay')) return 'through a relay'
  if (types.includes('srflx')) return 'direct, over the internet'
  return 'direct, local network'
}
