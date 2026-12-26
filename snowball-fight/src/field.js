// The field on the shared screen: draws the world, and what is outside of its physics: the birds, which turn a snowball aside, the pieces of blocks,
// the snowfall, and the smoke. The names go in as text only.
import {SNOWMAN, DEER_HEAD, GIFT, fir, gift, FAR, NEAR, cottage} from 'shared/scene.js'
import {LIFE, W, H, GROUND} from './world.js'
import {nextCry} from './sound.js'

const NS = 'http://www.w3.org/2000/svg'
const el = (tag, attrs, parent, html) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (html) e.innerHTML = html; parent?.append(e); return e }
const rnd = (a, b) => a + Math.random() * (b - a)
/** Where a sound comes from, left to right, by its place on the field */
export const panOf = x => Math.max(-0.8, Math.min(0.8, (x / W * 2 - 1) * 0.8))

/**
 * names(side, index) gives the name of a character, say(kind, ...) the words shown on the field,
 * loaded(side, index) how much of the next snowball is rolled, from 0 to 1, and sound(name, ...) plays
 */
export function createField(world, {names, say: words, loaded, sound}) {
const field = el('svg', {viewBox: `0 0 ${W} ${H}`, id: 'field', role: 'img'})
const $ = s => field.querySelector(s)
field.innerHTML = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c1838"/><stop offset=".55" stop-color="#2c3f86"/><stop offset="1" stop-color="#8a6bb0"/></linearGradient>
<linearGradient id="m-snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#c3d8ee"/></linearGradient><linearGradient id="m-ice" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9f6ff"/><stop offset=".5" stop-color="#7fd0f0"/><stop offset="1" stop-color="#4fa9d8"/></linearGradient><linearGradient id="m-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9794a"/><stop offset="1" stop-color="#8a522e"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>${Array.from({length: 35}, () => `<circle cx="${rnd(0, W)}" cy="${rnd(0, 300)}" r="${rnd(0.7, 1.4)}" fill="#fff" opacity="${rnd(0.4, 1)}"/>`).join('')}
<circle cx="800" cy="130" r="120" fill="url(#g-glow)"/><circle cx="800" cy="130" r="56" fill="#fff6d8"/><g fill="#ead9a6" opacity=".7"><circle cx="782" cy="112" r="11"/><circle cx="820" cy="132" r="14"/><circle cx="792" cy="154" r="8"/></g>
<path d="M0 470Q160 370 330 435T700 410t340 20 300-40 260 60v400H0z" fill="url(#g-h1)"/>${[60, 130, 620, 690, 760, 850, 930, 1000, 1480, 1550].map((x, i) => fir(x, 480 + i * 37 % 26, 90 + i * 53 % 46, FAR)).join('')}
<path d="M0 560q200-80 420-30t420-10 380-10 380 0v300H0z" fill="url(#g-h2)"/><g id="smoke"></g><g transform="translate(560 360) scale(.8)">${cottage.replace(/<g class="smoke".*?<\/g>/, '')}</g>${[[30, 640, 170], [640, 640, 130], [980, 640, 150], [1570, 650, 180]].map(a => fir(...a, NEAR)).join('')}
<path d="M0 ${GROUND - 18}q200-14 400 10t400 2 400-4 400-6v${H}H0z" fill="url(#g-h3)"/><path d="M0 ${GROUND}h${W}v${H}H0z" fill="#e6f0fa"/><path d="M0 ${GROUND + 40}q400-26 800 0t800 0v100H0z" fill="#fff"/>
${gift(760, 730, 1, '#d6303a', '#ffe08a')}${gift(835, 740, 0.8, '#2d6fc4', '#fff')}
<g id="snowfall"></g><g id="pieces"></g><g id="things"></g><g id="birds"></g><g id="hands"></g><g id="fx"></g>`
const things = $('#things'), fx = $('#fx')
let held = [] // the snowball in the hands of each character, growing until it is ready

const drawn = new Map()
function face(b) {
  const {w, h, m} = b, g = el('g', {}, things)
  if (b.kind === 'person') {
    g.innerHTML = `<g transform="translate(-33 -40) scale(.66)">${b.side ? DEER_HEAD : SNOWMAN}</g>`
    b.life = el('rect', {height: 6, rx: 3, fill: '#94efb0', stroke: '#0c1838', 'stroke-width': 1.5}, fx)
    b.tag = el('text', {'text-anchor': 'middle', class: 'name t' + b.side}, fx); b.tag.textContent = names(b.side, b.index)
  } else if (b.kind === 'ball') g.innerHTML = `<circle r="${b.r}" fill="${b.weak ? '#93a6bf' : 'url(#g-snow)'}" stroke="#9fb9d6" stroke-width="1.500"/>`
  else if (m === 'gift') g.innerHTML = `<g transform="translate(-25 -30) scale(.5)">${GIFT}</g>`
  else {
    const x = -w / 2, y = -h / 2
    g.innerHTML = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${m === 'snow' ? 7 : 3}" fill="url(#m-${m})" stroke="${{snow: '#9db9d8', ice: '#3b8fbd', wood: '#5e331f'}[m]}" stroke-width="2"/>` + (m === 'wood' ? (w > h ? `<path d="M${x + 8} -2h${w - 16}M${x + 14} 4h${w - 40}" stroke="#6b3f22" stroke-width="2"/>` : `<path d="M-4 ${y + 8}v${h - 16}M4 ${y + 16}v${h - 36}" stroke="#6b3f22" stroke-width="2"/>`)
      : m === 'ice' ? `<path d="M${x + 6} ${y + Math.min(18, h - 4)}l12-${Math.min(13, h - 8)}M${x + 6} ${y + Math.min(30, h - 3)}l${Math.min(20, w - 12)}-${Math.min(22, h - 6)}" stroke="#fff" stroke-width="3" opacity=".7"/>` : `<path d="M${x + 3} ${y + h / 2}h${w - 6}M0 ${y + 3}v${h / 2 - 3}" stroke="#b4cbe4" stroke-width="2"/>`) + `<path class="crack" d="M${x + 3} ${y + h * 0.3}l${w * 0.35} ${h * 0.12} ${w * 0.1}${' '}${h * 0.25} ${w * 0.4} ${h * 0.1}" stroke="#24405f" stroke-width="2.500" fill="none" opacity="0"/>`
    b.full = b.hp; b.crack = g.querySelector('.crack')
  }
  return g
}

