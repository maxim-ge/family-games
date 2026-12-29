// The field, the player, the bots of both teams, two goalkeepers, and the ball, in metres and seconds; draws nothing. The goal
// of the opponents is at -z, and that of the player at +z; x goes to the right when looking at the first, and y up. A yaw of 0 looks at the goal, more to the left.
import {turn} from './sensors.js'

/** The official sizes, half of the width and of the length: x and z; the goal: half of its width, its height, and its depth; area: the depth of
 * the penalty area, around the posts when it is round; spot: from the goal to the penalty spot; circle: the radius in the middle; apart: how far
 * the others stay from a free kick. How it is played there: back: how far behind a penalty the others wait; shoots: from where a bot shoots, and
 * close: where a look between the posts is always a shot; pass and aims: the longest pass and shot; wide and front: where a teammate runs,
 * from the ball; keeper and dive: how fast the goalkeepers are; team: how many play in each, besides the goalkeeper; reads: whether the goalkeepers see where a shot goes; quick: how fast the bots are;
 * fast: a ball that is quick there, for the camera, zoom: how close the camera from the side comes, and across: how far it turns to the ball there */
export const FIELDS = {
  futsal: {x: 10, z: 20, goal: {x: 1.5, y: 2, deep: 1}, area: 6, round: true, spot: 6, circle: 3, apart: 5, back: 4, shoots: 9, close: 8, pass: 17, aims: 18, wide: 4.6, front: 5, keeper: 1.1, dive: 2.4, team: 4, quick: 1, fast: 9, zoom: 1, across: 0.45},
  football: {x: 34, z: 52.5, goal: {x: 3.66, y: 2.44, deep: 2}, area: 16.5, round: false, spot: 11, circle: 9.15, apart: 9.15, back: 7, shoots: 26, close: 14, pass: 32, aims: 32, wide: 9, front: 10, keeper: 2.6, dive: 5, team: 10, reads: true, quick: 1.4, fast: 22, zoom: 0.68, across: 0.8},
}
/** The field that is played on, with the snow around it up to the edges, and its goals */
export const FIELD = {}, GOAL = {}, R = 0.2, EYES = 1.45
export function useField(f) { Object.assign(FIELD, f, {edgeX: f.x + 2.5, edgeZ: f.z + 2.5}); Object.assign(GOAL, f.goal, {z: -f.z}) }
useField(FIELDS.futsal)
const KEEPER = {r: 0.5, h: 1.5}, POST = 0.07, SPEED = 6.5, SIDE = 3.2, BACKWARDS = 0.65, REACH = 2.5, AT_FEET = 1.75 // so far ahead that the player sees it
const BOT = {speed: 4.6, runs: 3.2, takes: 1.2, near: 2.5, look: 0.19}, AIR = 0.12, GROUND = 0.9 // how much speed the ball loses in a second
const CURL = 0.5 // the furthest the spin carries the ball aside, as a part of its way
const round = x => Math.round(x * 100) / 100
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const ahead = yaw => ({x: -Math.sin(yaw), z: -Math.cos(yaw)})
const yawTo = (from, to) => Math.atan2(from.x - to.x, from.z - to.z)

/** The positions of ten: how far to the right, as a part of half of the width, and how far from the own goal, as a part of the length. Three forwards, three midfielders, and four
 * defenders, in the order in which the places of a team take them: people attack, unless they are defenders, who begin at the first BACKS */
const POSTS = [[0, 0.78], [-0.65, 0.72], [0.65, 0.72], [0, 0.4], [-0.45, 0.47], [0.45, 0.47], [-0.27, 0.17], [0.27, 0.17], [-0.75, 0.22], [0.75, 0.22]], BACKS = 6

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
/** Somebody on the field: a bot, or a person, whose phone says where they are; free: seconds in which a person cannot take the ball, placed: how often the game has put them somewhere, back: whether they stay back, as a defender. end: where its own goal is, 1 the player's team, -1 the opponents. calm: seconds it cannot be tackled, stun and rest: stands, cool: does not tackle, wind: until its tackle is done; role: ball, back, or free */
const bot = (end, x, z, side, more) => ({end, x, z, side, vx: 0, vz: 0, yaw: 0, faced: 0, recall: memory(), plays: false, has: false, waits: false, plan: null, goal: null, role: null, spot: null, until: 0, held: 0, wind: 0, calm: 0, stun: 0, rest: end < 0 ? 3 : 0, cool: 0, kicked: -9, person: false, free: 0, placed: 0, back: false, gap: null, ...more})

/** Those whom a larger team has besides the first ones */
const more = (end, from) => Array.from({length: Math.max(0, FIELD.team - (end > 0 ? 1 : 0) - from)}, (_, i) => bot(end, (i % 2 ? 1 : -1) * (3 + 2 * i), end * (10 + 2 * i), i % 2 ? 1 : -1))

