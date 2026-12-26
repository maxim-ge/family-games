import test from 'node:test'
import assert from 'node:assert/strict'
import {Game, newGame, AWAY, checkedWaits} from '../src/game.js'
const NAMES = Array.from({length: 10}, (_, i) => `bot${i}`)
const made = (...names) => { const g = new Game(newGame()); names.forEach(n => g.register(n, n)); return g }
const ids = g => g.places.map(l => l.map(p => p.id ?? 'bot'))

test('people fill the smaller team, and bots the empty places', () => {
  const g = made('a', 'b', 'c')
  assert.deepEqual(ids(g), [['a', 'c', 'bot'], ['b', 'bot', 'bot']])
  assert.deepEqual(ids(made()), [['bot', 'bot', 'bot'], ['bot', 'bot', 'bot']])
})
test('both teams are as large as the larger one, up to five; more people wait', () => {
  const g = made('a', 'b'); g.register('c', 'c'); g.register('d', 'd'); g.move('b'); g.move('d')
  assert.deepEqual(ids(g), [['a', 'b', 'c', 'd'], ['bot', 'bot', 'bot', 'bot']])
  const many = made(...'abcdefghijkl'); assert.deepEqual(many.places.map(l => l.length), [5, 5])
  assert.equal(many.state.players.l.team, null); many.move('a'); assert.equal(many.state.players.a.team, 0, 'the other team is full')
})
test('points for the knocked out, the winner, and the total over rounds', () => {
  const g = made('a', 'b'); g.start(); g.knockedOut(1); g.knockedOut(1); g.knockedOut(0); g.knockedOut(1); g.finish([2, 0])
  assert.equal(g.state.round.winner, 0); assert.deepEqual(g.state.scores, [3, 1])
  g.start(); g.knockedOut(0); g.finish([2, 2]); assert.equal(g.state.round.winner, null); assert.deepEqual(g.state.scores, [3, 2]); assert.equal(g.state.round.number, 2)
  g.knockedOut(0); g.finish([0, 3]); assert.deepEqual(g.state.scores, [3, 2], 'nothing counts after the end')
  g.restart(); assert.deepEqual([g.state.phase, g.state.scores], ['lobby', [0, 0]])
})
test('one who comes during a round takes the place of a bot, where there are fewer people', () => {
  const g = made('a'); g.start(); g.register('b', 'b')
  assert.deepEqual(g.placeOf('b'), {side: 1, index: 0}); assert.equal(g.state.players.b.team, 1)
  for (const n of 'cdef') g.register(n, n)
  g.register('late', 'late'); assert.equal(g.placeOf('late'), null); assert.equal(g.viewFor('late', NAMES).round.place, null)
  g.finish([1, 0]); g.start(); assert.ok(g.placeOf('late'), 'plays in the next round')
})
test('a bot plays for one who is away, until they come back', () => {
  const g = made('a', 'b'); g.start(); assert.equal(g.isPlayed(0, 0, 0), false); assert.equal(g.isPlayed(0, 1, 0), true)
  g.disconnect('a', 1000); assert.equal(g.isPlayed(0, 0, 1000 + AWAY), false); assert.equal(g.isPlayed(0, 0, 1001 + AWAY), true)
  g.register('a', 'Anna'); assert.equal(g.isPlayed(0, 0, 1e9), false); assert.deepEqual(g.placeOf('a'), {side: 0, index: 0}, 'the same place')
})
test('one who is away at the start gets no place, and one when they return', () => {
  const g = made('a', 'b', 'c'); g.disconnect('a', 0); g.start(); assert.equal(g.placeOf('a'), null)
  g.register('a', 'a'); assert.equal(g.placeOf('a').side, 0)
})
test('the view: own place, names, no ids of the others', () => {
  const g = made('id-a', 'id-b'); g.start(); const v = g.viewFor('id-a', NAMES, {left: [3, 3]})
  assert.equal(v.teams[0][0].me, true); assert.deepEqual(v.round.left, [3, 3]); assert.ok(NAMES.includes(v.teams[0][1].name)); assert.ok(!JSON.stringify(v).includes('"id"'))
  assert.equal(new Set(v.teams.flat().map(p => p.name)).size, 6, 'no two bots have one name')
})
test('teams do not change during a round; a reload of the host starts it again', () => {
  const g = made('a', 'b'); g.start(); g.move('a'); g.shuffle(); g.setLevel(0, 'high'); assert.equal(g.state.players.a.team, 0); assert.equal(g.state.levels[0], 'medium')
  g.knockedOut(1); const {key} = g.state.round; const h = new Game(JSON.parse(JSON.stringify(g.state))); h.again(); assert.notEqual(h.state.round.key, key); assert.deepEqual(h.state.round.points, [0, 0]); assert.equal(h.state.round.number, 1)
})
test('shuffling evens out the teams', () => { const g = made(...'abcde'); g.shuffle(); const n = [0, 1].map(t => Object.values(g.state.players).filter(p => p.team === t).length); assert.equal(Math.abs(n[0] - n[1]), 1) })
test('the waits: 2 and 6 seconds, changed between rounds, within limits, and sent to the players', () => {
  const g = made('a'); assert.deepEqual(g.state.waits, {small: 2, big: 6}); g.setWait('big', 8); g.setWait('small', 0.5); g.setWait('huge', 3); assert.deepEqual(g.viewFor('a', NAMES).waits, {small: 2, big: 8})
  g.start(); g.setWait('big', 5); assert.equal(g.state.waits.big, 8); g.finish([1, 0]); g.restart(); assert.equal(g.state.waits.big, 8, 'a new game keeps them')
  assert.deepEqual(checkedWaits({small: 3, big: 99, other: 2}), {small: 3}); assert.deepEqual(checkedWaits({big: '7'}), {}); assert.deepEqual(checkedWaits(null), {})
})
