// The field, the player, the goalkeeper, and the ball, in metres and seconds; draws nothing. The goal is at -z,
// x goes to the right when looking at it, and y up. A yaw of 0 looks at the goal, more to the left.
import {turn} from './sensors.js'

export const FIELD = {x: 10, z: 15, edgeX: 12.5, edgeZ: 17.5}, GOAL = {x: 2.5, y: 2.2, z: -15, deep: 1.4}, R = 0.2
const KEEPER = {r: 0.5, h: 1.5, speed: 1.9, reach: 1.9}, POST = 0.07, SPEED = 6.5, SIDE = 3.2, REACH = 2.5, AT_FEET = 1.75 // so far ahead that the player sees it
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const ahead = yaw => ({x: -Math.sin(yaw), z: -Math.cos(yaw)})

export class Play {
  player = {x: 0, z: 1, vx: 0, vz: 0, yaw: 0}; ball = {x: 0, y: R, z: -3, vx: 0, vy: 0, vz: 0}; keeper = {x: 0, z: GOAL.z + 0.7}
  goals = 0; shots = 0; hasBall = false
  #scored = 0; #free = 0; #lost = 0
  constructor(on = {}, random = Math.random) { this.on = on; this.random = random }

  /** One step of time: run 0 to 1, side -1 to 1, and where the player looks */
  tick(dt, {run = 0, side = 0, yaw = 0}) {
    const p = this.player, f = ahead(yaw), k = 1 - Math.exp(-dt * 7); p.yaw = yaw
    p.vx += (f.x * run * SPEED - f.z * side * SIDE - p.vx) * k; p.vz += (f.z * run * SPEED + f.x * side * SIDE - p.vz) * k
    p.x = clamp(p.x + p.vx * dt, -FIELD.edgeX + 0.6, FIELD.edgeX - 0.6); p.z = clamp(p.z + p.vz * dt, GOAL.z + 0.4, FIELD.edgeZ - 0.6)
    this.keeper.x += clamp(clamp(this.ball.x, -KEEPER.reach, KEEPER.reach) - this.keeper.x, -KEEPER.speed * dt, KEEPER.speed * dt)
    this.#free = Math.max(0, this.#free - dt)
    this.#dribble(f, dt); this.#fly(dt); this.#rules(dt)
  }
  distance() { return Math.hypot(this.ball.x - this.player.x, this.ball.z - this.player.z) }
  /** The ball stays lightly at the feet, and is lost by a quick turn */
  #dribble(f, dt) {
    const {player: p, ball: b} = this
    this.hasBall = !this.#scored && !this.#free && b.y < 0.6 && this.distance() < (this.hasBall ? 2.5 : 1.9)
    if (!this.hasBall) return
    const k = 1 - Math.exp(-dt * 12)
    b.vx += (p.vx + (p.x + f.x * AT_FEET - b.x) * 6 - b.vx) * k; b.vz += (p.vz + (p.z + f.z * AT_FEET - b.z) * 6 - b.vz) * k
  }
  get canHit() { return !this.#scored && this.distance() <= REACH && this.ball.y <= 1.4 }
  /** Hits the ball where the player looks; false when it is too far */
  kick(power, yaw = this.player.yaw, lift = 0) {
    const b = this.ball
    if (!this.canHit) { this.on.miss?.(); return false }
    const way = ahead(this.aim(yaw)), speed = 9 + 16 * power
    Object.assign(b, {vx: way.x * speed, vz: way.z * speed, vy: clamp(1.2 + 4.6 * power + lift * 5, 0, 8)})
    this.#free = 0.6; this.hasBall = false; this.shots += 1; this.on.kick?.(power); return true
  }
  /** A look that nearly meets the goal is bent towards it */
  aim(yaw) {
    const b = this.ball, dz = b.z - GOAL.z; if (dz < 0.5) return yaw
    const inside = GOAL.x - 0.5, [left, right] = [-inside, inside].map(x => Math.atan2(b.x - x, dz))
    const off = turn(left, yaw) > 0 ? turn(yaw, left) : turn(right, yaw) < 0 ? turn(yaw, right) : 0
    return Math.abs(off) < 0.24 ? yaw + off * 0.75 : yaw
  }
  #fly(dt) {
    const b = this.ball
    b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt
    if (b.y < R) { b.y = R; const hit = -b.vy; b.vy = hit > 1 ? hit * 0.55 : 0; if (hit > 2) this.on.bounce?.(hit) }
    const drag = Math.exp(-dt * (b.y <= R + 0.01 ? 0.9 : 0.12)); b.vx *= drag; b.vz *= drag
    if (this.#scored) { // the net holds it
      const soft = (axis, v, a, c) => { if (b[axis] < a || b[axis] > c) { b[axis] = clamp(b[axis], a, c); b[v] *= -0.1 } }
      soft('x', 'vx', -GOAL.x + R, GOAL.x - R); soft('z', 'vz', GOAL.z - GOAL.deep + R, GOAL.z - R); if (b.y > GOAL.y - R) { b.y = GOAL.y - R; b.vy = Math.min(0, b.vy) } return
    }
    const wall = (axis, v, a) => { if (Math.abs(b[axis]) > a - R) { b[axis] = Math.sign(b[axis]) * (a - R); b[v] *= -0.5 } }
    wall('x', 'vx', FIELD.edgeX); wall('z', 'vz', FIELD.edgeZ)
    if (b.y < KEEPER.h + R) this.#bounceOff('x', 'z', this.keeper, KEEPER.r, 0.45, 'save')
    if (b.y < GOAL.y) for (const x of [-GOAL.x, GOAL.x]) this.#bounceOff('x', 'z', {x, z: GOAL.z}, POST, 0.7, 'post')
    if (Math.abs(b.x) < GOAL.x) this.#bounceOff('y', 'z', {y: GOAL.y, z: GOAL.z}, POST, 0.7, 'post')
  }
  #bounceOff(u, w, at, r, spring, name) {
    const b = this.ball, du = b[u] - at[u], dw = b[w] - at[w], d = Math.hypot(du, dw); if (d >= r + R || d === 0) return
    const nu = du / d, nw = dw / d, into = b['v' + u] * nu + b['v' + w] * nw
    b[u] = at[u] + nu * (r + R); b[w] = at[w] + nw * (r + R); if (into >= 0) return
    b['v' + u] -= (1 + spring) * into * nu; b['v' + w] -= (1 + spring) * into * nw; if (into < -2) this.on[name]?.()
  }
  #rules(dt) {
    const b = this.ball
    if (this.#scored) { this.#scored -= dt; if (this.#scored <= 0) { this.#scored = 0; this.newBall() } return }
    if (b.z < GOAL.z - R && b.z > GOAL.z - 0.8 && Math.abs(b.x) < GOAL.x && b.y < GOAL.y) { this.#scored = 3; this.goals += 1; this.hasBall = false; this.on.goal?.(this.goals); return }
    this.#lost = b.z < GOAL.z ? this.#lost + dt : 0; if (this.#lost > 1.5) this.newBall()
  }
  get celebrating() { return this.#scored > 0 }
  newBall() { this.#lost = 0; this.#free = 0; Object.assign(this.ball, {x: (this.random() - 0.5) * 12, y: 3, z: -8 + this.random() * 12, vx: 0, vy: 0, vz: 0}) }
}
