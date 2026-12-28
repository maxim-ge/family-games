// The field, the player, a teammate, the goalkeeper, and the ball, in metres and seconds; draws nothing. The goal is
// at -z, x goes to the right when looking at it, and y up. A yaw of 0 looks at the goal, more to the left.
import {turn} from './sensors.js'

export const FIELD = {x: 10, z: 15, edgeX: 12.5, edgeZ: 17.5}, GOAL = {x: 2.5, y: 2.2, z: -15, deep: 1.4}, R = 0.2, EYES = 1.45
const KEEPER = {r: 0.5, h: 1.5, speed: 1.9, reach: 1.9}, POST = 0.07, SPEED = 6.5, SIDE = 3.2, BACKWARDS = 0.65, REACH = 2.5, AT_FEET = 1.75 // so far ahead that the player sees it
const MATE = {speed: 4.6, near: 2.5, far: 17, look: 0.19, takes: 1.3}, AIR = 0.12, GROUND = 0.9 // how much speed the ball loses in a second
const CURL = 0.5 // the furthest the spin carries the ball aside, as a part of its way
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const ahead = yaw => ({x: -Math.sin(yaw), z: -Math.cos(yaw)})
const yawTo = (from, to) => Math.atan2(from.x - to.x, from.z - to.z)

/** What jogging does: ahead, or back, with left or right added by leaning, -1 to 1; no faster aslant than straight */
export function course(run, lean, back) {
  const n = Math.hypot(1, lean); return {run: (back ? -1 : 1) * run / n, side: run * lean / n * (back ? BACKWARDS : 1) * SPEED / SIDE}
}
export class Play {
  player = {x: 0, z: 1, vx: 0, vz: 0, yaw: 0}; ball = {x: 0, y: R, z: -3, vx: 0, vy: 0, vz: 0, spin: 0}; keeper = {x: 0, z: GOAL.z + 0.7}
  mate = {x: -5, z: -5, vx: 0, vz: 0, yaw: 0, has: false, waits: false, side: -1}
  goals = 0; shots = 0; passes = 0; hasBall = false
  #scored = 0; #free = 0; #lost = 0; #curl = null; #held = 0; #time = 0; #netted = false; #past = false; #burden = 0
  /** The speeds of the weakest and of the strongest shot, in m/s, and how far a strong one may miss, in radians; carry: how much slower the player is with the ball */
  constructor(on = {}, random = Math.random, speeds = {weak: 5.5, strong: 26, scatter: 0, carry: 0.15}) { this.on = on; this.random = random; this.speeds = speeds }

