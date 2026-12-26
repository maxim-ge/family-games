// The physics of a round, with no drawing, no network, and no clock of its own: the host moves it step by step
import Matter from 'matter-js'
const {Engine, Bodies, Body, Composite, Events} = Matter
export const W = 1600, H = 800, GROUND = 690, STEP = 1000 / 120
export const MATERIALS = {snow: {hp: 20, density: 0.0009}, ice: {hp: 34, density: 0.0011}, wood: {hp: 60, density: 0.0009}, gift: {hp: 26, density: 0.0007}}
export const G = 0.001 * (1000 / 60) ** 2 // px per step of 1/60 s, squared
export const MAX = 23
// wall, body: how hard it hits a block and a character; load: seconds until the next throw
export const STRENGTH = 4 // of all the blocks
export const HEAVY = 3 // how many times heavier the blocks and characters are, so that a hit does not topple all
export const SIZES = {
  small: {r: 11, mass: 1.2, wall: 0.5, body: 4.5, load: 2.5}, big: {r: 25, mass: 6.5, wall: 12, body: 0.3, load: 8}}
export const LIFE = 135 // of a character
// The wind, from -1, hard to the left, to 1: a part of the gravity, and the lighter the snowball, the more
export const WIND = 0.2, DRIFT = {small: 1.3, big: 0.7}
const pick = (...a) => a[Math.floor(Math.random() * a.length)]

/** A random fortress of the left side: storeys of pillars and planks, with a room for each character */
function plan(size) {
  const parts = [], rooms = [], bays = pick(3, 3, 4), bay = pick(92, 100), P = 28
  let from = 0, count = bays, y = GROUND
  const x0 = 270 - bays * bay / 2
  for (let level = 0; level < 3 && count > 0; level++) {
    const h = pick(74, 84, 94), wall = pick('snow', 'snow', 'ice', 'wood')
    for (let i = 0; i <= count; i++) parts.push({x: x0 + (from + i) * bay, y: y - h / 2, w: P, h, m: Math.random() < 0.7 ? wall : pick('snow', 'ice', 'wood')})
    for (let i = 0; i < count; i++) {
      const left = i === 0 ? P / 2 : 0, right = i === count - 1 ? P / 2 : 0
      parts.push({x: x0 + (from + i + 0.5) * bay + (right - left) / 2, y: y - h - 10, w: bay + left + right - 1, h: 20, m: pick('wood', 'wood', 'ice')})
      rooms.push({x: x0 + (from + i + 0.5) * bay, y, level})
    }
    y -= h + 20
    const next = Math.max(level === 1 ? 0 : 1, count - pick(1, 1, 2))
    from += pick(...Array.from({length: count - next + 1}, (_, k) => k)); count = next
  }
  const inside = [...rooms].sort(() => Math.random() - 0.5)
  const people = [], levels = new Set()
  for (const r of [...inside.filter(r => !levels.has(r.level) && levels.add(r.level)), ...inside]) if (people.length < size && !people.includes(r)) people.push(r)
  for (const r of inside) if (!people.includes(r) && Math.random() < 0.6) parts.push({x: r.x, y: r.y - 21, w: 42, h: 42, m: 'gift'})
  return {parts, people}
}

