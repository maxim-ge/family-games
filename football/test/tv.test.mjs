// What the director of the broadcast shows
import test from 'node:test'
import assert from 'node:assert/strict'
import {Play, FIELD, FIELDS, useField} from '../src/play.js'
import {Match} from '../src/match.js'
import {Director} from '../src/tv.js'
useField(FIELDS.futsal)

const lucky = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647, T = 1 / 60
const set = () => { const play = new Play({}, lucky(4)).crowd(); play.joy = 5.5; return [play, new Match(play), new Director()] }
/** Only the director moves, as what happens on the field is set by hand */
const watch = (d, play, match, seconds, each) => { for (let i = 0; i < seconds / T; i++) { d.tick(T, play, match); each?.() } }

test('while the ball is far from the goals it looks now and then at a player or at the stands, and returns by itself', () => {
  const [play, match, d] = set(), kinds = []; watch(d, play, match, 62, () => { if (kinds.at(-1) !== d.kind) kinds.push(d.kind) }); assert.deepEqual(kinds, ['main', 'player', 'main', 'fans', 'main', 'player', 'main', 'fans', 'main'].slice(0, kinds.length)); assert.ok(kinds.length > 6, String(kinds))
})
test('a look at somebody ends at once when a goal is in danger, and never begins then', () => {
  const [play, match, d] = set(); watch(d, play, match, 13.5); assert.notEqual(d.kind, 'main'); Object.assign(play.ball, {z: -12, vz: -6}); watch(d, play, match, T); assert.equal(d.kind, 'main'); watch(d, play, match, 40, () => assert.equal(d.kind, 'main'))
})
test('after a goal: the net, the one who scored, their fans, and the replay', () => {
  const [play, match, d] = set(), [, a] = play.all; play.toucher = a; play.halt(); Object.assign(play.ball, {x: 0, y: 0.6, z: -18.5, vz: -15}); play.keeper.x = 1; const kinds = []
  for (let i = 0; i < 8 / T; i++) { play.tick(T); d.tick(T, play, match); const now = d.kind === 'fans' ? `fans ${d.team}` : d.kind; if (play.stopped && kinds.at(-1) !== now) kinds.push(now); if (d.kind === 'player' && play.stopped) assert.equal(d.who, a); if (play.stopped) assert.deepEqual(d.moods(play, match), ['joy', 'sad']) }
  assert.deepEqual(kinds, ['main', 'player', 'fans 0', 'replay']); assert.equal(d.kind, 'main')
})
test('the replay shows the shot that scored, slowly, forwards, up to the net, within the same pause', () => {
  for (const end of [-1, 1]) {
    const [play, match, d] = set(); play.halt(); play.keeper.plays = play.guard.plays = false; for (const o of play.all) Object.assign(o, {x: 9, z: 0, plays: false}); const seen = []; let shown = 0, paused = 0
    for (let i = 0; i < 9 / T; i++) {
      if (i === 60) { Object.assign(play.ball, {x: 0.5, y: 0.5, z: end * 11, vx: 0, vy: 1, vz: end * 16}); d.tape.hit(play) } else if (i < 60) Object.assign(play.ball, {x: 0.5, y: 0.2, z: end * 11, vx: 0, vz: 0})
      play.tick(T); d.tick(T, play, match); paused += play.stopped ? T : 0; assert.equal(d.kind === 'replay', d.again !== null); if (d.again) { shown += T; seen.push(d.again.ball.z * end); assert.equal(d.again.all.length, 8); assert.ok(d.shot.eye.z * end > FIELD.z + 1); assert.ok(play.stopped) }
    }
    assert.ok(Math.abs(paused - 5.5) < 0.1, String(paused)); assert.ok(shown > 2.4 && shown < 2.9, String(shown)); assert.ok(seen[0] < 11.5 && seen.at(-1) > FIELD.z + 0.2, `${seen[0]} to ${seen.at(-1)}`); assert.ok(seen.every((z, i) => !i || z >= seen[i - 1] - 0.3), JSON.stringify(seen.map(z => +z.toFixed(2)))); assert.ok(play.ball.z !== seen.at(-1)); assert.equal(d.kind, 'main')
  }
})
test('a penalty is seen from behind the goal, a free kick begins with the one who takes it', () => {
  const [play, match, d] = set(); play.give('penalty', 'us'); watch(d, play, match, 0.1); assert.equal(d.kind, 'goal'); assert.ok(d.shot.eye.z < -FIELD.z); play.give('penalty', 'them'); watch(d, play, match, 0.1); assert.ok(d.shot.eye.z > FIELD.z)
  play.give('free', 'us', {x: 2, z: -3}); watch(d, play, match, 0.1); assert.deepEqual([d.kind, d.who], ['player', play.set.taker]); play.set.wait = 0.2; watch(d, play, match, T); assert.equal(d.kind, 'main')
})
test('the stands rise at a shot, and groan when it misses', () => {
  const [play, match, d] = set(); Object.assign(play.ball, {z: -13, vz: -14}); assert.deepEqual(d.moods(play, match), ['rise', 'calm']); Object.assign(play.ball, {z: 13, vz: 14}); assert.deepEqual(d.moods(play, match), ['calm', 'rise']); Object.assign(play.ball, {z: 21, vz: 1}); d.missed(1, true); assert.deepEqual([d.kind, d.team, d.moods(play, match)[1]], ['fans', 1, 'sad']); watch(d, play, match, 2.5); assert.equal(d.kind, 'main'); assert.deepEqual(d.moods(play, match), ['calm', 'calm'])
})
test('the main camera keeps the ball in the picture, with whole matches of chance, and every picture is a number', () => {
  let shown = 0, n = 0; const [play, match, d] = set(); match.half = match.left = 60
  for (let i = 0; i < 170 / T && match.phase !== 'over'; i++) { match.tick(T); d.tick(T, play, match); const {eye, to, fov} = d.shot; for (const v of [...Object.values(eye), ...Object.values(to), fov]) assert.ok(Number.isFinite(v), d.kind)
    if (d.kind !== 'main' || match.between || play.set || play.stopped) continue; const b = play.ball, aim = Math.atan2(to.z - eye.z, eye.x - to.x), at = Math.atan2(b.z - eye.z, eye.x - b.x), half = Math.atan(Math.tan(fov * Math.PI / 360) * 16 / 9); n++; shown += Math.abs(at - aim) < half * 0.95 }
  assert.ok(n > 1000 && shown / n > 0.98, `${shown} of ${n}`)
})
test('on the field of real football the ball stays in the picture too, up and down as well', () => {
  useField(FIELDS.football); try {
    let shown = 0, n = 0; const [play, match, d] = set(); match.half = match.left = 60
    for (let i = 0; i < 170 / T && match.phase !== 'over'; i++) { match.tick(T); d.tick(T, play, match); const {eye, to, fov} = d.shot; for (const v of [...Object.values(eye), ...Object.values(to), fov]) assert.ok(Number.isFinite(v), d.kind)
      if (d.kind !== 'main' || match.between || play.set || play.stopped) continue; const b = play.ball, up = (x, y) => Math.atan2(eye.y - y, eye.x - x), half = fov * Math.PI / 360, aside = Math.atan2(to.z - eye.z, eye.x - to.x) - Math.atan2(b.z - eye.z, eye.x - b.x); n++; shown += Math.abs(up(to.x, to.y) - up(b.x, b.y)) < half * 0.95 && Math.abs(aside) < Math.atan(Math.tan(half) * 16 / 9) }
    assert.ok(n > 1000 && shown / n > 0.97, `${shown} of ${n}`)
  } finally { useField(FIELDS.futsal) }
})
