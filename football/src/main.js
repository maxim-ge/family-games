// The prototype for one phone: the field in the first person, played by moving the phone, or with buttons
import * as T from 'three'
import {h, stayAwake} from 'shared/ui.js'
import {Motion, turn} from './sensors.js'
import {Play, GOAL, EYES, ahead} from './play.js'
import {stadium} from './stadium.js'
import {footballer, boot} from './characters.js'
import {t, lang, setLang, store} from './i18n.js'
import {sounds, wake, muted, mute, heard, output} from './sound.js'

const main = document.querySelector('main'), canvas = document.querySelector('#view'), clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const small = matchMedia('(pointer: coarse)').matches, camera = new T.PerspectiveCamera(70, 1, 0.05, 300); camera.rotation.order = 'YXZ'
const renderer = new T.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'}); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
let pixels = Math.min(devicePixelRatio, 2)
const size = () => { renderer.setPixelRatio(pixels); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 74 : 58; camera.updateProjectionMatrix() }
addEventListener('resize', size); size()

const world = stadium(small), keeper = footballer(1, 'Rudolf'), friend = footballer(0, 'Frosty'), me = footballer(0, ''), shoe = boot(); world.scene.add(keeper.root, friend.root, me.root, camera); me.root.visible = false; camera.add(shoe); shoe.visible = false
// What can be tuned, for now, with the usual value, the step, and the limits. The speeds are in km/h
const KNOBS = {from: [5, 1, 2, 25, 'ms2'], full: [28, 2, 9, 80, 'ms2'], weak: [20, 2, 6, 60, 'kmh'], strong: [95, 5, 30, 160, 'kmh'], scatter: [4, 1, 0, 15, 'deg'], carry: [15, 5, 0, 50, '%'], step: [1, 0.1, 0.4, 2.5]}
const knob = name => store.get(`knob.${name}`) ?? KNOBS[name][0], speeds = {}
function tune() { for (const n of ['from', 'full', 'step']) motion[n] = knob(n); speeds.scatter = knob('scatter') * Math.PI / 180; speeds.carry = knob('carry') / 100; speeds.weak = knob('weak') / 3.6; speeds.strong = Math.max(knob('strong'), knob('weak') + 5) / 3.6 }
let shot = {speed: 0, at: -9, best: false}
let mode = 'menu', sensors = false, play, motion, kicked = -9, power = 0.5, curl = 0, message = '', details = false, listening = false
const look = {yaw: 0, pitch: -0.08, roll: 0}, center = {yaw: 0, pitch: 0}, glance = {yaw: 0, pitch: 0}, pad = {run: 0, left: 0, right: 0}, orbit = {a: 0.35, b: 0.12}, record = [], rate = []
const TAP = 220, HOLD = 250 // ms: shorter is a tap, longer is a hold
/** The camera from behind: so far back and so high, in m, and how far it looks down, so that the ball is seen over the head */
const BEHIND = {back: 4, up: 6.9, down: 0.56}
let behind = store.get('behind') === true, rise = behind ? 1 : 0 // on its way from the eyes, 0, to behind, 1
function switchView() { behind = !behind; store.set('behind', behind); document.body.dataset.behind = behind }
document.body.dataset.behind = behind
let held = 0, way = 0, back = 0, bow = 0, now = performance.now()

/** Where the ball is heard: -1 on the left to 1 on the right, and from 1, at the feet, down to 0, far away */
function place() {
  const {player: p, ball: b} = play, x = b.x - p.x, z = b.z - p.z, d = Math.hypot(x, z), f = ahead(look.yaw + glance.yaw)
  return {pan: (z * f.x - x * f.z) / Math.max(d, 1.5), near: 1 / (1 + d / 14)}
}
const step = () => sounds.step(play.hasBall)
/** The crowd is louder when the ball is close to the goal, and most of all when a shot is on its way */
function thrill() { const b = play.ball, close = clamp(1 - Math.hypot(b.x, b.z - GOAL.z) / 18, 0, 1); return 0.35 + 0.4 * close + (b.vz < -7 && close > 0.1 ? 0.25 : 0) }
function newPlay() {
  const on = Object.fromEntries(['miss', 'save', 'post', 'bounce', 'pass', 'net', 'wide', 'restart'].map(n => [n, x => sounds[n](place(), x)]))
  return new Play({...on, kick: (p, speed) => { sounds.kick(place(), p); if (!speed) return // the teammate's
    const v = Math.round(speed * 3.6), best = v > (store.get('best') ?? 0); if (best) store.set('best', v); shot = {speed: v, at: now / 1000, best} }, goal: () => { sounds.goal(); navigator.vibrate?.([80, 60, 80, 60, 200]) }}, Math.random, speeds)
}
/** Where the player looked when the push began: the push itself moves the phone */
let steady = {yaw: 0, pitch: 0}
function hit(p) { power = p; kicked = now / 1000; if (play.kick(p, steady.yaw, steady.pitch, curl)) { curl = 0; navigator.vibrate?.(30 + 50 * p) } }
const newMotion = () => new Motion({onPush: p => { if (mode === 'play' && sensors) hit(p) }})
motion = newMotion(); tune()

