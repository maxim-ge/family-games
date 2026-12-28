// The sensors with made-up signals: a phone held as a person holds it, of both kinds, Android and iPhone
import test from 'node:test'
import assert from 'node:assert/strict'
import {attitude, Motion} from '../src/sensors.js'

const near = (a, b, by = 0.02) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`)
// Moves a phone for some ms: up and ahead give the acceleration at a time, in m/s²
function hold({beta = 70, gamma = 0, iphone = false, bare = false, ...options} = {}) {
  const pushes = [], spins = [], m = new Motion({onPush: (p, spin) => { pushes.push(p); spins.push(spin) }, onTwist: spin => { spins[spins.length - 1] = spin }, ...options}); let t = 0
  m.orientation(0, beta, gamma)
  return {m, pushes, spins, now: () => t, move(ms, up = () => 0, ahead = () => 0, twist = null) {
    const from = t
    for (; t < from + ms; t += 16) {
      if (twist) m.orientation(0, beta, gamma + twist(t - from))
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
    p.move(700); assert.equal(p.m.run(p.now()), 0)
  })
  test(`a push is one push, a harder one is stronger ${name}`, () => {
    const p = hold(kind); p.move(600); p.move(900, undefined, push(14)); p.move(900, undefined, push(28))
    assert.equal(p.pushes.length, 2); assert.ok(p.pushes[1] > p.pushes[0] + 0.2, String(p.pushes)); assert.equal(p.m.run(p.now()), 0)
  })
}
test('faster steps run faster, and small ones count', () => {
  const [slow, fast, small] = [[1.6, 4], [3.4, 4], [2.5, 2]].map(([n, size]) => { const p = hold(); p.move(3000, jog(n, size)); return p.m.run(p.now()) })
  assert.ok(slow > 0.2 && fast > slow + 0.3, `${slow} ${fast}`); assert.ok(small > 0.3)
})
test('a push while jogging is found, and the run goes on', () => {
  const p = hold(); p.move(2000, jog(2.6)); p.move(700, jog(2.6), push(22)); assert.equal(p.pushes.length, 1); p.move(1000, jog(2.6)); assert.ok(p.m.run(p.now()) > 0)
})
// A twist during a push: it starts with it, is full after 200 ms, and goes back
const twist = by => t => t < 90 ? 0 : t < 290 ? by * (t - 90) / 200 : Math.max(0, 1 - (t - 290) / 200) * by
for (const kind of [{beta: 45}, {beta: 45, iphone: true}]) test(`a twist during a push spins the ball, a small one does not ${JSON.stringify(kind)}`, () => {
  const spin = by => { const p = hold(kind); p.move(500); p.move(900, undefined, push(22), twist(by)); assert.equal(p.pushes.length, 1); assert.equal(Math.abs(p.m.side()), 0); return p.spins[0] }
  assert.ok(spin(50) > 0.4, 'to the right'); assert.ok(spin(-50) < -0.4, 'to the left'); assert.ok(spin(70) > spin(40)); assert.equal(Math.abs(spin(12)), 0); assert.equal(Math.abs(spin(0)), 0)
})
test('how hard a push must be, and how hard for full strength, can be changed', () => {
  const push1 = (size, options) => { const p = hold(options); p.move(500); p.move(900, undefined, push(size)); return p.pushes }
  assert.ok(push1(8)[0] < 0.25, 'a light push is weak'); assert.equal(push1(14, {from: 16}).length, 0); assert.equal(push1(60)[0], 1); assert.equal(push1(28, {full: 16})[0], 1); assert.ok(push1(28, {full: 60})[0] < 0.4)
})
test('with the twist off, no twist spins the ball', () => { const p = hold({beta: 45, twist: 0}); p.move(500); p.move(900, undefined, push(22), twist(70)); assert.equal(p.pushes.length, 1); assert.equal(Math.abs(p.spins[0]), 0) })
test('a phone held leaning is not a twist', () => { const p = hold({beta: 45, gamma: 40}); p.move(500); p.move(900, undefined, push(22)); assert.equal(Math.abs(p.spins[0]), 0) })
test('jogging of many kinds, with some swing ahead and back, is not a push', () => {
  const wrong = []; for (const beta of [45, 60, 75, 90]) for (const pace of [1.8, 2.6, 3.4]) for (const size of [3, 7, 12]) { const p = hold({beta}); p.move(6000, jog(pace, size), t => size * 0.35 * Math.sin(2 * Math.PI * pace * t / 1000 + 1)); if (p.pushes.length) wrong.push([beta, pace, size, p.pushes.length]) }
  assert.deepEqual(wrong, [])
})
test('heavy steps are not pushes', () => { const p = hold({beta: 50}); p.move(4000, jog(2.8, 14)); assert.equal(p.pushes.length, 0) })
test('standing, with a trembling hand, does nothing', () => { const p = hold(); p.move(5000); assert.equal(p.m.steps, 0); assert.equal(p.pushes.length, 0) })
