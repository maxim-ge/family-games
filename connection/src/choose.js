// Chooses among the ways to reach the other side. A way has a name, start(),
// stop(), send(to, what, content, latest), and calls on.up, on.down, on.item.
//
// The host listens on all the ways, as it cannot know which one works for a player,
// and answers each player by the way that the player chose last. A player starts the
// ways one after another, not waiting for one to fail, as a blocked one is just
// silent; it takes the first that works, and moves when it stops, or when a better
// one, earlier in the list, appears. The first of the list is never given up; the
// others get a while to appear.
export const TIMES = {step: 1000, still: 4000, silence: 12000, wake: 5000, leave: 1500, better: 10000, tick: 250} // ms

export function choose({ways, isHost, hostId, times = TIMES, now = Date.now}) {
  const on = {join: () => {}, leave: () => {}, message: () => {}, way: () => {}}
  const seen = new Map() // user id -> {last: number of the newest replaceable message, numbers}
  const pongs = new Map()
  let number = 0
  const next = () => number = Math.max(number + 1, now())

  function receive(from, {n, data, latest}) {
    let s = seen.get(from)
    if (!s) seen.set(from, s = {last: 0, numbers: new Set()})
    if (s.numbers.has(n) || latest && n < s.last) return // it came by two ways, or late
    s.numbers.add(n); if (latest) s.last = n
    if (s.numbers.size > 500) s.numbers.delete(s.numbers.values().next().value)
    on.message(data, from)
  }
  function common(from, what, content, answer) {
    if (what === 'data') receive(from, content)
    else if (what === 'ping') answer('pong', {id: content.id})
    else if (what === 'pong') { pongs.get(content.id)?.(); pongs.delete(content.id) }
  }

  const side = isHost ? host() : player()
  let ticking = null
  return {
    on,
    /** To call when the handlers are set */
    start() { side.start(); ticking = setInterval(side.tick, times.tick) },
    /** latest: only the newest of such messages matters */
    async send(data, to = hostId, {latest = false} = {}) { side.send(to, 'data', {n: next(), data, latest}, latest) },
    ping: (id = hostId) => new Promise((ok, no) => {
      const mark = next(), at = performance.now()
      pongs.set(mark, () => ok(Math.round(performance.now() - at)))
      side.send(id, 'ping', {id: mark})
      setTimeout(() => { pongs.delete(mark); no(new Error('no answer')) }, 5000)
    }),
    way: (id = hostId) => side.way(id)?.name ?? null,
    stop() { clearInterval(ticking); ways.forEach(w => w.stop()) },
  }

  function host() {
    const players = new Map() // id -> {way, choice, sentAt}
    for (const way of ways) {
      way.on.up = () => {} // the player says which way it chose
      way.on.down = id => { if (players.get(id)?.way === way) { players.delete(id); on.leave(id) } }
      way.on.item = (id, what, content) => {
        const p = players.get(id), choice = content?.choice ?? 0
        if (!p && !choice) return
        if (!p) players.set(id, {way, choice, sentAt: 0})
        else if (choice > p.choice) { const moved = p.way !== way; Object.assign(p, {way, choice}); if (moved) on.way(id) }
        if (!p) on.join(id)
        common(id, what, content, (w, c) => send(id, w, c))
      }
    }
    const send = (id, what, content, latest) => {
      const p = players.get(id)
      if (p) { p.sentAt = now(); p.way.send(id, what, content, latest) }
    }
    return {
      send, way: id => players.get(id)?.way,
      start: () => ways.forEach(w => w.start()),
      tick() { for (const [id, p] of players) if (now() - p.sentAt > times.still) send(id, 'still') },
    }
  }

  function player() {
    const up = new Set()
    let current = null, choice = 0, heard = 0, startedAt = now(), all = false, ticked = now()
    const send = (id, what, content, latest) => current?.send(hostId, what, {...content, choice}, latest)
    const rank = way => ways.indexOf(way)
    const take = way => {
      const had = current
      current = way; heard = now(); choice = Math.max(choice + 1, now())
      send(hostId, 'use')
      // A little later, as the last messages may be still on their way
      const taken = choice, end = some => { if (choice === taken) for (const w of some) { up.delete(w); w.stop() } }
      setTimeout(end, times.leave, ways.slice(1).filter(w => rank(w) > rank(way)))
      setTimeout(end, times.better, ways.slice(1).filter(w => rank(w) < rank(way)))
      if (had !== way) on.way(hostId)
      if (!had || had === way) on.join(hostId) // the host may have forgotten us
    }
    const lose = way => {
      up.delete(way)
      if (current !== way) return
      current = null
      if (way !== ways[0]) way.stop()
      const other = ways.find(w => up.has(w))
      if (other) return take(other)
      all = true // no more waiting between them
      on.way(hostId); on.leave(hostId)
    }
    for (const way of ways) {
      way.on.up = () => { up.add(way); if (!current || rank(way) <= rank(current)) take(way) }
      way.on.down = () => lose(way)
      way.on.item = (from, what, content) => {
        if (way === current) heard = now()
        common(from, what, content, (w, c) => send(hostId, w, c))
      }
    }
    return {
      send, way: () => current,
      start() { startedAt = ticked = now(); ways[0].start() },
      tick() {
        const slept = now() - ticked > 3000
        ticked = now()
        if (slept) heard = Math.max(heard, now() - times.silence + times.wake) // a device that woke up has a while to hear the host
        if (current && now() - heard > times.silence) lose(current)
        if (!current) ways.forEach((w, i) => { if (all || now() - startedAt >= i * times.step) w.start() })
      },
    }
  }
}