// The sensors
const screenAngle = () => screen.orientation?.angle ?? globalThis.orientation ?? 0
function listen() {
  if (listening) return; listening = true
  addEventListener('deviceorientation', e => { if (e.alpha === null || e.beta === null) return; motion.orientation(e.alpha, e.beta, e.gamma, screenAngle()); last = e })
  addEventListener('devicemotion', e => {
    const of = a => a && a.x !== null ? [a.x, a.y, a.z] : null, a = of(e.acceleration), g = of(e.accelerationIncludingGravity), at = performance.now(), steps = motion.steps
    if (!g) return // with no sensor Chrome still sends one, empty
    motion.motion(a, g, at); if (motion.steps > steps && mode === 'play') step()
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
/** The button to go back: held, the player runs backwards; tapped, they turn right round */
function retreat(on) {
  if (on) { back ||= now; return }
  if (back && now - back < TAP && mode === 'play') { if (sensors) center.yaw += Math.PI; else look.yaw += Math.PI }
  back = 0
}
function fetchBall() { if (play.fetch()) sounds.pass(place()) }
function begin(withSensors) { play = newPlay(); sensors = withSensors; kicked = -9; curl = 0; back = 0; swipe = null; Object.assign(glance, {yaw: 0, pitch: 0}); Object.assign(look, {yaw: 0, pitch: -0.1, roll: 0}); if (sensors) goalAhead(); go('play'); sounds.restart() }
function go(next) { mode = next; details = false; document.body.dataset.mode = next; draw() }
addEventListener('keydown', e => key(e, 1)); addEventListener('keyup', e => key(e, 0))
function key(e, on) {
  const to = {KeyW: 'run', ArrowUp: 'run', KeyA: 'left', KeyD: 'right'}[e.code]; if (to) pad[to] = on; if (on && (e.code === 'KeyQ' || e.code === 'KeyE')) bendBy(e.code === 'KeyE' ? 0.25 : -0.25)
  if (mode === 'play' && e.code.startsWith('Arrow') && on) { look.pitch = clamp(look.pitch, -1, 0.8); look.yaw += {ArrowLeft: 0.08, ArrowRight: -0.08}[e.code] ?? 0; e.preventDefault() }
  if (e.code === 'KeyS') retreat(on)
  if (e.code === 'KeyV' && on && !e.repeat && mode === 'play') switchView()
  if (e.code === 'KeyR' && on && mode === 'play') fetchBall()
  if (e.code === 'Space' && mode === 'play' && !sensors) { e.preventDefault(); on ? held ||= now : release() }
}
function release() { if (!held) return; hit(clamp((now - held) / 700, 0.15, 1)); held = 0 }
/** Bends the next hit by a slide, d > 0 to the right: the ball sets off to the side of the slide, and curls back the other way. The curl is -1 to the left, 1 to the right */
function bendBy(d) { curl = clamp(curl - d, -1, 1) }
let swipe = null
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId)
  if (mode === 'play' && sensors && !swipe && e.clientX > 24 && e.clientX < innerWidth - 24) swipe = {id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, at: performance.now(), curl, looks: false} // at the edges Safari goes back a page
})
canvas.addEventListener('pointerup', e => { if (swipe?.id === e.pointerId) { if (swipe.far < 10 && !swipe.looks) curl = 0; if (Math.abs(curl) < 0.1) curl = 0; swipe = null } })
canvas.addEventListener('pointercancel', () => { swipe = null })
canvas.addEventListener('contextmenu', e => e.preventDefault())
canvas.addEventListener('pointermove', e => {
  if (swipe?.id === e.pointerId) { const d = e.clientX - swipe.x, up = swipe.y - e.clientY; swipe.x = e.clientX; swipe.y = e.clientY; swipe.far += Math.abs(d)
    if (swipe.looks) { glance.yaw = clamp(glance.yaw - d * Math.PI / Math.min(150, innerWidth * 0.38), -Math.PI, Math.PI); glance.pitch = clamp(glance.pitch + up * 0.005, -0.7, 0.7); return }
    return bendBy(d / Math.min(170, innerWidth * 0.4)) }
  if (!canvas.hasPointerCapture(e.pointerId)) return
  if (mode === 'show') { orbit.a -= e.movementX * 0.009; orbit.b = clamp(orbit.b + e.movementY * 0.005, -0.05, 1.1) } else if (mode === 'play' && !sensors) { look.yaw += e.movementX * 0.005; look.pitch = clamp(look.pitch + e.movementY * 0.004, -1, 0.8) }
})

