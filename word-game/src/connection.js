// The connection between the devices of a room. The rest of the page knows only
// what is exported here, so the library under it can be replaced.
import {joinRoom, roles, getRelaySockets} from 'trystero'

const APP_ID = 'maximge-labs.github.io/games/word-game'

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
    {appId: APP_ID, use: [roles(isHost ? {selfAsAdmin: true} : {})], relayConfig: {warnOnRelayFailure: false}},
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
  return {
    roomCode, selfId, hostId,
    send: (data, to = hostId) => (isHost ? down : up).send(data, {target: to}),
    onMessage: fn => (isHost ? up : down).onMessage((data, {userId}) => { if (relevant(userId)) fn(data, userId) }),
    onJoin: fn => room.onUserJoin(({userId}) => { if (relevant(userId)) fn(userId) }, {replay: true}),
    onLeave: fn => room.onUserLeave(({userId}) => { if (relevant(userId)) fn(userId) }),
    onError: fn => room.onError(e => fn(e.code, e.message)),
    ping: id => room.ping(id),
    route: async id => {
      const peer = Object.values(room.getPeers()).find(p => p.userId === id && p.connection)
      return peer ? describeRoute(await peer.connection.getStats()) : 'not connected'
    },
    relays: () => {
      const all = Object.values(getRelaySockets())
      return {open: all.filter(s => s.readyState === 1).length, all: all.length}
    },
    leave: () => room.leave(),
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
