// The ball, the goal, and the goalkeeper, with no picture
import test from 'node:test'
import assert from 'node:assert/strict'
import {Play, GOAL, FIELD, FIELDS, useField, course, pace, fromBehind, inArea} from '../src/play.js'

// Most of the tests are on a small field of their own, so that they do not depend on the values of the real ones
const SMALL = {x: 10, z: 15, goal: {x: 2.5, y: 2.2, deep: 1.4}, area: 4, round: false, spot: 5.5, circle: 3, apart: 4, back: 4, shoots: 9, close: 8, pass: 17, aims: 18, wide: 4.6, front: 5, keeper: 1.9, dive: 3.6}
useField(SMALL)

const go = (play, seconds, input = {}) => { for (let i = 0; i < seconds * 120; i++) play.tick(1 / 120, input) }
const events = () => { const log = []; Object.defineProperty(log, 'by', {value: {}}); return [log, Object.fromEntries(['kick', 'miss', 'goal', 'save', 'post', 'bounce', 'net', 'wide', 'restart', 'tackle', 'foul'].map(n => [n, x => { log.push(n); if (x?.by) { log[`${n}ed`] = x; const k = `${n} by ${x.by}${x.penalty ? ', penalty' : ''}`; log.by[k] = (log.by[k] ?? 0) + 1 } }]))] }

test('runs where the player looks, and steps aside', () => {
  const a = new Play(); go(a, 0.5, {run: 1}); assert.ok(a.player.z < 0 && Math.abs(a.player.x) < 0.01)
  const b = new Play(); go(b, 1, {run: 1, yaw: Math.PI / 2}); assert.ok(b.player.x < -3)
  const c = new Play(); go(c, 1, {side: 1}); assert.ok(c.player.x > 1.5 && Math.abs(c.player.z - 1) < 0.01)
})
test('runs backwards, more slowly than ahead', () => { const [a, b] = [1, -1].map(run => { const p = new Play(); Object.assign(p.ball, {x: 9, z: 9}); go(p, 1, {run}); return p.player.z - 1 }); assert.ok(a < 0 && b > 1.5 && b < -a * 0.8, `${a} ${b}`) })
test('leaning adds left or right to the run, ahead and back, and nothing while standing', () => {
  const run = (...a) => { const p = new Play(); Object.assign(p.ball, {x: 9, z: 9}); go(p, 1, course(...a)); return [p.player.vx, p.player.vz] }, near = (a, b) => assert.ok(Math.abs(a - b) < 0.05, `${a} ${b}`)
  const [x, z] = run(1, 1, false); near(x, -z); near(Math.hypot(x, z), 6.5); const [u, v] = run(1, -1, true); near(u, -v); near(Math.hypot(u, v), 6.5 * 0.65); assert.ok(u < 0 && v > 0)
  near(run(0, 1, false)[0], 0); near(run(1, 0, false)[0], 0); near(run(1, 0, false)[1], -6.5)
})
test('with the ball the player is 15% slower, little by little', () => {
  const run = carry => { const p = new Play({}, () => 0.5, {weak: 5.5, strong: 26, scatter: 0, carry}); go(p, 1.4, {run: 1}); assert.ok(p.hasBall); return -p.player.vz }
  assert.ok(Math.abs(run(0.15) / run(0) - 0.85) < 0.02, `${run(0.15)} ${run(0)}`); const p = new Play(); Object.assign(p.ball, {x: 9, z: 9}); go(p, 1.4, {run: 1}); assert.ok(-p.player.vz > 6.4)
})
test('takes the ball along, and a kick from too far misses', () => {
  const [log, on] = events(), p = new Play(on); assert.equal(p.kick(0.5), false); assert.deepEqual(log, ['miss'])
  go(p, 1.6, {run: 1}); assert.ok(p.hasBall); assert.ok(p.distance() < 2.4); assert.ok(p.ball.z < -6)
})
test('a kick into the corner is a goal, and then comes a new ball', () => {
  const [log, on] = events(), p = new Play(on, () => 0.5); go(p, 1.2, {run: 1}); p.keeper.x = -1.9
  assert.ok(p.kick(0.8, Math.atan2(-1.9, p.ball.z - GOAL.z))); go(p, 1.5); assert.equal(p.goals, 1); assert.equal(log.filter(x => x === 'goal').length, 1)
  assert.ok(p.ball.z < GOAL.z && p.ball.z > GOAL.z - GOAL.deep); go(p, 3); assert.ok(p.ball.z > GOAL.z); assert.ok(!p.celebrating)
})
test('a goal is heard in the net once, and then the game restarts; a shot just past the goal is wide', () => {
  const count = (log, n) => log.filter(x => x === n).length, shoot = x => { const [log, on] = events(), p = new Play(on, () => 0.5); p.keeper.x = x > 0 ? -1.9 : 1.9; Object.assign(p.ball, {x, y: 0.4, z: -10, vx: 0, vy: 2, vz: -20}); go(p, 5); return log }
  const goal = shoot(1.5); assert.deepEqual(['goal', 'net', 'restart', 'wide'].map(n => count(goal, n)), [1, 1, 1, 0])
  const past = shoot(4); assert.deepEqual(['goal', 'net', 'restart', 'wide'].map(n => count(past, n)), [0, 0, 0, 1]); assert.equal(count(shoot(9), 'wide'), 0)
})
test('the goalkeeper stops a kick at them', () => { const [log, on] = events(), p = new Play(on); go(p, 1.2, {run: 1}); p.kick(0.3, 0); go(p, 1.5); assert.ok(log.includes('save')); assert.equal(p.goals, 0) })
test('a kick just past the goal is bent to it, one far off is not', () => {
  const p = new Play(); assert.equal(p.aim(0), 0); assert.ok(p.aim(0.3) < 0.3); assert.ok(p.aim(-0.3) > -0.3); assert.equal(p.aim(1), 1); assert.equal(p.aim(Math.PI), Math.PI)
})
test('the ball comes back to the player from anywhere, also from the teammate, but not during a goal', () => {
  for (const [x, z, yaw] of [[0, 1, 0], [11.9, 14.5, -2], [-11.9, 0, 1.6], [0, -14.6, 3], [4, 8, 3.1]]) {
    const p = new Play(); Object.assign(p.player, {x, z, yaw}); Object.assign(p.ball, {x: -9, z: 9}); p.mate.has = true; assert.ok(p.fetch()); go(p, 0.5, {yaw}); assert.ok(p.hasBall && !p.mate.has, JSON.stringify([x, z, yaw, p.ball]))
  }
  const p = new Play({}, () => 0.5); Object.assign(p.ball, {x: 0.5, y: 0.5, z: GOAL.z + 0.1, vz: -15}); p.keeper.x = -1.9; go(p, 0.1); assert.ok(p.celebrating); assert.equal(p.fetch(), false)
})
test('the ball never leaves, whatever the kicks', () => {
  const p = new Play()
  for (let i = 0; i < 300; i++) { Object.assign(p.player, {x: p.ball.x, z: p.ball.z}); p.kick(Math.random(), Math.random() * 7, Math.random()); go(p, 0.4); const b = p.ball; assert.ok(Math.abs(b.x) < 13 && Math.abs(b.z) < 18 && b.y >= 0.19 && b.y < 36, /* straight up from the bar */ JSON.stringify(b)) }
})

