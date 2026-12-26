// The words of each team as they come: each rides down a slope on a sled, and
// joins the list of its team, which keeps moving when it is longer than its place.
import {h} from './ui.js'
import {crest} from 'shared/scene.js'
import {play} from './sound.js'

export const LONG = 6 // letters, for a "wow"
const RIDE = 850 // ms, as in the styles
const calm = matchMedia('(prefers-reduced-motion: reduce)')

const sled = () => { const el = h('span', {class: 'runner'}); el.innerHTML = '<svg viewBox="0 0 120 34"><path d="M8 12h88" stroke="#a8552c" stroke-width="9" stroke-linecap="round"/><path d="M8 8h88" stroke="#d98a4e" stroke-width="3" stroke-linecap="round"/><path d="M24 14v12M78 14v12" stroke="#7b4826" stroke-width="5"/><path d="M4 28h92q18 0 17-18-1-8-9-7" fill="none" stroke="#e8262e" stroke-width="5" stroke-linecap="round"/></svg>'; return el }

export class Lane {
  constructor(team) {
    this.team = team
    this.list = h('ul')
    this.window = h('div', {class: 'window'}, this.list)
    this.slope = h('div', {class: 'slope', 'aria-hidden': 'true'})
    this.slope.innerHTML = '<svg viewBox="0 0 400 90" preserveAspectRatio="none"><path d="M0 14C90 12 150 66 260 74S360 80 400 80V90H0z" fill="#b9d3ee"/><path d="M0 20C90 18 150 71 260 79S360 85 400 85V90H0z" fill="#fff"/></svg>'
    this.el = h('div', {class: `lane from${team}`}, this.slope, this.window)
    this.key = null; this.shown = new Set(); this.rest = 0
    setInterval(() => this.#move(), 40)
  }
  /** Shows the claims of a round; those of a round that was already on come without a ride */
  show(key, claims, silent) {
    if (key !== this.key) { this.key = key; this.shown.clear(); this.list.replaceChildren(); this.slope.querySelectorAll('.rider').forEach(el => el.remove()) }
    for (const claim of claims) {
      if (claim.team !== this.team || this.shown.has(claim.word)) continue
      this.shown.add(claim.word)
      if (silent) this.list.prepend(this.#row(claim))
      else this.#ride(claim)
    }
  }
  #row({word, name, points, status}) {
    return h('li', {class: word.length >= LONG ? 'long' : ''}, h('b', {}, word, status === 'appealed' ? '?' : ''), h('small', {}, name), h('span', {class: 'points'}, `+${points}`))
  }
  #ride(claim) {
    const long = claim.word.length >= LONG, key = this.key, row = this.#row(claim)
    play(long ? 'longWord' : 'word', this.team)
    row.classList.add('new')
    if (calm.matches) return void this.list.prepend(row)
    const rider = h('div', {class: `rider ${long ? 'long' : ''}`}, h('span', {class: 'load'}, crest(this.team), h('b', {}, claim.word)), sled())
    this.slope.append(rider)
    setTimeout(() => {
      rider.remove()
      if (this.key !== key) return // the big word was replaced meanwhile
      this.list.prepend(row); this.window.scrollTop = 0; this.rest = 60
      if (long) row.append(...Array.from({length: 14}, (_, i) => h('i', {class: 'spark', style: `--a:${i * 26}deg;--r:${40 + Math.random() * 60}px`}, '❄')))
    }, RIDE)
  }
  #move() {
    const {window: w} = this, more = w.scrollHeight - w.clientHeight
    if (calm.matches || more < 4 || !w.isConnected || this.rest-- > 0) return
    if (this.at === undefined || Math.abs(this.at - w.scrollTop) > 2) this.at = w.scrollTop
    this.at += 1
    if (this.at >= more) { this.rest = 50; this.at = 0; setTimeout(() => { if (this.rest > 0) w.scrollTo({top: 0, behavior: 'smooth'}) }, 1200) } else w.scrollTop = this.at
  }
}
