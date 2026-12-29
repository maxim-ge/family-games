// Turns what the sensors of a phone say into what a player does: looks, runs, steps aside, and pushes.
// Nothing here touches the page, so that it is tested with made-up signals. Times are in ms, angles in radians.
const RAD = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/** What a step must reach; a player makes them more sensitive by a number over 1 */
export const LIMITS = {step: 1.1}
const LEAN = {from: 12 * RAD, full: 32 * RAD}

/**
 * Where the back of the phone looks: yaw, more to the left; pitch, more up; roll, more to the left.
 * Also the directions up and ahead as the phone feels them, to split its movement into steps and pushes.
 */
export function attitude(alpha, beta, gamma, screen = 0) {
  const [a, b, g, s] = [alpha, beta, gamma, screen].map(x => x * RAD), {sin, cos} = Math
  // The axes of the phone over the ground: east, north, up
  const x = [cos(a) * cos(g) - sin(a) * sin(b) * sin(g), sin(a) * cos(g) + cos(a) * sin(b) * sin(g), -cos(b) * sin(g)]
  const y = [-sin(a) * cos(b), cos(a) * cos(b), sin(b)]
  const z = [cos(a) * sin(g) + sin(a) * sin(b) * cos(g), sin(a) * sin(g) - cos(a) * sin(b) * cos(g), cos(b) * cos(g)]
  const right = x[2] * cos(s) - y[2] * sin(s), top = x[2] * sin(s) + y[2] * cos(s)
  const flat = Math.hypot(z[0], z[1]) || 1, ahead = [-z[0] / flat, -z[1] / flat, 0], aside = [ahead[1], -ahead[0], 0]
  return {yaw: Math.atan2(z[0], -z[1]), pitch: Math.asin(clamp(-z[2], -1, 1)), roll: Math.atan2(right, top),
    up: [x[2], y[2], z[2]], ahead: [dot(x, ahead), dot(y, ahead), dot(z, ahead)], right: [dot(x, aside), dot(y, aside), dot(z, aside)]}
}

export class Motion {
  steps = 0; pushes = 0; vertical = 0; forward = 0; peak = 0
  #at = null; #last = null; #low = null; #armed = true; #times = []; #pushing = null; #quietUntil = 0; #side = 0; #trace = []
  /** from and full: the acceleration, in m/s², that makes a push, and that makes the strongest one.
   * onPush(strength from 0 to 1, {up, right}: where to, against straight ahead, however the phone is held) */
  constructor({onPush = () => {}, step = 1, wait = 1.3, from = 5, full = 28} = {}) { Object.assign(this, {onPush, step, wait, from, full}) }

  orientation(alpha, beta, gamma, screen) { this.#at = attitude(alpha, beta, gamma, screen); return this.#at }
  get attitude() { return this.#at }

  /** acceleration: without gravity, null where the phone cannot tell; withGravity: always */
  motion(acceleration, withGravity, t) {
    if (!this.#at || !withGravity) return
    const dt = this.#last === null ? 16 : clamp(t - this.#last, 1, 100); this.#last = t
    const k = 1 - Math.exp(-dt / 400)
    this.#low = this.#low ? this.#low.map((v, i) => v + (withGravity[i] - v) * k) : [...withGravity]
    const {up, ahead} = this.#at
    // An iPhone gives all of it with the opposite sign: gravity tells
    const sign = dot(this.#low, up) < 0 ? -1 : 1
    const a = (acceleration ?? withGravity.map((v, i) => v - this.#low[i])).map(v => v * sign)
    this.vertical += (dot(a, up) - this.vertical) * (1 - Math.exp(-dt / 35))
    this.forward += (dot(a, ahead) - this.forward) * (1 - Math.exp(-dt / 12))
    this.#trace.push({t, up: dot(a, up), ahead: dot(a, ahead), right: dot(a, this.#at.right), yaw: this.#at.yaw}); while (this.#trace[0].t < t - 1200) this.#trace.shift()
    this.#findPush(t); this.#findStep(t); if (!this.busy(t)) this.#side = this.#lean()
  }
  #findPush(t) {
    const limit = this.from
    if (this.#pushing) {
      const p = this.#pushing; p.peak = Math.max(p.peak, this.forward)
      if (this.forward > p.peak * 0.6 && t - p.from < 120) return
      this.#pushing = null; this.pushes += 1; this.peak = p.peak; const to = this.#direction(p.from, p.peak)
      this.onPush(clamp((p.peak - limit) / Math.max(1, this.full - limit), 0, 1), to); return
    }
    // A heavy step is felt mostly up and down, a push mostly ahead
    if (t < this.#quietUntil || this.forward < limit || this.forward < Math.abs(this.vertical) * 1.2) return
    this.#pushing = {from: t, peak: this.forward}; this.#quietUntil = t + 700
  }
  /** Where the push went: all of its acceleration together, from its beginning, over the ground as it was then, though the arm turns the phone */
  #direction(from, peak) {
    const l = this.#trace; let i = l.findIndex(x => x.t >= from); while (i > 0 && l[i - 1].ahead > peak * 0.15 && l[i - 1].t > from - 80) i--
    // On the run the phone goes up and down with each step, much like with the step before: that is taken away
    const gap = this.cadence(from) ? 1000 / this.cadence(from) : 0, shake = t => gap ? l.reduce((a, x) => Math.abs(x.t - t + gap) < Math.abs(a.t - t + gap) ? x : a).up : 0
    const {yaw} = l[i], sum = {up: 0, ahead: 0, right: 0}
    for (const x of l.slice(i)) { const d = turn(yaw, x.yaw), {sin, cos} = Math; sum.up += x.up - shake(x.t); sum.ahead += x.ahead * cos(d) + x.right * sin(d); sum.right += x.right * cos(d) - x.ahead * sin(d) }
    const flat = Math.max(1e-6, Math.hypot(sum.ahead, sum.right)), most = 60 * RAD
    return {up: clamp(Math.atan2(sum.up, flat), -most, most), right: clamp(Math.atan2(sum.right, Math.max(1e-6, sum.ahead)), -most, most)}
  }
  /** While the arm pushes, and shortly after */
  busy(t) { return this.#pushing !== null || t < this.#quietUntil - 300 }
  #findStep(t) {
    if (this.vertical < 0) this.#armed = true
    if (!this.#armed || this.vertical < LIMITS.step / this.step || this.busy(t)) return
    const last = this.#times.at(-1)
    if (last !== undefined && t - last < 240) return
    this.#armed = false; this.steps += 1
    if (last !== undefined && t - last > 900) this.#times = []
    this.#times = [...this.#times, t].slice(-4)
  }
  /** Whether the steps a second are of several steps, so that one quick step is not taken for a fast run */
  get steady() { return this.#times.length === 4 }
  /** Steps a second, 0 when the player stands; one step alone is not a run */
  cadence(t) {
    const l = this.#times; if (l.length < 2) return 0
    const gap = (l.at(-1) - l[0]) / (l.length - 1), pause = this.busy(t) ? 900 : clamp(gap * this.wait, 300, 900) // wait: how late the next step may be, in times between two steps
    return t - l.at(-1) > pause ? 0 : 1000 / gap
  }
  /** Forgets the run: it begins again after two steps */
  halt() { this.#times = [] }
  /** How far the phone leans: -1 to the left, 1 to the right */
  side() { return this.#side } // kept during a push, which shakes the phone
  #lean() { const lean = -(this.#at?.roll ?? 0); return Math.sign(lean) * clamp((Math.abs(lean) - LEAN.from) / (LEAN.full - LEAN.from), 0, 1) }
}