// Where the ball crosses the goal line, with nobody in goal
function crosses(power, yaw, pitch, spin) {
  const p = new Play(); p.keeper = {x: 99, z: 99}; p.mate.x = -9; go(p, 1.2, {run: 1}); p.keeper.x = 99; p.kick(power, yaw, pitch, spin); let widest = 0
  for (let i = 0; i < 240; i++) { p.tick(1 / 120, {}); p.keeper.x = 99; if (Math.abs(p.ball.x) > Math.abs(widest)) widest = p.ball.x; if (p.ball.z < GOAL.z || p.celebrating) return {x: p.ball.x, y: p.ball.y, widest} }
  return null
}
test('the ball goes as high as the player looks', () => {
  const [low, middle, high, over] = [-0.2, 0, 0.05, 0.3].map(pitch => crosses(0.7, 0, pitch, 0).y)
  assert.ok(low < 0.4, `low ${low}`); assert.ok(Math.abs(middle - 1.45) < 0.25, `middle ${middle}`); assert.ok(high > middle && high < GOAL.y, `high ${high}`); assert.ok(over > GOAL.y + 0.5, `over ${over}`)
  assert.ok(Math.abs(crosses(1, 0, 0, 0).y - crosses(0.4, 0, 0, 0).y) < 0.3, 'however hard the push')
})
test('the weakest and the strongest shot are as fast as set', () => {
  const speed = (power, speeds) => { let v; const p = new Play({kick: (_, s) => { v = s }}, Math.random, speeds); go(p, 1.2, {run: 1}); p.kick(power, 0); return v }
  assert.equal(speed(0), 5.5); assert.equal(speed(1), 26); assert.equal(speed(0.5, {weak: 2, strong: 12}), 7)
})
test('shots scatter within the circle, harder ones more', () => {
  const land = power => Array.from({length: 300}, () => { const p = new Play({}, Math.random, {weak: 14, strong: 26, scatter: 0.07}); p.mate.x = -9; go(p, 1.2, {run: 1}); p.keeper = {x: 99, z: 99}; const to = p.target(0, 0), r = p.spread(to); p.kick(power, 0, 0); for (let i = 0; i < 200 && p.ball.z > GOAL.z; i++) { p.tick(1 / 120, {}); p.keeper.x = 99 } return Math.hypot(p.ball.x - to.x, p.ball.y - to.y) / r })
  const [soft, hard] = [land(0), land(1)], mean = l => l.reduce((a, b) => a + b) / l.length
  assert.ok(Math.max(...soft, ...hard) < 1.15, String(Math.max(...soft, ...hard))); assert.ok(mean(hard) > 0.4 && mean(hard) > mean(soft) * 1.5, `${mean(soft)} ${mean(hard)}`)
})
test('the spin takes it aside, and back to where the player looked', () => {
  for (const pitch of [-0.2, 0]) {
    const right = crosses(0.7, 0, pitch, 1), left = crosses(0.7, 0, pitch, -1)
    assert.ok(right.widest < -0.5 && left.widest > 0.5, JSON.stringify([right, left])); assert.ok(Math.abs(right.x) < 0.45 && Math.abs(left.x) < 0.45, JSON.stringify([right, left]))
  }
})
test('the ball takes the way that was shown', () => {
  for (const spin of [-1, 0.5, 1]) { const p = new Play(); p.mate.x = -9; go(p, 1.2, {run: 1}); p.keeper = {x: 99, z: 99}; const way = p.way(0, 0, spin, 200); p.kick(0.7, 0, 0, spin)
    for (let i = 0; i < 40; i++) { p.tick(1 / 120, {}); p.keeper.x = 99; const near = Math.min(...way.map(w => Math.hypot(w.x - p.ball.x, w.z - p.ball.z))); assert.ok(near < 0.2, `${spin}: ${near}`) } }
})
test('a push while looking at the teammate is a pass, who gives it back', () => {
  const [log, on] = events(); let passes = 0; const p = new Play({...on, pass: () => { passes += 1 }}); go(p, 1.4, {run: 1})
  const at = () => Math.atan2(p.player.x - p.mate.x, p.player.z - p.mate.z); go(p, 1.5, {yaw: at()}); const yaw = at()
  assert.ok(p.passing(yaw)); assert.ok(!p.passing(yaw + 0.5)); assert.ok(p.kick(0.9, yaw)); assert.equal(p.shots, 0); assert.equal(p.passes, 1)
  let took = false; for (let i = 0; i < 360 && !took; i++) { p.tick(1 / 120, {yaw}); took = p.mate.has } assert.ok(took, 'the teammate has it')
  let back = false; for (let i = 0; i < 480 && !back; i++) { p.tick(1 / 120, {yaw: at()}); back = p.hasBall } assert.ok(back, 'and it is back'); assert.equal(passes, 2)
})
test('passes arrive from everywhere, straight or curled', () => {
  let arrived = 0, all = 0
  for (const x of [-6, 0, 6]) for (const z of [-6, 0, 8]) for (const spin of [-1, 0, 1]) { const p = new Play(); Object.assign(p.player, {x, z}); p.mate.side = x > 0 ? -1 : 1; go(p, 3, {}); Object.assign(p.ball, {x, y: 0.2, z: z - 1, vx: 0, vz: 0}); p.mate.has = false; const yaw = Math.atan2(x - p.mate.x, z - p.mate.z); if (!p.passing(yaw)) continue; all++; p.kick(0.5, yaw, 0, spin); for (let i = 0; i < 480; i++) { p.tick(1 / 120, {yaw}); if (p.mate.has) { arrived++; break } } }
  assert.ok(all > 15 && arrived / all > 0.9, `${arrived} of ${all}`)
})
test('close to the goal a look between the posts is a shot, also with the teammate there', () => { const p = new Play(); Object.assign(p.player, {x: 0, z: -8}); Object.assign(p.mate, {x: 0, z: -12}); assert.ok(!p.passing(0)); p.player.z = 0; assert.ok(p.passing(0)) })
test('far from the goal and alone, the teammate shoots by himself', () => {
  const [log, on] = events(), p = new Play(on, () => 0.5); Object.assign(p.player, {x: 0, z: 14}); Object.assign(p.mate, {x: 3, z: -9, has: true}); Object.assign(p.ball, {x: 3, z: -9.6}); go(p, 3.5, {}); assert.ok(log.includes('kick'), String(log))
})

