# connection

Connects the devices of a room, a host and its players, from a static web page, with no server of our own. It tries several ways, and uses the first that works:

1. `direct`: a WebRTC link, made by [Trystero](https://github.com/dmotz/trystero)
2. `mqtt`: public MQTT brokers
3. `nostr`: public Nostr relays

A player starts them a second apart, without waiting for one to fail. It moves to a better one that appears in the next 10 seconds, to the direct one at any time, and to another when its own is silent for 12 seconds. The host listens on all of them, and answers each player by the way that the player chose. Through the public servers everything is encrypted with a key made from the room code.

```js
import {join, newRoomName} from 'connection'

const net = await join({app: 'my-game/1', room: newRoomName(), isHost: true}) // the host; share net.roomCode
const net = await join({app: 'my-game/1', room: roomCode}) // a player

net.on.join = id => {}            // the other side is there; may come again after a reload
net.on.leave = id => {}
net.on.message = (data, id) => {}
net.on.way = id => {}             // net.way(id) changed
net.start()

net.send(data, id, {latest: true}) // latest: a newer one replaces it; a player needs no id
net.way(id)                       // 'direct', 'mqtt', 'nostr', or null
await net.ping(id)                // ms, there and back
net.diagnose()                    // what is wrong: 'servers', 'host', or 'answer', and a code
```

- A message may be lost when a way stops: send again what must arrive, and let the other side ignore a repeat
- The public servers are listed in `src/mqtt.js` and `src/nostr.js`, all tested on 2026-12-25; nobody guarantees them. `npm test` tells how many of them answer
- Through the public servers, any device with the room code could pose as another one: good enough for a family
