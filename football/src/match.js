// A match over the play: two halves with a rest between them, the end, and, after a draw, penalties; draws nothing. Times in seconds.
// The teams do not change ends for the second half: the way to the goal stays the same for a player who turns their body.

const REST = 15, KICKS = 3, LATE = 2.5, BREATH = 1.5

/** How hard the opponents are: how fast they run, and how fast their goalkeeper is */
export const LEVELS = {easy: {foe: 0.8, rudolf: 0.7}, medium: {foe: 1, rudolf: 1}, hard: {foe: 1.2, rudolf: 1.4}}

/** Who has won the penalties, 'us' or 'them', or null: three each, less when the others cannot catch up any more, then one each until somebody leads. Each is a list of whether they scored */
export function decided({us, them}) {
  const n = list => list.filter(Boolean).length, lead = n(us) - n(them), left = list => Math.max(0, KICKS - list.length)
  if (us.length >= KICKS && them.length >= KICKS) return us.length === them.length && lead ? lead > 0 ? 'us' : 'them' : null
  return lead > left(them) ? 'us' : -lead > left(us) ? 'them' : null
}

export class Match {
  /** first, rest, second, penalties, or over */
  phase = 'first'
  /** The penalties so far: whether each was scored */
  kicks = {us: [], them: []}
  winner = null
  #late = 0; #breath = 0; #kicker = null; #before = 0; #score = null
  /** half: how long each is. on.phase(phase): a new one has begun; on.missed(who): a penalty was not scored */
  constructor(play, {half = 120, on = {}} = {}) { Object.assign(this, {play, half, on, left: half}); play.kickOff('us') }

  /** The goals of the match, without those of the penalties after it */
  get score() { return this.#score ?? {us: this.play.goals, them: this.play.against} }
  /** Nobody plays: in the rest, and after the end */
  get between() { return this.phase === 'rest' || this.phase === 'over' }

  /** Nobody plays, or not yet: also before each penalty */
  get paused() { return this.between || this.phase === 'penalties' && !this.#kicker }

  tick(dt, input) {
    if (this.phase === 'over') return
    if (this.phase === 'rest') { this.left -= dt; if (this.left <= 0) this.goOn(); return }
    if (!this.paused) this.play.tick(dt, input)
    if (this.phase === 'penalties') return this.#penalties(dt)
    this.left = Math.max(0, this.left - dt); if (this.left || this.#unfinished(dt)) return
    if (this.phase === 'first') { this.play.halt(); this.left = REST; this.#begin('rest') } else this.#fullTime()
  }
  /** The second half, also before the rest is over */
  goOn() { if (this.phase !== 'rest') return; this.left = this.half; this.#late = 0; this.play.kickOff('them'); this.#begin('second') }

  #begin(phase) { this.phase = phase; this.on.phase?.(phase) }
  /** The time is up, but a goal is being celebrated, a penalty is taken, or a shot is on its way */
  #unfinished(dt) {
    const {play, play: {ball: b, set}} = this; if (play.stopped || set?.kind === 'penalty') return true
    const shot = !play.hasBall && !play.carrier && Math.abs(b.vz) > 6; return shot && (this.#late += dt) < LATE
  }
  #fullTime() {
    const {us, them} = this.#score = {...this.score}
    if (us !== them || !this.play.team(-1).length) return this.#over(us > them ? 'us' : us < them ? 'them' : null)
    this.play.halt(); this.#breath = BREATH; this.#begin('penalties')
  }
  #over(winner) { this.winner = winner; this.left = 0; this.play.halt(); this.#begin('over') }
  #scored(who) { return who === 'us' ? this.play.goals : this.play.against }
  /** One after another, the player's team first */
  #penalties(dt) {
    const {play, kicks} = this
    if (this.#kicker) {
      if (play.set || play.stopped) return
      const who = this.#kicker, scored = this.#scored(who) > this.#before; kicks[who].push(scored); this.#kicker = null; if (!scored) this.on.missed?.(who)
      const winner = decided(kicks); if (winner) return this.#over(winner)
      play.halt(); this.#breath = scored ? 0 : BREATH // after a goal everybody has had a rest
    }
    if ((this.#breath -= dt) > 0) return
    this.#kicker = kicks.us.length > kicks.them.length ? 'them' : 'us'; this.#before = this.#scored(this.#kicker); play.give('penalty', this.#kicker); this.on.kick?.(this.#kicker)
  }
}

/** In place of a match: no clock, no halves, and no end */
export class Training {
  phase = 'training'; kicks = {us: [], them: []}; winner = null; left = Infinity; between = false; paused = false
  constructor(play) { this.play = play; play.practice = true; play.joy = 2; play.kickOff('us') }
  get score() { return {us: this.play.goals, them: this.play.against} }
  tick(dt, input) { this.play.tick(dt, input) }
}