// The opponent
const match = (random = () => 0.5, rear = 0.4) => { const [log, on] = events(), p = new Play(on, random, {weak: 5.5, strong: 26, scatter: 0, carry: 0.15, rear}); Object.assign(p.foe, {plays: true, rest: 0}); p.mate.x = -11; p.mate.z = 14; return [p, log] }
const rob = (angle, turned = 0) => { // the player comes to the opponent, who looks at the goal, from an angle: 0 is in front
  const [p, log] = match(), o = p.foe; Object.assign(p.ball, {x: 0, z: -3.9}); Object.assign(o, {x: 0, z: -3, yaw: 0, has: true, goal: {x: 0, z: -100}}); Object.assign(p.player, {x: 9, z: 9}); go(p, 0.7)
  const a = o.yaw + angle; Object.assign(p.player, {x: o.x - Math.sin(a) * 1.8, z: o.z - Math.cos(a) * 1.8}); o.yaw += turned; o.calm = 0; p.kick(0.5, Math.atan2(p.player.x - o.x, p.player.z - o.z)); return [p, log]
}
test('behind is within 60 degrees of straight back', () => {
  const who = {x: 1, z: 2}, at = a => ({x: 1 - Math.sin(a), z: 2 - Math.cos(a)}), deg = Math.PI / 180
  for (const yaw of [0, 1, 3, -2.5]) for (const [a, back] of [[0, false], [90, false], [115, false], [125, true], [180, true], [-125, true], [-115, false]]) assert.equal(fromBehind(who, yaw, at(yaw + a * deg)), back, `${yaw} ${a}`)
})
test('a push in front or beside takes the ball; from behind it is a foul, and a free kick for them', () => {
  for (const a of [0, 1.5, -1.5]) { const [p, log] = rob(a); assert.equal(log.tackleed?.by, 'us', String(a)); assert.ok(!p.foe.has && !log.includes('foul')); go(p, 1); assert.ok(p.hasBall, `has the ball after ${a}`) }
  const [p, log] = rob(Math.PI); assert.deepEqual([log.fouled.by, log.fouled.penalty], ['us', false]); assert.equal(p.set.to, 'them'); assert.ok(Math.hypot(p.player.x - p.set.spot.x, p.player.z - p.set.spot.z) > 3.9); go(p, 2); assert.ok(!p.set && p.foe.has)
})
test('nobody wins a foul by turning their back at the last moment', () => { const [, log] = rob(0, Math.PI); assert.ok(log.includes('tackle') && !log.includes('foul')) })
test('too far away a push takes nothing', () => { const [p, log] = match(); Object.assign(p.foe, {has: true, x: 0, z: -6}); assert.equal(p.kick(0.5, 0), false); assert.ok(log.includes('miss') && p.foe.has) })
const chased = (rear, z = 2) => { const [p, log] = match(() => 0.5, rear); Object.assign(p.player, {x: 0, z}); Object.assign(p.ball, {x: 0, z: z - 1.75}); Object.assign(p.foe, {x: 3, z: z + (rear ? 3 : -4)}); for (let i = 0; i < 1200 && !log.includes('tackle') && !log.includes('foul'); i++) p.tick(1 / 120, {}); return [p, log] }
test('the opponent takes the ball from the front, and from behind makes a foul', () => {
  const [fair, a] = chased(0); assert.equal(a.tackleed?.by, 'them'); go(fair, 2); assert.ok(fair.foe.has)
  const [foul, b] = chased(1); assert.deepEqual([b.fouled.by, b.fouled.penalty], ['them', false]); assert.deepEqual([foul.set.kind, foul.set.to], ['free', 'us'])
  const [area, c] = chased(1, -11.6); assert.ok(inArea({x: 0, z: -11.6})); assert.deepEqual([c.fouled.by, c.fouled.penalty], ['them', true]); assert.equal(area.set.kind, 'penalty')
})
test('a penalty: all wait for the whistle, the player shoots, and the game goes on', () => {
  const [p, log] = match(() => 0.9); go(p, 0.5); assert.ok(p.give('penalty', 'us')); assert.equal(p.kick(1, 0), false); go(p, 1.7, {run: 1}); assert.ok(p.canHit && !p.hasBall && Math.abs(p.player.z - p.ball.z - 1.75) < 0.05, 'stands behind the ball')
  assert.ok(p.kick(1, Math.atan2(1.9, 5.5))); go(p, 0.8); assert.equal(p.goals, 1); assert.ok(log.includes('goal')); go(p, 3); assert.ok(!p.set)
  let goals = 0; for (let i = 0; i < 1000; i++) { const [q] = match(Math.random); q.speeds.scatter = 4 * Math.PI / 180; q.give('penalty', 'us'); go(q, 1.7); q.kick(0.6, (i % 2 ? 1 : -1) * 0.3, -0.05); go(q, 1.5); goals += q.goals } assert.ok(goals > 400 && goals < 800, `${goals} of 1000 penalties go in`)
})
test('a set piece nobody takes ends after 10 seconds, and the opponent stays 4 m from a free kick', () => {
  const [p] = match(); p.give('free', 'us', {x: 3, z: 0}); go(p, 1.7); assert.ok(Math.hypot(p.foe.x - 3, p.foe.z) > 3.8); assert.ok(p.canHit); go(p, 10.1); assert.ok(!p.set); go(p, 0.5); assert.ok(p.hasBall)
})
test('long matches of chance never break', () => {
  let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, count = {}
  for (let m = 0; m < 20; m++) {
    const [p, log] = match(random); let yaw = 0, input = {}, near = false
    for (let i = 0; i < 90 * 120; i++) {
      if (i % 40 === 0) { const o = p.foe, to = o.has ? {x: o.x - Math.sin(o.yaw) * 2, z: o.z - Math.cos(o.yaw) * 2} : p.hasBall || p.set ? {x: 0, z: GOAL.z} : p.ball; near = Math.hypot(p.player.x - o.x, p.player.z - o.z) < 2.2; yaw = Math.atan2(p.player.x - to.x, p.player.z - to.z) + (random() - 0.5) * 0.3; input = {run: random() < 0.9 ? 0.7 : -0.7, side: 0} }
      p.tick(1 / 120, {...input, yaw}); if (i % 30 === 0 && random() < 0.4 && (p.foe.has ? near : p.player.z < -4 || p.set)) p.kick(random(), p.foe.has ? Math.atan2(p.player.x - p.foe.x, p.player.z - p.foe.z) : yaw)
      for (const w of [p.player, p.foe, p.mate, p.ball]) assert.ok(Number.isFinite(w.x + w.z + w.vx + w.vz) && Math.abs(w.x) <= 12.6 && Math.abs(w.z) <= 17.6, JSON.stringify(w))
      assert.ok([p.hasBall, p.mate.has, p.foe.has].filter(Boolean).length <= 1)
    }
    for (const e of log) count[e] = (count[e] ?? 0) + 1; for (const [k, n] of Object.entries(log.by)) count[k] = (count[k] ?? 0) + n
  }
  console.log('in 30 minutes:', JSON.stringify(count)); for (const e of ['goal', 'tackle', 'foul', 'save']) assert.ok(count[e] > 0, e)
})
test('the speed is the steps a second times the length of a step, with no top', () => {
  const speed = (steps, stride) => { const p = new Play(); Object.assign(p.player, {x: 0, z: 15}); Object.assign(p.ball, {x: 9, z: 9}); go(p, 1.5, course(pace(steps, stride), 0)); return Math.hypot(p.player.vx, p.player.vz) }
  for (const [steps, stride] of [[0, 2], [1.5, 2], [2.5, 2], [4, 2], [2.5, 3]]) assert.ok(Math.abs(speed(steps, stride) - steps * stride) < 0.05, `${steps} ${stride}: ${speed(steps, stride)}`)
})
test('the opponent is as fast as the knob says', () => {
  const ran = foe => { const p = new Play({}, () => 0.5, {weak: 5.5, strong: 26, rear: 0, foe}); Object.assign(p.foe, {plays: true, rest: 0, x: 0, z: -12}); Object.assign(p.player, {x: 9, z: 16}); Object.assign(p.mate, {x: -11, z: 16}); Object.assign(p.ball, {x: 0, z: 10}); go(p, 1); return Math.hypot(p.foe.vx, p.foe.vz) }
  assert.ok(Math.abs(ran(1) - 4.6) < 0.1 && Math.abs(ran(0.5) - 2.3) < 0.1, `${ran(1)} ${ran(0.5)}`)
})
test('alone, with a goalkeeper or without: nobody else touches the ball', () => {
  for (const keeper of [false, true]) {
    const [on, log] = [events()[1], []], p = new Play({...on, save: () => log.push('save')}, () => 0.5, {weak: 5.5, strong: 26, scatter: 0}); p.cast({mate: false, foe: false, keeper})
    Object.assign(p.player, {x: 0, z: 0}); Object.assign(p.mate, {x: 0, z: -3}); Object.assign(p.ball, {x: 0, z: -4}); go(p, 3); assert.deepEqual([p.ball.x, p.ball.z], [0, -4]); assert.ok(!p.passing(0))
    Object.assign(p.player, {z: -8}); Object.assign(p.ball, {x: 0, z: -9.7}); go(p, 0.2); p.keeper.x = 0; assert.ok(p.kick(0.6)); go(p, 1.2); assert.equal(p.goals, keeper ? 0 : 1); assert.equal(log.includes('save'), keeper)
  }
  const p = new Play(); p.mate.has = p.foe.has = true; p.cast({mate: false, foe: false}); assert.ok(!p.mate.has && !p.foe.has)
})