/** Of which team somebody is, for those who defend the goal at +z */
const side = o => o.end > 0 ? 'us' : 'them'
/** How fast to run for the steps a second, each of so many metres: in proportion, with no top; 1 is SPEED */
export const pace = (cadence, stride) => cadence * stride / SPEED
/** What jogging does: ahead, or back, with left or right added by leaning; no faster aslant than straight */
export function course(run, lean, back) {
  const n = Math.hypot(1, lean); return {run: (back ? -1 : 1) * run / n, side: run * lean / n * (back ? BACKWARDS : 1) * SPEED / SIDE}
}
export class Play {
  player = bot(1, 0, 1, 1, {person: true, plays: true}); ball = {x: 0, y: R, z: -3, vx: 0, vy: 0, vz: 0, spin: 0}; keeper = {x: 0, z: GOAL.z + 0.7, plays: true}; guard = {x: 0, z: -GOAL.z - 0.7, plays: true}
  /** The others: in futsal three teammates and four opponents, and in football nine and ten, bots or people; how many of them play is said by cast */
  mates = [bot(1, -5, -5, -1, {plays: true}), bot(1, 5, -2, 1), bot(1, 0, 8, -1), ...more(1, 3)]
  foes = [bot(-1, 4, -8, 1), bot(-1, -4, -9, -1), bot(-1, 7, -12, 1), bot(-1, 0, -14, -1), ...more(-1, 4)]
  bots = [...this.mates, ...this.foes]
  get mate() { return this.mates[0] }
  get foe() { return this.foes[0] }
  /** Everybody who plays, of one team or of both, and the people among them */
  team(end) { return [this.player, ...this.bots].filter(o => o.plays && (!end || o.end === end)) }
  people(end) { return this.team(end).filter(o => o.person) }
  /** Who has the ball; carrier: when it is not the player */
  get holder() { return this.player.has ? this.player : this.carrier }
  get carrier() { return this.bots.find(o => o.has) }
  get hasBall() { return this.player.has }
  set hasBall(has) { this.player.has = has }
  /** A free kick or a penalty: {kind, to: 'us' or 'them', wait: until the whistle is over, left: seconds to take it, spot, kicked, taker: who takes it} */
  set = null
  /** How long the joy after a goal lasts */
  joy = 3
  /** Training: after a goal, or when the ball goes out, it comes to the player, wherever they are */
  practice = false
  /** Who had the ball last, and who scored the last goal; nobody when it was their own */
  toucher = null; scorer = null
  #dive = null; #turns = {}; #m = 1
  goals = 0; against = 0; shots = 0; passes = 0
  #scored = 0; #end = -1; #lost = 0; #curl = null; #time = 0; #netted = false; #past = false; #burden = 0
  /** The speeds of the weakest and of the strongest shot, in m/s, and how far a strong one may miss, in radians; carry: how much slower the player is with the ball; look: how far from a teammate a pass to them may be aimed, in radians; brake: how quickly the player stops, 1 as usual; rear: how often the opponent tackles from behind; foe, keeper, and rudolf: how fast the opponents, the goalkeepers, and once more that of the opponents are, 1 as usual */
  constructor(on = {}, random = Math.random, speeds = {weak: 5.5, strong: 26, scatter: 0, carry: 0.15, rear: 0.4}) { this.on = on; this.random = random; this.speeds = speeds }

