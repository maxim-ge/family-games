// The sensors with made-up signals: a phone held as a person holds it, of both kinds, Android and iPhone
import test from 'node:test'
import assert from 'node:assert/strict'
import {attitude, Motion, measure, speedOf, LIMITS} from '../src/sensors.js'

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
// The jog that is measured: 6 seconds of it
const measured = (up, kind) => { const p = hold(kind), signal = [], motion = p.m.motion.bind(p.m); p.m.motion = (a, g, t) => { motion(a, g, t); signal.push([t, p.m.vertical]) }; p.move(6000, up); return measure(signal) }
for (const kind of [{}, {iphone: true}, {bare: true}]) test(`the comfortable jog is measured ${JSON.stringify(kind)}`, () => {
  for (const pace of [1.8, 2.4, 3]) near(measured(jog(pace), kind).pace, pace, 0.1)
})
test('light steps count after they are measured, and heavy ones need no more than usual', () => {
  const light = measured(jog(2.4, 1.4)); near(light.pace, 2.4, 0.1); assert.ok(light.limit < 0.8, String(light.limit)); assert.equal(measured(jog(2.4, 9)).limit, LIMITS.step)
  const p = hold(); p.move(3000, jog(2.4, 1.1)); assert.equal(p.m.run(p.now()), 0); Object.assign(p.m, light); p.move(3000, jog(2.4, 1.1)); assert.ok(p.m.run(p.now()) > 0.6)
})
test('no jog is measured when standing, or in a few uneven moves', () => {
  assert.equal(measured(() => 0), null); assert.equal(measured(t => t < 1500 ? jog(2.4)(t) : 0), null); assert.equal(measure([]), null)
  assert.equal(measured(t => [300, 900, 1250, 2400, 2700, 3900, 4200, 5500].some(at => t > at && t < at + 120) ? 6 : -0.4), null)
})
test('a very slow jog is not taken as the comfortable one', () => assert.equal(measured(jog(1.2)).pace, 1.6))
test('everybody runs the same at their own comfortable jog, and a sprint always adds', () => {
  const at = (pace, steps) => { const p = hold(); p.m.pace = pace; p.move(4000, jog(steps)); return p.m.run(p.now()) * 6.5 }
  near(at(2, 2), 4.9, 0.3); near(at(2.8, 2.8), 4.9, 0.3); near(at(2.4, 3), 6.5, 0.3); assert.ok(at(2.4, 3.6) > 7.1)
  for (const [ratio, speed] of [[0.4, 1.95], [1, 4.9], [1.25, 6.5], [1.5, 7.5], [1.75, 7.9]]) near(speedOf(ratio) * 6.5, speed, 0.1)
  for (let r = 0.6; r < 2; r += 0.05) assert.ok(speedOf(r + 0.05) > speedOf(r), String(r))
})
