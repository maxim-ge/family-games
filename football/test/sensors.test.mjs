// The sensors with made-up signals: a phone held as a person holds it, of both kinds, Android and iPhone
import test from 'node:test'
import assert from 'node:assert/strict'
import {attitude, Motion} from '../src/sensors.js'

const near = (a, b, by = 0.02) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`)
// Moves a phone for some ms: up and ahead give the acceleration at a time, in m/s²
function hold({beta = 70, gamma = 0, iphone = false, bare = false, ...options} = {}) {
  const pushes = [], m = new Motion({onPush: p => pushes.push(p), ...options}); let t = 0
  m.orientation(0, beta, gamma)
  return {m, pushes, now: () => t, move(ms, up = () => 0, ahead = () => 0) {
    const from = t
    for (; t < from + ms; t += 16) {
      const u = up(t - from), f = ahead(t - from), noise = () => (Math.random() - 0.5) * 0.4, at = m.attitude, s = iphone ? -1 : 1
      const a = at.up.map((v, i) => v * u + at.ahead[i] * f + noise())
      m.motion(bare ? null : a.map(v => v * s), a.map((v, i) => (v + at.up[i] * 9.8) * s), t)
    }
  }}
}
const jog = (perSecond, size = 4) => t => size * Math.sin(2 * Math.PI * perSecond * t / 1000)
const push = size => t => t < 100 ? 0 : t < 220 ? size * Math.sin(Math.PI * (t - 100) / 120) : t < 360 ? -size * 0.8 * Math.sin(Math.PI * (t - 220) / 140) : 0

test('where the phone looks', () => {
  const straight = attitude(0, 90, 0); near(straight.yaw, 0); near(straight.pitch, 0); near(straight.roll, 0)
  near(attitude(40, 90, 0).yaw, 40 * Math.PI / 180) // to the left
  near(attitude(0, 60, 0).pitch, -30 * Math.PI / 180) // down
  near(attitude(0, 60, 0).yaw, 0)
})
test('leaning to the right steps to the right, and a small lean does nothing', () => {
  const lean = (beta, gamma) => { const p = hold({beta, gamma}); p.move(100); return p }
  const right = lean(45, 50); assert.ok(right.m.side() > 0.4, String(right.m.side()))
  assert.ok(lean(45, -50).m.side() < -0.4); assert.equal(Math.abs(lean(45, 8).m.side()), 0)
})
for (const kind of [{}, {iphone: true}, {bare: true}, {iphone: true, bare: true}, {beta: 45}]) {
  const name = JSON.stringify(kind)
  test(`steps are counted, and are not pushes ${name}`, () => {
    const p = hold(kind); p.move(500); p.move(4000, jog(2.5))
    assert.ok(Math.abs(p.m.steps - 10) <= 1, `${p.m.steps} steps`); assert.equal(p.pushes.length, 0); near(p.m.cadence(p.now()), 2.5, 0.35)
    p.move(700); assert.equal(p.m.cadence(p.now()), 0)
  })
  test(`a push is one push, a harder one is stronger ${name}`, () => {
    const p = hold(kind); p.move(600); p.move(900, undefined, push(14)); p.move(900, undefined, push(28))
    assert.equal(p.pushes.length, 2); assert.ok(p.pushes[1] > p.pushes[0] + 0.2, String(p.pushes)); assert.equal(p.m.cadence(p.now()), 0)
  })
}
test('the steps a second are found, of small steps too', () => {
  const [slow, fast, small] = [[1.6, 4], [3.4, 4], [2.5, 2]].map(([n, size]) => { const p = hold(); p.move(3000, jog(n, size)); return p.m.cadence(p.now()) })
  near(slow, 1.6, 0.15); near(fast, 3.4, 0.25); near(small, 2.5, 0.2)
})
test('a push while jogging is found, and the run goes on', () => {
  const p = hold(); p.move(2000, jog(2.6)); p.move(700, jog(2.6), push(22)); assert.equal(p.pushes.length, 1); p.move(1000, jog(2.6)); assert.ok(p.m.cadence(p.now()) > 0)
})
test('how hard a push must be, and how hard for full strength, can be changed', () => {
  const push1 = (size, options) => { const p = hold(options); p.move(500); p.move(900, undefined, push(size)); return p.pushes }
  assert.ok(push1(8)[0] < 0.25, 'a light push is weak'); assert.equal(push1(14, {from: 16}).length, 0); assert.equal(push1(60)[0], 1); assert.equal(push1(28, {full: 16})[0], 1); assert.ok(push1(28, {full: 60})[0] < 0.4)
})
test('jogging of many kinds, with some swing ahead and back, is not a push', () => {
  const wrong = []; for (const beta of [45, 60, 75, 90]) for (const pace of [1.8, 2.6, 3.4]) for (const size of [3, 7, 12]) { const p = hold({beta}); p.move(6000, jog(pace, size), t => size * 0.35 * Math.sin(2 * Math.PI * pace * t / 1000 + 1)); if (p.pushes.length) wrong.push([beta, pace, size, p.pushes.length]) }
  assert.deepEqual(wrong, [])
})
test('heavy steps are not pushes', () => { const p = hold({beta: 50}); p.move(4000, jog(2.8, 14)); assert.equal(p.pushes.length, 0) })
test('standing, with a trembling hand, does nothing', () => { const p = hold(); p.move(5000); assert.equal(p.m.steps, 0); assert.equal(p.pushes.length, 0) })
test('with the usual sensitivity of the game, 130%, a trembling hand is still no step, and a step is counted once', () => {
  for (const beta of [45, 60, 75, 90]) { const p = hold({beta, step: 1.3}); p.move(20000); assert.equal(p.m.steps, 0) }
  for (const pace of [1.6, 2.4, 3.2]) for (const size of [1.6, 4, 9]) { const p = hold({step: 1.3}); p.move(10000, jog(pace, size)); assert.ok(Math.abs(p.m.steps - pace * 10) <= 2, `${pace} ${size}: ${p.m.steps}`); assert.equal(p.pushes.length, 0) }
})

test('the run ends when the next step is late, or at once by halt, and begins again after two steps', () => {
  const lasts = wait => { const p = hold(); p.m.wait = wait; p.move(3000, jog(2.5)); let ms = 0; while (p.m.cadence(p.now()) && ms < 2000) { p.move(20); ms += 20 } return ms }
  const [short, long] = [1.3, 1.7].map(lasts); assert.ok(long - short > 80 && short < 560, `${short} ${long}`)
  const p = hold(); p.move(3000, jog(2.5)); assert.ok(p.m.cadence(p.now()) > 0); p.m.halt(); assert.equal(p.m.cadence(p.now()), 0); p.move(1200, jog(2.5)); assert.ok(p.m.cadence(p.now()) > 0)
})

test('the direction of a push is felt, however the phone is held, also while jogging', () => {
  const RAD = Math.PI / 180, peak = 22
  const one = ({up, right, beta = 70, gamma = 0, iphone = false, phase = null}) => {
    let to; const m = new Motion({step: 1.3, onPush: (_, d) => { to ??= d }}), s = iphone ? -1 : 1
    for (let t = 0; t < 2300; t += 16) {
      const d = t - 1500, f = d < 0 || d > 260 ? 0 : d < 120 ? peak * Math.sin(Math.PI * d / 120) : -peak * 0.8 * Math.sin(Math.PI * (d - 120) / 140), at = m.orientation(0, beta, gamma)
      const u = f * Math.sin(up * RAD) + (phase === null ? 0 : 4 * Math.sin(5 * Math.PI * t / 1000 + phase)), [a, r] = [Math.cos, Math.sin].map(g => f * Math.cos(up * RAD) * g(right * RAD)), v = at.up.map((x, i) => x * u + at.ahead[i] * a + at.right[i] * r); m.motion(v.map(x => x * s), v.map((x, i) => (x + at.up[i] * 9.8) * s), t)
    } return [to.up / RAD, to.right / RAD]
  }
  for (const [up, right] of [[0, 0], [15, 0], [30, 10], [-15, -20], [0, 30]]) for (const held of [{}, {beta: 45}, {beta: 95}, {gamma: 15}, {iphone: true}, {phase: 0}, {phase: 2}, {phase: 4}]) { const [u, r] = one({up, right, ...held}), by = held.phase === undefined ? 1 : 7; assert.ok(Math.abs(u - up) < by && Math.abs(r - right) < by, `${JSON.stringify([up, right, held])}: ${u} ${r}`) }
})

test('a push to the side counts, as strong as one ahead; a quick turn of the body, a swing back, and jogging do not', () => {
  const RAD = Math.PI / 180, run = ({right = 0, peak = 20, jogs = 0, sway = 0, turns = 0, back = 0, sides = true, ms = 2300}) => {
    const got = [], m = new Motion({step: 1.3, full: 25, onPush: (p, d) => got.push([p, d.right / RAD])}); m.sides = sides
    for (let t = 0; t < ms; t += 16) {
      const d = t - 1500, f = d < -140 || d > 260 ? 0 : d < 0 ? -back * Math.sin(Math.PI * (d + 140) / 140) : d < 120 ? peak * Math.sin(Math.PI * d / 120) : -peak * 0.8 * Math.sin(Math.PI * (d - 120) / 140)
      // A turn of 90 degrees in 0.5 s, the phone 0.5 m from the body: aside first one way, then the other
      const w = turns && d > 0 && d < 500 ? d / 500 : d >= 500 ? 1 : 0, yaw = turns * (w - Math.sin(2 * Math.PI * w) / (2 * Math.PI)), swing = turns && d > 0 && d < 500 ? 0.5 * turns * RAD * 2 * Math.PI / 0.25 * Math.sin(2 * Math.PI * w) : 0
      const at = m.orientation(yaw, 70, 0), u = jogs * Math.sin(5 * Math.PI * t / 1000), a = f * Math.cos(right * RAD), r = f * Math.sin(right * RAD) - swing + sway * Math.sin(2.5 * Math.PI * t / 1000), v = at.up.map((x, i) => x * u + at.ahead[i] * a + at.right[i] * r); m.motion(v, v.map((x, i) => x + at.up[i] * 9.8), t)
    } return got
  }
  const [[straight]] = run({}); for (const right of [-90, -60, -30, 30, 60, 90]) for (const more of [{}, {jogs: 4}, {back: 6}]) { const got = run({right, ...more}); assert.equal(got.length, 1, `${right} ${JSON.stringify(more)}: ${got}`); assert.ok(Math.abs(got[0][1] - right) < 4 && Math.abs(got[0][0] - straight) < 0.1, `${right}: ${got}`) }
  for (const turns of [45, 90, -90, 180, -180]) assert.deepEqual(run({peak: 0, turns}), [], `a turn of ${turns}`); assert.deepEqual(run({peak: 0, jogs: 7, sway: 4, ms: 8000}), []); assert.deepEqual(run({right: 90, sides: false}), [], 'only where it is tried')
})
