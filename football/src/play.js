// The field, the player, a teammate, an opponent, two goalkeepers, and the ball, in metres and seconds; draws nothing. The goal
// of the opponents is at -z, and that of the player at +z; x goes to the right when looking at the first, and y up. A yaw of 0 looks at the goal, more to the left.
import {turn} from './sensors.js'

/** The official sizes, half of the width and of the length: x and z; the goal: half of its width, its height, and its depth; area: the depth of
 * the penalty area, around the posts when it is round; spot: from the goal to the penalty spot; circle: the radius in the middle; apart: how far
 * the others stay from a free kick. How it is played there: back: how far behind a penalty the others wait; shoots: from where a bot shoots, and
 * close: where a look between the posts is always a shot; pass and aims: the longest pass and shot; wide and front: where the teammate runs,
 * from the player; keeper and dive: how fast the goalkeepers are */
export const FIELDS = {
  futsal: {x: 10, z: 20, goal: {x: 1.5, y: 2, deep: 1}, area: 6, round: true, spot: 6, circle: 3, apart: 5, back: 4, shoots: 9, close: 8, pass: 17, aims: 18, wide: 4.6, front: 5, keeper: 1.1, dive: 2.4},
  football: {x: 34, z: 52.5, goal: {x: 3.66, y: 2.44, deep: 2}, area: 16.5, round: false, spot: 11, circle: 9.15, apart: 9.15, back: 7, shoots: 16, close: 14, pass: 32, aims: 32, wide: 9, front: 10, keeper: 2.6, dive: 5},
}
/** The field that is played on, with the snow around it up to the edges, and its goals */
export const FIELD = {}, GOAL = {}, R = 0.2, EYES = 1.45
export function useField(f) { Object.assign(FIELD, f, {edgeX: f.x + 2.5, edgeZ: f.z + 2.5}); Object.assign(GOAL, f.goal, {z: -f.z}) }
useField(FIELDS.futsal)
const KEEPER = {r: 0.5, h: 1.5}, POST = 0.07, SPEED = 6.5, SIDE = 3.2, BACKWARDS = 0.65, REACH = 2.5, AT_FEET = 1.75 // so far ahead that the player sees it
const MATE = {speed: 4.6, near: 2.5, look: 0.19, takes: 1.3}, AIR = 0.12, GROUND = 0.9 // how much speed the ball loses in a second
const CURL = 0.5 // the furthest the spin carries the ball aside, as a part of its way
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const ahead = yaw => ({x: -Math.sin(yaw), z: -Math.cos(yaw)})
const yawTo = (from, to) => Math.atan2(from.x - to.x, from.z - to.z)

// The opponent: how fast they run, without the ball and with it, from how near they take it, and from how near the player can tackle them
const FOE = {speed: 4.6, runs: 3.2, takes: 1.1, reach: 2.4}, MEMORY = 0.5
/** A tackle from within 60 degrees of straight behind is a foul */
export const fromBehind = (who, yaw, tackler) => Math.abs(turn(yaw + Math.PI, yawTo(who, tackler))) < Math.PI / 3
/** In the penalty area of the goal at the end: -1 the opponents', 1 the player's */
export const inArea = (p, end = -1) => { const deep = FIELD.z - p.z * end, aside = Math.max(0, Math.abs(p.x) - GOAL.x); return FIELD.round ? Math.hypot(deep, aside) < FIELD.area : deep < FIELD.area && aside < FIELD.area }
/** Where somebody faced half a second ago: nobody wins a foul by turning their back at the last moment */
const memory = () => { const seen = []; return (time, yaw) => { seen.push([time, yaw]); while (seen.length > 1 && seen[1][0] <= time - MEMORY) seen.shift(); return seen[0][1] } }

