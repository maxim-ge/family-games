// The ball, the goal, and the goalkeeper, with no picture
import test from 'node:test'
import assert from 'node:assert/strict'
import {Play, GOAL} from '../src/play.js'

const go = (play, seconds, input = {}) => { for (let i = 0; i < seconds * 120; i++) play.tick(1 / 120, input) }
const events = () => { const log = []; return [log, Object.fromEntries(['kick', 'miss', 'goal', 'save', 'post', 'bounce'].map(n => [n, () => log.push(n)]))] }

test('runs where the player looks, and steps aside', () => {
  const a = new Play(); go(a, 0.5, {run: 1}); assert.ok(a.player.z < 0 && Math.abs(a.player.x) < 0.01)
  const b = new Play(); go(b, 1, {run: 1, yaw: Math.PI / 2}); assert.ok(b.player.x < -3)
  const c = new Play(); go(c, 1, {side: 1}); assert.ok(c.player.x > 1.5 && Math.abs(c.player.z - 1) < 0.01)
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
test('the goalkeeper stops a kick at them', () => { const [log, on] = events(), p = new Play(on); go(p, 1.2, {run: 1}); p.kick(0.3, 0); go(p, 1.5); assert.ok(log.includes('save')); assert.equal(p.goals, 0) })
test('a kick just past the goal is bent to it, one far off is not', () => {
  const p = new Play(); assert.equal(p.aim(0), 0); assert.ok(p.aim(0.3) < 0.3); assert.ok(p.aim(-0.3) > -0.3); assert.equal(p.aim(1), 1); assert.equal(p.aim(Math.PI), Math.PI)
})
test('the ball never leaves, whatever the kicks', () => {
  const p = new Play()
  for (let i = 0; i < 300; i++) { Object.assign(p.player, {x: p.ball.x, z: p.ball.z}); p.kick(Math.random(), Math.random() * 7, Math.random()); go(p, 0.4); const b = p.ball; assert.ok(Math.abs(b.x) < 13 && Math.abs(b.z) < 18 && b.y >= 0.19 && b.y < 9, JSON.stringify(b)) }
})