// The screens
const button = (text, act, props) => h('button', {onclick: act, ...props}, text)
const retreatButton = () => h('button', {class: 'retreat', id: 'retreat', 'aria-label': t.retreat, onpointerdown: e => { e.target.setPointerCapture(e.pointerId); retreat(true) }, onpointerup: () => retreat(false), onpointercancel: () => { back = 0 }, oncontextmenu: e => e.preventDefault()}, '▼')
const viewButton = () => { const b = button('', switchView, {class: 'view', id: 'camera', 'aria-label': t.view}); b.innerHTML = '<svg viewBox="0 0 28 24"><circle cx="7" cy="5" r="4"/><circle cx="15.500" cy="5" r="4"/><rect x="1" y="10" width="18" height="12" rx="2.500"/><path d="M20.500 14.500l6-3.500v10l-6-3.500z"/></svg>'; return b }
const press = (name, text, cls = '') => h('button', {class: cls, 'aria-label': name, onpointerdown: e => { e.target.setPointerCapture(e.pointerId); name === 'hit' ? (held = now, bendFrom = e.clientX) : pad[name] = 1 }, onpointermove: e => { if (name === 'hit' && held) { const d = e.clientX - bendFrom; curl = -Math.sign(d) * clamp((Math.abs(d) - 12) / 60, 0, 1) } }, onpointerup: () => name === 'hit' ? release() : pad[name] = 0, onpointercancel: () => { held = 0; if (name !== 'hit') pad[name] = 0 }, oncontextmenu: e => e.preventDefault()}, text)
let bendFrom = 0
const parts = {}
function draw() {
  main.className = mode === 'play' && !sensors ? 'hands' : ''
  if (mode === 'menu') return main.replaceChildren(h('div', {class: 'menu'}, h('h1', {class: 'title'}, t.title), h('p', {class: 'care'}, t.care), h('p', {class: 'hint'}, t.hold), message && h('p', {class: 'bad', role: 'alert'}, message),
    button(t.start, start, {class: 'main', id: 'start'}), button(t.hands, () => { wake(); message = ''; begin(false) }, {id: 'hands'}), button(t.show, () => go('show'), {id: 'show'}), h('ul', {}, t.about.map(x => h('li', {}, x))), h('small', {class: 'credit'}, '3D: ', h('a', {href: 'https://github.com/mrdoob/three.js'}, 'three.js'), ' (MIT)')))
  if (mode === 'show') return main.replaceChildren(h('div', {class: 'top'}, button(t.back, () => go('menu'))), h('p', {class: 'tip'}, t.turn))
  Object.assign(parts, {score: h('span', {class: 'scores', id: 'goals'}), tip: h('p', {class: 'tip'}), big: h('p', {class: 'big', hidden: true}, t.goal), arrow: h('div', {class: 'arrow', hidden: true}), aim: h('div', {class: 'aim', hidden: true}), fetch: button(t.fetch, fetchBall, {class: 'fetch', id: 'fetch', hidden: true}), speed: h('p', {class: 'speed', hidden: true}), last: h('p', {class: 'last'}), numbers: h('p', {class: 'numbers'})})
  parts.arrow.innerHTML = '<svg viewBox="0 0 46 46"><path d="M23 3l15 34-15-9-15 9z" fill="#ffd23f" stroke="#0c1c3f" stroke-width="3" stroke-linejoin="round"/></svg>'
  main.replaceChildren(...[parts.fetch, parts.speed, parts.aim, parts.arrow, parts.big, parts.tip, h('div', {class: 'top'}, parts.score, sensors && button(t.center, goalAhead, {id: 'center'}), button(t.settings, () => { details = !details; draw() }, {id: 'settings'}), button(t.menu, () => go('menu'))), sensors && retreatButton(), !details && viewButton(),
    details && panel(), !sensors && h('div', {class: 'pad'}, press('left', '◀'), h('div', {class: 'column'}, press('run', '▲', 'run'), retreatButton()), press('right', '▶'), press('hit', t.hit, 'hit main'))].filter(Boolean))
}
function panel() {
  const level = name => {
    const [, by, least, most, unit] = KNOBS[name], label = name === 'step' ? t.steps : t[name], value = h('b', {}), show = () => { value.textContent = unit === 'deg' ? `${knob(name)}°` : unit === '%' ? `${knob(name)}%` : unit ? `${knob(name)} ${t[unit]}` : `${Math.round(knob(name) * 100)}%` }
    const change = d => { store.set(`knob.${name}`, Math.round(clamp(knob(name) + d, least, most) * 10) / 10); if (name === 'strong') store.set('best', 0); tune(); show() }; show()
    return h('div', {class: 'row', 'data-knob': name}, h('span', {}, label), button('−', () => change(-by), {'aria-label': `${label}: ${t.less}`}), value, button('+', () => change(by), {'aria-label': `${label}: ${t.more}`}))
  }
  const reset = button(t.reset, () => { for (const n of Object.keys(KNOBS)) store.set(`knob.${n}`, null); store.set('best', 0); tune(); draw() }, {id: 'reset'})
  const copy = button(t.copy, async () => { const ok = await navigator.clipboard.writeText(JSON.stringify({phone: navigator.userAgent, knobs: Object.fromEntries(Object.keys(KNOBS).map(n => [n, knob(n)])), columns: 't alpha beta gamma ax ay az gx gy gz steps pushes', rows: record})).then(() => true, () => false); copy.textContent = ok ? t.copied : t.failed })
  return h('div', {class: 'panel'}, parts.last, sensors && level('from'), sensors && level('full'), level('weak'), level('strong'), level('scatter'), level('carry'), sensors && level('step'), reset, h('div', {class: 'row'}, h('span', {}, t.sound), button(muted() ? t.off : t.on, () => { mute(!muted()); draw() })), parts.numbers, sensors && copy)
}
for (const b of document.querySelectorAll('[data-lang]')) b.onclick = () => { setLang(b.dataset.lang); languages(); draw() }
const languages = () => { for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang) }