// The real fields
const on = (name, test) => { useField(FIELDS[name]); try { test() } finally { useField(SMALL) } }
test('the fields and the goals are of the official sizes', () => {
  on('futsal', () => assert.deepEqual([2 * FIELD.x, 2 * FIELD.z, 2 * GOAL.x, GOAL.y, GOAL.z, FIELD.spot], [20, 40, 3, 2, -20, 6]))
  on('football', () => assert.deepEqual([2 * FIELD.x, 2 * FIELD.z, 2 * GOAL.x, GOAL.y, GOAL.z, FIELD.spot], [68, 105, 7.32, 2.44, -52.5, 11]))
})
test('the penalty area: round in futsal, square in football, one at each end', () => {
  on('futsal', () => { for (const [x, z, is] of [[0, -14.1, true], [0, -13.9, false], [7.4, -19.9, true], [6.5, -15, false]]) { assert.equal(inArea({x, z}), is, `${x} ${z}`); assert.equal(inArea({x, z: -z}, 1), is); assert.ok(!inArea({x, z}, 1)) } })
  on('football', () => { for (const [x, z, is] of [[20, -36.1, true], [20.3, -40, false], [0, -35.9, false]]) assert.equal(inArea({x, z}), is, `${x} ${z}`) })
})
test('a goal against the player counts, and they begin again from the middle', () => {
  for (const name of ['futsal', 'football']) on(name, () => {
    let against = 0; const p = new Play({conceded: n => { against = n }}, () => 0.5); Object.assign(p.player, {x: 5, z: 0}); p.guard.x = -GOAL.x + 0.6; Object.assign(p.ball, {x: GOAL.x - 0.5, y: 0.5, z: FIELD.z - 3, vz: 15})
    go(p, 0.6); assert.deepEqual([p.against, against, p.goals, p.stopped, p.celebrating], [1, 1, 0, true, false]); assert.ok(p.ball.z < FIELD.z + GOAL.deep); go(p, 2.8); assert.ok(!p.stopped && Math.abs(p.ball.z) < 1 && p.player.z > 0 && p.player.z < 3)
  })
})
test('an opponent left alone runs to the goal of the player, and scores now and then', () => {
  for (const name of ['futsal', 'football']) on(name, () => {
    let seed = 11; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, p = new Play({}, random); p.cast({mate: false}); let saves = 0, shots = 0; p.on.save = () => saves++; p.on.kick = () => shots++
    for (let i = 0; i < 600 * 120; i++) { Object.assign(p.player, {x: -FIELD.x, z: -FIELD.z + 1}); p.tick(1 / 120, {}); } console.log(name, 'alone for 10 minutes:', JSON.stringify({shots, saves, against: p.against})); assert.ok(shots > 8 && p.against > 2 && saves > 0)
  })
})
test('a penalty for the opponent goes in now and then, and the game goes on', () => {
  for (const name of ['futsal', 'football']) on(name, () => {
    let goals = 0; for (let i = 0; i < 1000; i++) { const p = new Play({}, Math.random); p.foe.plays = true; assert.ok(p.give('penalty', 'them')); assert.equal(p.ball.z, FIELD.z - FIELD.spot); assert.equal(p.kick(1), false); go(p, 3); goals += p.against; go(p, 0.4); assert.ok(p.set?.kind !== 'penalty') } console.log(name, `${goals} of 1000 penalties against`); assert.ok(goals > 280 && goals < 850)
  })
})
test('on the real fields matches of chance never break', () => {
  for (const name of ['futsal', 'football']) on(name, () => {
    let seed = 5; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, all = {goals: 0, against: 0, shots: 0}
    for (let m = 0; m < 6; m++) {
      const [p] = match(random); let yaw = 0
      for (let i = 0; i < 90 * 120; i++) {
        if (i % 40 === 0) { const to = p.hasBall || p.set ? {x: 0, z: GOAL.z} : p.foe.has ? p.foe : p.ball; yaw = Math.atan2(p.player.x - to.x, p.player.z - to.z) + (random() - 0.5) * 0.2 }
        p.tick(1 / 120, {run: 1, yaw}); if (i % 30 === 0 && random() < 0.5 && (p.set || p.foe.has || p.player.z - GOAL.z < FIELD.shoots)) p.kick(random(), yaw)
        for (const w of [p.player, p.foe, p.mate, p.ball]) assert.ok(Number.isFinite(w.x + w.z + w.vx + w.vz) && Math.abs(w.x) <= FIELD.edgeX + 0.1 && Math.abs(w.z) <= FIELD.edgeZ + 0.1, JSON.stringify(w))
      }
      for (const k of Object.keys(all)) all[k] += p[k]
    }
    console.log(name, 'in 9 minutes:', JSON.stringify(all)); assert.ok(all.goals > 0)
  })
})