function draw() {
  const all = new Set([...world.blocks, ...world.people, ...world.ghosts, ...world.balls])
  for (const [b, g] of drawn) if (!all.has(b)) { g.remove(); b.tag?.remove(); b.life?.remove(); drawn.delete(b) }
  for (const b of all) {
    if (!drawn.has(b)) drawn.set(b, face(b))
    const {x, y} = b.position, g = drawn.get(b)
    g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(b.angle * 57.3).toFixed(1)})`)
    if (b.tag) {
      const text = names(b.side, b.index); if (b.tag.textContent !== text) b.tag.textContent = text // a person may take the place of a bot
      const half = text.length * 6 + 8 // the name stays on the field
      b.tag.setAttribute('x', Math.max(half, Math.min(W - half, x))); b.tag.setAttribute('y', y - 46)
      if (b.hp === undefined && !b.ghost) { b.ghost = true; g.setAttribute('opacity', 0.45); b.tag.setAttribute('opacity', 0.6); b.life.setAttribute('visibility', 'hidden') }
      if (!b.ghost) { const k = Math.max(0, b.hp / LIFE); b.life.setAttribute('x', x - 22); b.life.setAttribute('y', y - 42); b.life.setAttribute('width', 44 * k); b.life.setAttribute('fill', k > 0.5 ? '#94efb0' : '#ffb0a6'); b.life.setAttribute('visibility', k < 1 ? 'visible' : 'hidden') }
    }
    if (b.crack) b.crack.setAttribute('opacity', b.hp < b.full * 0.75 ? 0.75 : 0)
  }
}
function hands() {
  held.forEach((team, side) => team.forEach((e, i) => {
    const o = world.origin(side, i)
    e.setAttribute('cx', o.x); e.setAttribute('cy', o.y); e.setAttribute('r', (13 * Math.max(0, Math.min(1, loaded(side, i)))).toFixed(1)); e.setAttribute('fill', world.alive(side, i) ? 'url(#g-snow)' : '#93a6bf')
  }))
}
const bits = []
function puff(x, y, color, n = 9, force = 5) { for (let i = 0; i < n && bits.length < 160; i++) { const e = el('circle', {r: rnd(3, 9), fill: color}, fx); bits.push({e, x, y, vx: rnd(-force, force), vy: rnd(-force, force * 0.4), life: 1}) } }
function say(x, y, text) { const e = el('text', {x: Math.max(120, Math.min(W - 120, x)), y, 'text-anchor': 'middle', class: 'shout'}, fx); e.textContent = text; bits.push({e, x: Math.max(120, Math.min(W - 120, x)), y, vx: 0, vy: -1.6, life: 1.6, text: true}) }
function float(dt) {
  const k = dt / 16.7
  for (let i = bits.length - 1; i >= 0; i--) {
    const p = bits[i]; p.life -= dt / 900; p.x += p.vx * k; p.y += p.vy * k; if (!p.text) p.vy += 0.22 * k
    if (p.life <= 0) { p.e.remove(); bits.splice(i, 1); continue }
    p.e.setAttribute(p.text ? 'x' : 'cx', p.x); p.e.setAttribute(p.text ? 'y' : 'cy', p.y); p.e.setAttribute('opacity', Math.min(1, p.life * 1.5))
  }
}
// A broken block splits into pieces of its material: they fall, lie a while, and sink into the snow. Only a picture: nothing hits them
const pieces = []
function split(b) {
  const long = b.w > b.h, n = b.m === 'gift' ? 4 : Math.max(4, Math.min(6, Math.round(Math.max(b.w, b.h) / 18))), c = Math.cos(b.angle), q = Math.sin(b.angle)
  for (let i = 0; i < n; i++) {
    const two = b.m === 'gift', w = two ? b.w / 2 : long ? b.w / n : b.w, h = two ? b.h / 2 : long ? b.h : b.h / n
    const at = (i + 0.5) / n - 0.5, lx = two ? (i % 2 - 0.5) * w : long ? at * b.w : 0, ly = two ? ((i >> 1) - 0.5) * h : long ? 0 : at * b.h
    const cut = () => rnd(0.2, 0.5), W2 = w * 0.9, H2 = h * 0.9
    const d = `M${-W2 / 2 + W2 * cut() * 0.5} ${-H2 / 2}L${W2 * cut()} ${-H2 * cut()}L${W2 / 2} ${H2 * cut()}L${-W2 * cut()} ${H2 / 2}z`
    const e = el('path', {d, fill: b.m === 'gift' ? '#d6303a' : `url(#m-${b.m})`, stroke: {snow: '#9db9d8', ice: '#3b8fbd', wood: '#5e331f', gift: '#ffe08a'}[b.m], 'stroke-width': 1.5}, $('#pieces'))
    pieces.push({e, x: b.position.x + lx * c - ly * q, y: b.position.y + lx * q + ly * c, vx: b.velocity.x * 0.4 + rnd(-2.2, 2.2), vy: rnd(-4, -0.5), turn: b.angle * 57.3, spin: rnd(-7, 7), floor: GROUND + rnd(-5, 14), lie: rnd(6, 9)})
  }
  while (pieces.length > 150) pieces.shift().e.remove()
}
function scatter(dt) {
  const k = dt / 16.7
  for (let i = pieces.length - 1; i >= 0; i--) {
    const p = pieces[i]
    if (p.y < p.floor) { p.vy += 0.28 * k; p.x += p.vx * k; p.y += p.vy * k; p.turn += p.spin * k; if (p.y >= p.floor) { p.y = p.floor; if (p.vy > 3) { p.vy *= -0.3; p.vx *= 0.5; p.spin *= 0.4; p.y -= 0.1 } } }
    else if ((p.lie -= dt / 1000) < 0) { const gone = -p.lie / 2; p.e.setAttribute('opacity', Math.max(0, 1 - gone)); if (gone >= 1) { p.e.remove(); pieces.splice(i, 1); continue } }
    p.e.setAttribute('transform', `translate(${p.x.toFixed(1)} ${(p.y + Math.max(0, -p.lie) * 6).toFixed(1)}) rotate(${p.turn.toFixed(0)})`)
  }
}