// Every frame
let before = performance.now(), frames = 0, fps = 0, counted = before, rest = 0
const eye = new T.Vector3(), text = (el, s) => { if (el.textContent !== s) el.textContent = s }
function frame(time) {
  requestAnimationFrame(frame); now = performance.now(); const dt = Math.min(0.1, (now - before) / 1000), s = now / 1000; before = now
  frames++; if (now - counted > 1000) { fps = Math.round(frames * 1000 / (now - counted)); frames = 0; counted = now; if (small && document.visibilityState === 'visible' && fps < 42 && pixels > 1) { pixels = Math.max(1, pixels - 0.25); size() } }
  if (mode === 'play') playing(dt, s); else posing(s); sounds.crowd(mode === 'play' ? thrill() : 0)
  world.live(s, mode === 'play' && play.celebrating, pixels); renderer.render(world.scene, camera)
}
function playing(dt, s) {
  const a = sensors && motion.attitude, busy = motion.busy(now)
  if (a) { // smoothed, and held while the arm pushes, so that the shot can be seen
    const fast = 1 - Math.exp(-dt / 0.055), k = busy ? 1 - Math.exp(-dt / 0.3) : fast; look.yaw += turn(look.yaw, a.yaw - center.yaw) * k; look.pitch += (clamp(a.pitch - center.pitch, -1.2, 1.1) - look.pitch) * k; look.roll += turn(look.roll, a.roll) * fast // the horizon stays level, also in a twist
  }
  if (!busy) steady = {yaw: look.yaw, pitch: look.pitch}
  // A finger that rests on the screen looks around; let go, and the eyes come back
  if (swipe && !swipe.looks && swipe.far < 10 && now - swipe.at > HOLD) { swipe.looks = true; curl = swipe.curl; navigator.vibrate?.(15) }
  if (!swipe?.looks) { const k = Math.exp(-dt / 0.08); glance.yaw *= k; glance.pitch *= k }
  const view = look.yaw + glance.yaw, backwards = back && now - back >= TAP
  const input = sensors ? {run: motion.run(now), side: motion.side(), yaw: look.yaw} : {run: pad.run * 0.8, side: pad.right - pad.left, yaw: look.yaw}
  if (backwards) input.run = -(sensors ? input.run : 0.8)
  for (rest += dt; rest > 1 / 120; rest -= 1 / 120) play.tick(1 / 120, input)
  const {player: p, ball: b} = play, speed = Math.hypot(p.vx, p.vz); if (!sensors && (way += speed * dt) > 1.6) { way = 0; step() }
  camera.position.set(p.x, EYES + Math.abs(Math.sin(s * 8)) * 0.025 * Math.min(1, speed / 3), p.z); bow += ((play.hasBall ? 0.2 : 0) - bow) * (1 - Math.exp(-dt * 4)); camera.rotation.set(look.pitch - bow + glance.pitch, view, look.roll) // the eyes go down a little to the ball at the feet
  rise = clamp(rise + (behind ? dt : -dt) / 0.45, 0, 1); const up = rise * rise * (3 - 2 * rise), kicking = clamp((s - kicked) / 0.45, 0, 1), top = play.celebrating ? 1 : 0; me.root.visible = up > 0.3
  if (up) { const f = ahead(view); camera.position.x -= f.x * BEHIND.back * up; camera.position.z -= f.z * BEHIND.back * up; camera.position.y += (BEHIND.up - camera.position.y) * up; camera.rotation.x += (clamp(look.pitch + 0.1, -0.6, 0.8) * 0.3 + glance.pitch * 0.6 - BEHIND.down - camera.rotation.x) * up }
  if (me.root.visible) { me.root.position.set(p.x, 0, p.z); me.root.rotation.y = look.yaw + Math.PI; me.animate({t: s, run: speed > 0.4 ? Math.min(1, speed / 5) : 0, kick: kicking < 1 ? kicking : 0, cheer: top}) }
  world.ball.position.set(b.x, b.y, b.z); const roll = Math.hypot(b.vx, b.vz) * dt / 0.2; if (roll > 1e-4) world.ball.rotateOnWorldAxis(new T.Vector3(b.vz, 0, -b.vx).normalize(), roll); if (b.spin) world.ball.rotateOnWorldAxis(new T.Vector3(0, 1, 0), -b.spin * 22 * dt); world.tail(s, b, pixels)
  world.light({x: (p.x + b.x) / 2, z: (p.z + b.z) / 2})
  const k = (s - kicked) / 0.38; shoe.visible = k < 1 && !up && Math.abs(glance.yaw) < 0.5; if (shoe.visible) { shoe.position.set(0.12, -0.72 + Math.sin(k * Math.PI) * 0.34, -0.55 - Math.sin(k * Math.PI) * (0.5 + power * 0.3)); shoe.rotation.set(0.2 + Math.sin(k * Math.PI) * 0.7, Math.PI, 0) }
  const near = Math.hypot(b.x - play.keeper.x, b.z - play.keeper.z) < 2
  keeper.root.position.set(play.keeper.x, 0, play.keeper.z); keeper.root.rotation.y = Math.atan2(b.x - play.keeper.x, b.z - play.keeper.z); keeper.animate({t: s, run: Math.abs(b.x - play.keeper.x) > 0.1 && !play.celebrating ? 0.5 : 0, kick: 0, cheer: near && !play.celebrating ? 0.6 : 0})
  const m = play.mate, moves = Math.min(1, Math.hypot(m.vx, m.vz) / 4.5), passing = play.canHit && play.passing(look.yaw); friend.root.position.set(m.x, 0, m.z); friend.root.rotation.y = m.yaw + Math.PI; friend.animate({t: s, run: moves > 0.12 ? moves : 0, kick: play.mateKicks, cheer: play.celebrating ? 1 : 0}); world.circle(s, m, passing)
  const best = store.get('best'); text(parts.score, `⚽ ${play.goals}`); parts.speed.hidden = details || s - shot.at > 1.8; parts.speed.className = shot.best ? 'speed new' : 'speed'; text(parts.speed, `${shot.speed} ${t.kmh}${best && !shot.best ? ` · ${t.best(best)}` : ''}`); if (details) text(parts.last, t.last(motion.peak.toFixed(0), shot.speed)); parts.big.hidden = !play.celebrating; parts.tip.hidden = play.celebrating || (play.goals > 1 && speed > 1 && !passing && !m.has && !swipe?.looks)
  const close = play.canHit; parts.fetch.hidden = close || details || play.celebrating; text(parts.tip, swipe?.looks ? t.looking : m.has ? t.mate : passing ? sensors ? t.pass : t.passHands : sensors ? close ? t.shoot : t.find : close ? t.shootHands : t.findHands)
  world.path(close && !play.celebrating && Math.abs(curl) >= 0.1 ? play.way(look.yaw, look.pitch, curl, world.path.n) : null)
  parts.aim.hidden = !close || passing || play.celebrating
  if (!parts.aim.hidden) { const a = play.target(look.yaw, look.pitch); const wide = Math.max(12, play.spread(a) / Math.tan(camera.fov * Math.PI / 360) / camera.position.distanceTo(eye.set(a.x, a.y, a.z)) * innerHeight / 2); eye.project(camera); parts.aim.hidden = eye.z > 1; parts.aim.style.width = parts.aim.style.height = `${Math.round(2 * wide)}px`; parts.aim.style.transform = `translate(${(eye.x + 1) * innerWidth / 2}px, ${(1 - eye.y) * innerHeight / 2}px) translate(-50%, -50%)` }
  eye.set(b.x, b.y, b.z).project(camera); const f = ahead(view), before = up ? eye.z < 1 : (b.x - p.x) * f.x + (b.z - p.z) * f.z > 0, seen = before && Math.abs(eye.x) < 0.95 && Math.abs(eye.y) < 0.95
  parts.arrow.hidden = seen || close || play.celebrating
  if (!parts.arrow.hidden) { const side = turn(view, Math.atan2(p.x - b.x, p.z - b.z)), w = innerWidth / 2 - 40; parts.arrow.style.transform = `translate(${-Math.sign(side) * w}px, 0) rotate(${side > 0 ? -90 : 90}deg)` }
  if (details && !(frames % 6)) { const n = x => x.toFixed(1); text(parts.numbers, t.numbers({ steps: motion.steps, cadence: n(motion.cadence(now)), run: n(input.run), side: n(input.side), pushes: motion.pushes, peak: n(motion.peak), up: n(motion.vertical), ahead: n(motion.forward), fps, rate: rate.length})) }
}
function posing(s) { // the two footballers in the middle of the field
  shoe.visible = me.root.visible = false; world.path(null); world.circle(s, friend, false); world.tail(s, {x: 0, y: -1, z: 0, vx: 0, vy: 0, vz: 0, spin: 0}, pixels); const cycle = s % 9, run = cycle < 4 ? 1 : 0, kick = cycle > 4.6 && cycle < 5.2 ? (cycle - 4.6) / 0.6 : 0, cheer = cycle > 5.8 && cycle < 8 ? 1 : 0
  friend.root.position.set(-0.75, 0, 0); friend.root.rotation.y = 0.15; keeper.root.position.set(0.75, 0, 0); keeper.root.rotation.y = -0.15; for (const x of [friend, keeper]) x.animate({t: s, run, kick, cheer})
  world.ball.position.set(-0.1, 0.2, 0.85); world.light({x: 0, z: 0})
  const a = mode === 'menu' ? Math.sin(s * 0.15) * 0.5 : orbit.a, b = mode === 'menu' ? 0.08 : orbit.b, d = innerWidth < innerHeight ? 5 : 3.9
  camera.position.set(Math.sin(a) * Math.cos(b) * d, 1.05 + Math.sin(b) * d, Math.cos(a) * Math.cos(b) * d); camera.up.set(0, 1, 0); camera.lookAt(0, 1.05, 0)
}
setLang(lang, false); languages(); go('menu'); requestAnimationFrame(frame)
if (location.search.includes('test')) globalThis.test = {get play() { return play }, get motion() { return motion }, get curl() { return curl }, look, glance, get fps() { return fps }, get rise() { return rise }, me, camera, orbit, heard, output}
