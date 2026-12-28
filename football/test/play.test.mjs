// The ball, the goal, and the goalkeeper, with no picture
import test from 'node:test'
import assert from 'node:assert/strict'
import {Play, GOAL, course} from '../src/play.js'

const go = (play, seconds, input = {}) => { for (let i = 0; i < seconds * 120; i++) play.tick(1 / 120, input) }
const events = () => { const log = []; return [log, Object.fromEntries(['kick', 'miss', 'goal', 'save', 'post', 'bounce', 'net', 'wide', 'restart'].map(n => [n, () => log.push(n)]))] }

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
  for (const [x, z, yaw] of [[0, 1, 0], [11.9, 16.9, -2], [-11.9, 0, 1.6], [0, -14.6, 3], [4, 8, 3.1]]) {
    const p = new Play(); Object.assign(p.player, {x, z, yaw}); Object.assign(p.ball, {x: -9, z: 9}); p.mate.has = true; assert.ok(p.fetch()); go(p, 0.5, {yaw}); assert.ok(p.hasBall && !p.mate.has, JSON.stringify([x, z, yaw, p.ball]))
  }
  const p = new Play({}, () => 0.5); Object.assign(p.ball, {x: 0.5, y: 0.5, z: GOAL.z + 0.1, vz: -15}); p.keeper.x = -1.9; go(p, 0.1); assert.ok(p.celebrating); assert.equal(p.fetch(), false)
})
test('the ball never leaves, whatever the kicks', () => {
  const p = new Play()
  for (let i = 0; i < 300; i++) { Object.assign(p.player, {x: p.ball.x, z: p.ball.z}); p.kick(Math.random(), Math.random() * 7, Math.random()); go(p, 0.4); const b = p.ball; assert.ok(Math.abs(b.x) < 13 && Math.abs(b.z) < 18 && b.y >= 0.19 && b.y < 9, JSON.stringify(b)) }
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
