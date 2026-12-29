// Turns what the sensors of a phone say into what a player does: looks, runs, steps aside, and pushes.
// Nothing here touches the page, so that it is tested with made-up signals. Times are in ms, angles in radians.
const RAD = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/** What a step must reach, in m/s² upwards; a player makes them more sensitive by a number over 1 */
export const LIMITS = {step: 1.1}
/** The usual comfortable jog, in steps a second; what is measured is kept within the limits */
export const PACE = 2.4, PACES = [1.6, 3.4]

/** How fast to run, for a jog compared with the comfortable one: 1 is 6.5 m/s, and a comfortable jog 0.75 of it.
 * There is no top, but beyond a jog a quarter faster than the comfortable one each step adds less */
export function speedOf(ratio) {
  const straight = 0.754 + 0.985 * (ratio - 1), more = straight - 1, room = 0.262
  return more > 0 ? 1 + room * (1 - Math.exp(-more / room)) : Math.max(0.3, straight)
}
/** The comfortable jog of a player, from how the phone went up and down, [time, acceleration] each: how many steps a second, and
 * what a step must reach, less for those who step lightly. Null when there is no steady jog in it */
export function measure(signal) {
  const tops = []; let top = null // the highest point each time the phone goes up
  for (const [t, v] of signal) { if (v > 0) { if (!top || v > top.v) top = {t, v} } else if (top) { tops.push(top); top = null } }
  const middle = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]
  const high = [...tops].sort((a, b) => b.v - a.v), typical = high[Math.min(high.length - 1, 5)]?.v ?? 0 // not by one hard shake
  if (typical < 0.8) return null // a trembling hand
  const limit = Math.min(LIMITS.step, Math.max(0.5, typical * 0.4)), steps = []
  for (const s of tops) if (s.v >= limit && !(s.t - steps.at(-1) < 240)) steps.push(s.t)
  const gaps = steps.slice(1).map((t, i) => t - steps[i]), gap = middle(gaps)
  if (gaps.length < 6 || gaps.filter(g => Math.abs(g - gap) < gap * 0.25).length < gaps.length * 0.7) return null
  return {pace: Math.min(PACES[1], Math.max(PACES[0], Math.round(100000 / gap) / 100)), limit: Math.round(limit * 100) / 100}
}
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
  const flat = Math.hypot(z[0], z[1]) || 1, ahead = [-z[0] / flat, -z[1] / flat, 0]
  return {yaw: Math.atan2(z[0], -z[1]), pitch: Math.asin(clamp(-z[2], -1, 1)), roll: Math.atan2(right, top),
    up: [x[2], y[2], z[2]], ahead: [dot(x, ahead), dot(y, ahead), dot(z, ahead)]}
}

export class Motion {
  steps = 0; pushes = 0; vertical = 0; forward = 0; peak = 0
  #at = null; #last = null; #low = null; #armed = true; #times = []; #pushing = null; #quietUntil = 0; #side = 0
  /** What a step must reach, and the comfortable jog in steps a second, as measured for this player */
  limit = LIMITS.step; pace = PACE
  /** from and full: the acceleration, in m/s², that makes a push, and that makes the strongest one.
   * onPush(strength from 0 to 1) */
  constructor({onPush = () => {}, step = 1, from = 5, full = 28} = {}) { Object.assign(this, {onPush, step, from, full}) }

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
    this.#findPush(t); this.#findStep(t); if (!this.busy(t)) this.#side = this.#lean()
  }
  #findPush(t) {
    const limit = this.from
    if (this.#pushing) {
      const p = this.#pushing; p.peak = Math.max(p.peak, this.forward)
      if (this.forward > p.peak * 0.6 && t - p.from < 120) return
      this.#pushing = null; this.pushes += 1; this.peak = p.peak
      this.onPush(clamp((p.peak - limit) / Math.max(1, this.full - limit), 0, 1)); return
    }
    // A heavy step is felt mostly up and down, a push mostly ahead
    if (t < this.#quietUntil || this.forward < limit || this.forward < Math.abs(this.vertical) * 1.2) return
    this.#pushing = {from: t, peak: this.forward}; this.#quietUntil = t + 700
  }
  /** While the arm pushes, and shortly after */
  busy(t) { return this.#pushing !== null || t < this.#quietUntil - 300 }
  #findStep(t) {
    if (this.vertical < 0) this.#armed = true
    if (!this.#armed || this.vertical < this.limit / this.step || this.busy(t)) return
    const last = this.#times.at(-1)
    if (last !== undefined && t - last < 240) return
    this.#armed = false; this.steps += 1
    if (last !== undefined && t - last > 900) this.#times = []
    this.#times = [...this.#times, t].slice(-4)
  }
  /** Steps a second, 0 when the player stands; one step alone is not a run */
  cadence(t) {
    const l = this.#times; if (l.length < 2) return 0
    const gap = (l.at(-1) - l[0]) / (l.length - 1), pause = this.busy(t) ? 900 : clamp(gap * 1.7, 450, 900)
    return t - l.at(-1) > pause ? 0 : 1000 / gap
  }
  /** How fast to run: 0 when the player stands, and over 1 in a sprint, see speedOf */
  run(t) { const c = this.cadence(t); return c ? speedOf(c / this.pace) : 0 }
  /** How far the phone leans: -1 to the left, 1 to the right */
  side() { return this.#side } // kept during a push, which shakes the phone
  #lean() { const lean = -(this.#at?.roll ?? 0); return Math.sign(lean) * clamp((Math.abs(lean) - LEAN.from) / (LEAN.full - LEAN.from), 0, 1) }
}
