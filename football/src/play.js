// The field, the player, the bots of both teams, two goalkeepers, and the ball, in metres and seconds; draws nothing. The goal
// of the opponents is at -z, and that of the player at +z; x goes to the right when looking at the first, and y up. A yaw of 0 looks at the goal, more to the left.
import {turn} from './sensors.js'

/** The official sizes, half of the width and of the length: x and z; the goal: half of its width, its height, and its depth; area: the depth of
 * the penalty area, around the posts when it is round; spot: from the goal to the penalty spot; circle: the radius in the middle; apart: how far
 * the others stay from a free kick. How it is played there: back: how far behind a penalty the others wait; shoots: from where a bot shoots, and
 * close: where a look between the posts is always a shot; pass and aims: the longest pass and shot; wide and front: where a teammate runs,
 * from the ball; keeper and dive: how fast the goalkeepers are */
export const FIELDS = {
  futsal: {x: 10, z: 20, goal: {x: 1.5, y: 2, deep: 1}, area: 6, round: true, spot: 6, circle: 3, apart: 5, back: 4, shoots: 9, close: 8, pass: 17, aims: 18, wide: 4.6, front: 5, keeper: 1.1, dive: 2.4},
  football: {x: 34, z: 52.5, goal: {x: 3.66, y: 2.44, deep: 2}, area: 16.5, round: false, spot: 11, circle: 9.15, apart: 9.15, back: 7, shoots: 16, close: 14, pass: 32, aims: 32, wide: 9, front: 10, keeper: 2.6, dive: 5},
}
/** The field that is played on, with the snow around it up to the edges, and its goals */
export const FIELD = {}, GOAL = {}, R = 0.2, EYES = 1.45
export function useField(f) { Object.assign(FIELD, f, {edgeX: f.x + 2.5, edgeZ: f.z + 2.5}); Object.assign(GOAL, f.goal, {z: -f.z}) }
useField(FIELDS.futsal)
const KEEPER = {r: 0.5, h: 1.5}, POST = 0.07, SPEED = 6.5, SIDE = 3.2, BACKWARDS = 0.65, REACH = 2.5, AT_FEET = 1.75 // so far ahead that the player sees it
const BOT = {speed: 4.6, runs: 3.2, takes: 1.2, near: 2.5, look: 0.19}, AIR = 0.12, GROUND = 0.9 // how much speed the ball loses in a second
const CURL = 0.5 // the furthest the spin carries the ball aside, as a part of its way
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const ahead = yaw => ({x: -Math.sin(yaw), z: -Math.cos(yaw)})
const yawTo = (from, to) => Math.atan2(from.x - to.x, from.z - to.z)

// How fast a bot runs is above: without the ball and with it, and from how near it takes the ball; here, from how near the player can tackle one
const TACKLE = 2.4, MEMORY = 0.5
/** A tackle from within 60 degrees of straight behind is a foul */
export const fromBehind = (who, yaw, tackler) => Math.abs(turn(yaw + Math.PI, yawTo(who, tackler))) < Math.PI / 3
/** In the penalty area of the goal at the end: -1 the opponents', 1 the player's */
export const inArea = (p, end = -1) => { const deep = FIELD.z - p.z * end, aside = Math.max(0, Math.abs(p.x) - GOAL.x); return FIELD.round ? Math.hypot(deep, aside) < FIELD.area : deep < FIELD.area && aside < FIELD.area }
/** Where somebody faced half a second ago: nobody wins a foul by turning their back at the last moment */
const memory = () => { const seen = []; return (time, yaw) => { seen.push([time, yaw]); while (seen.length > 1 && seen[1][0] <= time - MEMORY) seen.shift(); return seen[0][1] } }

