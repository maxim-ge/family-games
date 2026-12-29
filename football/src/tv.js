// The broadcast on the PC: the director, who chooses what the camera shows, and how the stands feel; draws nothing.
// The Snowmen play from the left to the right: the main camera stands at the side, at +x, and their goal is at +z
import {FIELD, ahead} from './play.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (dt, quick) => 1 - Math.exp(-dt * quick)
/** Seconds: a look at somebody while nothing happens, at least so long between two of them, and how long the stands groan */
const GLANCE = 2.4, BETWEEN = 13, GROAN = 2.2

export class Director {
  /** What is shown: main, player, fans, goal, or around; who: the one in the picture; team: whose fans */
  kind = 'main'; who = null; team = 0
  #since = 0; #calm = 0; #turn = 0; #stopped = 0; #sad = [0, 0]; #ball = {x: 0, z: 0}; #eye = {x: 0, z: 0}; #wide = 34; #end = 1; #time = 0
  constructor(random = Math.random) { this.random = random }
  /** A shot of the team has missed, been saved, or hit a post; past: the ball has left the field, and so there is time for a look at the stands */
  missed(team, past = false) { this.#sad[team] = GROAN; if (past) this.#show('fans', {team}) }
  #show(kind, {who = null, team = 0} = {}) { if (kind !== this.kind || who !== this.who || team !== this.team) this.#since = 0; Object.assign(this, {kind, who, team}) }

  /** Whether the ball is, or will soon be, near a goal */
  static hot(b) { const z = b.z + b.vz * 0.7; return Math.max(Math.abs(z), Math.abs(b.z)) > FIELD.z * 0.5 || Math.hypot(b.vx, b.vz) > 9 }

  tick(dt, play, match) {
    this.#time += dt; this.#since += dt; this.#sad = this.#sad.map(x => Math.max(0, x - dt)); const {ball: b, set} = play, hot = Director.hot(b)
    this.#stopped = play.stopped ? this.#stopped + dt : 0; this.#calm = hot || play.stopped || set || match.between ? 0 : this.#calm + dt
    if (match.phase === 'rest') this.#show('around')
    else if (match.phase === 'over') this.#ending(play, match)
    else if (play.stopped) this.#goal(play)
    else if (set?.kind === 'penalty') { this.#end = Math.sign(set.spot.z); this.#show('goal') }
    else if (match.phase === 'penalties') { if (this.kind !== 'goal' || this.#since > 1.2) this.#show('main') } // a moment more behind the goal
    else if (set) this.#show(...(set.wait > 0.3 && set.taker ? ['player', {who: set.taker}] : ['main']))
    else if (this.kind === 'fans' || this.kind === 'player') { const past = Math.abs(b.z) > FIELD.z; if (this.#since > GLANCE || hot && !(past && this.kind === 'fans')) this.#show('main') }
    else { this.#show('main'); if (this.#calm > BETWEEN) this.#glance(play) }
    this.#follow(dt, b)
  }
  /** While the ball is far from both goals: the one who has it, or some of the stands, in turns */
  #glance(play) { this.#calm = 0; const n = this.#turn++, who = play.holder ?? play.people()[0]; if (n % 2 === 0 && who) this.#show('player', {who}); else this.#show('fans', {team: n % 4 === 1 ? 0 : 1}) }
  /** After a goal: the ball in the net, the one who scored, their fans, and the fans of the others */
  #goal(play) {
    const t = this.#stopped, team = play.celebrating ? 0 : 1; if (t < 1) this.#show('main')
    else if (t < 3.1 && play.scorer) this.#show('player', {who: play.scorer}); else if (t < 4.4) this.#show('fans', {team}); else this.#show('fans', {team: 1 - team})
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
    this.#ball.z += (z - this.#ball.z) * k; this.#ball.x += (clamp(b.x, -FIELD.x, FIELD.x) * 0.45 - this.#ball.x) * k; this.#eye.z += (this.#ball.z * 0.72 - this.#eye.z) * k; this.#wide += (34 - 9 * near - this.#wide) * ease(dt, 1.4)
  }
  /** Where the camera is, where to it looks, and its angle up and down, in degrees; all for a wide screen */
  get shot() {
    const s = this.#since, {who, team} = this, far = FIELD.edgeX + 8.5, v = (x, y, z) => ({x, y, z})
    if (this.kind === 'player') { const a = who.yaw + 0.5 - s * 0.12, f = ahead(a); return {eye: v(who.x + f.x * 3.4, 1.25, who.z + f.z * 3.4), to: v(who.x, 1.15, who.z), fov: 40} }
    if (this.kind === 'fans') { const z = (team ? -1 : 1) * FIELD.edgeZ * 0.42 + s * 0.35; return {eye: v(-FIELD.edgeX + 3.2, 2.9, z), to: v(-FIELD.edgeX - 3, 2.05, z), fov: 38} }
    if (this.kind === 'goal') { const e = this.#end; return {eye: v(-1.1, 2.5, e * (FIELD.z + 3)), to: v(0, 0.9, e * (FIELD.z - FIELD.spot - 1)), fov: 48} }
    if (this.kind === 'around') { const a = this.#time * 0.09; return {eye: v(Math.sin(a) * (FIELD.edgeX - 1), 5.5, Math.cos(a) * (FIELD.edgeZ - 5)), to: v(0, 0.6, 0), fov: 46} }
    return {eye: v(far, 4 + FIELD.edgeX * 0.5, this.#eye.z), to: v(this.#ball.x, 0.4, this.#ball.z), fov: this.#wide}
  }
}
