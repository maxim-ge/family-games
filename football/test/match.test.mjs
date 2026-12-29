// The match: the halves, the rest, the end, and the penalties, on the real futsal field, with no picture
import test from 'node:test'
import assert from 'node:assert/strict'
import {Play, GOAL, FIELD} from '../src/play.js'
import {Match, Training, LEVELS, decided} from '../src/match.js'

const DT = 1 / 120
/** Random numbers that are the same each time */
const seeded = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const begin = ({half = 5, foe = 4, seed = 1} = {}) => {
  const log = [], play = new Play({}, seeded(seed), {weak: 5.5, strong: 26, scatter: 0.14, carry: 0.2, rear: 0.4}); play.cast({mate: 3, foe})
  const match = new Match(play, {half, on: {phase: p => log.push(p), missed: who => log.push(`missed ${who}`), kick: who => log.push(`kick ${who}`)}}); return {match, play, log}
}
const run = (match, until, input = {}, most = 900) => { let s = 0; for (; !until() && s < most; s += DT) match.tick(DT, typeof input === 'function' ? input() : input); assert.ok(s < most, 'it comes to an end'); return s }
/** Nobody disturbs: the ball far from everybody, with no opponents near */
const calm = play => { play.cast({mate: 0, foe: 0, keeper: false}); play.foe.plays = true; for (const o of play.foes) o.rest = 999; Object.assign(play.ball, {x: 9, z: 9, vx: 0, vz: 0}) }

