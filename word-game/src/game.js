// The rules. It knows nothing of the network or the screens: the host calls it,
// and shows or sends what viewFor and hostView give.
import {APPEALABLE, MIN_LENGTH, count, isDerived} from './dictionary.js'
import {LEVELS, MOST_BOTS} from './bots.js'

export const newGame = () => ({
  phase: 'lobby', // lobby | round | review | results
  language: 'ru', minutes: 3,
  players: {}, // id -> {name, team: 0 | 1 | null, connected, bot: a level, of a bot only}
  round: null, // {key, number, bigWord, endsAt, claims, verdicts}
  rounds: 0, keys: 0, used: [], scores: [0, 0],
})

// 1, 2, 4, 6, 9, 12, 16, 20 for 3 to 10 letters: each letter more adds more than the one before, or as much
export const pointsOf = word => Math.floor((word.length - 1) ** 2 / 4)
const valid = claim => claim.status === 'accepted'
const size = (game, team) => Object.values(game.players).filter(p => p.team === team).length

export class Game {
  /** @param dictionaries {ru, en}, @param state one saved before */
  constructor(dictionaries, state = newGame()) {
    this.dictionaries = dictionaries
    this.state = state
  }
  get dictionary() { return this.dictionaries[this.state.language] }

  // Players and teams