// The bullfinches fly both ways, each at a speed of its own, and the wind adds to it:
// with it they race, against it they hardly get on, and flap hard
const BIRD = `<path d="M-30-4l-17-5 3 8-5 6 20-1z" fill="#22283a"/><ellipse rx="24" ry="16" fill="#e2553f"/><path d="M-26-3Q-14-20 8-15 0-3-24 3z" fill="#7d8ba3"/><path d="M-22 8q14 12 30 5-14-6-30-5z" fill="#fff"/><circle cx="19" cy="-10" r="12" fill="#22283a"/><path d="M29-11l11 4-11 4z" fill="#ffc83d"/><circle cx="23" cy="-12" r="2.500" fill="#fff"/><g class="wing"><path d="M-12-6Q-22-34-4-46 12-32 10-6z" fill="#4c5a75"/><path d="M-12-6Q-20-22-14-32-4-22 0-6z" fill="#22283a"/></g>`
// Hit, it becomes a snowball with a beak and feet; then its head pops out of the snow, and it sees stars
const EYES = '<circle cx="-8" cy="-7" r="7.500" fill="#fff" stroke="#22283a" stroke-width="2"/><circle cx="9" cy="-7" r="7.500" fill="#fff" stroke="#22283a" stroke-width="2"/><circle cx="-6" cy="-5" r="2.800" fill="#22283a"/><circle cx="7" cy="-9" r="2.800" fill="#22283a"/><path d="M-7 3h15L1 14z" fill="#ffc83d" stroke="#c98a12" stroke-width="1.500" stroke-linejoin="round"/>'
const SNOWY = `<path d="M-9 22l-5 13M-9 22l-1 14M8 22l1 14M8 22l6 12" stroke="#f0a020" stroke-width="3.500" stroke-linecap="round"/><circle r="26" fill="url(#g-snow)" stroke="#9fb9d6" stroke-width="1.500"/><g class="wing"><path d="M-23-4q-15-3-19-15M23-4q15-3 19-15" stroke="#4c5a75" stroke-width="8" fill="none" stroke-linecap="round"/></g>${EYES}`
const STAR = 'M0-8l2.300 5 5.500.6-4 3.700 1.100 5.400L0 4l-4.900 2.700 1.100-5.400-4-3.700 5.500-.6z'
const DIZZY = `<circle cy="2" r="21" fill="#22283a"/><path d="M-21-3Q-17-23 0-22 17-23 21-3q-7-5-11 0-6-6-11 0-6-5-10 0-5-4-10 0z" fill="#fff" stroke="#b4cbe4"/>${EYES}<g class="stars">${[0, 1, 2, 3].map(() => `<path d="${STAR}" fill="#ffd23f" stroke="#c98a12"/>`).join('')}</g><path d="M-42 30q4-16 16-12 8-10 18-3 10-8 18 1 14-6 20 14z" fill="#fff" stroke="#c3d8ee"/>`
const LOOKS = `<g class="look">${BIRD}</g><g class="look">${SNOWY}</g><g class="look">${DIZZY}</g>`
const look = (b, n) => b.g.querySelectorAll('.look').forEach((e, i) => e.setAttribute('visibility', i === n ? 'visible' : 'hidden'))
const birds = Array.from({length: 5}, (_, i) => ({x: rnd(100, W - 100), y: 120 + i * 32 + rnd(-8, 8), dir: i % 2 ? 1 : -1, face: i % 2 ? 1 : -1, phase: rnd(0, 6), own: rnd(0.85, 1.15), high: 0.82 + i * 0.11, fall: null, g: el('g', {}, $('#birds'), LOOKS)}))
birds.forEach(b => look(b, 0))