test('two halves with a rest between them, and then the end', () => {
  const {match, play, log} = begin(); assert.equal(match.phase, 'first'); assert.ok(Math.abs(play.ball.z) < 0.01 && play.player.z > 0); calm(play); play.goals = 1
  assert.ok(Math.abs(run(match, () => match.phase === 'rest') - 5) < 0.1); const at = {...play.player}; assert.ok(match.between)
  run(match, () => match.phase === 'second', {run: 1}); assert.equal(log.join(), 'rest,second'); assert.equal(match.left, 5); assert.ok(at.z === play.player.z || play.player.z === FIELD.circle + 1, 'nobody runs in the rest'); assert.ok(play.foe.has || play.foe.z < 0, 'the opponents begin')
  calm(play); run(match, () => match.phase === 'over'); assert.equal(match.winner, 'us'); assert.deepEqual(match.score, {us: 1, them: 0}); const z = play.player.z; match.tick(1, {run: 1}); assert.equal(play.player.z, z)
})
test('the rest can be made shorter', () => { const {match, play} = begin(); calm(play); run(match, () => match.phase === 'rest'); match.goOn(); assert.equal(match.phase, 'second'); match.goOn(); assert.equal(match.left, 5) })
test('a shot on its way still counts when the time is up, and a goal is celebrated to its end', () => {
  const {match, play} = begin(); match.phase = 'second'; calm(play); match.left = 0.05; Object.assign(play.ball, {x: 0, y: 0.5, z: GOAL.z + 6, vx: 0, vy: 1, vz: -15}); play.keeper.x = 99
  const took = run(match, () => match.phase === 'over'); assert.equal(match.score.us, 1); assert.equal(match.winner, 'us'); assert.ok(took > 3)
})
test('a ball that rolls about does not make the half longer', () => { const {match, play} = begin(); calm(play); match.left = 0.05; Object.assign(play.ball, {x: 5, z: 0, vz: -3}); assert.ok(run(match, () => match.phase === 'rest') < 0.2) })
test('a penalty is taken when the time is up', () => {
  const {match, play} = begin(); calm(play); match.left = 1; play.give('penalty', 'us'); run(match, () => play.set && !play.set.wait); assert.equal(match.phase, 'first'); assert.equal(match.left, 0)
  play.kick(0.6, 0.12, 0); run(match, () => match.phase === 'rest')
})
test('who has won the penalties', () => {
  const list = s => [...s].map(x => x === '1'), check = (us, them, who) => assert.equal(decided({us: list(us), them: list(them)}), who, `${us} ${them}`)
  check('', '', null); check('11', '00', 'us'); check('11', '0', null); check('111', '00', 'us'); check('110', '01', null); check('00', '11', 'them'); check('111', '111', null); check('101', '011', null)
  check('1111', '111', null); check('1111', '1110', 'us'); check('1110', '1111', 'them'); check('1111', '1111', null); check('110', '011', null); check('100', '011', 'them')
})
test('after a draw come penalties, one after another, until somebody has won', () => {
  const ends = new Set(), marks = {us: [0, 0], them: [0, 0]}
  for (let seed = 1; seed <= 40; seed++) {
    const {match, play, log} = begin({seed}); calm(play); play.cast({mate: 3, foe: 4}); match.phase = 'second'; match.left = 0; Object.assign(play, {goals: 2, against: 2}); for (const o of play.foes) o.rest = 9; run(match, () => match.phase === 'penalties', {}, 20); const {us, them} = {...match.score}; if (us !== them) assert.fail('no draw')
    let wait = 0; run(match, () => match.phase === 'over', () => { if (play.set?.to === 'us' && !play.set.wait && !play.set.kicked && (wait += DT) > 0.5) { wait = 0; play.kick(0.7, (seed % 2 ? 1 : -1) * 0.16, -0.1) } return {} }, 200)
    assert.deepEqual(match.score, {us, them}, 'the penalties are not goals of the match'); assert.equal(decided(match.kicks), match.winner); ends.add(match.winner)
    const kicks = log.filter(x => x.startsWith('kick')); assert.ok(kicks.every((x, i) => x === (i % 2 ? 'kick them' : 'kick us'))); assert.equal(kicks.length, match.kicks.us.length + match.kicks.them.length)
    for (const who of ['us', 'them']) { marks[who][0] += match.kicks[who].filter(Boolean).length; marks[who][1] += match.kicks[who].length }
  }
  assert.ok(ends.has('us') && ends.has('them')); console.log('penalties scored:', JSON.stringify(marks))
})
test('a player who does not shoot misses', () => { const {match, play, log} = begin(); calm(play); match.phase = 'second'; match.left = 0; run(match, () => log.includes('missed us'), {}, 30); assert.deepEqual(match.kicks.us, [false]) })
test('with no opponents a draw is a draw', () => { const {match, play} = begin({foe: 0}); calm(play); play.foe.plays = false; match.phase = 'second'; match.left = 0; run(match, () => match.phase === 'over'); assert.equal(match.winner, null) })
test('harder opponents run faster, and so does their goalkeeper, not that of the player', () => {
  const [easy, medium, hard] = ['easy', 'medium', 'hard'].map(name => {
    const play = new Play({}, () => 0.5, {weak: 5.5, strong: 26, scatter: 0, carry: 0, rear: 0, ...LEVELS[name]}); play.cast({mate: 0, foe: 1}); Object.assign(play.ball, {x: 9, z: 0}); Object.assign(play.player, {x: -9, z: 19}); Object.assign(play.foe, {x: -9, z: -10, rest: 0})
    const from = play.foe.x; for (let i = 0; i < 30; i++) play.tick(DT, {}); return {foe: play.foe.x - from, keeper: play.keeper.x, guard: play.guard.x}
  }); assert.ok(easy.foe < medium.foe && medium.foe < hard.foe); assert.ok(easy.keeper < medium.keeper && medium.keeper < hard.keeper); assert.ok(easy.guard === medium.guard && medium.guard === hard.guard)
})
test('whole matches of the bots, with a player who stands', () => {
  const scores = []; for (let seed = 1; seed <= 6; seed++) { const {match} = begin({half: 120, seed}); run(match, () => match.phase === 'over', {}, 600); scores.push(`${match.score.us}:${match.score.them} ${match.winner}`) } console.log('matches:', scores.join(', '))
})

test('training has no end, and after a goal, or when the ball stays behind the line, it comes to the player, who stays there', () => {
  for (const [x, z, vz] of [[0, 1 - FIELD.z, -15], [6, -FIELD.z - 1, 0]]) { // into the goal, and lying behind the line
    let restarts = 0; const play = new Play({restart: () => restarts++}, seeded(1), {weak: 5.5, strong: 26, scatter: 0}); play.cast({mate: 3, foe: 4}); play.keeper.plays = false; const training = new Training(play); play.cast({mate: 0, foe: 0, keeper: false}); play.keeper.x = 1.5
    Object.assign(play.player, {x: 7, z: 3}); Object.assign(play.ball, {x, y: 0.3, z, vx: 0, vy: 0, vz}); for (let s = 0; s < 6; s += DT) training.tick(DT, {})
    assert.deepEqual([play.goals, restarts, training.paused, training.between], x ? [0, 0, false, false] : [1, 1, false, false]); assert.ok(play.hasBall && Math.hypot(play.player.x - 7, play.player.z - 3) < 0.1)
  }
  const play = new Play({}, seeded(2)); play.cast({mate: 3, foe: 4}); const training = new Training(play); for (let s = 0; s < 400; s += DT) training.tick(DT, {}); assert.equal(training.phase, 'training')
})
