// The prototype for one phone: the field in the first person, played by moving the phone, or with buttons
import * as T from 'three'
import {h, stayAwake} from 'shared/ui.js'
import {Motion, turn} from './sensors.js'
import {Play, GOAL, ahead} from './play.js'
import {stadium} from './stadium.js'
import {footballer, boot} from './characters.js'
import {t, lang, setLang, store} from './i18n.js'
import {sounds, wake, muted} from './sound.js'

const main = document.querySelector('main'), canvas = document.querySelector('#view'), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), EYES = 1.45
const small = matchMedia('(pointer: coarse)').matches, camera = new T.PerspectiveCamera(70, 1, 0.05, 300); camera.rotation.order = 'YXZ'
const renderer = new T.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'}); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
let pixels = Math.min(devicePixelRatio, 2)
const size = () => { renderer.setPixelRatio(pixels); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 74 : 58; camera.updateProjectionMatrix() }
addEventListener('resize', size); size()

const world = stadium(small), keeper = footballer(1, 'Rudolf'), friend = footballer(0, 'Frosty'), shoe = boot(); world.scene.add(keeper.root, friend.root, camera); camera.add(shoe); shoe.visible = false
let mode = 'menu', sensors = false, play, motion, kicked = -9, power = 0.5, message = '', details = false, listening = false
const look = {yaw: 0, pitch: -0.08, roll: 0}, center = {yaw: 0, pitch: 0}, pad = {run: 0, left: 0, right: 0}, orbit = {a: 0.35, b: 0.12}, record = [], rate = []
let held = 0, bow = 0, now = performance.now()

function newPlay() {
  const on = Object.fromEntries(['miss', 'save', 'post', 'bounce'].map(n => [n, sounds[n]]))
  return new Play({...on, kick: p => { sounds.kick(p); navigator.vibrate?.(30 + 50 * p) }, goal: () => { sounds.goal(); navigator.vibrate?.([80, 60, 80, 60, 200]) }})
}
/** Where the player looked when the push began: the push itself moves the phone */
let steady = {yaw: 0, pitch: 0}
function hit(p) { power = p; kicked = now / 1000; play.kick(p, steady.yaw, Math.max(0, steady.pitch)) }
const newMotion = () => new Motion({step: store.get('step') ?? 1, push: store.get('push') ?? 1, onPush: p => { if (mode === 'play' && sensors) hit(p) }})
motion = newMotion()

// The sensors
const screenAngle = () => screen.orientation?.angle ?? globalThis.orientation ?? 0
function listen() {
  if (listening) return; listening = true
  addEventListener('deviceorientation', e => { if (e.alpha === null || e.beta === null) return; motion.orientation(e.alpha, e.beta, e.gamma, screenAngle()); last = e })
  addEventListener('devicemotion', e => {
    const of = a => a && a.x !== null ? [a.x, a.y, a.z] : null, a = of(e.acceleration), g = of(e.accelerationIncludingGravity), at = performance.now(), steps = motion.steps
    if (!g) return // with no sensor Chrome still sends one, empty
    motion.motion(a, g, at); if (motion.steps > steps && mode === 'play') sounds.step()
    rate.push(at); while (rate[0] < at - 1000) rate.shift()
    record.push([Math.round(at), ...[last?.alpha, last?.beta, last?.gamma, ...(a ?? [null, null, null]), ...g].map(x => typeof x === 'number' ? Math.round(x * 100) / 100 : null), motion.steps, motion.pushes]); while (record.length && record[0][0] < at - 30000) record.shift()
  })
}
let last
async function askSensors() { // an iPhone asks for a permission, only after a tap
  const wait = ms => new Promise(r => setTimeout(r, ms))
  try { // both within the tap itself; whatever comes, or does not, the player is told
    const asked = [globalThis.DeviceMotionEvent, globalThis.DeviceOrientationEvent].filter(E => E?.requestPermission).map(E => E.requestPermission())
    const answers = await Promise.race([Promise.all(asked), wait(20000).then(() => null)])
    if (!answers) return t.noAnswer
    if (answers.some(x => x !== 'granted')) return t.refused
  } catch (error) { return `${t.refused} (${error.message})` }
  listen(); for (let i = 0; i < 27 && !(motion.attitude && rate.length); i++) await wait(75)
  if (motion.attitude && rate.length) return ''
  return matchMedia('(pointer: coarse)').matches ? t.noSensors(Boolean(motion.attitude), rate.length > 0) : t.notPhone
}
/** The way the phone looks now becomes the way to the goal */
function goalAhead() { const a = motion.attitude, p = play.player; if (!a) return; const goal = Math.atan2(p.x, p.z - GOAL.z); center.yaw = turn(goal, a.yaw); center.pitch = a.pitch + 0.08; Object.assign(look, {yaw: goal, pitch: -0.08, roll: a.roll}) }