export function createWorld() {
  const on = {broken() {}, out() {}, hit() {}, struck() {}, clash() {}}
  let engine, blocks, people, ghosts, balls, // ghosts: the knocked out; they stay, and hits push them, but do no harm
     live = false, wind = 0, goal = 0, change = 0, built = 1
  function make(p) {
    engine = Engine.create({positionIterations: 10, velocityIterations: 8})
    blocks = []; people = []; ghosts = []; balls = []; live = false
    Composite.add(engine.world, Bodies.rectangle(W / 2, GROUND + 60, W * 3, 120, {isStatic: true, friction: 0.9}))
    for (const side of [0, 1]) {
      const X = x => side ? W - x : x
      for (const b of p.parts) {
        const body = Bodies.rectangle(X(b.x), b.y, b.w, b.h, {friction: 0.8, frictionStatic: 1.2, restitution: 0, density: MATERIALS[b.m].density * HEAVY, collisionFilter: {category: 2 << side, mask: -1}})
        Object.assign(body, {kind: 'block', m: b.m, w: b.w, h: b.h, hp: MATERIALS[b.m].hp * STRENGTH, side}); blocks.push(body)
      }
      p.people.forEach((r, i) => {
        const body = Bodies.rectangle(X(r.x), r.y - 27, 38, 54, {friction: 0.8, restitution: 0, density: 0.001 * HEAVY, chamfer: {radius: 9}, collisionFilter: {category: 2 << side, mask: -1}})
        Object.assign(body, {kind: 'person', hp: LIFE, full: LIFE, side, index: i}); people.push(body)
      })
    }
    Composite.add(engine.world, [...blocks, ...people])
    Events.on(engine, 'collisionStart', e => { if (live) for (const pair of e.pairs) collide(pair) })
  }
  const hurt = []
  function collide({bodyA: a, bodyB: b, collision: {normal}}) {
    a = a.parent; b = b.parent
    const speed = Math.abs((a.velocity.x - b.velocity.x) * normal.x + (a.velocity.y - b.velocity.y) * normal.y)
    const ball = a.kind === 'ball' ? a : b.kind === 'ball' ? b : null
    const force = (x, other) => speed * (other.kind === 'ball' ? other[x.kind === 'person' ? 'body' : 'wall'] : Math.min(a.isStatic ? b.mass : a.mass, b.isStatic ? a.mass : b.mass, 3 * HEAVY) / HEAVY)
    for (const [x, other] of [[a, b], [b, a]]) {
      if (x.kind === 'ball') { if (speed > 2) x.hits += 1; if (speed > 5) on.hit(x, other, speed) }
      const f = force(x, other)
      if (f >= 5 && x.kind === 'person') on.struck(x, f, other)
      if (f >= 5 && x.hp !== undefined) { x.hp -= f; if (x.hp <= 0) hurt.push(x) }
    }
  }
  function remove(x) { Composite.remove(engine.world, x); for (const l of [blocks, people, balls]) { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1) } }
  const stands = b => Math.hypot(b.position.x - b.home.x, b.position.y - b.home.y) < 30 && Math.abs(b.angle) < 0.3
  function knockOut(p) { const i = people.indexOf(p); if (i < 0) return; people.splice(i, 1); p.hp = undefined; ghosts.push(p); on.out(p) }
  const run = n => { for (let i = 0; i < n; i++) Engine.update(engine, STEP) }
  /** Builds two new fortresses, the same for both sides, with `size` characters each; tries until one stands by itself */
  function build(size = 3) {
    for (let tries = 1; ; tries++) {
      const p = plan(size)
      if (p.people.length < size) continue
      make(p)
      const at = [...blocks, ...people].map(b => ({b, x: b.position.x, y: b.position.y}))
      run(300)
      if (at.every(({b, x, y}) => Math.hypot(b.position.x - x, b.position.y - y) < 7 && Math.abs(b.angle) < 0.06)) { for (const b of blocks) b.home = {...b.position}; built = blocks.length; return tries }
    }
  }
  const find = (list, side, index) => list.find(p => p.side === side && p.index === index), thrower = (side, index) => find(people, side, index)
  /** Where the snowballs of a player start: at the character, on the side of the throws */
  function origin(side, index) {
    const p = thrower(side, index) ?? find(ghosts, side, index)
    return {x: p.position.x + (side ? -30 : 30), y: Math.min(p.position.y - 8, GROUND - 40)}
  }
  /** Two snowballs of the two teams that meet in the air destroy each other, whatever their sizes.
   *  By the whole way of the step, as fast ones would jump over each other */
  function clash() {
    for (const a of balls.filter(b => b.side === 0)) for (const b of balls.filter(b => b.side === 1)) {
      if (!balls.includes(a) || !balls.includes(b)) continue
      const x = a.last.x - b.last.x, y = a.last.y - b.last.y, dx = a.position.x - b.position.x - x, dy = a.position.y - b.position.y - y
      const t = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy || 1)))
      if (Math.hypot(x + dx * t, y + dy * t) < a.r + b.r) { on.clash(a, b); remove(a); remove(b) }
    }
    for (const b of balls) b.last = {...b.position}
  }
  return {
    on, build, origin, alive: (side, index) => !!thrower(side, index),
    get wind() { return wind },
    /** The wind changes slowly, all the time, also while the field stands still */
    blow(seconds) {
      change -= seconds
      if (change <= 0) { change = 7 + Math.random() * 8; goal = Math.random() < 0.15 ? 0 : (0.25 + Math.random() * 0.75) * (Math.random() < 0.5 ? -1 : 1) }
      wind += (goal - wind) * Math.min(1, seconds * 0.7)
    },
    get blocks() { return blocks }, get people() { return people }, get ghosts() { return ghosts }, get balls() { return balls },
    throwBall(side, index, angle, power, size) { // angle: up from the way to the other side
      const s = origin(side, index), v = power * MAX, energy = thrower(side, index) ? 1 : TIRED
      const ball = Bodies.circle(s.x, s.y, SIZES[size].r, { frictionAir: 0, friction: 0.5, restitution: 0.15, collisionFilter: {category: 8, mask: 1 | 2 << (1 - side)}})
      Body.setMass(ball, SIZES[size].mass * energy)
      Object.assign(ball, {kind: 'ball', last: {...s}, hits: 0, age: 0, side, r: SIZES[size].r, size, drift: DRIFT[size], wall: SIZES[size].wall * energy, body: SIZES[size].body * energy, weak: energy < 1}); Composite.add(engine.world, ball)
      Body.setVelocity(ball, {x: v * Math.cos(angle) * (side ? -1 : 1), y: -v * Math.sin(angle)}); balls.push(ball); live = true
    },
    step() {
      for (const b of balls) b.force.x += b.mass * 0.001 * WIND * wind * b.drift
      Engine.update(engine, STEP)
      clash()
      for (const x of new Set(hurt.splice(0))) if (x.kind === 'person') knockOut(x); else { on.broken(x); remove(x) }
      for (const b of [...balls]) { b.age += 1; if (b.age > 460 || b.hits > 5 || Math.abs(b.position.x - W / 2) > W) { on.broken(b); remove(b) } }
      // Nobody leaves the field: who is pushed off it is knocked out, and stays at its edge
      for (const p of [...people, ...ghosts]) if (p.position.x < 25 || p.position.x > W - 25) {
        Body.setPosition(p, {x: Math.max(26, Math.min(W - 26, p.position.x)), y: p.position.y}); Body.setVelocity(p, {x: 0, y: p.velocity.y}); knockOut(p)
      }
    },
    /** A snowball bounces off something light at a point, a bird: always away from it, a small one the most */
    deflect(ball, at) {
      const dx = ball.position.x - at.x, dy = ball.position.y - at.y, d = Math.hypot(dx, dy) || 1, n = {x: dx / d, y: dy / d}, v = ball.velocity, speed = Math.hypot(v.x, v.y)
      const push = {small: 1.5, big: 0.75}[ball.size] * Math.max(0.4 * speed, -(v.x * n.x + v.y * n.y))
      Body.setVelocity(ball, {x: v.x + n.x * push, y: v.y + n.y * push})
    },
    calm: () => !balls.length && [...blocks, ...people, ...ghosts].every(b => b.speed < 0.35),
    freeze() { live = false; for (const b of [...blocks, ...people, ...ghosts]) { Body.setVelocity(b, {x: 0, y: 0}); Body.setAngularVelocity(b, 0) } },
    /** Whether blocks stand close to a character, above it or on the side of the throws */
    covered(p) { const d = p.side ? -1 : 1; return blocks.some(b => { const x = (b.position.x - p.position.x) * d, y = b.position.y - p.position.y; return x > -45 && x < 95 && y < 25 && y > -95 && b.side === p.side }) },
    /** The part of the blocks that still stand where they were built */
    standing: () => blocks.filter(stands).length / built,
    left: side => people.filter(p => p.side === side).length,
    /** The angle and power that bring a ball to a point: as a bot aims */
    aim(s, target, angle) {
      const dx = Math.abs(target.x - s.x), up = s.y - target.y, c = Math.cos(angle)
      const v2 = G * dx * dx / (2 * c * c * (dx * Math.tan(angle) - up))
      return v2 > 0 ? {angle, power: Math.min(1, Math.sqrt(v2) / MAX)} : {angle, power: 1}
    },
  }
}
export const TIRED = 0.7 // the energy of a snowball of a player who is knocked out