// A light snowfall, that the wind carries: the near flakes are bigger, and move faster
const flakes = Array.from({length: 60}, () => { const near = rnd(0.5, 1); return {x: rnd(0, W), y: rnd(0, GROUND), near, sway: rnd(0, 6), e: el('circle', {r: (near * 4.2).toFixed(1), fill: '#fff', opacity: (near * 0.75).toFixed(2)}, $('#snowfall'))} })
function snow(dt) {
  const k = dt / 16.7
  for (const f of flakes) {
    f.sway += 0.03 * k
    f.x += (world.wind * 4.5 + Math.sin(f.sway) * 0.35) * f.near * k; f.y += 1.7 * f.near * k
    if (f.y > GROUND + 10) { f.y = -10; f.x = rnd(0, W) }
    if (f.x < -10) f.x += W + 20; if (f.x > W + 10) f.x -= W + 20
    f.e.setAttribute('cx', f.x.toFixed(1)); f.e.setAttribute('cy', f.y.toFixed(1))
  }
}
// The smoke of the house: puffs rise from the chimney, grow, and fade; the higher, the more the wind carries them
const CHIMNEY = {x: 858, y: 526}, SMOKE = 4.5, smoke = Array.from({length: 30}, (_, i) => ({age: -i * SMOKE / 30, x: 0, y: 0, vx: 0, size: 1, e: el('circle', {fill: '#dfe9f5', opacity: 0}, $('#smoke'))}))
function puffs(dt) {
  const k = dt / 16.7
  for (const p of smoke) {
    const before = p.age
    p.age += dt / 1000
    if (p.age >= SMOKE || (before < 0 && p.age >= 0)) { p.age = Math.max(0, p.age % SMOKE); p.x = CHIMNEY.x + rnd(-2, 2); p.y = CHIMNEY.y; p.vx = 0; p.size = rnd(0.85, 1.15) }
    if (p.age < 0) continue
    const t = p.age / SMOKE
    p.vx += (world.wind * 1.7 - p.vx) * 0.035 * k; p.x += p.vx * k; p.y -= (0.85 - 0.35 * t) * k
    p.e.setAttribute('cx', p.x.toFixed(1)); p.e.setAttribute('cy', p.y.toFixed(1)); p.e.setAttribute('r', ((6 + 17 * t) * p.size).toFixed(1)); p.e.setAttribute('opacity', (0.55 * Math.min(1, t * 12) * (1 - t)).toFixed(2))
  }
}
function fly(dt) {
  const w = world.wind, k = dt / 16.7
  birds.forEach((b, i) => {
    const against = -w * b.dir // from -1, the wind at its back, to 1, right against it
    if (b.fall) { // it was hit: it tumbles into the snow, looks out, shakes the snow off, and flies up again
      const f = b.fall
      f.wait -= dt
      if (!f.down) {
        f.vy += 0.16 * k; b.x += f.vx * k; b.sy += f.vy * k; f.turn += f.spin * k; b.phase += 0.7 * k
        b.g.setAttribute('transform', `translate(${b.x.toFixed(1)} ${b.sy.toFixed(1)}) scale(${b.face < 0 ? -1 : 1} 1) rotate(${f.turn.toFixed(0)}) scale(.85)`)
        b.g.querySelectorAll('.wing')[1].setAttribute('transform', `rotate(${(Math.sin(b.phase) * 9).toFixed(1)})`)
        if (b.sy > GROUND - 14) { f.down = true; f.wait = 3000; b.x = Math.max(60, Math.min(W - 60, b.x)); puff(b.x, GROUND - 6, '#fff', 16, 5); sound('birdLands', panOf(b.x)); look(b, 2) }
      } else if (f.wait > 0) { // its head pops up, and it sees stars
        const out = Math.min(1, (3000 - f.wait) / 250)
        b.g.setAttribute('transform', `translate(${b.x.toFixed(1)} ${GROUND - 14}) scale(1 ${Math.max(0.01, out).toFixed(2)}) rotate(${(Math.sin(f.wait / 170) * 7).toFixed(1)})`)
        b.g.querySelectorAll('.stars path').forEach((e, i) => { const a = f.wait / 260 + i * Math.PI / 2; e.setAttribute('transform', `translate(${(Math.cos(a) * 32).toFixed(1)} ${(-27 + Math.sin(a) * 8).toFixed(1)}) scale(${(1 + Math.sin(a) * 0.25).toFixed(2)})`) })
      } else {
        if (!f.up) { f.up = true; b.sy = GROUND - 20; look(b, 0); sound('birdUp', panOf(b.x)); puff(b.x, GROUND - 20, '#fff', 14, 6) }
        b.sy -= Math.min(5.5, 1.5 + (GROUND - b.sy) * 0.03) * k; b.x += b.dir * 1.2 * k; b.phase += 0.75 * k // up it goes, flapping hard
        b.g.setAttribute('transform', `translate(${b.x.toFixed(1)} ${b.sy.toFixed(1)}) scale(${b.dir} 1) rotate(-32) scale(.85)`)
        b.g.querySelector('.wing').setAttribute('transform', `translate(0 -6) scale(1 ${Math.sin(b.phase).toFixed(2)}) translate(0 6)`)
        if (b.sy <= b.y) { b.fall = null; b.face = b.dir }
      }
      return
    }
    b.face += (b.dir - b.face) * 0.08 * k
    b.phase += (0.24 + against * (against > 0 ? 0.42 : 0.12)) * b.own * k
    b.x += (b.dir * 2 * b.own + w * 1.9) * k
    if (b.x < -60) b.x = W + 55; if (b.x > W + 60) b.x = -55
    b.sy = b.y + Math.sin(b.phase * 0.5) * (5 + Math.max(0, against) * 4)
    b.g.setAttribute('transform', `translate(${b.x.toFixed(1)} ${b.sy.toFixed(1)}) scale(${(Math.abs(b.face) < 0.15 ? 0.15 : b.face).toFixed(2)} 1) rotate(${(-against * 14).toFixed(1)}) scale(.85)`)
    b.g.querySelector('.wing').setAttribute('transform', `translate(0 -6) scale(1 ${Math.sin(b.phase).toFixed(2)}) translate(0 6)`)
    for (const s of world.balls) if (!b.fall && Math.hypot(s.position.x - b.x, s.position.y - b.sy) < 24 + s.r) { b.fall = {vx: s.velocity.x * 0.25, vy: -2.5, turn: 0, spin: rnd(5, 9) * (s.velocity.x < 0 ? -1 : 1), wait: 0, down: false}; world.deflect(s, {x: b.x, y: b.sy}); look(b, 1); const word = nextCry(); sound('birdHit', panOf(b.x), word, b.high); puff(b.x, b.sy, '#fff', 12, 4); say(b.x, b.sy - 35, words('cry', word)) }
  })
}