async function start(e) {
  const b = e.currentTarget; b.disabled = true; b.textContent = t.asking; document.querySelector('.menu .bad')?.remove()
  try { const answer = askSensors(); wake(); stayAwake(); message = await answer } catch (error) { message = error.message }
  if (mode !== 'menu') return // buttons were chosen meanwhile
  if (!message) return begin(true)
  draw(); document.querySelector('.menu .bad').scrollIntoView({block: 'center'})
}
function begin(withSensors) { play = newPlay(); sensors = withSensors; kicked = -9; Object.assign(look, {yaw: 0, pitch: -0.1, roll: 0}); if (sensors) goalAhead(); go('play') }
function go(next) { mode = next; details = false; document.body.dataset.mode = next; draw() }
addEventListener('keydown', e => key(e, 1)); addEventListener('keyup', e => key(e, 0))
function key(e, on) {
  const to = {KeyW: 'run', ArrowUp: 'run', KeyA: 'left', KeyD: 'right'}[e.code]; if (to) pad[to] = on
  if (mode === 'play' && e.code.startsWith('Arrow') && on) { look.yaw += {ArrowLeft: 0.08, ArrowRight: -0.08}[e.code] ?? 0; e.preventDefault() }
  if (e.code === 'Space' && mode === 'play' && !sensors) { e.preventDefault(); on ? held ||= now : release() }
}
function release() { if (!held) return; hit(clamp((now - held) / 700, 0.15, 1)); held = 0 }
canvas.addEventListener('pointerdown', e => canvas.setPointerCapture(e.pointerId))
canvas.addEventListener('pointermove', e => {
  if (!canvas.hasPointerCapture(e.pointerId)) return
  if (mode === 'show') { orbit.a -= e.movementX * 0.009; orbit.b = clamp(orbit.b + e.movementY * 0.005, -0.05, 1.1) } else if (mode === 'play' && !sensors) { look.yaw += e.movementX * 0.005; look.pitch = clamp(look.pitch + e.movementY * 0.004, -1, 0.8) }
})

