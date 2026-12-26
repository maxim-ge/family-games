import test from 'node:test'
import assert from 'node:assert/strict'
import Matter from 'matter-js'
import {createWorld, TIRED, SIZES, W} from '../src/world.js'
const run = (w, n) => { for (let i = 0; i < n; i++) w.step() }

test('fortresses for 3, 4, and 5 characters stand by themselves, the same on both sides', () => {
  for (const size of [3, 4, 5]) for (let k = 0; k < 6; k++) {
    const w = createWorld(); w.build(size); run(w, 600)
    assert.ok(w.standing() > 0.99); assert.deepEqual([w.left(0), w.left(1)], [size, size])
    for (const p of w.people.filter(p => !p.side)) { const o = w.people.find(q => q.side && q.index === p.index); assert.ok(Math.abs(p.position.x + o.position.x - W) < 4) }
  }
})
test('a snowball flies to the other side, past its own fortress', () => {
  for (const side of [0, 1]) { const w = createWorld(); w.build(); const s = w.origin(side, 0), n = w.blocks.filter(b => b.side === side).length; w.throwBall(side, 0, 0.8, 1, 'big'); const ball = w.balls[0]; run(w, 60); assert.ok((ball.position.x - s.x) * (side ? -1 : 1) > 100); assert.equal(w.blocks.filter(b => b.side === side).length, n) }
})
test('a knocked-out character stays, can be pushed, is not hurt, and throws weaker', () => {
  const w = createWorld(); w.build(); let outs = 0; w.on.out = () => outs++
  const p = w.people.find(p => p.side === 1)
  for (let k = 0; k < 40 && !w.ghosts.includes(p); k++) { p.hp = 0.1; const s = w.origin(0, 0), a = w.aim(s, p.position, 0.5); w.throwBall(0, 0, a.angle, a.power, 'big'); run(w, 500) }
  assert.ok(w.ghosts.includes(p)); assert.ok(outs >= 1); assert.equal(w.alive(1, p.index), false); assert.equal(p.hp, undefined)
  w.throwBall(1, p.index, 0.7, 0.8, 'big'); assert.equal(w.balls.at(-1).wall, SIZES.big.wall * TIRED); assert.ok(Math.abs(w.origin(1, p.index).x - p.position.x) < 40)
})
test('the wind carries a snowball, a small one the farthest', () => {
  const w = createWorld(); w.build(); let n = 0
  while (Math.abs(w.wind) < 0.5 && n++ < 5000) w.blow(0.2)
  assert.ok(Math.abs(w.wind) >= 0.5 && Math.abs(w.wind) <= 1)
  const [small, big] = ['small', 'big'].map(size => { w.throwBall(0, 0, 1.2, 0.9, size); const ball = w.balls.at(-1); run(w, 60); return ball.position.x * Math.sign(w.wind) })
  assert.ok(small > big + 2, `${small} ${big}`)
})
test('snowballs of the two teams that meet destroy each other, a small one a big one too; those of one team do not', () => {
  const meet = (sides, sizes) => {
    const w = createWorld(); w.build(); let met = 0; w.on.clash = () => met++
    sides.forEach((side, k) => { w.throwBall(side, 0, 0, 1, sizes[k]); const b = w.balls.at(-1), x = W / 2 + (k ? 153 : -147); Matter.Body.setPosition(b, {x, y: 300}); Matter.Body.setVelocity(b, {x: k ? -23 : 23, y: 0}); b.last = {x, y: 300} })
    run(w, 40); return [met, w.balls.length]
  }
  assert.deepEqual(meet([0, 1], ['small', 'big']), [1, 0]); assert.deepEqual(meet([0, 1], ['small', 'small']), [1, 0], 'fast and small, they do not jump over each other')
  assert.deepEqual(meet([0, 0], ['small', 'big']), [0, 2])
})
test('a bird knocks a snowball off its way, a small one more than a big one', () => {
  const change = (size, dy) => { const w = createWorld(); w.build(); w.throwBall(0, 0, 0.3, 1, size); const b = w.balls[0], v = {...b.velocity}; w.deflect(b, {x: b.position.x + 20, y: b.position.y + dy}); return Math.hypot(b.velocity.x - v.x, b.velocity.y - v.y) / Math.hypot(v.x, v.y) }
  for (const dy of [-18, -6, 9, 18]) { assert.ok(change('small', dy) > change('big', dy)); assert.ok(change('big', dy) > 0.25, `big, ${dy}: ${change('big', dy)}`) }
})
