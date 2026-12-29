// The broadcast on the PC: the director, who chooses what the camera shows, and how the stands feel; draws nothing.
// The Snowmen play from the left to the right: the main camera stands at the side, at +x, and their goal is at +z
import {FIELD, GOAL, ahead} from './play.js'
import {turn} from './sensors.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (dt, quick) => 1 - Math.exp(-dt * quick)
/** Seconds: a look at somebody while nothing happens, at least so long between two of them, and how long the stands groan */
const NET = 0.8, SCORER = 1.9, FANS = 2.8 // after a goal, until when each of them is shown; then the replay
const GLANCE = 2.4, BETWEEN = 13, GROAN = 2.2

/** The last seconds of the match, where everybody and the ball were, to show a goal again; no picture is kept, as they are drawn anew */
export class Tape {
  #list = []; #hit = -9; #goal = null
  static KEEPS = 4; static BEFORE = 0.45; static AFTER = 0.35; static LONGEST = 1.7
  /** For every picture of a match; after a goal a moment more, and then what is there is kept until the game goes on */
  write(play) {
    const time = play.time, list = this.#list; if (time < (list.at(-1)?.time ?? 0)) { list.length = 0; this.#hit = -9 } if (play.stopped) this.#goal ??= {time, end: Math.sign(play.ball.z)}; else this.#goal = null
    if (this.#goal && time > this.#goal.time + Tape.AFTER + 0.1 || time === list.at(-1)?.time) return
    const {x, y, z, vx, vy, vz, spin} = play.ball; list.push({time, ball: {x, y, z, vx, vy, vz, spin}, keepers: [play.keeper.x, play.guard.x], guarded: play.keeper.plays, all: play.all.map(o => ({x: o.x, z: o.z, yaw: o.yaw, vx: o.vx, vz: o.vz, plays: o.plays, person: o.person, kick: play.kicks(o)}))})
    while (list[0].time < time - Tape.KEEPS) list.shift()
  }
  /** Somebody has hit the ball */
  hit(play) { this.#hit = play.time }
  /** From when to when the goal is shown again: from just before the last hit, but no more than a moment back */
  get span() { const g = this.#goal; if (!g) return null; const at = this.#hit > g.time - Tape.LONGEST ? this.#hit : g.time - 1; return {from: Math.max(this.#list[0].time, at - Tape.BEFORE), to: Math.min(this.#list.at(-1).time, g.time + Tape.AFTER), end: g.end} }
  /** Everybody and the ball at a time, between two of the moments that are kept; for drawing in place of the play */
  at(time) {
    const list = this.#list; let i = list.findIndex(x => x.time >= time); if (i < 0) i = list.length - 1; const b = list[i], a = list[Math.max(0, i - 1)], k = b.time > a.time ? clamp((time - a.time) / (b.time - a.time), 0, 1) : 1, mix = (p, q) => p + (q - p) * k, both = (p, q) => Object.fromEntries(Object.keys(q).map(n => [n, typeof q[n] !== 'number' ? q[n] : n === 'yaw' ? p[n] + turn(p[n], q[n]) * k : mix(p[n], q[n])]))
    const all = b.all.map((o, n) => Math.hypot(o.x - a.all[n].x, o.z - a.all[n].z) > 2 ? o : both(a.all[n], o)) // nobody glides to where the game has put them
    return {ball: both(a.ball, b.ball), keeper: {x: mix(a.keepers[0], b.keepers[0]), z: GOAL.z + 0.7, plays: b.guarded}, guard: {x: mix(a.keepers[1], b.keepers[1]), z: -GOAL.z - 0.7, plays: b.guarded}, all}
  }
}

export class Director {
  /** What the replay shows now, in place of the play, and null at other times */
  again = null; tape = new Tape()
  /** What is shown: main, player, fans, goal, replay, or around; who: the one in the picture; team: whose fans */
  kind = 'main'; who = null; team = 0
  #since = 0; #calm = 0; #turn = 0; #stopped = 0; #sad = [0, 0]; #ball = {x: 0, z: 0}; #eye = {x: 0, z: 0}; #wide = 34; #end = 1; #time = 0; #aim = {x: 0, z: 0}
  constructor(random = Math.random) { this.random = random }
  /** A shot of the team has missed, been saved, or hit a post; past: the ball has left the field, and so there is time for a look at the stands */
  missed(team, past = false) { this.#sad[team] = GROAN; if (past) this.#show('fans', {team}) }
  #show(kind, {who = null, team = 0} = {}) { if (kind !== this.kind || who !== this.who || team !== this.team) this.#since = 0; Object.assign(this, {kind, who, team}) }

  /** Whether the ball is, or will soon be, near a goal */
  static hot(b) { const z = b.z + b.vz * 0.7; return Math.max(Math.abs(z), Math.abs(b.z)) > FIELD.z * 0.5 || Math.hypot(b.vx, b.vz) > FIELD.fast }

  tick(dt, play, match) {
    this.tape.write(play); this.again = null; this.#time += dt; this.#since += dt; this.#sad = this.#sad.map(x => Math.max(0, x - dt)); const {ball: b, set} = play, was = this.kind, hot = Director.hot(b)
    this.#stopped = play.stopped ? this.#stopped + dt : 0; this.#calm = hot || play.stopped || set || match.between ? 0 : this.#calm + dt
    if (match.phase === 'rest') this.#show('around')
    else if (match.phase === 'over') this.#ending(play, match)
    else if (play.stopped) this.#goal(play, dt)
    else if (set?.kind === 'penalty') { this.#end = Math.sign(set.spot.z); this.#show('goal') }
    else if (match.phase === 'penalties') { if (this.kind !== 'goal' || this.#since > 1.2) this.#show('main') } // a moment more behind the goal
    else if (set) this.#show(...(set.wait > 0.3 && set.taker ? ['player', {who: set.taker}] : ['main']))
    else if (this.kind === 'fans' || this.kind === 'player') { const past = Math.abs(b.z) > FIELD.z; if (this.#since > GLANCE || hot && !(past && this.kind === 'fans')) this.#show('main') }
    else { this.#show('main'); if (this.#calm > BETWEEN) this.#glance(play) }
    this.#follow(was === 'replay' && this.kind === 'main' ? 9 : dt, b) // after a replay the camera is there at once
  }
  /** While the ball is far from both goals: the one who has it, or some of the stands, in turns */
  #glance(play) { this.#calm = 0; const n = this.#turn++, who = play.holder ?? play.people()[0]; if (n % 2 === 0 && who) this.#show('player', {who}); else this.#show('fans', {team: n % 4 === 1 ? 0 : 1}) }
  /** After a goal: the ball in the net, the one who scored, their fans, and all of it again, slowly, from behind the goal */
  #goal(play, dt) {
    const t = this.#stopped, team = play.celebrating ? 0 : 1; if (t < NET) return this.#show('main')
    if (t < SCORER && play.scorer) return this.#show('player', {who: play.scorer}); if (t < FANS) return this.#show('fans', {team})
    const {from, to, end} = this.tape.span, k = Math.min(1, (t - FANS) / (play.joy - FANS - 0.15)); this.#end = end; this.again = this.tape.at(from + (to - from) * k); if (this.kind !== 'replay') this.#aim = {...this.again.ball}; this.#show('replay')
    const b = this.again.ball, by = ease(dt, 7); this.#aim.x += (b.x - this.#aim.x) * by; this.#aim.z += (b.z - this.#aim.z) * by
  }
  /** After the match: the winners, one after another, and their fans */
  #ending(play, {winner}) {
    if (!winner) return this.#show('around'); const team = winner === 'us' ? 0 : 1, all = play.team(team ? -1 : 1), i = Math.floor(this.#time / 3) % (all.length + 1); i < all.length ? this.#show('player', {who: all[i]}) : this.#show('fans', {team})
  }

  /** How the fans of both teams feel */
  moods(play, match) {
    if (match.phase === 'over') return match.winner ? match.winner === 'us' ? ['joy', 'sad'] : ['sad', 'joy'] : ['calm', 'calm']
    if (play.stopped) return play.celebrating ? ['joy', 'sad'] : ['sad', 'joy']
    const b = play.ball, near = FIELD.z - Math.abs(b.z) < 9, to = b.vz < 0 ? 0 : 1, shot = near && Math.abs(b.vz) > 7 && b.z * b.vz > 0; return this.#sad.map((x, team) => x ? 'sad' : shot && team === to ? 'rise' : 'calm')
  }

  #follow(dt, b) {
    const z = clamp(b.z + b.vz * 0.3, 4.5 - FIELD.z, FIELD.z - 4.5), k = ease(dt, 2.6), near = clamp((Math.abs(b.z) / FIELD.z - 0.35) / 0.4, 0, 1)
    this.#ball.z += (z - this.#ball.z) * k; this.#ball.x += (clamp(b.x, -FIELD.x, FIELD.x) * FIELD.across - this.#ball.x) * k; this.#eye.z += (this.#ball.z * 0.72 - this.#eye.z) * k; this.#wide += (34 - 9 * near - this.#wide) * ease(dt, 1.4)
  }
  /** Where the camera is, where to it looks, and its angle up and down, in degrees; all for a wide screen */
  get shot() {
    const s = this.#since, {who, team} = this, far = FIELD.edgeX + 8.5, v = (x, y, z) => ({x, y, z})
    if (this.kind === 'player') { const a = who.yaw + 0.5 - s * 0.12, f = ahead(a); return {eye: v(who.x + f.x * 3.4, 1.25, who.z + f.z * 3.4), to: v(who.x, 1.15, who.z), fov: 40} }
    if (this.kind === 'fans') { const z = (team ? -1 : 1) * FIELD.edgeZ * 0.42 + s * 0.35; return {eye: v(-FIELD.edgeX + 3.2, 2.9, z), to: v(-FIELD.edgeX - 3, 2.05, z), fov: 38} }
    if (this.kind === 'goal') { const e = this.#end; return {eye: v(-1.1, 2.5, e * (FIELD.z + 3)), to: v(0, 0.9, e * (FIELD.z - FIELD.spot - 1)), fov: 48} }
    if (this.kind === 'replay') { const e = this.#end, {x, z} = this.#aim, back = FIELD.z + GOAL.deep + 2.6; return {eye: v(-Math.sign(x || 1) * GOAL.x * 0.55, GOAL.y + 0.75, e * back), to: v(x * 0.6, 0.9, e * Math.min(FIELD.z - 3, (z * e + FIELD.z - 6) / 2)), fov: 46} }
    if (this.kind === 'around') { const a = this.#time * 0.09; return {eye: v(Math.sin(a) * (FIELD.edgeX - 1), 5.5, Math.cos(a) * (FIELD.edgeZ - 5)), to: v(0, 0.6, 0), fov: 46} }
    return {eye: v(far, 4 + FIELD.edgeX * 0.5, this.#eye.z), to: v(this.#ball.x, 0.4, this.#ball.z), fov: this.#wide * FIELD.zoom}
  }
}