// The teams
const teams = (random = Math.random, on = {}) => { const p = new Play(on, random, {weak: 5.5, strong: 27.8, scatter: 0.14, carry: 0.2, rear: 0.4}); p.cast({mate: 3, foe: 4}); return p }
const lucky = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647
test('one goes for a loose ball, one stays back, and the others spread out', () => {
  for (const name of ['futsal', 'football']) on(name, () => {
    const p = teams(lucky(3)); Object.assign(p.player, {x: -9, z: 18}); let near = 0, alone = 0, n = 0
    for (let i = 0; i < 60 * 120; i++) { p.tick(1 / 120, {}); if (i % 60 || p.stopped || p.set) continue
      for (const [team, end] of [[p.mates, 1], [p.foes, -1]]) { n++; near += team.filter(o => Math.hypot(o.x - p.ball.x, o.z - p.ball.z) < 2).length <= 2; alone += team.every((a, j) => team.slice(j + 1).every(b => Math.hypot(a.x - b.x, a.z - b.z) > 1.2)); assert.ok(team.filter(o => o.role === 'ball').length <= 1 && team.filter(o => o.role === 'back').length <= 1, String(end)) } }
    assert.ok(near / n > 0.9 && alone / n > 0.85, `${name}: ${near / n} ${alone / n}`)
  })
})
test('a look chooses the teammate who gets the pass', () => on('futsal', () => {
  const p = teams(() => 0.5); Object.assign(p.player, {x: 0, z: 5}); Object.assign(p.ball, {x: 0, z: 3.3}); const at = m => Math.atan2(p.player.x - m.x, p.player.z - m.z), [a, b, c] = p.mates; Object.assign(a, {x: -5, z: -2}); Object.assign(b, {x: 5, z: -2}); Object.assign(c, {x: 0, z: 14})
  for (const m of p.mates) assert.equal(p.passing(at(m)), m); assert.equal(p.passing(1.6), null); assert.ok(p.kick(0.5, at(b))); assert.deepEqual(p.mates.map(m => m.waits), [false, true, false])
}))
test('teams of bots pass, take the ball from each other, and score, with a player who stands still, and nothing breaks', () => {
  for (const name of ['futsal', 'football']) on(name, () => {
    const n = {pass: 0, clash: 0, save: 0, goals: 0, against: 0}
    for (let m = 0; m < 5; m++) { const p = teams(lucky(m + 1), {pass: () => n.pass++, clash: () => n.clash++, save: () => n.save++})
      for (let i = 0; i < 180 * 120; i++) { p.tick(1 / 120, {}); for (const w of [p.player, p.ball, ...p.bots]) if (!(Number.isFinite(w.x + w.z + w.vx + w.vz) && Math.abs(w.x) <= FIELD.edgeX + 0.1 && Math.abs(w.z) <= FIELD.edgeZ + 0.1)) assert.fail(JSON.stringify(w)); if (p.bots.filter(o => o.has).length + p.hasBall > 1) assert.fail('two have the ball') }
      n.goals += p.goals; n.against += p.against }
    console.log(name, 'teams for 15 minutes:', JSON.stringify(n)); assert.ok(n.pass > 60 && n.clash > 5 && n.against > 1)
  })
})
test('at a free kick all the others stay away, and at a penalty they wait behind the ball', () => on('futsal', () => {
  const p = teams(lucky(9)); go(p, 1); p.give('free', 'us', {x: 2, z: -5}); go(p, 1.7); for (const o of p.foes) assert.ok(Math.hypot(o.x - 2, o.z + 5) > 4.9)
  p.give('penalty', 'us'); go(p, 1.7); for (const o of p.bots) assert.ok(o.z > p.ball.z + 3, JSON.stringify([o.x, o.z])); p.give('penalty', 'them'); go(p, 1); for (const o of p.bots) if (o !== p.set.taker) assert.ok(o.z < p.ball.z - 3); assert.equal(p.set.taker, p.foe)
}))
test('a ball past the goal of the opponents is theirs', () => on('futsal', () => { const p = teams(lucky(4)); Object.assign(p.player, {x: 9, z: 9}); go(p, 0.1); Object.assign(p.ball, {x: 6, y: 0.2, z: -21.5, vx: 0, vz: 0}); let who; for (let i = 0; i < 600 && !(who = p.carrier); i++) p.tick(1 / 120, {}); assert.equal(who?.end, -1) }))