/** How far a point is from the way between two others */
function aside(p, a, b) { const x = b.x - a.x, z = b.z - a.z, k = clamp(((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1), 0, 1); return Math.hypot(a.x + x * k - p.x, a.z + z * k - p.z) }
/** A bot. end: where its own goal is, 1 the player's team, -1 the opponents. calm: seconds it cannot be tackled, stun and rest: stands, cool: does not tackle, wind: until its tackle is done; role: ball, back, or free */
const bot = (end, x, z, side, more) => ({end, x, z, side, vx: 0, vz: 0, yaw: 0, faced: 0, recall: memory(), plays: false, has: false, waits: false, plan: null, goal: null, role: null, spot: null, until: 0, held: 0, wind: 0, calm: 0, stun: 0, rest: end < 0 ? 3 : 0, cool: 0, kicked: -9, ...more})

/** How fast to run for the steps a second, each of so many metres: in proportion, with no top; 1 is SPEED */
export const pace = (cadence, stride) => cadence * stride / SPEED
/** What jogging does: ahead, or back, with left or right added by leaning; no faster aslant than straight */
export function course(run, lean, back) {
  const n = Math.hypot(1, lean); return {run: (back ? -1 : 1) * run / n, side: run * lean / n * (back ? BACKWARDS : 1) * SPEED / SIDE}
}
export class Play {
  player = {x: 0, z: 1, vx: 0, vz: 0, yaw: 0}; ball = {x: 0, y: R, z: -3, vx: 0, vy: 0, vz: 0, spin: 0}; keeper = {x: 0, z: GOAL.z + 0.7, plays: true}; guard = {x: 0, z: -GOAL.z - 0.7, plays: true}
  /** The bots: three teammates, and four opponents; how many of them play is said by cast */
  mates = [bot(1, -5, -5, -1, {plays: true}), bot(1, 5, -2, 1), bot(1, 0, 8, -1)]
  foes = [bot(-1, 4, -8, 1), bot(-1, -4, -9, -1), bot(-1, 7, -12, 1), bot(-1, 0, -14, -1)]
  bots = [...this.mates, ...this.foes]
  get mate() { return this.mates[0] }
  get foe() { return this.foes[0] }
  /** The bot that has the ball */
  get carrier() { return this.bots.find(o => o.has) }
  /** A free kick or a penalty: {kind, to: 'us' or 'them', wait: until the whistle is over, left: seconds to take it, spot, kicked, taker: the bot who takes it} */
  set = null
  #recall = memory(); #dive = null
  goals = 0; against = 0; shots = 0; passes = 0; hasBall = false
  #scored = 0; #end = -1; #free = 0; #lost = 0; #curl = null; #time = 0; #netted = false; #past = false; #burden = 0
  /** The speeds of the weakest and of the strongest shot, in m/s, and how far a strong one may miss, in radians; carry: how much slower the player is with the ball; look: how far from a teammate a pass to them may be aimed, in radians; brake: how quickly the player stops, 1 as usual; rear: how often the opponent tackles from behind; foe, keeper, and rudolf: how fast the opponents, the goalkeepers, and once more that of the opponents are, 1 as usual */
  constructor(on = {}, random = Math.random, speeds = {weak: 5.5, strong: 26, scatter: 0, carry: 0.15, rear: 0.4}) { this.on = on; this.random = random; this.speeds = speeds }

  /** Who is on the field besides the player: how many teammates and opponents, and the goalkeepers */
  cast({mate = 1, keeper = true, foe = 1}) {
    for (const [team, n] of [[this.mates, +mate], [this.foes, +foe]]) team.forEach((o, i) => { o.plays = i < n; o.has &&= o.plays; o.waits &&= o.plays })
    this.keeper.plays = this.guard.plays = keeper; if (!+foe && this.set?.to === 'them') this.set = null
  }
  /** One step of time: run below 0 is backwards, and 1 is SPEED, not the most; side to the left or to the right, and where the player looks */
  tick(dt, {run = 0, side = 0, yaw = 0}) {
    const p = this.player, f = ahead(yaw), k = 1 - Math.exp(-dt * (run || side ? 7 : 14 * (this.speeds.brake ?? 1))); // who stops is quicker about it
    p.yaw = yaw; if (run < 0) run *= BACKWARDS; this.#time += dt; p.faced = this.#recall(this.#time, yaw)
    if (this.set) { this.#setPiece(dt); if (this.set?.to === 'us' && !this.set.kicked) run = side = 0 }
    this.#burden += ((this.hasBall ? 1 : 0) - this.#burden) * (1 - Math.exp(-dt * 5)); const free = 1 - (this.speeds.carry ?? 0) * this.#burden; run *= free; side *= free // little by little, in about half a second
    p.vx += (f.x * run * SPEED - f.z * side * SIDE - p.vx) * k; p.vz += (f.z * run * SPEED + f.x * side * SIDE - p.vz) * k
    p.x = clamp(p.x + p.vx * dt, -FIELD.edgeX + 0.6, FIELD.edgeX - 0.6); p.z = clamp(p.z + p.vz * dt, 0.4 - FIELD.z, FIELD.z - 0.4)
    for (const [k, end] of [[this.keeper, -1], [this.guard, 1]]) { // each goes along with the ball, and in a penalty dives
      const dives = this.#dive?.end === end, reach = GOAL.x - 0.6, pace = (dives ? FIELD.dive : FIELD.keeper) * (this.speeds.keeper ?? 1) * (end < 0 ? this.speeds.rudolf ?? 1 : 1) * dt; k.x += clamp(clamp(dives ? this.#dive.x : this.ball.x, -reach, reach) - k.x, -pace, pace)
    }
    this.#free = Math.max(0, this.#free - dt)
    this.#dribble(f, dt); this.#think(this.mates, dt); this.#think(this.foes, dt); this.#move(dt); this.#fly(dt); this.#rules(dt)
  }
  distance() { return far(this.ball, this.player) }
  /** The ball stays lightly at the feet, and is lost by a quick turn */
  #dribble(f, dt) {
    const {player: p, ball: b} = this
    this.hasBall = !this.#scored && !this.#free && !this.carrier && !this.set && b.y < 0.6 && this.distance() < (this.hasBall ? 2.5 : 1.9)
    if (this.hasBall) { this.#nobodyWaits(); this.#carry(p, f, AT_FEET, dt) }
  }
  #carry(who, f, at, dt) {
    const b = this.ball, k = 1 - Math.exp(-dt * 12); this.#curl = null; b.spin = 0
    b.vx += (who.vx + (who.x + f.x * at - b.x) * 6 - b.vx) * k; b.vz += (who.vz + (who.z + f.z * at - b.z) * 6 - b.vz) * k
  }

  // What a hit does
  get canHit() { return !this.#scored && !this.carrier && (!this.set || this.set.to === 'us' && !this.set.wait && !this.set.kicked) && this.distance() <= REACH && this.ball.y <= 1.4 }
  /** A look at a teammate means a pass, and this says to whom; but close to the goal, a look between its posts is a shot */
  passing(yaw) {
    const p = this.player, off = m => Math.abs(turn(yaw, yawTo(p, m))); if (this.set?.kind === 'penalty') return null
    const [left, right] = [-GOAL.x, GOAL.x].map(x => yawTo(p, {x, z: GOAL.z})); if (p.z - GOAL.z < FIELD.close && turn(left, yaw) <= 0 && turn(right, yaw) >= 0) return null
    return this.mates.filter(m => m.plays && !m.has && far(p, m) >= BOT.near && far(p, m) <= FIELD.pass && off(m) <= (this.speeds.look ?? BOT.look)).sort((a, b) => off(a) - off(b))[0] ?? null
  }
  /** Where a shot goes: as far to the side and as high as the player looks, or as high as said: 0 along the ground, 1 just under the bar, and over the goal from about 1.6 */
  target(yaw, pitch, height = null) {
    const b = this.ball, w = ahead(this.aim(yaw)), dz = b.z - GOAL.z, d = w.z < -0.2 && dz > 0.5 ? Math.min(dz / -w.z, FIELD.aims) : 10, x = b.x + w.x * d, z = b.z + w.z * d
    let y = height === null ? EYES + Math.tan(clamp(pitch, -1.2, 1.2)) * (d + this.distance()) : R + Math.max(0, height) * (GOAL.y - 0.4 - R)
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
  /** Hits the ball; false when it is too far. The spin is -1 to the left, 1 to the right. push: how a shot differs from the look: {turn: more to the left, in radians, height: see target} */
  kick(power, yaw = this.player.yaw, pitch = -0.08, spin = 0, push = null) {
    if (this.carrier?.end < 0) return this.#tackle(this.carrier, yaw)
    if (!this.canHit) { this.on.miss?.(); return false }
    this.#free = 0.6; this.hasBall = false; const to = this.target(yaw + (push?.turn ?? 0), pitch, push?.height)
    if (this.set?.kind === 'penalty') { // the goalkeeper guesses, and is right now and then
      this.set.kicked = true; this.set.left = 1.6; this.#dive = {end: -1, x: this.random() < 0.35 ? to.x : (this.random() - 0.5) * 1.6 * GOAL.x}
    } else this.set = null
    const mate = this.passing(yaw + (push?.turn ?? 0)); if (mate) { this.passes += 1; this.#pass(mate, spin); this.on.pass?.(); return true }
    const {weak, strong} = this.speeds, speed = weak + (strong - weak) * power
    this.shots += 1; this.#launch(this.#scattered(to, power), speed, spin); this.on.kick?.(power, speed); return true
  }
  /** Along the ground, to where the other one will be, and not too fast to stop */
  #pass(to, spin) {
    this.#nobodyWaits(); if (to !== this.player) to.waits = true; const arrives = 4.5; let d = far(this.ball, to), at = to
    for (let i = 0; i < 3; i++) { const t = Math.log((arrives + GROUND * d) / arrives) / GROUND; at = {x: clamp(to.x + to.vx * t * 0.8, -FIELD.x, FIELD.x), z: clamp(to.z + to.vz * t * 0.8, 1.5 - FIELD.z, FIELD.z - 1.5)}; d = far(this.ball, at) }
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
    const b = this.ball, to = this.passing(yaw) ?? this.target(yaw, pitch), dx = to.x - b.x, dz = to.z - b.z
    return Array.from({length: n}, (_, i) => { const u = (i + 1) / n, off = CURL * spin * (u * u - u); return {x: b.x + dx * u - dz * off, z: b.z + dz * u + dx * off} })
  }
  /** A look that nearly meets the goal is bent towards it */
  aim(yaw) {
    const b = this.ball, dz = b.z - GOAL.z; if (dz < 0.5) return yaw
    const inside = GOAL.x - 0.5, [left, right] = [-inside, inside].map(x => Math.atan2(b.x - x, dz))
    const off = turn(left, yaw) > 0 ? turn(yaw, left) : turn(right, yaw) < 0 ? turn(yaw, right) : 0
    return Math.abs(off) < 0.24 ? yaw + off * 0.75 : yaw
  }

  /** The player takes the ball from an opponent: a push close to them, while looking at them */
  #tackle(o, yaw) {
    const {player: p, ball: b} = this
    if (o.calm || far(p, o) > TACKLE || Math.abs(turn(yaw, yawTo(p, o))) > 1.2) { this.on.miss?.(); return false }
    if (fromBehind(o, o.faced, p)) { this.#foul('us', o); return true }
    const d = far(b, p) || 1; o.has = false; o.stun = 1.3; this.#free = 0.1; Object.assign(b, {vx: (p.x - b.x) / d * 3.5, vz: (p.z - b.z) / d * 3.5}); this.on.tackle?.({by: 'us', who: o}); return true
  }
  /** The end of a tackle of a bot: the ball of the player, or that of another bot, who loses it every second time */
  #robbed(o) {
    const {player: p, ball: b, carrier: c} = this; o.plan = null
    if (c && c.end !== o.end) {
      o.cool = 1.5; if (c.calm || far(o, b) > 1.8 || this.random() < 0.5) return
      const d = far(o, c) || 1; c.has = false; c.stun = 1; Object.assign(b, {vx: (o.x - c.x) / d * 3, vz: (o.z - c.z) / d * 3}); this.on.clash?.(); return
    }
    if (!this.hasBall || Math.min(far(o, p), far(o, b) + 0.6) > 2.4) { o.cool = 1; return }
    for (const x of this.foes) x.cool = Math.max(x.cool, 2); o.cool = 3.5; if (fromBehind(p, p.faced, o)) return this.#foul('them', o)
    const d = far(o, p) || 1; this.hasBall = false; this.#free = 1; Object.assign(b, {vx: (o.x - p.x) / d * 3.5, vz: (o.z - p.z) / d * 3.5}); this.on.tackle?.({by: 'them', who: o})
  }
  #foul(by, o) {
    const penalty = by === 'them' ? inArea(this.player) : inArea(o, 1); this.on.foul?.({by, penalty})
    this.give(penalty ? 'penalty' : 'free', by === 'them' ? 'us' : 'them', by === 'them' ? this.player : o)
  }
  /** Stops the game for a free kick or a penalty, and puts everybody in their places */
  give(kind, to, at = this.ball) {
    if (this.#scored) return false
    const {player: p, ball: b} = this, spot = kind === 'penalty' ? {x: 0, z: (to === 'us' ? -1 : 1) * (FIELD.z - FIELD.spot)} : {x: clamp(at.x, 0.5 - FIELD.x, FIELD.x - 0.5), z: clamp(at.z, 2.5 - FIELD.z, FIELD.z - 2.5)}
    const foes = this.foes.filter(o => o.plays).sort((a, b) => far(a, spot) - far(b, spot)), o = kind === 'penalty' ? this.foe : foes[0] // Blitzen takes the penalties, and the nearest one a free kick
    const d = Math.hypot(spot.x, spot.z - GOAL.z), u = {x: spot.x / d, z: (spot.z - GOAL.z) / d}, still = {vx: 0, vz: 0} // u: from the goal to the ball
    this.#touched(); this.#lost = 0; this.#dive = null; this.hasBall = false; for (const x of this.bots) Object.assign(x, {has: false, waits: false, wind: 0, stun: 0, plan: null, goal: null, spot: null}); this.set = {kind, to, wait: 1.6, left: 10, spot, kicked: false, taker: to === 'them' ? o : null}
    if (kind === 'penalty') for (const x of this.bots) if (x !== this.set.taker) Object.assign(x, this.#waiting(x), still)
    Object.assign(b, {...spot, y: R, vy: 0, spin: 0, ...still})
    if (to === 'us') {
      Object.assign(p, {x: clamp(spot.x + u.x * AT_FEET, 0.6 - FIELD.edgeX, FIELD.edgeX - 0.6), z: spot.z + u.z * AT_FEET, ...still})
      if (kind === 'free' && o) Object.assign(o, {x: spot.x - u.x * FIELD.apart, z: Math.max(GOAL.z + 1.2, spot.z - u.z * FIELD.apart), ...still})
    } else {
      Object.assign(o, {x: spot.x - u.x * 0.9, z: spot.z - u.z * 0.9, yaw: yawTo({x: 0, z: GOAL.z}, spot), ...still}); const near = far(p, spot)
      if (kind === 'penalty') { Object.assign(p, {x: 0, z: spot.z - FIELD.back, ...still}); return true }
      const apart = FIELD.apart; if (near < apart) { const v = near > 0.1 ? {x: (p.x - spot.x) / near, z: (p.z - spot.z) / near} : u; Object.assign(p, {x: spot.x + v.x * apart, z: spot.z + v.z * apart, ...still}); if (Math.abs(p.x) > FIELD.edgeX - 0.6) p.x = spot.x - v.x * apart; if (Math.abs(p.z) > FIELD.z - 0.4) p.z = spot.z - v.z * apart }
    }
    return true
  }
  /** Where a bot waits during a penalty: behind the ball, next to the others */
  #waiting(o) { const {spot, to} = this.set, i = (o.end > 0 ? this.mates : this.foes).indexOf(o); return {x: -o.end * [3.5, 5.5, 1.5, 7.5][i], z: spot.z + (to === 'us' ? 1 : -1) * FIELD.back} }
  #setPiece(dt) {
    const s = this.set; if (!s.kicked) Object.assign(this.ball, {...s.spot, y: R, vx: 0, vy: 0, vz: 0})
    if (s.wait) { s.wait = Math.max(0, s.wait - dt); return }
    if (s.to === 'them' && s.kind === 'penalty') { // the opponent shoots, and the goalkeeper of the player guesses
      if (!s.kicked) { const x = this.#strike(s.taker, 0.65); s.kicked = true; s.left = 1.6; this.#dive = {end: 1, x: this.random() < 0.35 ? x : (this.random() - 0.5) * 1.6 * GOAL.x} }
      s.left -= dt; if (s.left <= 0) { this.set = this.#dive = null; this.#pause() } return
    }
    if (s.to === 'them') { Object.assign(s.taker, {has: true, calm: 1.2, held: 0}); this.set = null; return }
    s.left -= dt; if (s.left <= 0) { this.set = this.#dive = null; this.#pause() } // nobody waits forever
  }
  #pause() { for (const o of this.foes) o.rest = 1.5 }
  #nobodyWaits() { for (const o of this.bots) o.waits = false }
  /** A shot of a bot at the goal of the others, sometimes past it, and in a penalty to one side; says where it goes */
  #strike(who, aside = 0) {
    const r = (this.random() - 0.5) * 2, x = aside ? (Math.sign(r) * aside + r * (1.1 - aside)) * (GOAL.x - POST - R) : r * (GOAL.x + 0.4); who.has = false; who.kicked = this.#time; this.#free = 0.6
    this.#launch({x, y: 0.4 + this.random() * (GOAL.y - 0.5), z: -who.end * FIELD.z}, 17, 0); this.on.kick?.(0.5); return x
  }

  // The bots. One of a team goes for the ball, one stays back, and the others run into free space, or, when the other team has the ball, stay with its players
  /** The players of the other team, for a bot */
  #against(o) { return o.end > 0 ? this.foes.filter(x => x.plays) : [this.player, ...this.mates.filter(x => x.plays)] }
  #think(team, dt) {
    const {player: p, ball: b, set: s, carrier: c} = this, all = team.filter(o => o.plays); if (!all.length) return
    const ours = team === this.mates, end = team[0].end, home = {x: 0, z: end * FIELD.z}, holder = this.hasBall ? p : c, held = holder && (holder === p ? 1 : holder.end) // whose the ball is: an end, too
    for (const o of all) { for (const n of ['calm', 'stun', 'rest', 'cool']) o[n] = Math.max(0, o[n] - dt); o.faced = o.recall(this.#time, o.yaw); o.to = null; o.speed = BOT.speed * (ours ? 1 : this.speeds.foe ?? 1) }
    if (this.#scored) { for (const o of all) o.has = o.waits = false; return }
    if (s?.kind === 'penalty') { for (const o of all) if (o !== s.taker) o.to = this.#waiting(o); return }
    // Who does what; whoever has a role gives it up only for one who is clearly nearer
    const able = all.filter(o => !o.has && !o.stun && !o.rest && o !== s?.taker), coming = {x: b.x + b.vx * 0.3, z: b.z + b.vz * 0.3}, first = (list, role, at) => { const d = o => far(o, at) - (o.role === role ? 1.5 : 0); return list.reduce((a, o) => !a || d(o) < d(a) ? o : a, null) }
    let chaser = null; const waiting = all.find(o => o.waits)
    if (held !== end && !waiting && !s) { chaser = first(able, 'ball', coming); if (ours && chaser && (held ? far(p, holder) < 3 : far(p, coming) < far(chaser, coming) + 1)) chaser = null } // the player goes for it
    const rest = able.filter(o => o !== chaser && !o.waits), back = all.length > 2 && rest.length > 1 ? first(rest, 'back', home) : null
    for (const o of all) { o.role = o === chaser ? 'ball' : o === back ? 'back' : 'free'; if (o !== chaser || !this.hasBall) o.plan = null; if (o !== chaser) o.wind = 0 }
    if (back) { const k = held === end ? 0.5 : 0.35; back.to = {x: b.x * k, z: home.z + (b.z - home.z) * k} }
    const free = rest.filter(o => o !== back)
    if (held && held !== end) { // each stays with somebody, between them and the goal, the most dangerous one first
      const loose = this.#against(all[0]).filter(x => x !== holder).sort((x, y) => far(x, home) - far(y, home)), left = [...free]
      for (const x of loose) { const o = left.sort((a, b) => far(a, x) - far(b, x)).shift(); if (!o) break; const d = far(x, home) || 1; o.to = {x: x.x - x.x / d * 1.5, z: x.z + (home.z - x.z) / d * 1.5} }
      for (const o of left) o.to = this.#space(o, all)
    } else for (const o of free) o.to = this.#space(o, all)
    if (chaser) this.#chase(chaser, holder, coming, dt)
    for (const o of all) {
      if (o.has) this.#bring(o, dt)
      else if (o.waits) this.#receive(o)
      if (!o.has && !o.stun && !o.rest && !this.hasBall && !this.carrier && !s && this.#time - o.kicked > 0.7 && far(o, b) < BOT.takes && b.y < 1.2 && (o.waits || Math.hypot(b.vx, b.vz) < 6) && (!ours || this.distance() > 1.9)) {
        this.#nobodyWaits(); Object.assign(o, {has: true, calm: 0.6, goal: null, held: 0, wind: 0}); this.#curl = null; this.on.bounce?.(4)
      }
    }
  }
  /** Free space for a pass: the best of some places, away from the others, and ahead; kept for a while */
  #space(o, team) {
    const b = this.ball, on = -o.end, others = this.#against(o); if (o.spot && this.#time < o.until && far(o, o.spot) > 0.6) return o.spot
    const at = this.hasBall && o.end > 0 ? this.player : b; if (at.x * o.side > 2 && team.length < 3) o.side *= -1
    const inside = c => ({x: clamp(c.x, 1 - FIELD.x, FIELD.x - 1), z: clamp(c.z, 4.5 - FIELD.z, FIELD.z - 4.5)}), nearest = (c, list) => Math.min(9, ...list.map(x => far(c, x)))
    const places = [{x: o.side * FIELD.wide, z: at.z + on * FIELD.front}, ...Array.from({length: 7}, () => ({x: (this.random() - 0.5) * 2 * FIELD.x, z: at.z + on * FIELD.pass * (this.random() * 0.7 - 0.15)}))].map(inside)
    const worth = (c, i) => Math.min(5, nearest(c, others)) + 1.5 * Math.min(2, ...others.map(x => aside(x, b, c))) - 0.12 * far(o, c) - Math.max(0, 6 - nearest(c, team.filter(x => x !== o).map(x => x.spot ?? x))) - Math.max(0, 5 - far(c, at)) - 0.3 * Math.max(0, far(c, at) - FIELD.pass * 0.8) + (i ? 0 : 1.5)
    o.spot = places.map((c, i) => [worth(c, i), c]).sort((x, y) => y[0] - x[0])[0][1]; o.until = this.#time + (team.length < 3 ? 0.2 : 1.2 + this.random()); return o.spot
  }
  /** To where a pass comes by */
  #receive(o) {
    const b = this.ball, s = Math.hypot(b.vx, b.vz); o.to = b; if (s >= 3 && far(o, b) < 14) { const t = clamp(((o.x - b.x) * b.vx + (o.z - b.z) * b.vz) / (s * s), 0, 2); o.to = {x: b.x + b.vx * t, z: b.z + b.vz * t}; o.speed *= 1.2 }
    if (s < 3 && o.end > 0 && this.distance() < 2) o.waits = false
  }
  /** After a loose ball, or after the one who has it, to tackle them, now and then the player from behind */
  #chase(o, holder, coming, dt) {
    const {player: p, ball: b} = this, winds = () => { if (o.wind) { o.wind = Math.max(0, o.wind - dt); if (!o.wind) this.#robbed(o); return true } }, strikes = () => { o.wind = 0.35; o.kicked = this.#time }
    if (!holder) { o.to = coming; o.wind = 0; return }
    const f = ahead(holder.yaw)
    if (holder !== p) { o.to = o.cool ? {x: holder.x + f.x * 3, z: holder.z + f.z * 3} : {x: b.x + f.x * 0.6, z: b.z + f.z * 0.6}; if (!winds() && !o.cool && !holder.calm && far(o, b) < 1.4) strikes(); return }
    o.plan ??= this.random() < (this.speeds.rear ?? 0) ? 'rear' : 'front'; const rear = o.plan === 'rear', close = rear ? far(o, p) < 1.5 : far(o, b) < 1.2 || far(o, p) < 1.7
    o.to = o.cool ? {x: p.x + f.x * 5, z: p.z + f.z * 5} : rear ? {x: p.x - f.x * 0.9, z: p.z - f.z * 0.9} : {x: p.x + f.x * 2.4, z: p.z + f.z * 2.4}
    if (!winds() && !o.cool && close && fromBehind(p, p.yaw, o) === rear) strikes()
  }
  /** With the ball: shoots, passes, a teammate most of all to the player, or runs on to the goal */
  #bring(o, dt) {
    const {player: p} = this, ours = o.end > 0, goal = {x: 0, z: -o.end * FIELD.z}, others = this.#against(o), nearest = others.reduce((a, x) => !a || far(x, o) < far(a, o) ? x : a, null), pressed = nearest && far(nearest, o) < 2.4; o.held += dt
    const off = Math.abs(turn(o.yaw, yawTo(o, goal))), waits = ours && far(p, goal) < FIELD.shoots + 3.5 && far(p, o) > 3 // the player is in a good place
    if (far(o, goal) < FIELD.shoots + (ours ? 0.5 : 0) && off < 1 && (ours ? !waits && o.held > (pressed ? 0.6 : 1.2) : !o.calm)) { this.#strike(o); o.rest = ours ? 0 : 1; o.goal = null; return }
    if (o.held > (pressed ? 0.7 : waits ? 0.9 : 1.6)) {
      const friends = [...(ours ? [p] : []), ...(ours ? this.mates : this.foes).filter(x => x !== o && x.plays)]
      const worth = x => { const d = far(x, o), lane = Math.min(3, ...others.map(y => aside(y, o, x))); return d < BOT.near || d > FIELD.pass ? -9 : lane < 0.9 ? (x === p && o.held > 3 ? 0 : -9) : lane + Math.min(4, ...others.map(y => far(x, y))) + (far(o, goal) - far(x, goal)) * 0.3 + (x === p ? 5 : 0) + (pressed ? 2 : 0) }
      const [value, to] = friends.map(x => [worth(x), x]).sort((x, y) => y[0] - x[0])[0] ?? [-9]
      if (value > (o.held > 3 ? -1 : 4.5)) { o.has = false; o.kicked = this.#time; o.goal = null; this.#free = 0.15; this.#pass(to, 0); this.on.pass?.(); return }
    }
    if (!o.goal || far(o, o.goal) < 1.5) o.goal = {x: (this.random() - 0.5) * FIELD.x, z: goal.z - Math.sign(goal.z) * Math.max(3, Math.abs(goal.z - o.z) - 4 - this.random() * 6)} // not straight
    let want = yawTo(o, o.goal); if (nearest && far(o, nearest) < 4.5) { const by = turn(want, yawTo(o, nearest)); if (Math.abs(by) < 1) want -= (Math.sign(by) || 1) * 0.8 } // round them
    o.yaw += clamp(turn(o.yaw, want), -2.2 * dt, 2.2 * dt); const w = ahead(o.yaw), k = 1 - Math.exp(-dt * 6), v = BOT.runs * o.speed / BOT.speed; o.vx += (w.x * v - o.vx) * k; o.vz += (w.z * v - o.vz) * k; this.#carry(o, w, 0.9, dt)
  }
  #move(dt) {
    const {player: p, ball: b, set: s} = this, all = this.bots.filter(o => o.plays), k = 1 - Math.exp(-dt * 6)
    for (const o of all) {
      if (!o.has) {
        const to = o.stun || o.rest ? null : o.to, d = to ? far(to, o) : 0, v = d > 0.2 ? Math.min(o.speed, d * 4) / d : 0
        o.vx += ((to ? (to.x - o.x) * v : 0) - o.vx) * k; o.vz += ((to ? (to.z - o.z) * v : 0) - o.vz) * k
        o.yaw += turn(o.yaw, Math.hypot(o.vx, o.vz) > 1 ? Math.atan2(-o.vx, -o.vz) : yawTo(o, b)) * (1 - Math.exp(-dt * 7))
      }
      o.x += o.vx * dt; o.z += o.vz * dt
    }
    const apart = (o, at, r, part) => { const d = far(o, at); if (d < r && d > 0.01) { const by = (r - d) / d * part, x = (o.x - at.x) * by, z = (o.z - at.z) * by; o.x += x; o.z += z; return {x, z} } }
    for (const [i, o] of all.entries()) { // nobody runs through anybody, nor stands near a free kick of the others
      for (const x of all.slice(i + 1)) { const by = apart(o, x, 0.8, 0.5); if (by) { x.x -= by.x; x.z -= by.z } }
      apart(o, p, 0.8, 1); if (s?.kind === 'free' && (s.to === 'us') !== o.end > 0) apart(o, s.spot, FIELD.apart, 1)
    }
    for (const o of all) { o.x = clamp(o.x, 0.6 - FIELD.edgeX, FIELD.edgeX - 0.6); o.z = clamp(o.z, 0.6 - FIELD.z, FIELD.z - 0.6) }
  }
  /** 0 to 1 while a bot hits the ball, or tackles */
  kicks(o) { const k = (this.#time - o.kicked) / 0.45; return k < 1 ? k : 0 }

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
    if (this.#scored) { this.#scored -= dt; if (this.#scored <= 0) { this.#scored = 0; this.kickOff(this.#end < 0 && this.foe.plays ? 'them' : 'us'); this.on.restart?.() } return }
    const end = b.z < 0 ? -1 : 1, out = b.z * end - FIELD.z // how far over the line of the goal at that end
    if (out > R && out < 0.8 && b.vz * end > 0 && Math.abs(b.x) < GOAL.x && b.y < GOAL.y) {
      this.#scored = 3; this.#end = end; this.#netted = false; this.hasBall = false; for (const o of this.bots) o.has = false; this.#touched()
      if (end < 0) { this.goals += 1; this.on.goal?.(this.goals) } else { this.against += 1; this.on.conceded?.(this.against) } return
    }
    const past = out > 0.85; if (past && !this.#past && b.vz * end > 3 && Math.abs(b.x) < GOAL.x + 3.5) this.on.wide?.(); this.#past = past
    this.#lost = out > 0 ? this.#lost + dt : 0; if (this.#lost > 1.5) this.newBall(end < 0 ? this.foes.filter(o => o.plays).sort((x, y) => x.z - y.z)[0] : undefined) // past the goal of the opponents it is theirs
  }
  /** Brings the ball to the feet of the player, wherever it is, also from the teammate */
  fetch() {
    if (this.#scored) return false
    const p = this.player, f = ahead(p.yaw); this.#lost = 0; this.#free = 0; this.#clear(); this.#pause()
    Object.assign(this.ball, {x: clamp(p.x + f.x * AT_FEET, 0.5 - FIELD.edgeX, FIELD.edgeX - 0.5), y: 0.5, z: clamp(p.z + f.z * AT_FEET, 0.5 - FIELD.z, FIELD.z - 0.5), vx: p.vx, vy: 0, vz: p.vz, spin: 0}); return true
  }
  /** After a goal of the player's team */
  get celebrating() { return this.#scored > 0 && this.#end < 0 }
  /** After a goal, whoever scored */
  get stopped() { return this.#scored > 0 }
  #clear() { this.#touched(); this.#dive = this.set = null; for (const o of this.bots) o.waits = o.has = false }
  newBall(near = this.player) { this.#lost = this.#free = 0; this.#clear(); for (const o of this.foes) o.rest = near === this.player ? 2 : 0 // falls down not far from the player, or right at a bot, towards the middle
    const p = near, a = Math.atan2(-p.x, -p.z) + (this.random() - 0.5) * 2, d = near === this.player ? 4 + this.random() * 4 : 1; Object.assign(this.ball, {x: clamp(p.x + Math.sin(a) * d, 1 - FIELD.x, FIELD.x - 1), y: 3, z: clamp(p.z + Math.cos(a) * d, 3 - FIELD.z, FIELD.z - 3), vx: 0, vy: 0, vz: 0, spin: 0}) }
  /** Everybody and the ball stand still, as nobody plays */
  halt() { const still = {vx: 0, vz: 0}; Object.assign(this.player, still); Object.assign(this.ball, {vy: 0, spin: 0, ...still}); this.hasBall = false; this.#clear(); for (const o of this.bots) Object.assign(o, {kicked: -9, wind: 0, ...still}) }
  /** At the beginning of a half, and after a goal: the ball in the middle, for 'us' or 'them', after a goal for those who let it in, and everybody in their own half */
  kickOff(to) {
    this.#lost = this.#free = 0; this.#clear(); const still = {vx: 0, vz: 0}, us = to === 'us'; Object.assign(this.ball, {x: 0, y: R, z: 0, vy: 0, spin: 0, ...still})
    Object.assign(this.player, {x: 0, z: us ? AT_FEET : FIELD.circle + 1, ...still}); const places = [[-FIELD.wide, 2.5], [FIELD.wide, 2.5], [0, FIELD.z * 0.6]]; this.mates.forEach((o, i) => Object.assign(o, {x: places[i][0], z: places[i][1], yaw: 0, goal: null, spot: null, ...still}))
    const there = [[us ? 2 : 0, us ? -FIELD.circle - 1 : -0.9], ...places.map(([x, z]) => [-x, -z - 1])]; this.foes.forEach((o, i) => Object.assign(o, {x: there[i][0], z: there[i][1], yaw: Math.PI, goal: null, spot: null, held: 0, rest: us ? 1.5 : 0, has: !us && !i && o.plays, calm: us ? 0 : 1.2, ...still}))
  }
}
