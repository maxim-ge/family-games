import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFile} from 'node:fs/promises'
import {Dictionary, LANGUAGES} from '../src/dictionary.js'
import {Game, pointsOf} from '../src/game.js'
import {FESTIVE} from '../src/festive.js'
import {TEXT} from '../src/i18n.js'
import {playBots} from '../src/bots.js'

const en = () => new Dictionary('en', 'teacher!\ngrandmother!\nheat+\nreach+\ncheat+\ntea+\nrat\nthe+\nat\ndragon+\ntrace-\n')
const ru = () => new Dictionary('ru', 'виноградник!\nдракон+\nвиноград+\nгод+\n')
const playing = () => {
  const g = new Game({en: en(), ru: ru()})
  g.setLanguage('en')
  g.register('a', 'Anna'); g.register('b', 'Bob')
  g.start(0, 'teacher')
  return g
}
let n = 0
const submit = (g, who, word, now = 1) => g.submit(who, {id: String(++n), key: g.state.round.key, word}, now)

test('new players even out the teams', () => {
  const g = new Game({en: en(), ru: ru()})
  for (const id of 'abcd') g.register(id, id)
  assert.deepEqual(Object.values(g.state.players).map(p => p.team), [0, 1, 0, 1])
  g.move('a')
  assert.equal(g.state.players.a.team, 1)
  for (let i = 0; i < 20; i++) { g.shuffle(); assert.equal(Object.values(g.state.players).filter(p => p.team === 0).length, 2) }
})
test('the first to enter a word wins it, for both teams', () => {
  const g = playing()
  assert.equal(submit(g, 'b', 'heat').points, 2)
  assert.equal(submit(g, 'a', 'heat').refused, 'taken')
  assert.equal(submit(g, 'b', ' HEAT ').refused, 'ours')
  assert.deepEqual(g.hostView(1).round.counts, [0, 1])
})
test('a word is refused for its reason', () => {
  const g = playing()
  const why = w => submit(g, 'a', w).refused
  assert.equal(why('at'), 'short'); assert.equal(why('teacher'), 'same')
  assert.equal(why('dragon'), 'letters'); assert.equal(why('teeth'), 'letters') // two t, and one in the big word
  assert.equal(why('tache'), 'unknown'); assert.equal(why(''), 'short'); assert.equal(why(null), 'short')
  assert.equal(submit(g, 'stranger', 'heat').refused, 'no-team')
  assert.equal(submit(g, 'a', 'heat', 180000).refused, 'late')
})
test('a plural is refused as a plural, and can be sent to the review', () => {
  const g = playing(), key = g.state.round.key
  assert.equal(submit(g, 'a', 'trace').refused, 'plural') // marked so in the dictionary above
  g.submit('a', {id: 'p', key, word: 'trace'}, 1)
  assert.equal(g.appeal('a', {id: 'p', key}, 2).appealed, true)
  assert.equal(g.pending(), 1)
})
test('a submission sent twice gets the same verdict', () => {
  const g = playing(), s = {id: 'x', key: g.state.round.key, word: 'heat'}
  assert.deepEqual(g.submit('a', s, 1), g.submit('a', s, 2))
  assert.equal(g.state.round.claims.length, 1)
})
test('Russian: ё is е', () => {
  const g = new Game({en: en(), ru: new Dictionary('ru', 'самолет!\nлето+\nмел+\n')})
  g.register('a', 'А'); g.start(0, 'самолет')
  assert.equal(submit(g, 'a', 'Мёл').word, 'мел')
})
test('everyone sees the words of both teams, and nobody the ids of others', () => {
  const g = playing()
  submit(g, 'a', 'heat'); submit(g, 'b', 'reach')
  for (const view of [g.hostView(1), g.viewFor('a', 1)]) assert.deepEqual(view.round.claims.map(c => [c.word, c.team, c.points]), [['heat', 0, 2], ['reach', 1, 4]])
  assert.doesNotMatch(JSON.stringify(g.viewFor('a', 1)), /"b"/)
})
test('an appeal holds the word until the review, and the dictionary learns it', () => {
  const g = playing(), key = g.state.round.key
  g.submit('a', {id: '1', key, word: 'tache'}, 1); g.submit('b', {id: '2', key, word: 'tache'}, 1)
  assert.equal(g.appeal('a', {id: '1', key}, 2).appealed, true)
  assert.equal(g.appeal('b', {id: '2', key}, 3).refused, 'taken')
  assert.equal(submit(g, 'b', 'tache').refused, 'taken')
  assert.equal(g.tick(179999), false); assert.equal(g.tick(180000), true)
  assert.deepEqual(g.confirm(), []); assert.equal(g.state.phase, 'review') // not before every appeal is judged
  g.judge('tache', true)
  assert.deepEqual(g.confirm(), ['tache'])
  assert.deepEqual(g.state.scores, [4, 0])
})
test('a rejected word gives no points, and scores add up', () => {
  const g = playing()
  submit(g, 'a', 'heat'); submit(g, 'b', 'reach'); submit(g, 'b', 'rat')
  g.end(); g.judge('rat', false); g.confirm()
  assert.deepEqual(g.state.scores, [2, 4])
  assert.deepEqual(g.state.round.missed, ['cheat', 'tea', 'the']) // frequent only, the longest first
  g.start(0, 'teacher'); submit(g, 'a', 'cheat'); g.end(); g.confirm()
  assert.deepEqual(g.state.scores, [6, 4]); assert.equal(g.state.round.number, 2)
  g.restart(); assert.deepEqual(g.state.scores, [0, 0])
})
test('long words are worth much more', () => {
  assert.deepEqual([3, 4, 5, 6, 7, 8, 9, 10].map(n => pointsOf('x'.repeat(n))), [1, 2, 4, 6, 9, 12, 16, 20])
})
test('skip drops the claims, and gives another word and the full time', () => {
  const g = playing(), old = g.state.round.key
  submit(g, 'a', 'heat'); g.skip(60000)
  assert.equal(g.state.round.bigWord, 'grandmother'); assert.equal(g.state.round.claims.length, 0)
  assert.equal(g.state.round.endsAt, 240000); assert.equal(g.state.round.number, 1)
  assert.equal(g.submit('a', {id: 'z', key: old, word: 'heat'}, 60001).refused, 'late')
})
test('one who comes during a round waits for a team', () => {
  const g = playing()
  g.register('c', 'Cat'); assert.equal(submit(g, 'c', 'heat').refused, 'no-team')
  g.move('c'); assert.equal(submit(g, 'c', 'heat').points, 2)
  g.move('a'); assert.equal(g.state.players.a.team, 0) // the others stay in theirs
})
test('one who comes back is the same player', () => {
  const g = playing()
  submit(g, 'a', 'heat'); g.disconnect('a'); g.register('a', 'Anna')
  assert.equal(g.viewFor('a', 1).round.claims[0].word, 'heat')
  const saved = new Game({en: en(), ru: ru()}, JSON.parse(JSON.stringify(g.state))) // the host reloaded
  assert.equal(submit(saved, 'b', 'heat').refused, 'taken')
})
test('a big word typed by the host is checked', () => {
  const g = playing()
  assert.equal(g.checkBigWord('дом').problem, 'letters'); assert.equal(g.checkBigWord('cat').problem, 'length')
  assert.equal(g.checkBigWord('Teacher').problem, 'few')
})
test('festive big words are played first, then the others', () => {
  const d = new Dictionary('en', 'teacher!\nheat+\n', ['snowball', 'tinsel'])
  assert.equal(d.pick(['tinsel']), 'snowball'); assert.equal(d.pick(['tinsel', 'snowball']), 'teacher')
  assert.equal(d.pick(['tinsel', 'snowball', 'teacher']), 'teacher')
})
test('bots stay in their teams, and people even them out', () => {
  const g = new Game({en: en(), ru: ru()})
  g.addBot(0, 'low', 'X'); g.addBot(0, 'high', 'Y'); g.addBot(0, 'genius', 'Z')
  g.register('a', 'Anna'); g.register('b', 'Bob')
  for (let i = 0; i < 20; i++) { g.shuffle(); assert.deepEqual(Object.values(g.state.players).map(p => p.team), [0, 0, 1, 1]) }
  for (let i = 0; i < 9; i++) g.addBot(1, 'low', 'W')
  assert.equal(Object.values(g.state.players).filter(p => p.bot && p.team === 1).length, 5)
  const bot = Object.keys(g.state.players)[0]
  g.remove(bot); assert.equal(g.state.players[bot], undefined)
})
for (const language of ['ru', 'en', 'es', 'nl']) test(`${language}: a higher level of a bot scores more, by frequent words`, async () => {
  const d = new Dictionary(language, await readFile(new URL(`../words/${language}.txt`, import.meta.url), 'utf8'))
  const mean = {}
  for (const level of ['low', 'medium', 'high']) {
    let words = 0, points = 0
    for (const big of FESTIVE[language].slice(0, 12)) {
      const g = new Game({[language]: d}); g.state.language = language
      g.addBot(0, level, 'X'); g.start(0, big)
      for (let now = 0; now < 180000; now += 250) playBots(g, now)
      const {claims} = g.state.round
      assert.ok(claims.every(c => d.words.get(c.word))); assert.equal(new Set(claims.map(c => c.word)).size, claims.length)
      g.end(); g.confirm(); words += claims.length / 12; points += g.state.scores[0] / 12
    }
    mean[level] = points
    console.log(`${language} ${level}: ${words.toFixed(1)} words, ${points.toFixed(0)} points in 3 minutes`)
  }
  assert.ok(mean.low * 1.4 < mean.medium && mean.medium * 1.4 < mean.high)
})
const ACCEPTED = {ru: 'деньги часы люди дети интернет кот ножницы вина роза вера', en: 'email blog heat cat scissors news glasses rose bill',
  es: 'gato gata año camion gafas tijeras vacaciones padres poder rosa', nl: 'huis meisje hersenen ouders kosten eten roos ijs'}