// The screens
const button = (text, act, props) => h('button', {onclick: act, ...props}, text)
const press = (name, text, cls = '') => h('button', {class: cls, 'aria-label': name, onpointerdown: e => { e.target.setPointerCapture(e.pointerId); name === 'hit' ? held = now : pad[name] = 1 }, onpointerup: () => name === 'hit' ? release() : pad[name] = 0, onpointercancel: () => { held = 0; if (name !== 'hit') pad[name] = 0 }, oncontextmenu: e => e.preventDefault()}, text)
const parts = {}
function draw() {
  main.className = mode === 'play' && !sensors ? 'hands' : ''
  if (mode === 'menu') return main.replaceChildren(h('div', {class: 'menu'}, h('h1', {class: 'title'}, t.title), h('ul', {}, t.about.map(x => h('li', {}, x))), h('p', {class: 'care'}, t.care), h('p', {class: 'hint'}, t.hold), message && h('p', {class: 'bad', role: 'alert'}, message),
    button(t.start, start, {class: 'main', id: 'start'}), button(t.hands, () => { wake(); message = ''; begin(false) }, {id: 'hands'}), button(t.show, () => go('show'), {id: 'show'}), h('small', {class: 'credit'}, '3D: ', h('a', {href: 'https://github.com/mrdoob/three.js'}, 'three.js'), ' (MIT)')))
  if (mode === 'show') return main.replaceChildren(h('div', {class: 'top'}, button(t.back, () => go('menu'))), h('p', {class: 'tip'}, t.turn))
  Object.assign(parts, {score: h('span', {class: 'scores', id: 'goals'}), tip: h('p', {class: 'tip'}), big: h('p', {class: 'big', hidden: true}, t.goal), arrow: h('div', {class: 'arrow', hidden: true}), numbers: h('p', {class: 'numbers'})})
  parts.arrow.innerHTML = '<svg viewBox="0 0 46 46"><path d="M23 3l15 34-15-9-15 9z" fill="#ffd23f" stroke="#0c1c3f" stroke-width="3" stroke-linejoin="round"/></svg>'
  main.replaceChildren(...[parts.arrow, parts.big, parts.tip, h('div', {class: 'top'}, parts.score, sensors && button(t.center, goalAhead, {id: 'center'}), button(t.settings, () => { details = !details; draw() }, {id: 'settings'}), button(t.back, () => go('menu'))),
    details && panel(), !sensors && h('div', {class: 'pad'}, press('left', '◀'), press('run', '▲', 'run'), press('right', '▶'), press('hit', t.hit, 'hit main'))].filter(Boolean))
}
function panel() {
  const level = name => { const now = motion[name], set = v => { motion[name] = Math.round(clamp(v, 0.4, 2.5) * 10) / 10; store.set(name, motion[name]); draw() }; return h('div', {class: 'row'}, h('span', {}, name === 'step' ? t.steps : t.pushes), button('−', () => set(now - 0.1), {'aria-label': t.less}), h('b', {}, `${Math.round(now * 100)}%`), button('+', () => set(now + 0.1), {'aria-label': t.more})) }
  const copy = button(t.copy, async () => { const ok = await navigator.clipboard.writeText(JSON.stringify({phone: navigator.userAgent, step: motion.step, push: motion.push, columns: 't alpha beta gamma ax ay az gx gy gz steps pushes', rows: record})).then(() => true, () => false); copy.textContent = ok ? t.copied : t.failed })
  return h('div', {class: 'panel'}, sensors && level('step'), sensors && level('push'), h('div', {class: 'row'}, h('span', {}, t.sound), button(muted() ? t.off : t.on, () => { store.set('muted', !muted()); draw() })), parts.numbers, sensors && copy)
}
for (const b of document.querySelectorAll('[data-lang]')) b.onclick = () => { setLang(b.dataset.lang); languages(); draw() }
const languages = () => { for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang) }

