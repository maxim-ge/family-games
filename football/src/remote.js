// The match as a phone sees it, while the PC plays it; draws nothing

/** How far the clock of the PC is ahead, and so how old what it says is */
export class Clock {
  /** There and back, in ms, the last one */
  lag = null
  #best = Infinity; #ahead = 0; #at = 0
  /** at: when the PC said it, by its clock; sent: when this phone had sent what the PC heard last; held: how long the PC has had that; all in ms. Says how old it is, in seconds */
  hear({at, sent, held}, now) {
    if (sent !== null) {
      const lag = Math.max(0, now - sent - held); this.lag = this.lag === null ? lag : this.lag + (lag - this.lag) * 0.1; this.#best += (now - this.#at) * 0.002; this.#at = now // the quickest answer tells the difference best, and is forgotten slowly
      if (lag <= this.#best) { this.#best = lag; this.#ahead = at + lag / 2 - now }
    }
    return this.#best === Infinity ? 0 : Math.min(0.6, Math.max(0, (now + this.#ahead - at) / 1000))
  }
}

const SILENT = 1.5 // s: with no word from the PC the match stands still
/** The same as Match, for the page, but it only follows the PC. 'us' is the team of this phone */
export class RemoteMatch {
  phase = 'first'; left = 0; kicks = {us: [], them: []}; winner = null; stands = false; score = {us: 0, them: 0}
  #quiet = 0; #waits = false; #before = null
  constructor(play, on = {}) { Object.assign(this, {play, on}) }
  get between() { return this.phase === 'rest' || this.phase === 'over' }
  get silent() { return this.#quiet > SILENT }
  get paused() { return this.between || this.stands || this.silent || this.#waits }
  tick(dt, input) { this.#quiet += dt; this.left = Math.max(0, this.left - (this.stands || this.phase === 'penalties' ? 0 : dt)); if (!this.stands && !this.silent) this.play.drift(dt, this.paused ? {yaw: input.yaw} : input) }
  /** What the PC says about it: us is whether this phone is of the first team */
  hear({phase, left, waits, stands, score, kicks, winner}, us) {
    this.#quiet = 0; const side = who => who && (who === 'us' === us ? 'us' : 'them'), {play, on} = this; Object.assign(this, {left, stands, winner: side(winner), score: us ? {us: score[0], them: score[1]} : {us: score[1], them: score[0]}, kicks: us ? {us: kicks[0], them: kicks[1]} : {us: kicks[1], them: kicks[0]}}); this.#waits = waits
    const was = this.#before, now = this.#before = {goals: play.goals, against: play.against, stopped: play.stopped}
    if (was) { if (now.goals > was.goals) on.goal?.(now.goals); if (now.against > was.against) on.conceded?.(now.against); if (was.stopped && !now.stopped && phase === this.phase) on.restart?.() }
    if (phase !== this.phase) { this.phase = phase; if (was) on.phase?.(phase) }
  }
}
/** What the PC sends of its match */
export const told = (match, stands) => ({phase: match.phase, left: Math.round(match.left * 100) / 100, waits: match.paused && !match.between, stands, score: [match.score.us, match.score.them], kicks: [match.kicks.us, match.kicks.them], winner: match.winner})