const PLURAL = {ru: 'коты столы двери', en: 'cats mice children legs', es: 'gatos casas camiones flores', nl: 'huizen katten bomen'}
const REFUSED = {ru: 'дина генри москва бежать', en: 'john london went happy and', es: 'madrid comer para maria', nl: 'amsterdam niet huisje peter'}
for (const [language, least] of [['ru', 25], ['en', 40], ['es', 40], ['nl', 40]]) {
  test(`${language}.txt is good for the game`, async () => {
    const d = new Dictionary(language, await readFile(new URL(`../words/${language}.txt`, import.meta.url), 'utf8'))
    assert.ok(d.words.size > 30000); assert.ok(d.bigWords.length > 500)
    for (const w of d.words.keys()) assert.ok(d.letters.test(w), w)
    for (const w of FESTIVE[language]) assert.ok(d.letters.test(w) && d.possible(w).frequent.length >= 20, w)
    const at = performance.now()
    for (const w of d.bigWords.filter((_, i) => i % 40 === 0)) assert.ok(d.possible(w).frequent.length >= least, w)
    const each = (performance.now() - at) / Math.ceil(d.bigWords.length / 40)
    assert.ok(each < 300, `${each} ms`)
    // Only singular common nouns
    for (const w of ACCEPTED[language].split(' ')) assert.ok(d.has(w), w)
    for (const w of PLURAL[language].split(' ')) assert.ok(!d.has(w) && d.isPlural(w), w)
    for (const w of REFUSED[language].split(' ')) assert.ok(!d.has(w) && !d.isPlural(w), w)
  })
}
test('the letters of each language', () => {
  const n = (l, w) => LANGUAGES[l].normalize(w)
  assert.equal(n('ru', ' Ёлочный йод'), 'елочный йод'); assert.equal(n('ru', 'и\u0306од'), 'йод')
  assert.equal(n('es', 'CAMIÓN'), 'camion'); assert.equal(n('es', 'Pingüino'), 'pinguino'); assert.equal(n('es', 'Año'), 'año'); assert.equal(n('es', 'an\u0303o'), 'año')
  assert.equal(n('nl', 'Reünie'), 'reunie'); assert.equal(n('nl', 'IJs'), 'ijs')
  assert.ok(LANGUAGES.es.letters.test('año') && !LANGUAGES.nl.letters.test('año'))
})
test('every language has all the texts', () => {
  assert.deepEqual(Object.keys(TEXT).sort(), Object.keys(LANGUAGES).sort()); assert.deepEqual(Object.keys(FESTIVE).sort(), Object.keys(LANGUAGES).sort())
  const shape = o => typeof o === 'function' ? `f${o.length}` : typeof o !== 'object' ? typeof o : Object.fromEntries(Object.keys(o).sort().map(k => [k, shape(o[k])]))
  for (const l of Object.keys(TEXT)) assert.deepEqual(shape(TEXT[l]), shape(TEXT.en), l)
})