  /** One step of time: run -1, backwards, to 1, side -1 to 1, and where the player looks */
  tick(dt, {run = 0, side = 0, yaw = 0}) {
    const p = this.player, f = ahead(yaw), k = 1 - Math.exp(-dt * 7); p.yaw = yaw; if (run < 0) run *= BACKWARDS; this.#time += dt
    this.#burden += ((this.hasBall ? 1 : 0) - this.#burden) * (1 - Math.exp(-dt * 5)); const free = 1 - (this.speeds.carry ?? 0) * this.#burden; run *= free; side *= free // little by little, in about half a second
    p.vx += (f.x * run * SPEED - f.z * side * SIDE - p.vx) * k; p.vz += (f.z * run * SPEED + f.x * side * SIDE - p.vz) * k
    p.x = clamp(p.x + p.vx * dt, -FIELD.edgeX + 0.6, FIELD.edgeX - 0.6); p.z = clamp(p.z + p.vz * dt, GOAL.z + 0.4, FIELD.edgeZ - 0.6)
    this.keeper.x += clamp(clamp(this.ball.x, -KEEPER.reach, KEEPER.reach) - this.keeper.x, -KEEPER.speed * dt, KEEPER.speed * dt)
    this.#free = Math.max(0, this.#free - dt)
    this.#dribble(f, dt); this.#help(dt); this.#fly(dt); this.#rules(dt)
  }
  distance() { return far(this.ball, this.player) }
  /** The ball stays lightly at the feet, and is lost by a quick turn */
  #dribble(f, dt) {
    const {player: p, ball: b} = this
    this.hasBall = !this.#scored && !this.#free && !this.mate.has && b.y < 0.6 && this.distance() < (this.hasBall ? 2.5 : 1.9)
    if (this.hasBall) { this.mate.waits = false; this.#carry(p, f, AT_FEET, dt) }
  }
  #carry(who, f, at, dt) {
    const b = this.ball, k = 1 - Math.exp(-dt * 12); this.#curl = null; b.spin = 0
    b.vx += (who.vx + (who.x + f.x * at - b.x) * 6 - b.vx) * k; b.vz += (who.vz + (who.z + f.z * at - b.z) * 6 - b.vz) * k
  }

  // What a hit does
  get canHit() { return !this.#scored && !this.mate.has && this.distance() <= REACH && this.ball.y <= 1.4 }
  /** A look at the teammate means a pass; but close to the goal, a look between its posts is a shot */
  passing(yaw) {
    const {player: p, mate: m} = this, d = far(p, m)
    if (m.has || d < MATE.near || d > MATE.far || Math.abs(turn(yaw, yawTo(p, m))) > MATE.look) return false
    const [left, right] = [-GOAL.x, GOAL.x].map(x => yawTo(p, {x, z: GOAL.z}))
    return !(p.z - GOAL.z < 8 && turn(left, yaw) <= 0 && turn(right, yaw) >= 0)
  }
  /** Where a shot goes: as far to the side and as high as the player looks */
  target(yaw, pitch) {
    const b = this.ball, w = ahead(this.aim(yaw)), dz = b.z - GOAL.z, d = w.z < -0.2 && dz > 0.5 ? Math.min(dz / -w.z, 18) : 10, x = b.x + w.x * d, z = b.z + w.z * d
    let y = EYES + Math.tan(clamp(pitch, -1.2, 1.2)) * (d + this.distance())
    if (Math.abs(x) < GOAL.x && y > GOAL.y - 0.4 && y < GOAL.y + 0.9) y = GOAL.y - 0.4 // just over the bar is bent under it
    return {x, y: clamp(y, R, 7), z}
  }
  /** How far from its target a shot may come down, at the most */
  spread(to) { return Math.tan(this.speeds.scatter ?? 0) * far(to, this.ball) }
  /** Nobody is exact: a harder shot is less so; more to the sides than up and down */
  #scattered(to, power) {
    const r = this.spread(to); if (!r) return to
    const by = r * (0.4 + 0.6 * power) * Math.sqrt(this.random()), a = this.random() * 2 * Math.PI, d = far(to, this.ball) || 1, u = {x: (to.x - this.ball.x) / d, z: (to.z - this.ball.z) / d}
    return {x: to.x - u.z * by * Math.cos(a), y: Math.max(R, to.y + by * Math.sin(a) * 0.6), z: to.z + u.x * by * Math.cos(a)}
  }
  /** Hits the ball; false when it is too far. The spin is -1 to the left, 1 to the right */
  kick(power, yaw = this.player.yaw, pitch = -0.08, spin = 0) {
    if (!this.canHit) { this.on.miss?.(); return false }
    this.#free = 0.6; this.hasBall = false
    if (this.passing(yaw)) { this.passes += 1; this.mate.waits = true; this.#pass(this.mate, spin); this.on.pass?.(); return true }
    const {weak, strong} = this.speeds, speed = weak + (strong - weak) * power
    this.shots += 1; this.#launch(this.#scattered(this.target(yaw, pitch), power), speed, spin); this.on.kick?.(power, speed); return true
  }
  /** Along the ground, to where the other one will be, and not too fast to stop */
  #pass(to, spin) {
    const arrives = 4.5; let d = far(this.ball, to), at = to
    for (let i = 0; i < 3; i++) { const t = Math.log((arrives + GROUND * d) / arrives) / GROUND; at = {x: clamp(to.x + to.vx * t * 0.8, -FIELD.x, FIELD.x), z: clamp(to.z + to.vz * t * 0.8, GOAL.z + 1.5, FIELD.z)}; d = far(this.ball, at) }
    return this.#launch({...at, y: R}, arrives + GROUND * d, spin)
  }
  #launch(to, speed, spin) {
    const b = this.ball, dx = to.x - b.x, dz = to.z - b.z, d = Math.max(0.3, Math.hypot(dx, dz)), u = {x: dx / d, z: dz / d}, low = to.y < 0.45, k = low ? GROUND : AIR
    const time = -Math.log(Math.max(0.12, 1 - k * d / speed)) / k // with the speed it loses on the way
    const push = 2 * CURL * d * spin / time ** 2, off = -push * time / 2 // off to one side at first, back at the end
    Object.assign(b, {vx: u.x * speed - u.z * off, vz: u.z * speed + u.x * off, vy: low ? 0 : clamp((to.y - b.y) / time + 4.9 * time, 0, Math.min(11, speed * 0.75)), spin})
    this.#curl = spin ? {x: -u.z * push, z: u.x * push, left: time} : null
  }
  /** Where a hit would take the ball over the ground, for the picture: n points up to its target */
  way(yaw, pitch, spin, n) {
    const b = this.ball, to = this.passing(yaw) ? this.mate : this.target(yaw, pitch), dx = to.x - b.x, dz = to.z - b.z
    return Array.from({length: n}, (_, i) => { const u = (i + 1) / n, off = CURL * spin * (u * u - u); return {x: b.x + dx * u - dz * off, z: b.z + dz * u + dx * off} })
  }
  /** A look that nearly meets the goal is bent towards it */
  aim(yaw) {
    const b = this.ball, dz = b.z - GOAL.z; if (dz < 0.5) return yaw
    const inside = GOAL.x - 0.5, [left, right] = [-inside, inside].map(x => Math.atan2(b.x - x, dz))
    const off = turn(left, yaw) > 0 ? turn(yaw, left) : turn(right, yaw) < 0 ? turn(yaw, right) : 0
    return Math.abs(off) < 0.24 ? yaw + off * 0.75 : yaw
  }

  /** The teammate: runs into free space, stops a pass, and gives it back, or shoots */
  #help(dt) {
    const {mate: m, player: p, ball: b} = this; let to = null, speed = MATE.speed
    if (this.#scored) { m.has = m.waits = false } else if (m.has) {
      this.#held += dt; const goal = {x: 0, z: GOAL.z}, good = far(p, goal) < 13 && far(p, m) > 3, shoots = !good && far(m, goal) < 9.5
      m.yaw += turn(m.yaw, yawTo(m, shoots ? goal : p)) * (1 - Math.exp(-dt * 6)); this.#carry(m, ahead(m.yaw), 0.7, dt)
      if (this.#held > (good ? 0.9 : 2.2)) {
        m.has = false; m.kicked = this.#time; this.#free = shoots ? 0.6 : 0.15
        if (shoots) { this.#launch({x: this.keeper.x > 0 ? -1.8 : 1.8, y: 0.5 + this.random(), z: GOAL.z}, 17, 0); this.on.kick?.(0.5) } else { this.#pass(p, 0); this.on.pass?.() }
      }
    } else {
      const slow = Math.hypot(b.vx, b.vz) < 3, d = far(b, m)
      if (b.y < 1.2 && !this.hasBall && d < MATE.takes && (m.waits || slow) && this.distance() > 1.9) { m.has = true; m.waits = false; this.#held = 0; this.#curl = null; this.on.bounce?.(4) }
      else if (m.waits && d < 14 && !slow) { const s = Math.hypot(b.vx, b.vz), t = clamp(((m.x - b.x) * b.vx + (m.z - b.z) * b.vz) / (s * s), 0, 2); to = {x: b.x + b.vx * t, z: b.z + b.vz * t}; speed = 5.5 } // to where the ball comes by
      else if (m.waits) to = b
      else { if (p.x * m.side > 2) m.side *= -1; to = {x: m.side * 4.6, z: clamp(p.z - 5, GOAL.z + 4.5, 7)} }
      if (m.waits && slow && this.distance() < 2) m.waits = false
    }
    const d = to ? far(to, m) : 0, k = 1 - Math.exp(-dt * 6), v = d > 0.25 ? Math.min(speed, d * 3) / d : 0
    m.vx += ((to ? (to.x - m.x) * v : 0) - m.vx) * k; m.vz += ((to ? (to.z - m.z) * v : 0) - m.vz) * k; m.x += m.vx * dt; m.z += m.vz * dt
    if (!m.has) m.yaw += turn(m.yaw, Math.hypot(m.vx, m.vz) > 1 ? Math.atan2(-m.vx, -m.vz) : yawTo(m, b)) * (1 - Math.exp(-dt * 7))
  }
  /** 0 to 1 while the teammate hits the ball */
  get mateKicks() { const k = (this.#time - (this.mate.kicked ?? -9)) / 0.45; return k < 1 ? k : 0 }

  #fly(dt) {
    const b = this.ball, c = this.#curl
    if (c) { b.vx += c.x * dt; b.vz += c.z * dt; c.left -= dt; if (c.left <= 0) this.#curl = null }
    b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt
    if (b.y < R) { b.y = R; const hit = -b.vy; b.vy = hit > 1 ? hit * 0.55 : 0; if (hit > 2) this.on.bounce?.(hit) }
    const drag = Math.exp(-dt * (b.y <= R + 0.01 ? GROUND : AIR)); b.vx *= drag; b.vz *= drag; b.spin *= Math.exp(-dt * 0.5)
    if (this.#scored) { // the net holds it
      const soft = (axis, v, a, c) => { if (b[axis] < a || b[axis] > c) { if (!this.#netted && b[axis] < c) { this.#netted = true; this.on.net?.(Math.abs(b[v])) } b[axis] = clamp(b[axis], a, c); b[v] *= -0.1 } }
      soft('x', 'vx', -GOAL.x + R, GOAL.x - R); soft('z', 'vz', GOAL.z - GOAL.deep + R, GOAL.z - R); if (b.y > GOAL.y - R) { b.y = GOAL.y - R; b.vy = Math.min(0, b.vy) } return
    }
    const wall = (axis, v, a) => { if (Math.abs(b[axis]) > a - R) { b[axis] = Math.sign(b[axis]) * (a - R); const hit = Math.abs(b[v]); b[v] *= -0.5; this.#touched(); if (hit > 2) this.on.bounce?.(hit) } }
    wall('x', 'vx', FIELD.edgeX); wall('z', 'vz', FIELD.edgeZ)
    if (b.y < KEEPER.h + R) this.#bounceOff('x', 'z', this.keeper, KEEPER.r, 0.45, 'save')
    if (b.y < GOAL.y) for (const x of [-GOAL.x, GOAL.x]) this.#bounceOff('x', 'z', {x, z: GOAL.z}, POST, 0.7, 'post')
    if (Math.abs(b.x) < GOAL.x) this.#bounceOff('y', 'z', {y: GOAL.y, z: GOAL.z}, POST, 0.7, 'post')
  }
  #touched() { this.#curl = null }
  #bounceOff(u, w, at, r, spring, name) {
    const b = this.ball, du = b[u] - at[u], dw = b[w] - at[w], d = Math.hypot(du, dw); if (d >= r + R || d === 0) return
    const nu = du / d, nw = dw / d, into = b['v' + u] * nu + b['v' + w] * nw; this.#touched()
    b[u] = at[u] + nu * (r + R); b[w] = at[w] + nw * (r + R); if (into >= 0) return
    b['v' + u] -= (1 + spring) * into * nu; b['v' + w] -= (1 + spring) * into * nw; if (into < -2) this.on[name]?.()
  }
  #rules(dt) {
    const b = this.ball
    if (this.#scored) { this.#scored -= dt; if (this.#scored <= 0) { this.#scored = 0; this.newBall(); this.on.restart?.() } return }
    if (b.z < GOAL.z - R && b.z > GOAL.z - 0.8 && Math.abs(b.x) < GOAL.x && b.y < GOAL.y) { this.#scored = 3; this.#netted = false; this.goals += 1; this.hasBall = false; this.#touched(); this.on.goal?.(this.goals); return }
    const past = b.z < GOAL.z - 0.85; if (past && !this.#past && b.vz < -3 && Math.abs(b.x) < GOAL.x + 3.5) this.on.wide?.(); this.#past = past
    this.#lost = b.z < GOAL.z ? this.#lost + dt : 0; if (this.#lost > 1.5) this.newBall()
  }
  /** Brings the ball to the feet of the player, wherever it is, also from the teammate */
  fetch() {
    if (this.#scored) return false
    const p = this.player, f = ahead(p.yaw); this.#lost = 0; this.#free = 0; this.#touched(); this.mate.waits = this.mate.has = false
    Object.assign(this.ball, {x: clamp(p.x + f.x * AT_FEET, 0.5 - FIELD.edgeX, FIELD.edgeX - 0.5), y: 0.5, z: clamp(p.z + f.z * AT_FEET, GOAL.z + 0.5, FIELD.edgeZ - 0.5), vx: p.vx, vy: 0, vz: p.vz, spin: 0}); return true
  }
  get celebrating() { return this.#scored > 0 }
  newBall() { this.#lost = 0; this.#free = 0; this.#touched(); this.mate.waits = this.mate.has = false; Object.assign(this.ball, {x: (this.random() - 0.5) * 12, y: 3, z: -8 + this.random() * 12, vx: 0, vy: 0, vz: 0, spin: 0}) }
}
