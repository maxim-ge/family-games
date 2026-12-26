// The rules, without the physics: players, teams, places, phases, points. It knows
// nothing of the network, the screens, or the world: the host connects them.
export const LEAST = 3, MOST = 5 // places in a team
export const LEVELS = ['low', 'medium', 'high']
// Seconds from a throw until the next one, by the size of the snowball thrown; chosen on the PC
export const WAITS = {small: {usual: 2, least: 1, most: 5, step: 0.5}, big: {usual: 6, least: 4, most: 12, step: 1}}
export const usualWaits = () => Object.fromEntries(Object.entries(WAITS).map(([size, w]) => [size, w.usual]))
const fits = (size, seconds) => Object.hasOwn(WAITS, size) && seconds >= WAITS[size].least && seconds <= WAITS[size].most
/** Of what was stored, only what is right */
export const checkedWaits = waits => Object.fromEntries(Object.entries(waits ?? {}).filter(([size, s]) => typeof s === 'number' && fits(size, s)))
export const AWAY = 10000 // ms until a bot plays for one who is away

const shuffled = (n, random) => { const a = Array.from({length: n}, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

export const newGame = (random = Math.random) => ({
  phase: 'lobby', // lobby | round | results
  levels: ['medium', 'medium'], // of the bots of each team
  waits: usualWaits(),
  players: {}, // id -> {name, team: 0 | 1 | null, connected, awayAt}
  names: shuffled(2 * MOST, random), // which name of the list each bot has: by team, then by place
  scores: [0, 0], rounds: 0, keys: 0,
  round: null, // {key, number, places: [[{id} | {bot}]], points, winner: 0 | 1 | null, a draw}
})

export class Game {
  constructor(state = newGame()) { this.state = state }

  // Players and teams

  register(id, name) {
    const {players, phase} = this.state
    name = String(name ?? '').trim().slice(0, 20) || '?'
    if (players[id]) Object.assign(players[id], {name, connected: true, awayAt: null})
    else players[id] = {name, connected: true, awayAt: null, team: phase === 'round' ? null : this.#freeTeam()}
    if (phase === 'round' && !this.placeOf(id)) this.#takePlace(id)
  }
  disconnect(id, now) { const p = this.state.players[id]; if (p?.connected) Object.assign(p, {connected: false, awayAt: now}) }
  remove(id) { if (this.state.phase !== 'round') delete this.state.players[id] }
  /** Moves a player to the other team, or one who waits to the smaller one */
  move(id) {
    const player = this.state.players[id]
    if (!player || this.state.phase === 'round') return
    const to = player.team === null ? this.#freeTeam() : 1 - player.team
    if (to !== null && this.#people(to).length < MOST) player.team = to
  }
  shuffle(random = Math.random) {
    if (this.state.phase === 'round') return
    const {players} = this.state, ids = Object.keys(players), order = shuffled(ids.length, random), first = random() < 0.5 ? 0 : 1
    order.forEach((n, i) => { players[ids[n]].team = i < 2 * MOST ? (first + i) % 2 : null })
  }
  setLevel(team, level) { if (LEVELS.includes(level) && this.state.phase !== 'round') this.state.levels[team] = level }
  setWait(size, seconds) { if (fits(size, seconds) && this.state.phase !== 'round') this.state.waits[size] = seconds }
  #people(team) { return Object.keys(this.state.players).filter(id => this.state.players[id].team === team) }
  #freeTeam() { const [a, b] = [0, 1].map(t => this.#people(t).length); return Math.min(a, b) >= MOST ? null : b < a ? 1 : 0 }

  // Places

  /** Who would play now: the people who are here, and bots in the empty places; both teams have the same number */
  lineup() {
    const {players} = this.state, here = [0, 1].map(t => this.#people(t).filter(id => players[id].connected)), size = Math.max(LEAST, here[0].length, here[1].length)
    return here.map(ids => Array.from({length: size}, (_, i) => ids[i] ? {id: ids[i]} : {bot: true}))
  }
  get places() { return this.state.phase === 'lobby' ? this.lineup() : this.state.round.places }
  placeOf(id) {
    if (this.state.phase === 'round') for (const side of [0, 1]) { const index = this.state.round.places[side].findIndex(p => p.id === id); if (index >= 0) return {side, index} }
    return null
  }
  /** One who comes during a round takes the place of a bot, in their own team, or in the one with fewer people */
  #takePlace(id) {
    const {round, players} = this.state, bots = t => round.places[t].filter(p => p.bot).length
    const side = players[id].team ?? (bots(1) > bots(0) ? 1 : 0), index = round.places[side].findIndex(p => p.bot)
    if (index < 0) return
    round.places[side][index] = {id}; players[id].team = side
  }
  /** Whether the host plays a place: a bot, or for one who is away */
  isPlayed(side, index, now) {
    const {id} = this.state.round.places[side][index], p = this.state.players[id]
    return !id || !p || (!p.connected && now - p.awayAt > AWAY)
  }
  /** The name shown over a character; `botNames`: a list, in the language of the screen */
  nameOf(place, side, index, botNames) { return place.id ? this.state.players[place.id]?.name ?? '?' : botNames[this.state.names[side * MOST + index] % botNames.length] }

  // Rounds

  start() {
    const s = this.state
    if (s.phase === 'round') return
    for (const p of Object.values(s.players)) p.team ??= this.#freeTeam()
    const places = this.lineup()
    s.rounds += 1; s.keys += 1; s.phase = 'round'
    s.round = {key: s.keys, number: s.rounds, places, points: [0, 0], winner: null}
  }
  /** The same round from the beginning, after a reload of the host: the physics is not saved */
  again() {
    const {round, phase} = this.state
    if (phase !== 'round') return
    this.state.keys += 1
    Object.assign(round, {key: this.state.keys, points: [0, 0]})
  }
  knockedOut(side) { if (this.state.phase === 'round') this.state.round.points[1 - side] += 1 }
  /** `left`: how many characters each team still has; the host may end a round early */
  finish(left) {
    const s = this.state
    if (s.phase !== 'round') return
    s.round.winner = left[0] === left[1] ? null : left[0] > left[1] ? 0 : 1
    s.scores = s.scores.map((n, team) => n + s.round.points[team])
    s.phase = 'results'
  }
  toLobby() { if (this.state.phase === 'results') this.state.phase = 'lobby' }
  /** Forgets the points, and those who left */
  restart() {
    const s = this.state
    if (s.phase === 'round') return
    for (const [id, p] of Object.entries(s.players)) if (!p.connected) delete s.players[id]
    Object.assign(s, {phase: 'lobby', scores: [0, 0], rounds: 0, round: null})
  }

  /** What one player may see; `world`: what the host knows of the round, {out, left, wait} */
  viewFor(id, botNames, world = {}) {
    const {phase, scores, players, round, levels, waits} = this.state, place = this.placeOf(id)
    const view = {phase, scores, waits, team: players[id]?.team ?? null, teams: this.places.map((list, side) => list.map((p, i) => ({name: this.nameOf(p, side, i, botNames), bot: p.bot ? levels[side] : undefined, me: p.id === id || undefined})))}
    if (phase !== 'lobby') view.round = {key: round.key, number: round.number, points: round.points, winner: round.winner, size: round.places[0].length, place, ...world}
    return view
  }
}