// Every frame
let before = performance.now(), frames = 0, fps = 0, counted = before, rest = 0
const eye = new T.Vector3(), text = (el, s) => { if (el.textContent !== s) el.textContent = s }
function frame(time) {
  requestAnimationFrame(frame); now = performance.now(); const dt = Math.min(0.1, (now - before) / 1000), s = now / 1000; before = now
  frames++; if (now - counted > 1000) { fps = Math.round(frames * 1000 / (now - counted)); frames = 0; counted = now; if (small && document.visibilityState === 'visible' && fps < 42 && pixels > 1) { pixels = Math.max(1, pixels - 0.25); size() } }
  if (mode === 'play') playing(dt, s); else posing(s)
  world.live(s, mode === 'play' && play.celebrating, pixels); renderer.render(world.scene, camera)
}
function playing(dt, s) {
  const a = sensors && motion.attitude, busy = motion.busy(now)
  if (a) { // smoothed, and held while the arm pushes, so that the shot can be seen
    const k = 1 - Math.exp(-dt / (busy ? 0.3 : 0.055)); look.yaw += turn(look.yaw, a.yaw - center.yaw) * k; look.pitch += (clamp(a.pitch - center.pitch, -1.2, 1.1) - look.pitch) * k; look.roll += turn(look.roll, a.roll) * k
  }
  if (!busy) steady = {yaw: look.yaw, pitch: look.pitch}
  const input = sensors ? {run: motion.run(now), side: motion.side(), yaw: look.yaw} : {run: pad.run * 0.8, side: pad.right - pad.left, yaw: look.yaw}
  for (rest += dt; rest > 1 / 120; rest -= 1 / 120) play.tick(1 / 120, input)
  const {player: p, ball: b} = play, speed = Math.hypot(p.vx, p.vz)
  camera.position.set(p.x, EYES + Math.abs(Math.sin(s * 8)) * 0.025 * Math.min(1, speed / 3), p.z); bow += ((play.hasBall ? 0.2 : 0) - bow) * (1 - Math.exp(-dt * 4)); camera.rotation.set(look.pitch - bow, look.yaw, look.roll) // the eyes go down a little to the ball at the feet
  world.ball.position.set(b.x, b.y, b.z); const roll = Math.hypot(b.vx, b.vz) * dt / 0.2; if (roll > 1e-4) world.ball.rotateOnWorldAxis(new T.Vector3(b.vz, 0, -b.vx).normalize(), roll)
  world.light({x: (p.x + b.x) / 2, z: (p.z + b.z) / 2})
  const k = (s - kicked) / 0.38; shoe.visible = k < 1; if (shoe.visible) { shoe.position.set(0.12, -0.72 + Math.sin(k * Math.PI) * 0.34, -0.55 - Math.sin(k * Math.PI) * (0.5 + power * 0.3)); shoe.rotation.set(0.2 + Math.sin(k * Math.PI) * 0.7, Math.PI, 0) }
  const near = Math.hypot(b.x - play.keeper.x, b.z - play.keeper.z) < 2
  keeper.root.position.set(play.keeper.x, 0, play.keeper.z); keeper.root.rotation.y = Math.atan2(b.x - play.keeper.x, b.z - play.keeper.z); keeper.animate({t: s, run: Math.abs(b.x - play.keeper.x) > 0.1 && !play.celebrating ? 0.5 : 0, kick: 0, cheer: near && !play.celebrating ? 0.6 : 0})
  friend.root.position.set(-6.5, 0, -8); friend.root.rotation.y = Math.atan2(p.x + 6.5, p.z + 8); friend.animate({t: s, run: 0, cheer: play.celebrating ? 1 : 0})
  text(parts.score, `⚽ ${play.goals}`); parts.big.hidden = !play.celebrating; parts.tip.hidden = play.celebrating || (play.goals > 1 && speed > 1)
  const close = play.canHit; text(parts.tip, sensors ? close ? t.shoot : t.find : close ? t.shootHands : t.findHands)
  eye.set(b.x, b.y, b.z).project(camera); const f = ahead(look.yaw), before = (b.x - p.x) * f.x + (b.z - p.z) * f.z > 0, seen = before && Math.abs(eye.x) < 0.95 && Math.abs(eye.y) < 0.95
  parts.arrow.hidden = seen || close || play.celebrating
  if (!parts.arrow.hidden) { const side = turn(look.yaw, Math.atan2(p.x - b.x, p.z - b.z)), w = innerWidth / 2 - 40; parts.arrow.style.transform = `translate(${-Math.sign(side) * w}px, 0) rotate(${side > 0 ? -90 : 90}deg)` }
  if (details && !(frames % 6)) { const n = x => x.toFixed(1); text(parts.numbers, t.numbers({steps: motion.steps, cadence: n(motion.cadence(now)), run: n(input.run), side: n(input.side), pushes: motion.pushes, peak: n(motion.peak), up: n(motion.vertical), ahead: n(motion.forward), fps, rate: rate.length})) }
}
function posing(s) { // the two footballers in the middle of the field
  shoe.visible = false; const cycle = s % 9, run = cycle < 4 ? 1 : 0, kick = cycle > 4.6 && cycle < 5.2 ? (cycle - 4.6) / 0.6 : 0, cheer = cycle > 5.8 && cycle < 8 ? 1 : 0
  friend.root.position.set(-0.75, 0, 0); friend.root.rotation.y = 0.15; keeper.root.position.set(0.75, 0, 0); keeper.root.rotation.y = -0.15; for (const x of [friend, keeper]) x.animate({t: s, run, kick, cheer})
  world.ball.position.set(-0.1, 0.2, 0.85); world.light({x: 0, z: 0})
  const a = mode === 'menu' ? Math.sin(s * 0.15) * 0.5 : orbit.a, b = mode === 'menu' ? 0.08 : orbit.b, d = innerWidth < innerHeight ? 5 : 3.9
  camera.position.set(Math.sin(a) * Math.cos(b) * d, 1.05 + Math.sin(b) * d, Math.cos(a) * Math.cos(b) * d); camera.up.set(0, 1, 0); camera.lookAt(0, 1.05, 0)
}
setLang(lang, false); languages(); go('menu'); requestAnimationFrame(frame)
if (location.search.includes('test')) globalThis.test = {get play() { return play }, get motion() { return motion }, look, get fps() { return fps }, orbit}