  register(id, name) {
    const {players, phase} = this.state
    name = String(name ?? '').trim().slice(0, 20) || '?'
    if (players[id]) Object.assign(players[id], {name, connected: true})
    // One who comes during a round waits for the host to choose a team
    else players[id] = {name, connected: true, team: phase === 'lobby' ? this.#smallerTeam() : null}
  }
  disconnect(id) { if (this.state.players[id]) this.state.players[id].connected = false }
  remove(id) { if (this.state.phase === 'lobby') delete this.state.players[id] }
  addBot(team, level, name) {
    const s = this.state
    if (s.phase !== 'lobby' || !LEVELS[level] || (team !== 0 && team !== 1)) return
    if (Object.values(s.players).filter(p => p.bot && p.team === team).length >= MOST_BOTS) return
    s.keys += 1
    s.players[`bot ${s.keys}`] = {name, team, connected: true, bot: level}
  }
  /** Moves a player to the other team, or one who waits to the smaller one */
  move(id) {
    const player = this.state.players[id]
    if (!player || (player.team !== null && !['lobby', 'results'].includes(this.state.phase))) return
    player.team = player.team === null ? this.#smallerTeam() : 1 - player.team
  }
  shuffle(random = Math.random) {
    if (this.state.phase !== 'lobby') return
    // The bots stay where the host put them, and the people even out the teams
    const {players} = this.state, ids = Object.keys(players).filter(id => !players[id].bot)
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]]
    }
    for (const id of ids) players[id].team = null
    for (const id of ids) {
      const even = size(this.state, 0) === size(this.state, 1)
      players[id].team = even ? (random() < 0.5 ? 0 : 1) : this.#smallerTeam()
    }
  }
  #smallerTeam() { return size(this.state, 1) < size(this.state, 0) ? 1 : 0 }

  // Rounds

  setLanguage(language) {
    if (this.dictionaries[language] && this.state.phase === 'lobby') this.state.language = language
  }
  setMinutes(minutes) { if (minutes >= 1 && minutes <= 15) this.state.minutes = minutes }

  /** What is wrong with a big word typed by the host, if anything */
  checkBigWord(text) {
    const word = this.dictionary.normalize(text)
    if (!this.dictionary.letters.test(word)) return {word, problem: 'letters'}
    if (word.length < 5 || word.length > 20) return {word, problem: 'length'}
    const {frequent} = this.dictionary.possible(word)
    return {word, problem: frequent.length < 15 ? 'few' : null, frequent: frequent.length}
  }
  start(now, bigWord = this.dictionary.pick(this.state.used)) {
    const s = this.state
    if (!['lobby', 'results'].includes(s.phase)) return
    s.rounds += 1
    this.#begin(now, bigWord)
  }
  /** A bad big word: another one, with the full time, and the claims dropped */
  skip(now) { if (this.state.phase === 'round') this.#begin(now, this.dictionary.pick(this.state.used)) }
  #begin(now, bigWord) {
    const s = this.state
    for (const p of Object.values(s.players)) p.team ??= this.#smallerTeam()
    s.used.push(bigWord)
    s.keys += 1
    s.phase = 'round'
    s.round = {key: s.keys, number: s.rounds, bigWord, endsAt: now + s.minutes * 60000, claims: [], verdicts: {}}
  }
  /** Ends the round when its time is up; true when it did */
  tick(now) {
    if (this.state.phase !== 'round' || now < this.state.round.endsAt) return false
    this.end()
    return true
  }
  end() { if (this.state.phase === 'round') this.state.phase = 'review' }

  // Words

  /** Decides on a submission; the same one sent again gets the same verdict */
  submit(playerId, {id, key, word}, now) {
    const {round} = this.state
    if (this.state.phase !== 'round' || key !== round.key || now >= round.endsAt) return {id, word, refused: 'late'}
    const known = round.verdicts[playerId]?.[id]
    if (known) return known
    word = this.dictionary.normalize(String(word ?? '').slice(0, 40))
    const refused = this.#refusal(playerId, word)
    if (!refused) this.#claim(playerId, word, 'accepted')
    const verdict = refused ? {id, word, refused} : {id, word, points: pointsOf(word)};
    (round.verdicts[playerId] ??= {})[id] = verdict
    return verdict
  }
  #refusal(playerId, word) {
    const {round, players} = this.state, team = players[playerId]?.team
    if (team !== 0 && team !== 1) return 'no-team'
    if (word.length < MIN_LENGTH) return 'short'
    if (word === round.bigWord) return 'same'
    if (!isDerived(word, count(round.bigWord))) return 'letters'
    const claim = round.claims.find(c => c.word === word)
    if (claim) return claim.team === team ? 'ours' : 'taken'
    return this.dictionary.has(word) ? null : this.dictionary.isPlural(word) ? 'plural' : 'unknown'
  }
  /** Sends a word that the dictionary does not have to the review */
  appeal(playerId, {id, key}, now) {
    const {round} = this.state
    if (this.state.phase !== 'round' || key !== round.key || now >= round.endsAt) return {id, refused: 'late'}
    const verdict = round.verdicts[playerId]?.[id]
    if (!APPEALABLE.includes(verdict?.refused)) return verdict ?? {id, refused: 'late'}
    const refused = this.#refusal(playerId, verdict.word) // someone may have been faster
    if (APPEALABLE.includes(refused)) this.#claim(playerId, verdict.word, 'appealed')
    return round.verdicts[playerId][id] = APPEALABLE.includes(refused) ? {id, word: verdict.word, appealed: true} : {...verdict, refused}
  }
  #claim(playerId, word, status) {
    const {team, name} = this.state.players[playerId]
    this.state.round.claims.push({word, playerId, name, team, status, appeal: status === 'appealed'})
  }

  // Review and results

  judge(word, accepted) {
    const claim = this.state.phase === 'review' && this.state.round.claims.find(c => c.word === word)
    if (claim) claim.status = accepted ? 'accepted' : 'rejected'
  }
  pending() { return this.state.round?.claims.filter(c => c.status === 'appealed').length ?? 0 }
  /** Counts the points; gives the appealed words accepted, for the dictionary to learn */
  confirm() {
    const s = this.state
    if (s.phase !== 'review' || this.pending()) return []
    s.round.points = this.#roundPoints()
    s.scores = s.scores.map((n, team) => n + s.round.points[team])
    const found = new Set(s.round.claims.map(c => c.word)), {all, frequent} = this.dictionary.possible(s.round.bigWord)
    s.round.possible = all.length
    s.round.missed = frequent.filter(w => !found.has(w)).sort((a, b) => b.length - a.length || (a < b ? -1 : 1)).slice(0, 40)
    s.phase = 'results'
    return s.round.claims.filter(c => c.appeal && valid(c)).map(c => c.word)
  }
  #roundPoints() {
    return [0, 1].map(team => this.state.round.claims.filter(c => c.team === team && valid(c)).reduce((n, c) => n + pointsOf(c.word), 0))
  }
  toLobby() { if (this.state.phase === 'results') this.state.phase = 'lobby' }
  /** Forgets the scores, and those who left; keeps the players and the played words */
  restart() {
    const s = this.state
    if (s.phase !== 'lobby' && s.phase !== 'results') return
    for (const [id, p] of Object.entries(s.players)) if (!p.connected) delete s.players[id]
    Object.assign(s, {phase: 'lobby', scores: [0, 0], rounds: 0, round: null})
  }

  // Views

  /** What everyone may see: the words of both teams too, as a word taken is of no use to others */
  hostView(now) {
    const {phase, language, minutes, scores, players, round} = this.state
    const view = {
      phase, language, minutes, scores,
      players: Object.entries(players).map(([id, p]) => ({id, ...p})),
    }
    if (phase === 'lobby' || !round) return view
    const claims = round.claims.filter(c => c.status !== 'rejected')
    view.round = {
      key: round.key, number: round.number, bigWord: round.bigWord,
      left: Math.max(0, round.endsAt - now),
      counts: [0, 1].map(team => claims.filter(c => c.team === team).length),
    }
    view.round.claims = round.claims.map(({word, name, team, status}) => ({word, name, team, status, points: pointsOf(word)}))
    if (phase === 'results') Object.assign(view.round, {points: round.points, missed: round.missed, possible: round.possible})
    return view
  }
  /** The same for one player, with their team, and without the ids of the others */
  viewFor(id, now) {
    const view = this.hostView(now), me = this.state.players[id]
    view.players = view.players.map(({id: other, ...p}) => ({...p, me: other === id}))
    return {...view, team: me?.team ?? null}
  }
}