  /** For a match of several people, on the PC: all in each team, none of them the player */
  crowd() { this.player.plays = false; this.mates.push(bot(1, -3, 12, 1, {plays: true})); this.bots = this.all; this.cast({mate: FIELD.team, foe: FIELD.team}); return this }
  /** The places of that match: first those of the first team, and then those of the second */
  get all() { return [...this.mates, ...this.foes] }
  /** Somebody begins to play in a place, where the bot was, or leaves it to a bot */
  seat(i, person) { const o = this.all[i]; Object.assign(o, {person, plan: null, goal: null, spot: null, waits: false, wind: 0, stun: 0, rest: 0, gap: null, quiet: 0, free: 0}); if (person) o.placed += 1; else if (o.has) Object.assign(o, {calm: 1, held: 0}) }
  /** Who is on the field besides the player: how many teammates and opponents, and the goalkeepers */
  cast({mate = 1, keeper = true, foe = 1}) {
    for (const [team, n] of [[this.mates, +mate], [this.foes, +foe]]) team.forEach((o, i) => { o.plays = i < n; o.has &&= o.plays; o.waits &&= o.plays })
    this.keeper.plays = this.guard.plays = keeper; if (!+foe && this.set?.to === 'them') this.set = null
  }
  /** One step of time: run below 0 is backwards, and 1 is SPEED, not the most; side to the left or to the right, and where the player looks */
  tick(dt, input = {}) {
    this.#time += dt; if (this.set) this.#setPiece(dt); this.toucher = this.holder ?? this.toucher
    if (this.player.plays) this.#walk(this.player, dt, input)
    for (const o of this.people()) { o.faced = o.recall(this.#time, o.yaw); o.free = Math.max(0, o.free - dt); o.calm = Math.max(0, o.calm - dt); if (o !== this.player) this.#glide(o, dt) }
    for (const [k, end] of [[this.keeper, -1], [this.guard, 1]]) { // each goes along with the ball, and in a penalty dives
      const dives = this.#dive?.end === end, reach = GOAL.x - 0.6, pace = (dives ? FIELD.dive : FIELD.keeper) * (this.speeds.keeper ?? 1) * (this.#computer(end) ? this.speeds.rudolf ?? 1 : 1) * dt; k.x += clamp(clamp(dives ? this.#dive.x : this.#comesTo(end), -reach, reach) - k.x, -pace, pace)
    }
    this.#dribble(dt); this.#think(this.mates, dt); this.#think(this.foes, dt); this.#move(dt); this.#fly(dt); this.#rules(dt)
  }
  /** Where a goalkeeper expects the ball: next to it, and, in a goal of real football, at a shot, where that will cross the line */
  #comesTo(end) {
    const b = this.ball, left = FIELD.z - b.z * end, speed = b.vz * end; if (!FIELD.reads || this.holder || speed < 8 || left < 0 || left > 30) return b.x
    const x = b.x + b.vx * left / speed; return Math.abs(x) < GOAL.x + 2 ? x : b.x
  }
  /** A team of bots only, which is as strong as the level says */
  #computer(end) { return !this.people(end).length }
  /** The player runs, as the steps and the look say */
  #walk(p, dt, {run = 0, side = 0, yaw = 0}) {
    const f = ahead(yaw), k = 1 - Math.exp(-dt * (run || side ? 7 : 14 * (this.speeds.brake ?? 1))) // who stops is quicker about it
    p.yaw = yaw; if (run < 0) run *= BACKWARDS; if (this.taking) run = side = 0
    this.#burden += ((p.has ? 1 : 0) - this.#burden) * (1 - Math.exp(-dt * 5)); const free = 1 - (this.speeds.carry ?? 0) * this.#burden; run *= free; side *= free // little by little, in about half a second
    p.vx += (f.x * run * SPEED - f.z * side * SIDE - p.vx) * k; p.vz += (f.z * run * SPEED + f.x * side * SIDE - p.vz) * k
    p.x = clamp(p.x + p.vx * dt, -FIELD.edgeX + 0.6, FIELD.edgeX - 0.6); p.z = clamp(p.z + p.vz * dt, 0.4 - FIELD.z, FIELD.z - 0.4)
  }
  /** The player is about to take a free kick or a penalty */
  get taking() { return this.set?.taker === this.player && !this.set.kicked }
  distance() { return far(this.ball, this.player) }
  /** The ball stays lightly at the feet, and is lost by a quick turn */
  #dribble(dt) {
    const b = this.ball, had = this.holder; if (had && !had.person) return
    const can = o => !this.#scored && !o.free && !this.set && b.y < 0.6 && far(b, o) < (o.has ? 2.5 : 1.9)
    const o = had && can(had) ? had : this.people().filter(can).sort((x, y) => far(b, x) - far(b, y))[0]; if (had && had !== o) had.has = false
    if (o) { if (!o.has) { o.has = true; o.calm = 0.6 } this.#nobodyWaits(); this.#carry(o, ahead(o.yaw), AT_FEET, dt) }
  }
  #carry(who, f, at, dt) {
    const b = this.ball, k = 1 - Math.exp(-dt * 12); this.#curl = null; b.spin = 0
    b.vx += (who.vx + (who.x + f.x * at - b.x) * 6 - b.vx) * k; b.vz += (who.vz + (who.z + f.z * at - b.z) * 6 - b.vz) * k
  }

  // What a hit does
  get canHit() { return this.can(this.player) }
  /** more: how much further away the ball may be, for a phone that is a little late */
  can(who, more = 0) { return !this.#scored && (!this.holder || this.holder === who) && (!this.set || this.set.taker === who && !this.set.wait && !this.set.kicked) && far(this.ball, who) <= REACH + more && this.ball.y <= 1.4 + more }
  /** The line of the goal that a team shoots at */
  #line(end) { return -end * FIELD.z }
  /** A look at a teammate means a pass, and this says to whom; but close to the goal, a look between its posts is a shot */
  passing(yaw, p = this.player) {
    const off = m => Math.abs(turn(yaw, yawTo(p, m))), z = this.#line(p.end); if (this.set?.kind === 'penalty') return null
    const [left, right] = [-GOAL.x, GOAL.x].map(x => yawTo(p, {x: x * p.end, z})); if (Math.abs(p.z - z) < FIELD.close && turn(left, yaw) <= 0 && turn(right, yaw) >= 0) return null
    return this.team(p.end).filter(m => m !== p && !m.has && far(p, m) >= BOT.near && far(p, m) <= FIELD.pass && off(m) <= (this.speeds.look ?? BOT.look)).sort((a, b) => off(a) - off(b))[0] ?? null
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
    const p = this.player; if (this.carrier?.end === -p.end) return this.remote ? this.remote({type: 'tackle', yaw: round(this.#m > 0 ? yaw : yaw + Math.PI)}) : this.tackle(p, yaw)
    if (!this.canHit) { this.on.miss?.(); return false }
    this.#let(p); const to = this.target(yaw + (push?.turn ?? 0), pitch, push?.height)
    if (this.set?.kind === 'penalty') { // the goalkeeper guesses, and is right now and then
      this.set.kicked = true; this.set.left = 1.6; this.#guess(p.end, to.x)
    } else this.set = null
    const mate = this.passing(yaw + (push?.turn ?? 0)); if (mate) { this.passes += 1; this.#pass(mate, spin); this.on.pass?.(); this.#tell(to, 0, mate); return true }
    const {weak, strong} = this.speeds, speed = weak + (strong - weak) * power
    this.shots += 1; this.#launch(this.#scattered(to, power), speed, spin); this.on.kick?.(power, speed); this.#tell(to, power); return true
  }
  /** The ball leaves the one who had it, who cannot take it back at once */
  #let(o) { this.toucher = o; o.has = false; o.free = 0.6; for (const x of this.people()) if (x !== o) x.free = Math.max(x.free, 0.15) }
  #guess(end, x) { this.#dive = {end: -end, x: this.random() < 0.35 ? x : (this.random() - 0.5) * 1.6 * GOAL.x} }
  /** Along the ground, to where the other one will be, and not too fast to stop */
  #pass(to, spin) {
    this.#nobodyWaits(); if (!to.person) to.waits = true; const arrives = 4.5; let d = far(this.ball, to), at = to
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

  /** A person takes the ball from an opponent: a push close to them, while looking at them */
  tackle(p, yaw, more = 0) {
    const b = this.ball, o = this.holder; if (o?.end !== -p.end) return false
    if (o.calm || far(p, o) > TACKLE + more || Math.abs(turn(yaw, yawTo(p, o))) > 1.2) { this.on.miss?.(); return false }
    if (fromBehind(o, o.faced, p)) { this.#foul(p, o); return true }
    const d = far(b, p) || 1; o.has = false; o.stun = 1.3; o.free = 1; p.free = Math.min(p.free, 0.1); Object.assign(b, {vx: (p.x - b.x) / d * 3.5, vz: (p.z - b.z) / d * 3.5}); this.on.tackle?.({by: side(p), who: p, from: o}); return true
  }
  /** The end of a tackle of a bot: the ball of the player, or that of another bot, who loses it every second time */
  #robbed(o) {
    const b = this.ball, c = this.holder; o.plan = null
    if (c && !c.person && c.end !== o.end) {
      o.cool = 1.5; if (c.calm || far(o, b) > 1.8 || this.random() < 0.5) return
      const d = far(o, c) || 1; c.has = false; c.stun = 1; Object.assign(b, {vx: (o.x - c.x) / d * 3, vz: (o.z - c.z) / d * 3}); this.on.clash?.(); return
    }
    if (!c?.person || c.end === o.end || Math.min(far(o, c), far(o, b) + 0.6) > 2.4) { o.cool = 1; return }
    for (const x of o.end > 0 ? this.mates : this.foes) x.cool = Math.max(x.cool, 2); o.cool = 3.5; if (fromBehind(c, c.faced, o)) return this.#foul(o, c)
    const d = far(o, c) || 1; c.has = false; c.free = 1; Object.assign(b, {vx: (o.x - c.x) / d * 3.5, vz: (o.z - c.z) / d * 3.5}); this.on.tackle?.({by: side(o), who: o, from: c})
  }
  #foul(o, victim) {
    const penalty = inArea(victim, o.end); this.on.foul?.({by: side(o), penalty, who: o, from: victim}); this.give(penalty ? 'penalty' : 'free', side(victim), victim)
  }
  /** Stops the game for a free kick or a penalty, and puts everybody in their places */
  give(kind, to, at = this.ball) {
    if (this.#scored) return false
    const b = this.ball, end = to === 'us' ? 1 : -1, line = this.#line(end), still = {vx: 0, vz: 0}
    const spot = kind === 'penalty' ? {x: 0, z: line + end * FIELD.spot} : {x: clamp(at.x, 0.5 - FIELD.x, FIELD.x - 0.5), z: clamp(at.z, 2.5 - FIELD.z, FIELD.z - 2.5)}
    const d = Math.hypot(spot.x, spot.z - line), u = {x: spot.x / d, z: (spot.z - line) / d}, near = list => list.sort((a, b) => far(a, spot) - far(b, spot)) // u: from the goal to the ball
    const people = this.people(end).filter(p => FIELD.team < 5 || kind === 'penalty' || p === at || far(p, spot) < 30), ours = this.team(end); let taker = people.includes(at) ? at : near([...people])[0] ?? near([...ours])[0] ?? null
    if (kind === 'penalty') { this.#turns[end] = (this.#turns[end] ?? -1) + 1; taker = people.length ? people[this.#turns[end] % people.length] : (end > 0 ? this.mates : this.foes)[0] } // people one after another, or Blitzen
    this.#touched(); this.#lost = 0; this.#dive = null; for (const x of [this.player, ...this.bots]) Object.assign(x, {has: false, waits: false, wind: 0, stun: 0, plan: null, goal: null, spot: null})
    this.set = {kind, to, wait: 1.6, left: 10, spot, kicked: false, taker}; Object.assign(b, {...spot, y: R, vy: 0, spin: 0, ...still})
    const others = near(this.team(-end)), put = (o, x, z) => this.#place(o, x, z)
    if (kind === 'penalty') { for (const o of this.team()) if (o !== taker) { const {x, z} = this.#waiting(o); put(o, x, z) } }
    else {
      const wall = others.find(o => !o.person); if (wall && people.length) put(wall, spot.x - u.x * FIELD.apart, end * Math.max(1.2 - FIELD.z, end * (spot.z - u.z * FIELD.apart)))
      for (const p of others.filter(o => o.person)) { // the people of the others stand back
        const n = far(p, spot), apart = FIELD.apart; if (n >= apart) continue
        const v = n > 0.1 ? {x: (p.x - spot.x) / n, z: (p.z - spot.z) / n} : u; let x = spot.x + v.x * apart, z = spot.z + v.z * apart; if (Math.abs(x) > FIELD.edgeX - 0.6) x = spot.x - v.x * apart; if (Math.abs(z) > FIELD.z - 0.4) z = spot.z - v.z * apart; put(p, x, z)
      }
    }
    if (taker) { const k = taker.person ? AT_FEET : 0.9; put(taker, clamp(spot.x + u.x * k, 0.6 - FIELD.edgeX, FIELD.edgeX - 0.6), spot.z + u.z * k); if (!taker.person) taker.yaw = yawTo(u, {x: 0, z: 0}) }
    return true
  }
  /** Puts somebody somewhere; a phone learns it from the number */
  #place(o, x, z) { Object.assign(o, {x, z, vx: 0, vz: 0, gap: null}); o.placed += 1 }
  /** Where somebody waits during a penalty: behind the ball, next to the others */
  #waiting(o) { const {spot, to} = this.set, i = (o.end > 0 ? this.mates : this.foes).indexOf(o); return {x: i < 0 ? 0 : -o.end * ([3.5, 5.5, 1.5, 7.5][i] ?? 1.5 + 2 * i), z: spot.z + (to === 'us' ? 1 : -1) * FIELD.back} }
  #setPiece(dt) {
    const s = this.set, {taker} = s; if (!s.kicked) Object.assign(this.ball, {...s.spot, y: R, vx: 0, vy: 0, vz: 0})
    if (s.wait) { s.wait = Math.max(0, s.wait - dt); return }
    if (taker && !taker.person) {
      if (s.kind === 'free') { Object.assign(taker, {has: true, calm: 1.2, held: 0}); this.set = null; return }
      if (!s.kicked) { const x = this.#strike(taker, 0.65); s.kicked = true; s.left = 1.6; this.#guess(taker.end, x) }
    }
    s.left -= dt; if (s.left <= 0) { this.set = this.#dive = null; this.#pause() } // nobody waits forever
  }
  /** The bots let people begin */
  #pause() { for (const o of this.bots) if (!o.person && this.#computer(o.end)) o.rest = 1.5 }
  #nobodyWaits() { for (const o of this.bots) o.waits = false }
  /** A shot of a bot at the goal of the others, sometimes past it, and in a penalty to one side; says where it goes */
  #strike(who, aside = 0) {
    const r = (this.random() - 0.5) * 2, x = aside ? (Math.sign(r) * aside + r * (1.1 - aside)) * (GOAL.x - POST - R) : r * (GOAL.x + 0.4); who.has = false; who.kicked = this.#time; for (const o of this.people()) o.free = 0.6
    this.#launch({x, y: 0.4 + this.random() * (GOAL.y - 0.5), z: -who.end * FIELD.z}, 17, 0); this.toucher = who; this.on.kick?.(0.5, undefined, who); return x
  }

  // The bots. One of a team goes for the ball, one stays back, and the others run into free space, or, when the other team has the ball, stay with its players
  /** The players of the other team, for a bot */
  #against(o) { return this.team(-o.end) }
  #think(team, dt) {
    const {ball: b, set: s, holder} = this, all = team.filter(o => o.plays && !o.person); if (!all.length) return
    const end = team[0].end, people = this.people(end), home = {x: 0, z: end * FIELD.z}, held = holder?.end // whose the ball is: an end, too
    for (const o of all) { for (const n of ['calm', 'stun', 'rest', 'cool']) o[n] = Math.max(0, o[n] - dt); o.faced = o.recall(this.#time, o.yaw); o.to = null; o.speed = BOT.speed * FIELD.quick * (people.length ? 1 : this.speeds.foe ?? 1) }
    if (this.#scored) { for (const o of all) o.has = o.waits = false; return }
    if (s?.kind === 'penalty') { for (const o of all) if (o !== s.taker) o.to = this.#waiting(o); return }
    // Who does what; whoever has a role gives it up only for one who is clearly nearer
    const able = all.filter(o => !o.has && !o.stun && !o.rest && o !== s?.taker), coming = {x: b.x + b.vx * 0.3, z: b.z + b.vz * 0.3}, first = (list, role, at) => { const d = o => far(o, at) - (o.role === role ? 1.5 : 0); return list.reduce((a, o) => !a || d(o) < d(a) ? o : a, null) }
    let chaser = null; const waiting = all.find(o => o.waits)
    if (held !== end && !waiting && !s) { chaser = first(able, 'ball', coming); if (chaser && people.some(p => held ? far(p, holder) < 3 : far(p, coming) < far(chaser, coming) + 1)) chaser = null } // one of the people goes for it
    const rest = able.filter(o => o !== chaser && !o.waits), posts = this.#posts(end), back = posts ? null : all.length + people.length > 3 && !people.some(p => p.back) && rest.length > (all.length > 2 ? 1 : 0) ? first(rest, 'back', home) : null // unless one of the people does
    for (const o of all) { o.role = o === chaser ? 'ball' : o === back ? 'back' : 'free'; if (o !== chaser || !holder?.person) o.plan = null; if (o !== chaser) o.wind = 0 }
    if (back) { const k = held === end ? 0.5 : 0.35; back.to = {x: b.x * k, z: home.z + (b.z - home.z) * k} }
    const free = rest.filter(o => o !== back)
    if (posts) this.#positions(free, posts, all)
    else if (held && held !== end) { // each stays with somebody, between them and the goal, the most dangerous one first
      const loose = this.#against(all[0]).filter(x => x !== holder).sort((x, y) => far(x, home) - far(y, home)), left = [...free]
      for (const x of loose) { const o = left.sort((a, b) => far(a, x) - far(b, x)).shift(); if (!o) break; const d = far(x, home) || 1; o.to = {x: x.x - x.x / d * 1.5, z: x.z + (home.z - x.z) / d * 1.5} }
      for (const o of left) o.to = this.#space(o, all)
    } else for (const o of free) o.to = this.#space(o, all)
    if (chaser) this.#chase(chaser, holder, coming, dt)
    for (const o of all) {
      if (o.has) this.#bring(o, dt)
      else if (o.waits) this.#receive(o)
      if (!o.has && !o.stun && !o.rest && !this.holder && !s && this.#time - o.kicked > 0.7 && far(o, b) < BOT.takes && b.y < 1.2 && (o.waits || Math.hypot(b.vx, b.vz) < 6) && !people.some(p => far(p, b) < 1.9)) {
        this.#nobodyWaits(); Object.assign(o, {has: true, calm: 0.6, goal: null, held: 0, wind: 0}); this.#curl = null; this.on.bounce?.(4)
      }
    }
  }
  /** Who of a large team has which position, or null for a small one: a defender among the people changes places with a bot */
  #posts(end) {
    const list = this.#list(end); if (list.filter(o => o.plays).length < 7) return null
    const posts = POSTS.slice(0, list.length); let k = BACKS; list.forEach((o, i) => { if (o.person && o.back) { [posts[i], posts[k]] = [posts[k], posts[i]]; k++ } }); return new Map(list.map((o, i) => [o, posts[i]]))
  }
  /** The places of a team, also those where nobody plays */
  #list(end) { return end < 0 ? this.foes : this.player.plays ? [this.player, ...this.mates] : this.mates }
  /** A large team keeps its positions, which move with the ball: wide with the ball, and close together without it, when each also stays with an opponent who comes near */
  #positions(free, posts, all) {
    const b = this.ball, end = all[0].end, own = (this.holder ?? this.toucher)?.end === end, ball = (FIELD.z - b.z * end) / (2 * FIELD.z), home = {x: 0, z: end * FIELD.z}
    for (const o of free) {
      const [x, deep] = posts.get(o), at = clamp(0.55 * deep + 0.45 * ball + (own ? 0.05 : -0.04), 0.07, 0.92), side = x * end * FIELD.x
      o.post = {x: clamp(own ? side * 0.95 + b.x * 0.12 : side * 0.62 + b.x * 0.35, 1.5 - FIELD.x, FIELD.x - 1.5), z: end * FIELD.z * (1 - 2 * at)}; o.to = own ? this.#space(o, all, o.post) : o.post; if (!own) o.spot = null
    }
    if (own) return
    const left = [...free]; for (const x of this.#against(all[0]).filter(x => x !== this.holder).sort((x, y) => far(x, home) - far(y, home))) { // the most dangerous one first
      const o = left.filter(o => far(o.post, x) < 11).sort((a, b) => far(a, x) - far(b, x))[0]; if (!o) continue
      left.splice(left.indexOf(o), 1); const d = far(x, home) || 1; o.to = {x: x.x - x.x / d * 1.8, z: x.z + (home.z - x.z) / d * 1.8}
    }
  }
  /** Free space for a pass: the best of some places, away from the others, and ahead, or, for one with a position, near it; kept for a while */
  #space(o, team, post = null) {
    const b = this.ball, on = -o.end, others = this.#against(o); if (o.spot && this.#time < o.until && (post || far(o, o.spot) > 0.6)) return o.spot
    const h = this.holder, at = h?.person && h.end === o.end ? h : b; if (at.x * o.side > 2 && team.length < 3) o.side *= -1
    const inside = c => ({x: clamp(c.x, 1 - FIELD.x, FIELD.x - 1), z: clamp(c.z, 4.5 - FIELD.z, FIELD.z - 4.5)}), nearest = (c, list) => Math.min(9, ...list.map(x => far(c, x)))
    const places = (post ? [post, ...Array.from({length: 6}, () => ({x: post.x + (this.random() - 0.5) * 16, z: post.z + (this.random() - 0.5) * 16}))] : [{x: o.side * FIELD.wide, z: at.z + on * FIELD.front}, ...Array.from({length: 7}, () => ({x: (this.random() - 0.5) * 2 * FIELD.x, z: at.z + on * FIELD.pass * (this.random() * 0.7 - 0.15)}))]).map(inside)
    const worth = (c, i) => Math.min(5, nearest(c, others)) + 1.5 * Math.min(2, ...others.map(x => aside(x, b, c))) - 0.12 * far(o, c) - Math.max(0, 6 - nearest(c, team.filter(x => x !== o).map(x => x.spot ?? x))) - Math.max(0, 5 - far(c, at)) - 0.3 * Math.max(0, far(c, at) - FIELD.pass * 0.8) + (i ? 0 : 1.5)
    o.spot = places.map((c, i) => [worth(c, i), c]).sort((x, y) => y[0] - x[0])[0][1]; o.until = this.#time + (team.length < 3 ? 0.2 : 1.2 + this.random()); return o.spot
  }
  /** To where a pass comes by */
  #receive(o) {
    const b = this.ball, s = Math.hypot(b.vx, b.vz); o.to = b; if (s >= 3 && far(o, b) < 14) { const t = clamp(((o.x - b.x) * b.vx + (o.z - b.z) * b.vz) / (s * s), 0, 2); o.to = {x: b.x + b.vx * t, z: b.z + b.vz * t}; o.speed *= 1.2 }
    if (s < 3 && this.people(o.end).some(p => far(p, b) < 2)) o.waits = false
  }
  /** After a loose ball, or after the one who has it, to tackle them, now and then the player from behind */
  #chase(o, holder, coming, dt) {
    const b = this.ball, p = holder, winds = () => { if (o.wind) { o.wind = Math.max(0, o.wind - dt); if (!o.wind) this.#robbed(o); return true } }, strikes = () => { o.wind = 0.35; o.kicked = this.#time }
    if (!holder) { o.to = coming; o.wind = 0; return }
    const f = ahead(holder.yaw)
    if (!holder.person) { o.to = o.cool ? {x: holder.x + f.x * 3, z: holder.z + f.z * 3} : {x: b.x + f.x * 0.6, z: b.z + f.z * 0.6}; if (!winds() && !o.cool && !holder.calm && far(o, b) < 1.4) strikes(); return }
    o.plan ??= this.random() < (this.speeds.rear ?? 0) ? 'rear' : 'front'; const rear = o.plan === 'rear', close = rear ? far(o, p) < 1.5 : far(o, b) < 1.2 || far(o, p) < 1.7
    o.to = o.cool ? {x: p.x + f.x * 5, z: p.z + f.z * 5} : rear ? {x: p.x - f.x * 0.9, z: p.z - f.z * 0.9} : {x: p.x + f.x * 2.4, z: p.z + f.z * 2.4}
    if (!winds() && !o.cool && close && fromBehind(p, p.yaw, o) === rear) strikes()
  }
  /** With the ball: shoots, passes, a teammate most of all to the player, or runs on to the goal */
  #bring(o, dt) {
    const people = this.people(o.end), ours = people.length > 0, goal = {x: 0, z: -o.end * FIELD.z}, others = this.#against(o), nearest = others.reduce((a, x) => !a || far(x, o) < far(a, o) ? x : a, null), pressed = nearest && far(nearest, o) < 2.4; o.held += dt
    const off = Math.abs(turn(o.yaw, yawTo(o, goal))), waits = people.some(p => far(p, goal) < FIELD.shoots + 3.5 && far(p, o) > 3) // one of the people is in a good place
    if (far(o, goal) < FIELD.shoots + (ours ? 0.5 : 0) && off < 1 && (ours ? !waits && o.held > (pressed ? 0.6 : 1.2) : !o.calm)) { this.#strike(o); o.rest = ours ? 0 : 1; o.goal = null; return }
    if (o.held > (pressed ? 0.7 : waits ? 0.9 : 1.6)) {
      const friends = this.team(o.end).filter(x => x !== o)
      const worth = x => { const d = far(x, o), lane = Math.min(3, ...others.map(y => aside(y, o, x))); return d < BOT.near || d > FIELD.pass ? -9 : lane < 0.9 ? (x.person && o.held > 3 ? 0 : -9) : lane + Math.min(4, ...others.map(y => far(x, y))) + (far(o, goal) - far(x, goal)) * 0.3 + (x.person ? 5 : 0) + (pressed ? 2 : 0) }
      const [value, to] = friends.map(x => [worth(x), x]).sort((x, y) => y[0] - x[0])[0] ?? [-9]
      if (value > (o.held > 3 ? -1 : 4.5)) { o.has = false; o.kicked = this.#time; o.goal = null; for (const x of this.people()) x.free = 0.15; this.#pass(to, 0); this.on.pass?.(o); return }
    }
    if (!o.goal || far(o, o.goal) < 1.5) o.goal = {x: (this.random() - 0.5) * FIELD.x, z: goal.z - Math.sign(goal.z) * Math.max(3, Math.abs(goal.z - o.z) - 4 - this.random() * 6)} // not straight
    let want = yawTo(o, o.goal); if (nearest && far(o, nearest) < 4.5) { const by = turn(want, yawTo(o, nearest)); if (Math.abs(by) < 1) want -= (Math.sign(by) || 1) * 0.8 } // round them
    o.yaw += clamp(turn(o.yaw, want), -2.2 * dt, 2.2 * dt); const w = ahead(o.yaw), k = 1 - Math.exp(-dt * 6), v = BOT.runs * o.speed / BOT.speed; o.vx += (w.x * v - o.vx) * k; o.vz += (w.z * v - o.vz) * k; this.#carry(o, w, 0.9, dt)
  }
  #move(dt) {
    const {ball: b, set: s} = this, all = this.bots.filter(o => o.plays && !o.person), people = this.people(), k = 1 - Math.exp(-dt * 6)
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
      for (const p of people) apart(o, p, 0.8, 1); if (s?.kind === 'free' && (s.to === 'us') !== o.end > 0) apart(o, s.spot, FIELD.apart, 1)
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
    if (this.#scored) { this.#scored -= dt; if (this.#scored <= 0) { this.#scored = 0; if (this.practice) this.fetch(); else this.kickOff(this.#end < 0 && this.team(-1).length ? 'them' : 'us'); this.on.restart?.() } return }
    const end = b.z < 0 ? -1 : 1, out = b.z * end - FIELD.z // how far over the line of the goal at that end
    if (out > R && out < 0.8 && b.vz * end > 0 && Math.abs(b.x) < GOAL.x && b.y < GOAL.y) {
      this.#scored = this.joy; this.#end = end; this.scorer = this.toucher?.end === -end ? this.toucher : null; this.#netted = false; for (const o of [this.player, ...this.bots]) o.has = false; this.#touched()
      if (end < 0) { this.goals += 1; this.on.goal?.(this.goals) } else { this.against += 1; this.on.conceded?.(this.against) } return
    }
    const past = out > 0.85; if (past && !this.#past && b.vz * end > 3 && Math.abs(b.x) < GOAL.x + 3.5) this.on.wide?.(); this.#past = past
    this.#lost = out > 0 ? this.#lost + dt : 0; if (this.#lost > 1.5) { if (this.practice) return void this.fetch(); const those = this.team(end); this.newBall((those.filter(o => o.person)[0] ? those.filter(o => o.person) : those).sort((x, y) => (y.z - x.z) * end)[0]) } // past a goal it is of those who guard it
  }
  // Several phones: the PC plays the match, and tells the phones its state; a phone moves its own player, and guesses the rest until it hears more
  /** On a phone: how to tell the PC about a hit; there the PC decides about tackles */
  remote = null
  #told = 0; #kickAt = -9; #joyful = false
  #tell(to, power, mate = null) {
    if (!this.remote) return; const b = this.ball, c = this.#curl, m = this.#m; this.#kickAt = this.#time // as the PC sees the field
    this.remote({type: 'kick', n: ++this.#told, ball: [b.x * m, b.y, b.z * m, b.vx * m, b.vy, b.vz * m, b.spin].map(round), curl: c && [c.x * m, c.z * m, c.left].map(round), x: round(to.x * m), power: round(power), mate: mate?.id ?? null})
  }
  /** On the PC: a hit that a phone has made; false when it could not be */
  launched(who, {ball, curl, x, power, mate}) {
    if (!this.can(who, 2)) return false
    mate = this.all[mate]; if (mate?.end !== who.end || mate === who) mate = null; this.#let(who); who.kicked = this.#time; const [bx, by, bz, vx, vy, vz, spin] = ball, fast = Math.max(1, Math.hypot(vx, vy, vz) / 45); Object.assign(this.ball, {x: bx, y: Math.max(R, by), z: bz, vx: vx / fast, vy: vy / fast, vz: vz / fast, spin}); this.#curl = curl && {x: curl[0], z: curl[1], left: curl[2]}
    if (this.set?.kind === 'penalty') { this.set.kicked = true; this.set.left = 1.6; this.#guess(who.end, x) } else this.set = null
    this.#nobodyWaits(); if (mate) { if (!mate.person) mate.waits = true; this.on.pass?.(who) } else this.on.kick?.(power, Math.hypot(vx, vz), who); return true
  }
  /** On the PC: where a phone says its player is; n: the number of the last time they were placed, as far as the phone knows */
  moved(o, n, [x, z, vx, vz, yaw]) {
    o.yaw = yaw; if (n !== o.placed) return; const inX = clamp(x, 0.6 - FIELD.edgeX, FIELD.edgeX - 0.6), inZ = clamp(z, 0.4 - FIELD.z, FIELD.z - 0.4)
    Object.assign(o, {vx: clamp(vx, -15, 15), vz: clamp(vz, -15, 15), gap: {x: inX - o.x, z: inZ - o.z}, quiet: 0})
  }
  /** Moves somebody whom another device moves: on as before, and towards where they were said to be */
  #glide(o, dt) {
    if ((o.quiet = (o.quiet ?? 0) + dt) > 0.5) o.vx = o.vz = 0
    o.x += o.vx * dt; o.z += o.vz * dt; this.#close(o, dt, 14)
    o.x = clamp(o.x, 0.6 - FIELD.edgeX, FIELD.edgeX - 0.6); o.z = clamp(o.z, 0.4 - FIELD.z, FIELD.z - 0.4)
  }
  #close(o, dt, quick) { const g = o.gap; if (!g) return; const k = Math.hypot(g.x, g.y ?? 0, g.z) > 4 ? 1 : 1 - Math.exp(-dt * quick); for (const c of Object.keys(g)) { const by = g[c] * k; o[c] += by; g[c] -= by } }
  /** On the PC: all that the phones need to know */
  state() {
    const {all} = this, s = this.set, b = this.ball, c = this.#curl
    return {ball: [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.spin].map(round), curl: c && [c.x, c.z, c.left].map(round), keepers: [round(this.keeper.x), round(this.guard.x)],
      all: all.map(o => [round(o.x), round(o.z), round(o.vx), round(o.vz), round(o.yaw), (o.has ? 1 : 0) + (o.person ? 2 : 0) + (this.#time - o.kicked < 0.45 ? 4 : 0) + (o.calm ? 8 : 0), o.placed]),
      set: s && [s.kind, s.to, round(s.wait), round(s.left), round(s.spot.x), round(s.spot.z), s.kicked, all.indexOf(s.taker)], scored: this.#scored ? [round(this.#scored), this.#end, all.indexOf(this.scorer)] : null, goals: [this.goals, this.against]}
  }
  /** On a phone: hears the state from the PC. me: the number of the player, in the first half of the list for the first team, and in the second for the other, which sees the field from its own end. heard: the last hit that the PC knows; late: how old it all is, in seconds */
  follow({ball, curl, keepers, all, set, scored, goals}, {me, heard = 0, late = 0}) {
    const n = all.length / 2, m = this.#m = me < n ? 1 : -1, own = i => i < n === me < n, mine = all.map((_, i) => i).filter(i => own(i) && i !== me), theirs = all.map((_, i) => i).filter(i => !own(i)), who = i => i === me ? this.player : own(i) ? this.mates[mine.indexOf(i)] : this.foes[theirs.indexOf(i)]
    const waiting = heard < this.#told && this.#time - this.#kickAt < 1.5 // for the PC to hear of a hit
    all.forEach(([x, z, vx, vz, yaw, flags, placed], i) => {
      const o = who(i), at = {x: x * m, z: z * m}, new_ = o.placed !== placed; o.plays = true; o.id = i; o.calm = flags & 8 ? 1 : 0; if (!(waiting && o === this.player)) o.has = Boolean(flags & 1)
      if (o === this.player) { if (new_) Object.assign(o, at, {vx: 0, vz: 0, placed}); return }
      o.person = Boolean(flags & 2); o.to = null; if (flags & 4 && this.#time - o.kicked > 0.45) o.kicked = this.#time
      Object.assign(o, {vx: vx * m, vz: vz * m, turned: m > 0 ? yaw : yaw + Math.PI, quiet: 0, placed}); if (new_) Object.assign(o, at, {gap: null}); else o.gap = {x: at.x + o.vx * late - o.x, z: at.z + o.vz * late - o.z}
    })
    const [front, own_] = m > 0 ? keepers : [-keepers[1], -keepers[0]]; this.keeper.gap = {x: front - this.keeper.x}; this.guard.gap = {x: own_ - this.guard.x}
    this.set = set && {kind: set[0], to: m > 0 === (set[1] === 'us') ? 'us' : 'them', wait: set[2], left: set[3], spot: {x: set[4] * m, z: set[5] * m}, kicked: set[6] || waiting, taker: set[7] < 0 ? null : who(set[7])}
    this.#scored = scored ? scored[0] : 0; if (scored) { if (this.#end !== scored[1] * m || !this.#joyful) this.#netted = false; this.#end = scored[1] * m } this.#joyful = Boolean(scored); this.scorer = scored?.[2] >= 0 ? who(scored[2]) : null;
    [this.goals, this.against] = m > 0 ? goals : [goals[1], goals[0]]
    if (waiting) return
    const [x, y, z, vx, vy, vz, spin] = ball, b = this.ball; this.#curl = curl && {x: curl[0] * m, z: curl[1] * m, left: curl[2]}
    if (this.player.has && far(b, this.player) < 3) { b.gap = null; return } // the ball at one's own feet does not wait for the PC
    Object.assign(b, {vx: vx * m, vy, vz: vz * m, spin, gap: {x: x * m + vx * m * late - b.x, y: y - b.y, z: z * m + vz * m * late - b.z}})
  }
  /** On a phone: a step of time between two states */
  drift(dt, input = {}) {
    this.#time += dt; const p = this.player, s = this.set; this.#walk(p, dt, input); p.free = Math.max(0, p.free - dt); if (s) { if (s.wait) s.wait = Math.max(0, s.wait - dt); else s.left -= dt }
    for (const o of this.bots) { this.#glide(o, dt); o.yaw += turn(o.yaw, o.turned ?? 0) * (1 - Math.exp(-dt * 12)) }
    for (const k of [this.keeper, this.guard]) this.#close(k, dt, 10)
    if (p.has) this.#carry(p, ahead(p.yaw), AT_FEET, dt); this.#fly(dt); this.#close(this.ball, dt, 12); this.ball.y = Math.max(R, this.ball.y)
  }
  /** On a phone: where its player is, as the PC sees the field */
  whereabouts() { const p = this.player, m = this.#m; return [p.x * m, p.z * m, p.vx * m, p.vz * m, m > 0 ? p.yaw : p.yaw + Math.PI].map(round) }

  /** Brings the ball to the feet of the player, wherever it is, also from the teammate */
  fetch() {
    if (this.#scored) return false
    const p = this.player, f = ahead(p.yaw); this.#lost = 0; p.free = 0; this.#clear(); this.#pause()
    Object.assign(this.ball, {x: clamp(p.x + f.x * AT_FEET, 0.5 - FIELD.edgeX, FIELD.edgeX - 0.5), y: 0.5, z: clamp(p.z + f.z * AT_FEET, 0.5 - FIELD.z, FIELD.z - 0.5), vx: p.vx, vy: 0, vz: p.vz, spin: 0}); return true
  }
  /** Seconds of play so far; it stands still with the match */
  get time() { return this.#time }
  /** After a goal of the player's team */
  get celebrating() { return this.#scored > 0 && this.#end < 0 }
  /** After a goal, whoever scored */
  get stopped() { return this.#scored > 0 }
  #clear() { this.#touched(); this.#dive = this.set = null; for (const o of [this.player, ...this.bots]) { o.waits = o.has = false; o.free = 0 } }
  newBall(near = this.player) { this.#lost = 0; this.#clear(); for (const o of this.bots) if (this.#computer(o.end)) o.rest = near.person ? 2 : 0 // falls down not far from the player, or right at a bot, towards the middle
    const p = near, a = Math.atan2(-p.x, -p.z) + (this.random() - 0.5) * 2, d = near.person ? 4 + this.random() * 4 : 1; Object.assign(this.ball, {x: clamp(p.x + Math.sin(a) * d, 1 - FIELD.x, FIELD.x - 1), y: 3, z: clamp(p.z + Math.cos(a) * d, 3 - FIELD.z, FIELD.z - 3), vx: 0, vy: 0, vz: 0, spin: 0}) }
  /** Everybody and the ball stand still, as nobody plays */
  halt() { const still = {vx: 0, vz: 0}; Object.assign(this.player, still); Object.assign(this.ball, {vy: 0, spin: 0, ...still}); this.#clear(); for (const o of this.bots) Object.assign(o, {kicked: -9, wind: 0, ...still}) }
  /** Where somebody of a large team stands at the kick-off, in their own half, and outside of the circle when the others begin */
  #lineUp([x, deep], begins) { const at = {x: x * FIELD.x * 0.9, z: FIELD.z * Math.max(0.06, 1 - deep * 1.18)}, near = FIELD.circle + 1.5; return [at.x, begins || Math.hypot(at.x, at.z) > near ? at.z : Math.sqrt(near ** 2 - Math.min(near, Math.abs(at.x)) ** 2)] }
  /** At the beginning of a half, and after a goal: the ball in the middle, for 'us' or 'them', after a goal for those who let it in, and everybody in their own half */
  kickOff(to) {
    this.#lost = 0; this.#clear(); const first = to === 'us' ? 1 : -1, {wide} = FIELD, places = [[-wide, 2.5], [wide, 2.5], [0, FIELD.z * 0.6]]; Object.assign(this.ball, {x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, spin: 0})
    for (const end of [1, -1]) { // people in the attack in front, the bots next to them, and people who defend at the back
      const begins = end === first, rank = o => !o.person ? 1 : o.back ? 2 : 0, list = [this.player, ...(end > 0 ? this.mates : this.foes)].filter(o => o.end === end && (o.plays || o !== this.player)).sort((a, b) => rank(a) - rank(b))
      const posts = this.#posts(end), lead = posts && [...posts].find(([, at]) => at === POSTS[0])[0]
      list.forEach((o, i) => {
        const bots = this.#computer(end), middle = begins ? [0, o.person ? AT_FEET : 0.9] : [bots ? 2 * end * -1 : 0, FIELD.circle + 1], [x, z] = !i ? middle : posts ? this.#lineUp(posts.get(o === lead ? list[0] : o), begins) : places[i - 1] ?? this.#lineUp(POSTS[i], begins); this.#place(o, x * end, (z + (bots && i ? 1 : 0)) * end)
        Object.assign(o, {goal: null, spot: null, held: 0, stun: 0, rest: bots && !begins ? 1.5 : 0, calm: 0}); if (!o.person) o.yaw = end > 0 ? 0 : Math.PI
        if (begins && !i && !o.person && o.plays) Object.assign(o, {has: true, calm: 1.2})
      })
    }
  }
}
