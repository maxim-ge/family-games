// Connects the devices of a room, by the first way that works. A game knows only this file.
import {direct} from './direct.js'
import {mailbox} from './mailbox.js'
import {mqtt} from './mqtt.js'
import {nostr} from './nostr.js'
import {choose} from './choose.js'

export {newRoomName} from './room-name.js'

/**
 * The host calls it with the name of its room, and gets a `roomCode` to share.
 * A player calls it with that code, which also says who the host is.
 * `app` tells the games apart. Set `on.join`, `on.leave`,
 * `on.message`, and `on.way`, and then call `start`.
 */
export async function join({app, room, isHost = false}) {
  const link = await direct({app, room, isHost})
  const {selfId, hostId, roomCode} = link
  const boxes = await Promise.all([mqtt, nostr].map(kind => mailbox(kind, {app, roomCode, selfId, hostId}))) // the faster first
  const ways = [link, ...boxes]
  const chosen = choose({ways, isHost, hostId})
  const servers = () => Object.fromEntries(ways.map(w => [w.name, w.servers()]))
  return {
    ...chosen, selfId, hostId, roomCode, servers,
    /** Whether any public server answers */
    online: () => Object.values(servers()).some(s => s.open > 0),
    /** What is wrong so far: 'servers', 'host', or 'answer'; and a code to read out to whoever helps */
    diagnose() {
      const s = servers(), {found, code} = link.attempts()
      return {problem: !Object.values(s).some(x => x.open) ? 'servers' : !found ? 'host' : 'answer', code: `${ways.map(w => `${s[w.name].open}/${s[w.name].all}`).join(' ')} ${code}`}
    },
    leave() { chosen.stop(); return link.leave() },
  }
}