test('who stops slides less the harder they brake', () => {
  const slides = brake => { const p = new Play({}, () => 0.5, {weak: 5.5, strong: 26, brake}); Object.assign(p.player, {x: 0, z: 12}); Object.assign(p.ball, {x: 9, z: 9}); p.mate.plays = false; go(p, 1, {run: 7.5 / 6.5}); const {z} = p.player; go(p, 2); return z - p.player.z }
  const [old, usual, hard] = [0.5, 1, 2].map(slides); assert.ok(Math.abs(old - 1.07) < 0.1 && Math.abs(usual - 0.54) < 0.1 && hard < 0.35, `${old} ${usual} ${hard}`)
})

test('a shot goes as high and as far aside as the push says, whatever the look up or down', () => {
  const shot = (push, pitch) => { const p = new Play({}, () => 0.5); p.cast({mate: 0, foe: 0, keeper: false}); Object.assign(p.player, {x: 0, z: -7}); Object.assign(p.ball, {x: 0, z: -8.7}); p.kick(0.7, 0, pitch, 0, push); while (p.ball.z > GOAL.z && p.ball.vz < -1) p.tick(1 / 120, {}); return p.ball }
  for (const pitch of [-0.4, 0.4]) { const [low, middle, high, over] = [-1, 0.5, 1, 2].map(height => shot({turn: 0, height}, pitch).y); assert.ok(low < 0.3 && Math.abs(middle - 1) < 0.35 && high > 1.4 && high < GOAL.y && over > GOAL.y + 0.3, `${low} ${middle} ${high} ${over}`) }
  const [left, right] = [0.15, -0.15].map(turn => shot({turn, height: 0.5}, 0).x); assert.ok(left < -0.7 && right > 0.7, `${left} ${right}`); assert.ok(shot({turn: 0, height: null}, 0.05).y > 1.2, 'by the look')
})

test('a push to the side sends the ball there, to a teammate there, and not to the one looked at', () => on('futsal', () => {
  const set = () => { const p = teams(() => 0.5); p.speeds.look = 20 * Math.PI / 180; p.speeds.scatter = 0; Object.assign(p.player, {x: 0, z: 5}); Object.assign(p.ball, {x: 0, z: 3.3}); p.foes.forEach((o, i) => Object.assign(o, {x: 9, z: -15 - i})); Object.assign(p.mates[0], {x: 0, z: -5}); Object.assign(p.mates[1], {x: -6, z: 4}); Object.assign(p.mates[2], {x: 0, z: 14}); return p }
  const a = set(); a.kick(0.6, 0, 0, 0, {turn: 0, height: 0}); assert.ok(a.mates[0].waits); const b = set(); b.kick(0.6, 0, 0, 0, {turn: 1.4, height: 0}); assert.ok(b.mates[1].waits && !b.mates[0].waits)
  const c = set(); c.kick(0.6, 0, 0, 0, {turn: -1.5, height: 0}); assert.ok(c.mates.every(m => !m.waits)); assert.ok(c.ball.vx > 5 && Math.abs(c.ball.vz) < c.ball.vx * 0.2, 'nobody there: straight to the right')
}))