/** How fast to run for the steps a second, each of so many metres: in proportion, with no top; 1 is SPEED */
export const pace = (cadence, stride) => cadence * stride / SPEED
/** What jogging does: ahead, or back, with left or right added by leaning; no faster aslant than straight */
export function course(run, lean, back) {
  const n = Math.hypot(1, lean); return {run: (back ? -1 : 1) * run / n, side: run * lean / n * (back ? BACKWARDS : 1) * SPEED / SIDE}
}
export class Play {
  player = {x: 0, z: 1, vx: 0, vz: 0, yaw: 0}; ball = {x: 0, y: R, z: -3, vx: 0, vy: 0, vz: 0, spin: 0}; keeper = {x: 0, z: GOAL.z + 0.7, plays: true}; guard = {x: 0, z: -GOAL.z - 0.7, plays: true}
  mate = {x: -5, z: -5, vx: 0, vz: 0, yaw: 0, plays: true, has: false, waits: false, side: -1}
  foe = {x: 4, z: -8, vx: 0, vz: 0, yaw: 0, faced: 0, plays: false, has: false, plan: null, wind: 0, calm: 0, stun: 0, rest: 3, cool: 0}
  /** A free kick or a penalty: {kind, to: 'us' or 'them', wait: until the whistle is over, left: seconds to take it, spot, kicked} */
  set = null
  #recall = memory(); #recallFoe = memory(); #dive = null
  goals = 0; against = 0; shots = 0; passes = 0; hasBall = false
  #scored = 0; #end = -1; #free = 0; #lost = 0; #curl = null; #held = 0; #time = 0; #netted = false; #past = false; #burden = 0
  /** The speeds of the weakest and of the strongest shot, in m/s, and how far a strong one may miss, in radians; carry: how much slower the player is with the ball; rear: how often the opponent tackles from behind; foe and keeper: how fast the opponent and the goalkeepers are, 1 as usual */
  constructor(on = {}, random = Math.random, speeds = {weak: 5.5, strong: 26, scatter: 0, carry: 0.15, rear: 0.4}) { this.on = on; this.random = random; this.speeds = speeds }

  /** Who is on the field besides the player */
  cast({mate = true, keeper = true, foe = true}) {
    Object.assign(this.mate, {plays: mate, has: this.mate.has && mate, waits: this.mate.waits && mate}); this.keeper.plays = this.guard.plays = keeper; Object.assign(this.foe, {plays: foe, has: this.foe.has && foe})
    if (!foe && this.set?.to === 'them') this.set = null
  }
  /** One step of time: run below 0 is backwards, and 1 is SPEED, not the most; side to the left or to the right, and where the player looks */
  tick(dt, {run = 0, side = 0, yaw = 0}) {
    const p = this.player, f = ahead(yaw), k = 1 - Math.exp(-dt * 7); p.yaw = yaw; if (run < 0) run *= BACKWARDS; this.#time += dt; p.faced = this.#recall(this.#time, yaw)
    if (this.set) { this.#setPiece(dt); if (this.set?.to === 'us' && !this.set.kicked) run = side = 0 }
    this.#burden += ((this.hasBall ? 1 : 0) - this.#burden) * (1 - Math.exp(-dt * 5)); const free = 1 - (this.speeds.carry ?? 0) * this.#burden; run *= free; side *= free // little by little, in about half a second
    p.vx += (f.x * run * SPEED - f.z * side * SIDE - p.vx) * k; p.vz += (f.z * run * SPEED + f.x * side * SIDE - p.vz) * k
    p.x = clamp(p.x + p.vx * dt, -FIELD.edgeX + 0.6, FIELD.edgeX - 0.6); p.z = clamp(p.z + p.vz * dt, 0.4 - FIELD.z, FIELD.z - 0.4)
    for (const [k, end] of [[this.keeper, -1], [this.guard, 1]]) { // each goes along with the ball, and in a penalty dives
      const dives = this.#dive?.end === end, reach = GOAL.x - 0.6, pace = (dives ? FIELD.dive : FIELD.keeper) * (this.speeds.keeper ?? 1) * dt; k.x += clamp(clamp(dives ? this.#dive.x : this.ball.x, -reach, reach) - k.x, -pace, pace)
    }
    this.#free = Math.max(0, this.#free - dt)
    this.#dribble(f, dt); this.#help(dt); this.#oppose(dt); this.#fly(dt); this.#rules(dt)
  }
  distance() { return far(this.ball, this.player) }
  /** The ball stays lightly at the feet, and is lost by a quick turn */
  #dribble(f, dt) {
    const {player: p, ball: b} = this
    this.hasBall = !this.#scored && !this.#free && !this.mate.has && !this.foe.has && !this.set && b.y < 0.6 && this.distance() < (this.hasBall ? 2.5 : 1.9)
    if (this.hasBall) { this.mate.waits = false; this.#carry(p, f, AT_FEET, dt) }
  }
  #carry(who, f, at, dt) {
    const b = this.ball, k = 1 - Math.exp(-dt * 12); this.#curl = null; b.spin = 0
    b.vx += (who.vx + (who.x + f.x * at - b.x) * 6 - b.vx) * k; b.vz += (who.vz + (who.z + f.z * at - b.z) * 6 - b.vz) * k
  }

