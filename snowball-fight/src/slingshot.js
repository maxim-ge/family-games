// The slingshot on a player's device: aiming with a finger, the start of the path, the flight of the snowball,
// and the rolling of the next one. It knows nothing of the network.
import {SIZES, MAX} from './world.js'

const X = 130, Y = 95, PULL = 105, SCALE = 0.57 // the middle of the slingshot, how far it can be pulled, and the size of the path in it: with it, a snowball is as fast here as on the shared screen
const svg = `<svg id="sling" viewBox="0 0 260 225" role="img"><path d="M130 215V140Q128 112 96 78M130 140q2-28 34-62" stroke="#6b3f22" stroke-width="15" fill="none" stroke-linecap="round"/><g id="path"></g><path id="band" stroke="#d6303a" stroke-width="7" fill="none"/><g id="ball"><circle class="rim" fill="none" stroke="#dfe9f7" stroke-width="2" stroke-dasharray="4 5"/><circle class="full" fill="url(#g-snow)" stroke="#9fb9d6"/></g><circle id="flyer" stroke="#9fb9d6" visibility="hidden"/></svg>`

/** onThrow({angle, power, size}) when the player lets go; sound(name, ...) plays */
export function createSlingshot({onThrow, sound}) {
  const box = document.createElement('div'); box.className = 'sling'; box.innerHTML = svg
  const $ = s => box.querySelector(s), root = $('#sling'), dots = $('#path')
  for (let i = 1; i < 9; i++) { const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', 6.5 - i * 0.4); c.setAttribute('opacity', 1 - i * 0.08); c.setAttribute('stroke', '#0c1838'); dots.append(c) }
  const s = {side: 0, size: 'big', out: false, on: false, aim: {angle: 0.75, power: 0.8}, pulled: false, readyAt: 0, rolls: 1, shot: null, creak: 0, wasReady: true, nextRoll: 0}
  const now = () => performance.now() / 1000, wait = () => Math.max(0, s.readyAt - now())

  const point = e => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(root.getScreenCTM().inverse()), dx = (X - p.x) * (s.side ? -1 : 1), dy = p.y - Y, before = {...s.aim}
    s.aim = {power: Math.max(0.15, Math.min(1, Math.hypot(dx, dy) / PULL)), angle: Math.max(-0.15, Math.min(1.45, Math.atan2(dy, Math.max(1, dx))))}
    s.creak += Math.abs(s.aim.power - before.power) + Math.abs(s.aim.angle - before.angle) * 0.4
    if (s.creak > 0.035) { s.creak = 0; sound('stretch', s.aim.power) }
  }
  let finger = null
  root.addEventListener('pointerdown', e => { if (!s.on || finger !== null) return; finger = e.pointerId; s.pulled = true; root.setPointerCapture(e.pointerId); point(e); e.preventDefault() })
  root.addEventListener('pointermove', e => { if (e.pointerId === finger) point(e) })
  root.addEventListener('pointerup', e => { if (e.pointerId !== finger) return; finger = null; release(s.aim.power * PULL); s.pulled = false })
  root.addEventListener('pointercancel', e => { if (e.pointerId === finger) { finger = null; s.pulled = false } })

  function release(back) {
    if (!s.on || wait()) return false
    const {aim: {angle, power}, size} = s
    s.shot = {t: 0, to: s.side ? -1 : 1, c: Math.cos(angle), q: Math.sin(angle), v: power * MAX, back, R: SIZES[size].r * 1.45}
    $('#flyer').setAttribute('fill', s.out ? '#93a6bf' : 'url(#g-snow)')
    s.rolls = SIZES[size].load; s.readyAt = now() + s.rolls
    sound('shoot', size, power); onThrow({angle, power, size})
    return true
  }
  // The snowball leaves the slingshot along its path, and off the screen
  function fly(dt) {
    if (!s.shot) return
    s.shot.t += dt / 16.7
    const {t, to, c, q, v, back, R} = s.shot, off = 5, m = Math.min(1, t / off), k = Math.max(0, t - off), e = $('#flyer') // first the band throws it
    const x = X - to * back * c * (1 - m * m) + to * v * c * k * SCALE, y = Y + back * q * (1 - m * m) - (v * q * k - 0.139 * k * k) * SCALE
    e.setAttribute('cx', x.toFixed(1)); e.setAttribute('cy', y.toFixed(1)); e.setAttribute('r', (R * Math.max(0.45, 1 - k * 0.012)).toFixed(1)); e.setAttribute('visibility', 'visible')
    if (x < -90 || x > 350 || y < -260 || y > 460) { s.shot = null; e.setAttribute('visibility', 'hidden') }
  }
  /** Draws a frame; gives {ready, wait, grown} */
  function frame(dt) {
    fly(dt)
    const left = wait(), ready = s.on && !left, grown = Math.max(0, 1 - left / s.rolls), {angle, power} = s.aim, to = s.side ? -1 : 1, c = Math.cos(angle), q = Math.sin(angle), v = power * MAX;
    [...dots.children].forEach((dot, i) => { const t = (i + 1) * 1.8; dot.setAttribute('cx', X + to * v * c * t * SCALE); dot.setAttribute('cy', Y - (v * q * t - 0.139 * t * t) * SCALE); dot.setAttribute('fill', ready ? '#ffd23f' : '#9fb0cc') })
    const back = s.pulled ? power * PULL : 0, x = X - to * back * c, y = Y + back * q, R = SIZES[s.size].r * 1.45
    $('#band').setAttribute('d', `M96 78L${x} ${y} 164 78`); $('#ball').setAttribute('transform', `translate(${x} ${y})`)
    $('.rim').setAttribute('r', R); $('.full').setAttribute('r', R * grown); $('.full').setAttribute('fill', s.out ? '#93a6bf' : 'url(#g-snow)'); $('#ball').setAttribute('opacity', ready ? 1 : 0.65)
    if (s.on && ready && !s.wasReady) { sound('ready'); navigator.vibrate?.(15) }
    if (s.on && !ready && now() > s.nextRoll) { s.nextRoll = now() + 0.5; sound('roll', s.size, grown) }
    s.wasReady = ready
    return {ready, wait: left, grown}
  }
  return {
    el: box, frame, state: s, again: () => release(0),
    /** What the host says: seconds until the next snowball; a small difference is only the delay of the messages */
    sync(seconds) { if (Math.abs(seconds - wait()) > 1.2) { s.readyAt = now() + seconds; s.rolls = Math.max(1, seconds, s.rolls) } },
    /** A new round, or a place that has changed */
    reset(side) { Object.assign(s, {side, readyAt: 0, rolls: 1, shot: null, wasReady: true}); $('#flyer').setAttribute('visibility', 'hidden') },
  }
}
