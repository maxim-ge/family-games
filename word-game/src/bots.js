// Players that the host plays. They submit words as anyone does, under the same
// rules, and only frequent words; a level is how fast, and how long words.
export const LEVELS = {
  low: {every: 20, longest: 4, tries: 1},
  medium: {every: 12, longest: 6, tries: 1},
  high: {every: 7, longest: Infinity, tries: 2}, // of two words that came to mind, the longer one
}
export const MOST_BOTS = 5 // in a team

let cache = {}
const frequentWords = game => {
  const {key, bigWord} = game.state.round
  if (cache.game !== game || cache.key !== key) cache = {game, key, words: game.dictionary.possible(bigWord).frequent}
  return cache.words
}

/** Lets the bots whose time has come enter a word each; true when any did */
export function playBots(game, now, random = Math.random) {
  const {phase, round, players} = game.state
  if (phase !== 'round') return false
  round.bots ??= {} // id -> when it enters its next word; kept with the state, for a reload of the host
  let played = false
  for (const [id, {bot, team}] of Object.entries(players)) {
    if (!bot || team === null) continue
    const {every, longest, tries} = LEVELS[bot]
    const next = () => { round.bots[id] = now + every * 1000 * (0.5 + random()) }
    if (!round.bots[id]) { next(); continue }
    if (now < round.bots[id]) continue
    next()
    const taken = new Set(round.claims.map(c => c.word))
    const words = frequentWords(game).filter(w => w.length <= longest && !taken.has(w))
    if (!words.length) continue
    const word = Array.from({length: tries}, () => words[Math.floor(random() * words.length)]).reduce((a, b) => b.length > a.length ? b : a)
    if (!game.submit(id, {id: `bot-${now}`, key: round.key, word}, now).refused) played = true
  }
  return played
}