  // What a hit does
  get canHit() { return !this.#scored && !this.mate.has && !this.foe.has && (!this.set || this.set.to === 'us' && !this.set.wait && !this.set.kicked) && this.distance() <= REACH && this.ball.y <= 1.4 }
  /** A look at the teammate means a pass; but close to the goal, a look between its posts is a shot */
  passing(yaw) {
    const {player: p, mate: m} = this, d = far(p, m)
    if (!m.plays || m.has || this.set?.kind === 'penalty' || d < MATE.near || d > FIELD.pass || Math.abs(turn(yaw, yawTo(p, m))) > MATE.look) return false
    const [left, right] = [-GOAL.x, GOAL.x].map(x => yawTo(p, {x, z: GOAL.z}))
    return !(p.z - GOAL.z < FIELD.close && turn(left, yaw) <= 0 && turn(right, yaw) >= 0)
  }
  /** Where a shot goes: as far to the side and as high as the player looks */
  target(yaw, pitch) {
    const b = this.ball, w = ahead(this.aim(yaw)), dz = b.z - GOAL.z, d = w.z < -0.2 && dz > 0.5 ? Math.min(dz / -w.z, FIELD.aims) : 10, x = b.x + w.x * d, z = b.z + w.z * d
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
    if (this.foe.has) return this.#tackle(yaw)
    if (!this.canHit) { this.on.miss?.(); return false }
    this.#free = 0.6; this.hasBall = false
    if (this.set?.kind === 'penalty') { // the goalkeeper guesses, and is right now and then
      this.set.kicked = true; this.set.left = 1.6; this.#dive = {end: -1, x: this.random() < 0.35 ? this.target(yaw, pitch).x : (this.random() - 0.5) * 1.6 * GOAL.x}
    } else this.set = null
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

  /** The player takes the ball from the opponent: a push close to them, while looking at them */
  #tackle(yaw) {
    const {player: p, foe: o, ball: b} = this
    if (o.calm || far(p, o) > FOE.reach || Math.abs(turn(yaw, yawTo(p, o))) > 1.2) { this.on.miss?.(); return false }
    if (fromBehind(o, o.faced, p)) { this.#foul('us'); return true }
    const d = far(b, p) || 1; o.has = false; o.stun = 1.3; this.#free = 0.1; Object.assign(b, {vx: (p.x - b.x) / d * 3.5, vz: (p.z - b.z) / d * 3.5}); this.on.tackle?.({by: 'us'}); return true
  }
  /** The end of a tackle of the opponent */
  #robbed() {
    const {player: p, foe: o, ball: b} = this; o.plan = null
    if (!this.hasBall || Math.min(far(o, p), far(o, b) + 0.6) > 2.4) { o.cool = 1; return }
    o.cool = 3.5; if (fromBehind(p, p.faced, o)) return this.#foul('them')
    const d = far(o, p) || 1; this.hasBall = false; this.#free = 1; Object.assign(b, {vx: (o.x - p.x) / d * 3.5, vz: (o.z - p.z) / d * 3.5}); this.on.tackle?.({by: 'them'})
  }
  #foul(by) {
    const penalty = by === 'them' ? inArea(this.player) : inArea(this.foe, 1); this.on.foul?.({by, penalty})
    this.give(penalty ? 'penalty' : 'free', by === 'them' ? 'us' : 'them', by === 'them' ? this.player : this.foe)
  }
  /** Stops the game for a free kick or a penalty, and puts everybody in their places */
  give(kind, to, at = this.ball) {
    if (this.#scored) return false
    const {player: p, foe: o, mate: m, ball: b} = this, spot = kind === 'penalty' ? {x: 0, z: (to === 'us' ? -1 : 1) * (FIELD.z - FIELD.spot)} : {x: clamp(at.x, 0.5 - FIELD.x, FIELD.x - 0.5), z: clamp(at.z, 2.5 - FIELD.z, FIELD.z - 2.5)}
    const d = Math.hypot(spot.x, spot.z - GOAL.z), u = {x: spot.x / d, z: (spot.z - GOAL.z) / d}, still = {vx: 0, vz: 0} // u: from the goal to the ball
    this.#touched(); this.#lost = 0; this.#dive = null; o.has = m.has = m.waits = this.hasBall = false; o.wind = o.stun = 0; o.plan = null; this.set = {kind, to, wait: 1.6, left: 10, spot, kicked: false}
    Object.assign(b, {...spot, y: R, vy: 0, spin: 0, ...still})
    if (to === 'us') {
      Object.assign(p, {x: clamp(spot.x + u.x * AT_FEET, 0.6 - FIELD.edgeX, FIELD.edgeX - 0.6), z: spot.z + u.z * AT_FEET, ...still})
      if (kind === 'penalty') { Object.assign(o, {x: 3.5, z: spot.z + FIELD.back, ...still}); Object.assign(m, {x: -3.5, z: spot.z + FIELD.back, ...still}) } else Object.assign(o, {x: spot.x - u.x * FIELD.apart, z: Math.max(GOAL.z + 1.2, spot.z - u.z * FIELD.apart), ...still})
    } else {
      Object.assign(o, {x: spot.x - u.x * 0.9, z: spot.z - u.z * 0.9, yaw: yawTo({x: 0, z: GOAL.z}, spot), goal: null, ...still}); const near = far(p, spot)
      if (kind === 'penalty') { Object.assign(p, {x: 3.5, z: spot.z - FIELD.back, ...still}); Object.assign(m, {x: -3.5, z: spot.z - FIELD.back, ...still}); return true }
      const apart = FIELD.apart; if (near < apart) { const v = near > 0.1 ? {x: (p.x - spot.x) / near, z: (p.z - spot.z) / near} : u; Object.assign(p, {x: spot.x + v.x * apart, z: spot.z + v.z * apart, ...still}); if (Math.abs(p.x) > FIELD.edgeX - 0.6) p.x = spot.x - v.x * apart; if (Math.abs(p.z) > FIELD.z - 0.4) p.z = spot.z - v.z * apart }
    }
    return true
  }
  #setPiece(dt) {
    const s = this.set; if (!s.kicked) Object.assign(this.ball, {...s.spot, y: R, vx: 0, vy: 0, vz: 0})
    if (s.wait) { s.wait = Math.max(0, s.wait - dt); return }
    if (s.to === 'them' && s.kind === 'penalty') { // the opponent shoots, and the goalkeeper of the player guesses
      if (!s.kicked) { const x = this.#strike(this.foe, 1, 0.65); s.kicked = true; s.left = 1.6; this.#dive = {end: 1, x: this.random() < 0.35 ? x : (this.random() - 0.5) * 1.6 * GOAL.x} }
      s.left -= dt; if (s.left <= 0) { this.set = this.#dive = null; this.foe.rest = 1.5 } return
    }
    if (s.to === 'them') { Object.assign(this.foe, {has: true, calm: 1.2}); this.set = null; return }
    s.left -= dt; if (s.left <= 0) { this.set = this.#dive = null; this.foe.rest = 1.5 } // nobody waits forever
  }
  /** A shot of a bot at the goal at the end, sometimes past it, and in a penalty to one side; says where it goes */
  #strike(who, end, aside = 0) {
    const r = (this.random() - 0.5) * 2, x = aside ? (Math.sign(r) * aside + r * (1.1 - aside)) * (GOAL.x - POST - R) : r * (GOAL.x + 0.4); who.has = false; who.kicked = this.#time; this.#free = 0.6
    this.#launch({x, y: 0.4 + this.random() * (GOAL.y - 0.5), z: end * FIELD.z}, 17, 0); this.on.kick?.(0.5); return x
  }
  /** The opponent: goes for a loose ball, runs with it to the goal of the player, and shoots, and tackles the player, now and then from behind */
  #oppose(dt) {
    const {foe: o, player: p, ball: b, mate: m, set: s} = this; if (!o.plays) return
    for (const n of ['calm', 'stun', 'rest', 'cool']) o[n] = Math.max(0, o[n] - dt)
    o.faced = this.#recallFoe(this.#time, o.yaw); if (!this.hasBall) { o.plan = null; o.wind = 0 }
    let to = null, quick = this.speeds.foe ?? 1, speed = FOE.speed * quick; const f = ahead(p.yaw)
    if (this.#scored) o.has = false
    else if (s) to = s.to === 'them' ? null : s.kind === 'penalty' ? {x: 3.5, z: s.spot.z + FIELD.back} : {x: o.x, z: o.z}
    else if (o.has) {
      if (!o.goal || far(o, o.goal) < 1.5) o.goal = {x: (this.random() - 0.5) * FIELD.x, z: Math.min(FIELD.z - 3, o.z + 4 + this.random() * 6)} // not straight
      if (!o.calm && far(o, {x: 0, z: FIELD.z}) < FIELD.shoots && Math.abs(turn(o.yaw, yawTo(o, {x: 0, z: FIELD.z}))) < 1) { this.#strike(o, 1); o.rest = 1; o.goal = null; return }
      let want = yawTo(o, o.goal); const off = turn(want, yawTo(o, p)); if (far(o, p) < 4.5 && Math.abs(off) < 1) want -= (Math.sign(off) || 1) * 0.8 // round the player
      o.yaw += clamp(turn(o.yaw, want), -2.2 * dt, 2.2 * dt); const w = ahead(o.yaw), k = 1 - Math.exp(-dt * 6); o.vx += (w.x * FOE.runs * quick - o.vx) * k; o.vz += (w.z * FOE.runs * quick - o.vz) * k; this.#carry(o, w, 0.9, dt)
    } else if (o.stun || o.rest) to = null
    else if (this.hasBall) {
      o.plan ??= this.random() < (this.speeds.rear ?? 0) ? 'rear' : 'front'; const rear = o.plan === 'rear', close = rear ? far(o, p) < 1.5 : far(o, b) < 1.2 || far(o, p) < 1.7
      to = o.cool ? {x: p.x + f.x * 5, z: p.z + f.z * 5} : rear ? {x: p.x - f.x * 0.9, z: p.z - f.z * 0.9} : {x: p.x + f.x * 2.4, z: p.z + f.z * 2.4}
      if (o.wind) { o.wind = Math.max(0, o.wind - dt); if (!o.wind) this.#robbed() } else if (!o.cool && close && fromBehind(p, p.yaw, o) === rear) { o.wind = 0.35; o.kicked = this.#time }
    } else if (m.has) { const d = Math.hypot(p.x, p.z - GOAL.z) || 1; to = {x: p.x - p.x / d * 3, z: p.z - (p.z - GOAL.z) / d * 3} } // stays close to the player
    else {
      to = {x: b.x + b.vx * 0.3, z: b.z + b.vz * 0.3}
      if (far(o, b) < FOE.takes && b.y < 1 && Math.hypot(b.vx, b.vz) < 6) { Object.assign(o, {has: true, calm: 0.6, goal: null}); m.waits = false; this.#curl = null; this.on.bounce?.(4) }
    }
    if (!o.has) {
      const d = to ? far(to, o) : 0, k = 1 - Math.exp(-dt * 6), v = d > 0.2 ? Math.min(speed, d * 4) / d : 0
      o.vx += ((to ? (to.x - o.x) * v : 0) - o.vx) * k; o.vz += ((to ? (to.z - o.z) * v : 0) - o.vz) * k
      o.yaw += turn(o.yaw, Math.hypot(o.vx, o.vz) > 1 ? Math.atan2(-o.vx, -o.vz) : yawTo(o, b)) * (1 - Math.exp(-dt * 7))
    }
    o.x += o.vx * dt; o.z += o.vz * dt; const d = far(o, p); if (d < 0.8 && d > 0.01) { o.x = p.x + (o.x - p.x) / d * 0.8; o.z = p.z + (o.z - p.z) / d * 0.8 } // nobody runs through the player
    o.x = clamp(o.x, 0.6 - FIELD.edgeX, FIELD.edgeX - 0.6); o.z = clamp(o.z, 0.6 - FIELD.z, FIELD.z - 0.6)
  }
  /** 0 to 1 while the opponent tackles */
  get foeKicks() { const k = (this.#time - (this.foe.kicked ?? -9)) / 0.45; return k < 1 ? k : 0 }

  /** The teammate: runs into free space, stops a pass, and gives it back, or shoots */
  #help(dt) {
    const {mate: m, player: p, ball: b} = this; if (!m.plays) return; let to = null, speed = MATE.speed
    if (this.#scored) { m.has = m.waits = false } else if (m.has) {
      this.#held += dt; const goal = {x: 0, z: GOAL.z}, good = far(p, goal) < FIELD.shoots + 3.5 && far(p, m) > 3, shoots = !good && far(m, goal) < FIELD.shoots + 0.5
      m.yaw += turn(m.yaw, yawTo(m, shoots ? goal : p)) * (1 - Math.exp(-dt * 6)); this.#carry(m, ahead(m.yaw), 0.7, dt)
      if (this.#held > (good ? 0.9 : 2.2)) {
        m.has = false; m.kicked = this.#time; this.#free = shoots ? 0.6 : 0.15
        if (shoots) { this.#launch({x: (this.keeper.x > 0 ? -1 : 1) * (GOAL.x - 0.5), y: 0.5 + this.random(), z: GOAL.z}, 17, 0); this.on.kick?.(0.5) } else { this.#pass(p, 0); this.on.pass?.() }
      }
    } else {
      const slow = Math.hypot(b.vx, b.vz) < 3, d = far(b, m)
      if (this.set?.kind === 'penalty') to = {x: -3.5, z: this.set.spot.z + (this.set.to === 'us' ? 1 : -1) * FIELD.back}
      else if (b.y < 1.2 && !this.hasBall && !this.foe.has && !this.set && d < MATE.takes && (m.waits || slow) && this.distance() > 1.9) { m.has = true; m.waits = false; this.#held = 0; this.#curl = null; this.on.bounce?.(4) }
      else if (m.waits && d < 14 && !slow) { const s = Math.hypot(b.vx, b.vz), t = clamp(((m.x - b.x) * b.vx + (m.z - b.z) * b.vz) / (s * s), 0, 2); to = {x: b.x + b.vx * t, z: b.z + b.vz * t}; speed = 5.5 } // to where the ball comes by
      else if (m.waits) to = b
      else { if (p.x * m.side > 2) m.side *= -1; to = {x: m.side * FIELD.wide, z: clamp(p.z - FIELD.front, GOAL.z + 4.5, FIELD.z - 8)} }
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
      soft('x', 'vx', -GOAL.x + R, GOAL.x - R); this.#end < 0 ? soft('z', 'vz', GOAL.z - GOAL.deep + R, GOAL.z - R) : soft('z', 'vz', FIELD.z + R, FIELD.z + GOAL.deep - R); if (b.y > GOAL.y - R) { b.y = GOAL.y - R; b.vy = Math.min(0, b.vy) } return
    }
    const wall = (axis, v, a) => { if (Math.abs(b[axis]) > a - R) { b[axis] = Math.sign(b[axis]) * (a - R); const hit = Math.abs(b[v]); b[v] *= -0.5; this.#touched(); if (hit > 2) this.on.bounce?.(hit) } }
    wall('x', 'vx', FIELD.edgeX); wall('z', 'vz', FIELD.edgeZ)
    for (const k of [this.keeper, this.guard]) {
      const z = k === this.keeper ? GOAL.z : FIELD.z; if (k.plays && b.y < KEEPER.h + R) this.#bounceOff('x', 'z', k, KEEPER.r, 0.45, 'save')
      if (b.y < GOAL.y) for (const x of [-GOAL.x, GOAL.x]) this.#bounceOff('x', 'z', {x, z}, POST, 0.7, 'post')
      if (Math.abs(b.x) < GOAL.x) this.#bounceOff('y', 'z', {y: GOAL.y, z}, POST, 0.7, 'post')
    }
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
    if (this.#scored) { this.#scored -= dt; if (this.#scored <= 0) { this.#scored = 0; this.#kickOff(this.#end < 0 && this.foe.plays ? 'them' : 'us'); this.on.restart?.() } return }
    const end = b.z < 0 ? -1 : 1, out = b.z * end - FIELD.z // how far over the line of the goal at that end
    if (out > R && out < 0.8 && b.vz * end > 0 && Math.abs(b.x) < GOAL.x && b.y < GOAL.y) {
      this.#scored = 3; this.#end = end; this.#netted = false; this.hasBall = this.foe.has = this.mate.has = false; this.#touched()
      if (end < 0) { this.goals += 1; this.on.goal?.(this.goals) } else { this.against += 1; this.on.conceded?.(this.against) } return
    }
    const past = out > 0.85; if (past && !this.#past && b.vz * end > 3 && Math.abs(b.x) < GOAL.x + 3.5) this.on.wide?.(); this.#past = past
    this.#lost = out > 0 ? this.#lost + dt : 0; if (this.#lost > 1.5) this.newBall()
  }
  /** Brings the ball to the feet of the player, wherever it is, also from the teammate */
  fetch() {
    if (this.#scored) return false
    const p = this.player, f = ahead(p.yaw); this.#lost = 0; this.#free = 0; this.#clear(); this.foe.rest = 1.5
    Object.assign(this.ball, {x: clamp(p.x + f.x * AT_FEET, 0.5 - FIELD.edgeX, FIELD.edgeX - 0.5), y: 0.5, z: clamp(p.z + f.z * AT_FEET, 0.5 - FIELD.z, FIELD.z - 0.5), vx: p.vx, vy: 0, vz: p.vz, spin: 0}); return true
  }
  /** After a goal of the player's team */
  get celebrating() { return this.#scored > 0 && this.#end < 0 }
  /** After a goal, whoever scored */
  get stopped() { return this.#scored > 0 }
  #clear() { this.#touched(); this.#dive = this.set = null; this.mate.waits = this.mate.has = this.foe.has = false }
  newBall() { this.#lost = 0; this.#free = 0; this.#clear(); this.foe.rest = 2; // falls down not far from the player, towards the middle
    const {player: p} = this, a = Math.atan2(-p.x, -p.z) + (this.random() - 0.5) * 2, d = 4 + this.random() * 4; Object.assign(this.ball, {x: clamp(p.x + Math.sin(a) * d, 1 - FIELD.x, FIELD.x - 1), y: 3, z: clamp(p.z + Math.cos(a) * d, 3 - FIELD.z, FIELD.z - 3), vx: 0, vy: 0, vz: 0, spin: 0}) }
  /** After a goal: the ball in the middle, for those who let it in, and everybody in their own half */
  #kickOff(to) {
    this.#lost = this.#free = 0; this.#clear(); const still = {vx: 0, vz: 0}, us = to === 'us'; Object.assign(this.ball, {x: 0, y: R, z: 0, vy: 0, spin: 0, ...still})
    Object.assign(this.player, {x: 0, z: us ? AT_FEET : FIELD.circle + 1, ...still}); Object.assign(this.mate, {x: -FIELD.wide, z: 2.5, ...still}); Object.assign(this.foe, {x: us ? 2 : 0, z: us ? -FIELD.circle - 1 : -0.9, yaw: Math.PI, goal: null, rest: us ? 1.5 : 0, has: !us, calm: us ? 0 : 1.2, ...still})
  }
}