return {
  el: field, birds, pieces,
  /** After the world has built new fortresses */
  fresh(size) { for (const p of pieces.splice(0)) p.e.remove(); held.flat().forEach(e => e.remove()); held = [0, 1].map(() => Array.from({length: size}, () => el('circle', {fill: 'url(#g-snow)', stroke: '#7f9cc0', 'stroke-width': 1.5}, $('#hands')))); draw(); hands() },
  hit(ball) { puff(ball.position.x, ball.position.y, '#fff', 6, 4) },
  /** Two snowballs have met in the air */
  clash(x, y) { puff(x, y, '#fff', 16, 6); say(x, y - 24, words('clash')) },
  broken(b) { if (b.kind === 'block') split(b); puff(b.position.x, b.position.y, {ice: '#9fe0f7', wood: '#a86c40', gift: '#ffd23f'}[b.m] ?? '#fff', b.kind === 'ball' ? 8 : 5, 4) },
  out(p) { puff(p.position.x, p.position.y, '#fff', 18, 7); say(p.position.x, p.position.y - 30, words('out', names(p.side, p.index))) },
  /** Draws a frame; `moving`: whether the world moves */
  frame(dt, moving) { fly(dt); snow(dt); scatter(dt); puffs(dt); float(dt); if (moving) draw(); hands() },
}
}
