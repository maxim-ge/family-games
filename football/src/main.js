// The page: the field in the first person, played by moving the phone, or with buttons; alone, or in a match of several, which a PC plays and shows
import * as T from 'three'
import {h, stayAwake} from 'shared/ui.js'
import {Motion, turn} from './sensors.js'
import {Play, GOAL, FIELD, FIELDS, useField, EYES, ahead, course, pace} from './play.js'
import {Match, LEVELS} from './match.js'
import {stadium} from './stadium.js'
import {footballer, boot, pose, poseKeeper} from './characters.js'
import {startHost} from './host.js'
import {connect} from './link.js'
import {t, lang, setLang, store} from './i18n.js'
import {sounds, wake, muted, mute, heard, output} from './sound.js'

const main = document.querySelector('main'), canvas = document.querySelector('#view'), clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const small = matchMedia('(pointer: coarse)').matches, camera = new T.PerspectiveCamera(70, 1, 0.05, 300); camera.rotation.order = 'YXZ'
const renderer = new T.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'}); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
let pixels = Math.min(devicePixelRatio, 2)
const size = () => { renderer.setPixelRatio(pixels); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 74 : 58; camera.updateProjectionMatrix() }
addEventListener('resize', size); size()

// The same page with ?dev at the end of its address shows the numbers, the knobs, and other tools
const asked = new URLSearchParams(location.search), dev = asked.has('dev'); document.body.dataset.dev = dev
/** The field: futsal, or, chosen in the developer mode, that of real football */
const which = () => { const name = dev ? store.get('field') : null; return FIELDS[name] ? name : 'futsal' }
useField(FIELDS[which()])
const NAMES = [['Frosty', 'Chilly', 'Icy', 'Misty'], ['Blitzen', 'Comet', 'Dasher', 'Vixen']], KEEPERS = ['Snowy', 'Rudolf'] // of the Snowmen, and of the Reindeer
const world = stadium(small), teams = NAMES.map((names, k) => names.map(n => footballer(k, n))), keepers = KEEPERS.map((n, k) => footballer(k, n)), selves = [0, 1].map(k => footballer(k, '')), shoes = [0, 1].map(k => boot(k)), everybody = [...teams.flat(), ...keepers, ...selves]
world.scene.add(...everybody.map(x => x.root), camera); camera.add(...shoes)
const hide = () => { for (const x of everybody) x.root.visible = false; for (const x of shoes) x.visible = false; world.own(null) }; hide()
/** The team of the player: 0 the Snowmen, as always when alone, 1 the Reindeer */
let side = 0
function dress(team) { side = team; hide(); const deer = team === 1; if (world.look.deer !== deer || world.look.fans) world.build({deer, fans: false}); world.shadows(11) }
/** A name in the language of the page */
const called = n => t.names[n] ?? n
// What can be tuned, only there, with the usual value, the step, and the limits. The speeds are in km/h
const KNOBS = {half: [2, 0.5, 0.5, 10, 'min'], stride: [3, 0.1, 0.5, 5, 'm'], from: [5, 1, 2, 25, 'ms2'], full: [25, 1, 9, 80, 'ms2'], weak: [20, 2, 6, 60, 'kmh'], strong: [100, 5, 30, 160, 'kmh'], scatter: [8, 1, 0, 15, 'deg'], top: [15, 1, 5, 40, 'deg'], aside: [100, 10, 0, 150, '%'], passAngle: [20, 2, 6, 40, 'deg'], carry: [20, 5, 0, 50, '%'], rear: [40, 20, 0, 100, '%'], foeSpeed: [100, 10, 50, 150, '%'], keeper: [100, 10, 30, 200, '%'], step: [1.3, 0.1, 0.4, 2.5], wait: [130, 10, 100, 250, '%'], brake: [100, 25, 25, 400, '%']}
const knob = name => (dev ? store.get(`knob.${name}`) : null) ?? KNOBS[name][0], speeds = {}
/** How hard the opponents are, as chosen before a match */
const level = () => { const name = store.get('level'); return LEVELS[name] ? name : 'medium' }
/** The metres of a step: the coefficient between the steps a second and the speed */
let stride = KNOBS.stride[0]
function tune() { if (match) match.half = knob('half') * 60; for (const n of ['from', 'full', 'step']) motion[n] = knob(n); motion.wait = knob('wait') / 100; motion.sides = true; speeds.look = sensors ? knob('passAngle') * Math.PI / 180 : undefined; speeds.brake = knob('brake') / 100; speeds.scatter = knob('scatter') * Math.PI / 180; speeds.carry = knob('carry') / 100; speeds.rear = knob('rear') / 100; speeds.foe = knob('foeSpeed') / 100 * LEVELS[level()].foe; speeds.rudolf = LEVELS[level()].rudolf; speeds.keeper = knob('keeper') / 100; stride = knob('stride'); speeds.weak = knob('weak') / 3.6; speeds.strong = Math.max(knob('strong'), knob('weak') + 5) / 3.6 }
/** The fastest run, in m/s, and the most steps a second of this match; a tap on the numbers begins them again */
const most = {speed: 0, cadence: 0}, forget = () => Object.assign(most, {speed: 0, cadence: 0})
let shotSpeed = 0 // of the last shot, in km/h, for the knobs
/** A match of several: on a phone the link to the PC, and on the PC the match */
let link = null, hosting = null, typed = store.get('name') ?? ''
const roomCode = new URLSearchParams(location.hash.slice(1)).get('join')
let mode = 'menu', sensors = false, play, match, motion, kicked = -9, power = 0.5, curl = 0, message = '', sheet = '', listening = false
const look = {yaw: 0, pitch: -0.08, roll: 0}, center = {yaw: 0, pitch: 0}, pad = {run: 0, left: 0, right: 0}, orbit = {a: 0.35, b: 0.12}, record = [], rate = []
const TAP = 220, HOLD = 250, STILL = 14 // ms: shorter is a tap, longer is a hold; px: a finger that moves less rests
/** The camera from behind, near and far: so far back and so high, in m, and how far it looks down, so that the ball is seen over the head */
const BEHIND = [{back: 4, up: 6.9, down: 0.56}, {back: 5.5, up: 8.6, down: 0.58}]
/** 0 the eyes of the player, 1 behind them, 2 further behind; it was only true or false once */
let behind = [0, 1, 2].find(n => n === Number(store.get('behind'))) ?? 0, rise = behind ? 1 : 0, away = behind === 2 ? 1 : 0 // on their way: from the eyes, 0, to behind, 1, and from near, 0, to far, 1
const showView = () => { document.body.dataset.behind = behind > 0 }; showView()
function switchView() { behind = (behind + 1) % 3; store.set('behind', behind); showView() }
let held = 0, way = 0, back = 0, bow = 0, now = performance.now()

/** Where the ball is heard: -1 on the left to 1 on the right, and from 1, at the feet, down to 0, far away */
function place() {
  const {player: p, ball: b} = play, x = b.x - p.x, z = b.z - p.z, d = Math.hypot(x, z), f = ahead(look.yaw)
  return {pan: (z * f.x - x * f.z) / Math.max(d, 1.5), near: 1 / (1 + d / 14)}
}
const step = () => sounds.step(play.hasBall)
/** The crowd is louder when the ball is close to a goal, and most of all when a shot is on its way */
function thrill() { const b = play.ball, close = clamp(1 - Math.hypot(b.x, FIELD.z - Math.abs(b.z)) / 18, 0, 1); return 0.35 + 0.4 * close + (b.vz * Math.sign(b.z) > 7 && close > 0.1 ? 0.25 : 0) }
/** Who plays: everybody, or, chosen in the developer mode, only the player, with goalkeepers or without */
const who = () => (dev ? store.get('who') : null) ?? 'all'
const gather = play => play.cast({mate: who() !== 'all' ? 0 : asked.has('alone') ? 1 : 3, keeper: who() !== 'me', foe: who() === 'all' && !asked.has('alone') ? 4 : 0})
const nameOf = o => link ? link.nameOf(o) : called(NAMES[o.end > 0 ? 0 : 1][(o.end > 0 ? play.mates : play.foes).indexOf(o)])
/** What the referee says, for a moment: good news in green, bad in red */
let said = {text: '', good: true, at: -9}
function say(text, good) { said = {text, good, at: now / 1000} }
// What an iPhone cannot say by a vibration, as no page can make it vibrate there
/** The picture shakes for a moment at a hit of the player, more at a strong one; only the picture, not where they look */
let jolt = {at: -9, by: 0}
const calmly = matchMedia('(prefers-reduced-motion: reduce)'), edges = document.body.appendChild(h('div', {class: 'edges', 'aria-hidden': 'true'}))
/** The edges of the screen light up: green when it went well for the player, red when it did not */
function flash(good) { edges.className = `edges ${good ? 'good' : 'bad'}`; for (const a of edges.getAnimations()) a.cancel(); edges.animate([{opacity: 0}, {opacity: 1, offset: 0.12}, {opacity: 0}], {duration: 650, easing: 'ease-out'}) }
const give = kind => { if (!match.paused && play.give(kind, 'us')) { sounds.restart(); say(kind === 'penalty' ? t.penalty : t.free, true) } }
function newPlay() {
  const on = Object.fromEntries(['miss', 'save', 'post', 'bounce', 'pass', 'net', 'wide', 'restart'].map(n => [n, x => sounds[n](place(), x)]))
  const made = new Play({...on, clash: () => sounds.tackle(place()), tackle: ({by, who}) => { sounds.tackle(place()); say(by === 'us' ? t.fair : t.robbed(nameOf(who)), by === 'us'); flash(by === 'us'); navigator.vibrate?.(by === 'us' ? 60 : [60, 40, 60]) },
    foul: ({by, penalty}) => { sounds.tackle(place()); sounds.restart(); say(by === 'us' ? penalty ? t.theirPenalty : t.yourFoul : penalty ? t.penaltyFoul : t.theirFoul, by !== 'us'); flash(by !== 'us'); navigator.vibrate?.([120, 60, 120]) }, kick: (p, speed) => { sounds.kick(place(), p); if (!speed) return // the teammate's
    shotSpeed = Math.round(speed * 3.6) }, conceded: () => { sounds.wide(place()); say(t.conceded, false); navigator.vibrate?.([200, 80, 200]) }, goal: () => { sounds.goal(); navigator.vibrate?.([80, 60, 80, 60, 200]) }}, Math.random, speeds)
  gather(made); return made
}
/** The rest, the second half, the penalties, or the end */
function phase(to) {
  held = 0; curl = 0; to === 'second' ? sounds.restart() : sounds.end(); if (to === 'second') say(t.secondHalf, true); if (to === 'penalties') say(t.penalties, true)
  if (to === 'over' && match.winner === 'us') sounds.goal(); draw()
}
/** A new match, from its kick-off */
function newMatch() {
  play = newPlay(); match = new Match(play, {half: knob('half') * 60, on: {
    phase,
    kick(who) { sounds.restart(); say(who === 'us' ? t.yours : t.theirs, true) },
    missed(who) { say(who === 'us' ? t.missed : t.saved, who !== 'us') },
  }})
  forget(); kicked = said.at = -9; curl = 0
}
/** Where the player looked when the push began: the push itself moves the phone */
let steady = {yaw: 0, pitch: 0}
/** While the settings are open the player stands still, and pushes do not count */
const idle = () => sheet === 'settings' || sheet === 'help'
/** When playing by moving, the ball goes where the phone is pushed. The height is by the push, or, if chosen in the developer mode, by the look */
const byPush = () => sensors, high = () => dev && store.get('height') === 'look' ? 'look' : 'push'
/** The last push, in degrees */
let felt = {up: 0, right: 0, at: -9}
function hit(p, to = null) { if (idle() || match.paused) return; power = p; kicked = now / 1000; if (to) felt = {up: Math.round(to.up * 180 / Math.PI), right: Math.round(to.right * 180 / Math.PI), at: kicked}
  const push = to && byPush() ? {turn: -to.right * knob('aside') / 100, height: high() === 'push' ? to.up * 180 / Math.PI / knob('top') : null} : null
  if (play.kick(p, steady.yaw, steady.pitch, curl, push)) { curl = 0; jolt = {at: now / 1000, by: p}; navigator.vibrate?.(30 + 50 * p) } }
const newMotion = () => new Motion({onPush: (p, to) => { if (mode === 'play' && sensors) hit(p, to) }})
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
  const b = e.currentTarget, from = mode; if (from === 'join' && !typed.trim()) return document.querySelector('#name').focus(); b.disabled = true; b.textContent = t.asking; document.querySelector('.menu .bad')?.remove()
  try { const answer = askSensors(); wake(); stayAwake(); message = await answer } catch (error) { message = error.message }
  if (mode !== from) return // buttons were chosen meanwhile
  if (!message) return from === 'join' ? enter(true) : begin(true)
  draw(); document.querySelector('.menu .bad').scrollIntoView({block: 'center'})
}
function turnRound() { if (sensors) center.yaw += Math.PI; else look.yaw += Math.PI }
/** The button to go back, for those who play with buttons: held, the player runs backwards; tapped, they turn right round */
function retreat(on) {
  if (on) { back ||= now; return }
  if (back && now - back < TAP && mode === 'play') turnRound()
  back = 0
}
function fetchBall() { if (!match.paused && play.fetch()) sounds.pass(place()) }
function begin(withSensors) { sensors = withSensors; dress(0); tune(); newMatch(); back = 0; swipe = null; Object.assign(look, {yaw: 0, pitch: -0.1, roll: 0}); if (sensors) goalAhead(); go('play'); sounds.restart() }
// A phone in a match of several
/** Joins the match whose code has been scanned */
async function enter(withSensors) {
  if (!typed.trim()) return document.querySelector('#name').focus()
  sensors = withSensors; message = ''; store.set('name', typed.trim()); stayAwake(); tune(); go('lobby')
  try { link = await connect(roomCode, typed.trim(), {play: () => { const made = newPlay(), {goal, conceded, restart} = made.on; return {play: made, on: {phase, goal, conceded, restart}} }, on: {
    room: () => { if (mode === 'lobby') draw() }, state: () => { if (mode === 'lobby') draw() }, lobby: () => go('lobby'), event: happened,
    match() { // a new one, or another place in this one
      play = link.play; match = link.match; kicked = said.at = -9; held = curl = back = 0; swipe = null; dress(link.team); if (mode !== 'play') { Object.assign(look, {yaw: 0, pitch: -0.1, roll: 0}); if (sensors) goalAhead() } go('play')
    },
  }}) } catch (error) { message = {'bad-room-code': t.badCode, 'same-browser': t.sameBrowser}[error.message] ?? error.message; go('join') }
}
/** What the PC tells: who has done what */
function happened({kind, power, penalty, who, from, team}) {
  const {me, view: {names}} = link, ours = i => i < 4 === me < 4, shake = (...a) => navigator.vibrate?.(a)
  if (kind === 'kick' || kind === 'pass') return sounds[kind](place(), power); if (kind === 'missed') return say(team === side ? t.missed : t.saved, team !== side)
  sounds.tackle(place()); if (kind === 'tackle') { if (who === me) { say(t.fair, true); flash(true); shake(60) } else if (from === me) { say(t.robbed(names[who]), false); flash(false); shake(60, 40, 60) } }
  if (kind === 'foul') { sounds.restart(); who === me ? say(penalty ? t.theirPenalty : t.yourFoul, false) : from === me ? say(penalty ? t.penaltyFoul : t.theirFoul, true) : say(t.foulOf(names[who], penalty), !ours(who)); if (who === me || from === me) { flash(from === me); shake(120, 60, 120) } }
}
const quit = () => { link?.leave(); setTimeout(() => { location.href = location.pathname + location.search }, 250) }
setInterval(() => { if (mode === 'lobby') draw() }, 3000)
// The match of several on this PC
async function openHost() {
  hide(); go('host'); document.addEventListener('pointerdown', wake, {once: true}); const speeds = () => Object.fromEntries(['rear', 'keeper', 'weak', 'strong'].map(n => [n, n === 'rear' || n === 'keeper' ? knob(n) / 100 : knob(n) / 3.6]))
  const instead = act => () => { hosting?.stop(); hosting = null; for (const [k, list] of teams.entries()) list.forEach((x, i) => x.rename(NAMES[k][i], 1)); dress(0); size(); wake(); act() }
  try { hosting = await startHost(main, {look: {world, camera, teams, keepers, names: NAMES, keeperNames: KEEPERS}, speeds, half: () => knob('half') * 60, wanted: () => mode === 'host', alone: instead(() => begin(false)), show: instead(() => go('show'))}) }
  catch (error) { console.error(error); message = error.message; go('menu') }
}
/** Back to the beginning: the menu on a phone; on a PC the code to join, by a reload, so that the room is made anew */
const home = () => small ? go('menu') : location.reload()

/** Another field: another stadium, and a new match on it */
function changeField(name) {
  store.set('field', name); useField(FIELDS[which()]); world.build(); newMatch(); if (sensors) goalAhead(); else Object.assign(look, {yaw: 0, pitch: -0.1})
}
function go(next) { mode = next; sheet = ''; document.body.dataset.mode = next; draw() }
addEventListener('hashchange', () => location.reload())
addEventListener('keydown', e => key(e, 1)); addEventListener('keyup', e => key(e, 0))
function key(e, on) {
  const to = {KeyW: 'run', ArrowUp: 'run', KeyA: 'left', KeyD: 'right'}[e.code]; if (to) pad[to] = on; if (on && (e.code === 'KeyQ' || e.code === 'KeyE')) bendBy(e.code === 'KeyE' ? 0.25 : -0.25)
  if (mode === 'play' && e.code.startsWith('Arrow') && on) { look.pitch = clamp(look.pitch, -1, 0.8); look.yaw += {ArrowLeft: 0.08, ArrowRight: -0.08}[e.code] ?? 0; e.preventDefault() }
  if (e.code === 'KeyS') retreat(on)
  if (e.code === 'KeyV' && on && !e.repeat && mode === 'play') switchView()
  if (e.code === 'KeyR' && dev && on && mode === 'play') fetchBall()
  if (e.code === 'Space' && mode === 'play' && !sensors) { e.preventDefault(); on ? held ||= now : release() }
  if (e.code === 'Escape' && on && mode === 'play') open(sheet ? '' : 'settings')
}
function release() { if (!held) return; hit(clamp((now - held) / 700, 0.15, 1)); held = 0 }
/** Bends the next hit by a slide, d > 0 to the right: the ball sets off to the side of the slide, and curls back the other way. The curl is -1 to the left, 1 to the right */
function bendBy(d) { curl = clamp(curl - d, -1, 1) }
// A finger on the screen, when playing by moving: a swipe curls the ball, a tap stops the run and makes the ball straight, and a hold runs backwards
let swipe = null
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId)
  if (mode === 'play' && sensors && !idle() && !match.between && !swipe && e.clientX > 24 && e.clientX < innerWidth - 24) swipe = {id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), curl, moves: false, back: false} // at the edges Safari goes back a page
})
canvas.addEventListener('pointerup', e => {
  if (swipe?.id !== e.pointerId) return
  if (!swipe.moves && !swipe.back) { curl = 0; motion.halt() }
  if (Math.abs(curl) < 0.1) curl = 0; swipe = null
})
canvas.addEventListener('pointercancel', () => { swipe = null })
canvas.addEventListener('contextmenu', e => e.preventDefault())
canvas.addEventListener('pointermove', e => {
  if (swipe?.id === e.pointerId) {
    if (swipe.back) return // a thumb trembles while its owner jogs
    const d = e.clientX - swipe.x; if (Math.hypot(d, e.clientY - swipe.y) > STILL) swipe.moves = true
    if (swipe.moves) { curl = swipe.curl; bendBy(d / Math.min(170, innerWidth * 0.4)) } return
  }
  if (!canvas.hasPointerCapture(e.pointerId)) return
  if (mode === 'show') { orbit.a -= e.movementX * 0.009; orbit.b = clamp(orbit.b + e.movementY * 0.005, -0.05, 1.1) } else if (mode === 'play' && !sensors) { look.yaw += e.movementX * 0.005; look.pitch = clamp(look.pitch + e.movementY * 0.004, -1, 0.8) }
})

// The screens
const button = (text, act, props) => h('button', {onclick: act, ...props}, text)
/** The icons at the top left, as large as ⚙: the opponents' goal in the frame of a camera, and a camera */
const ICONS = {
  center: '<path d="M12 11.500v9.500M16 11.500v9.500M20 11.500v9.500M9 14.700h14M9 17.900h14" stroke-width="1" opacity=".6"/><path d="M9 21v-9.500h14V21" stroke-width="2.400"/><path d="M3 9V3h6M23 3h6v6M29 23v6h-6M9 29H3v-6" stroke="#ffe04d" stroke-width="2.600"/>',
  camera: '<rect x="3" y="9" width="17" height="14" rx="3" stroke-width="2.400"/><path d="M20 14l8-4v12l-8-4" stroke-width="2.400"/>',
}
function icon(id, label, act) {
  const made = button('', () => { act(); made.blur() }, {class: `gear ${id}`, id, 'aria-label': label}) // or the space bar, a hit on a PC, would press it again
  made.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true">${ICONS[id]}</svg>`; return made
}
const retreatButton = () => h('button', {class: 'retreat', id: 'retreat', 'aria-label': t.retreat, onpointerdown: e => { e.target.setPointerCapture(e.pointerId); retreat(true) }, onpointerup: () => retreat(false), onpointercancel: () => { back = 0 }, oncontextmenu: e => e.preventDefault()}, '▼')
const press = (name, text, cls = '') => h('button', {class: cls, 'aria-label': name, onpointerdown: e => { e.target.setPointerCapture(e.pointerId); name === 'hit' ? (held = now, bendFrom = e.clientX) : pad[name] = 1 }, onpointermove: e => { if (name === 'hit' && held) { const d = e.clientX - bendFrom; curl = -Math.sign(d) * clamp((Math.abs(d) - 12) / 60, 0, 1) } }, onpointerup: () => name === 'hit' ? release() : pad[name] = 0, onpointercancel: () => { held = 0; if (name !== 'hit') pad[name] = 0 }, oncontextmenu: e => e.preventDefault()}, text)
let bendFrom = 0
const parts = {}
/** The choice of how hard the opponents are */
const levels = () => h('div', {class: 'levels', role: 'group', 'aria-label': t.level}, h('span', {}, t.level), Object.keys(LEVELS).map(name => button(t.levels[name], e => { store.set('level', name); tune(); for (const b of e.currentTarget.parentNode.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === e.currentTarget)) }, {id: `level-${name}`, 'aria-pressed': String(level() === name)})))
/** The rest between the halves, and the end of the match */
function pauseSheet() {
  if (link) return remoteSheet()
  const {us, them} = match.score, {kicks, winner} = match, n = list => list.filter(Boolean).length
  if (match.phase === 'rest') return h('div', {class: 'sheet', id: 'rest'}, h('h2', {}, t.halfTime), h('p', {class: 'result'}, `${us} : ${them}`), parts.count, button(t.goOn, () => match.goOn(), {class: 'main', id: 'go-on'}))
  return h('div', {class: 'sheet', id: 'over'}, h('h2', {}, winner === 'us' ? t.won : winner ? t.lost : t.drawn), h('p', {class: 'result'}, `${us} : ${them}`), kicks.us.length > 0 && h('p', {class: 'count'}, `${t.penaltyScore} ${n(kicks.us)} : ${n(kicks.them)}`),
    levels(), button(t.again, () => begin(sensors), {class: 'main', id: 'again'}), button(t.leave, home, {id: 'leave'}))
}
/** The same on a phone in a match of several, where the PC goes on */
function remoteSheet() {
  const {us, them} = match.score, {kicks, winner} = match, n = list => list.filter(Boolean).length, rest = match.phase === 'rest'
  return h('div', {class: 'sheet', id: rest ? 'rest' : 'over'}, h('h2', {}, rest ? t.halfTime : winner === 'us' ? t.won : winner ? t.winner[1 - side] : t.drawn), h('p', {class: 'result'}, `${us} : ${them}`), kicks.us.length > 0 && h('p', {class: 'count'}, `${t.penaltyScore} ${n(kicks.us)} : ${n(kicks.them)}`), rest && parts.count, h('p', {class: 'hint'}, rest ? t.goesOn : t.nextOnPC))
}
/** The name, and how to play, after the code has been scanned */
function joinScreen() {
  return h('div', {class: 'menu', id: 'join'}, h('h1', {class: 'title'}, t.title), h('p', {class: 'care'}, t.care), h('input', {id: 'name', value: typed, placeholder: t.yourName, 'aria-label': t.yourName, maxlength: 20, autocomplete: 'given-name', oninput: e => { typed = e.target.value }}), message && h('p', {class: 'bad', role: 'alert'}, message),
    button(t.start, start, {class: 'main', id: 'start'}), button(t.hands, () => { wake(); enter(false) }, {id: 'hands'}), h('ul', {}, t.about.map(x => h('li', {}, x))))
}
/** The teams, until the match begins */
function lobbyScreen() {
  const view = link?.view, wait = text => h('div', {class: 'menu', id: 'lobby', 'data-state': 'connecting'}, h('h1', {class: 'title'}, t.title), h('p', {class: 'say', role: 'status'}, text), button(t.matchEnd, quit, {class: 'quiet', id: 'leave'}))
  if (!link?.connected || !view) { const late = link && now - link.since > 12000 ? link.net.diagnose() : null; return wait(late ? `${t.slow[late.problem]} ${late.code}` : view ? t.lostPC : t.connecting) }
  if (view.slot === null) return wait(t.noPlace)
  const mine = view.slot < 4 ? 0 : 1, team = k => h('button', {class: `team t${k}`, id: `team-${k}`, 'aria-pressed': String(k === mine), onclick: () => link.choose(k)}, h('b', {}, t.teams[k]), [0, 1, 2, 3].map(i => 4 * k + i).filter(i => view.people[i]).map(i => h('span', {class: i === view.slot ? 'me' : ''}, view.names[i], view.people[i].back && h('small', {}, ` ${t.roles[1]}`))))
  return h('div', {class: 'menu', id: 'lobby', 'data-state': 'ready'}, h('h1', {class: 'title'}, link.name), h('p', {class: 'say', role: 'status'}, t.youAre(t.teams[mine], t.roles[view.people[view.slot]?.back ? 1 : 0])), h('div', {class: 'two'}, team(0), team(1)), h('p', {class: 'hint'}, t.chooseTeam), h('p', {class: 'big-hint'}, t.waitStart), sensors && h('p', {class: 'hint'}, t.faceGoal), h('p', {class: 'care'}, t.care), h('ul', {}, about(mine).map(x => h('li', {}, x))), button(t.matchEnd, quit, {class: 'quiet', id: 'leave'}))
}
/** How to play, for a team */
const about = (team = side) => (sensors ? t.about : t.aboutHands).map(x => team ? t.deer.reduce((s, [a, b]) => s.replace(a, b), x) : x)
/** The half and the time left, or the penalties so far */
function clock() {
  if (match.phase === 'penalties') { const n = list => list.filter(Boolean).length; return `${t.penaltyScore} ${n(match.kicks.us)} : ${n(match.kicks.them)}` }
  if (match.between) return ''
  const left = Math.ceil(match.left); return `${t.halves[match.phase === 'first' ? 0 : 1]} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
}
function draw() {
  if (mode === 'host') return hosting?.render()
  main.className = mode === 'play' && !sensors ? 'hands' : ''
  if (mode === 'join') return main.replaceChildren(joinScreen())
  if (mode === 'lobby') return main.replaceChildren(lobbyScreen())
  if (mode === 'menu') return main.replaceChildren(h('div', {class: 'menu'}, h('h1', {class: 'title'}, t.title), !small && h('div', {class: 'together'}, button(t.together, () => { wake(); message = ''; openHost() }, {class: 'main', id: 'together'}), h('small', {}, t.togetherHint)), h('p', {class: 'care'}, t.care), h('p', {class: 'hint'}, t.hold), message && h('p', {class: 'bad', role: 'alert'}, message),
    levels(), button(t.start, start, {class: small ? 'main' : '', id: 'start'}), button(t.hands, () => { wake(); message = ''; begin(false) }, {id: 'hands'}), button(t.show, () => go('show'), {id: 'show'}), small && h('p', {class: 'hint'}, t.onPC), h('ul', {}, t.about.map(x => h('li', {}, x))), h('small', {class: 'credit'}, '3D: ', h('a', {href: 'https://github.com/mrdoob/three.js'}, 'three.js'), ' (MIT)')))
  if (mode === 'show') return main.replaceChildren(h('div', {class: 'top'}, button(t.back, home)), h('p', {class: 'tip'}, t.turn))
  Object.assign(parts, {score: h('span', {class: 'scores', id: 'goals'}), clock: h('span', {class: 'clock', id: 'clock'}), count: h('p', {class: 'count'}), tip: h('p', {class: 'tip'}), big: h('p', {class: 'big', hidden: true}, t.goal), wait: h('p', {class: 'wait', role: 'status', hidden: true}), arrow: h('div', {class: 'arrow', hidden: true}), aim: h('div', {class: 'aim', hidden: true}), felt: h('p', {class: 'felt', hidden: true}), call: h('p', {class: 'call', role: 'status', hidden: true}), last: h('p', {class: 'last'}), numbers: h('p', {class: 'numbers', onclick: forget}), map: chart()})
  parts.arrow.innerHTML = '<svg viewBox="0 0 46 46"><path d="M23 3l15 34-15-9-15 9z" fill="#ffd23f" stroke="#0c1c3f" stroke-width="3" stroke-linejoin="round"/></svg>'
  main.replaceChildren(...[parts.felt, parts.wait, parts.call, parts.aim, parts.arrow, parts.big, parts.tip, parts.score, parts.clock, parts.map.el, button('⚙', () => open(sheet ? '' : 'settings'), {class: 'gear', id: 'settings', 'aria-label': t.settings}), !sheet && sensors && icon('center', t.center, goalAhead), !sheet && icon('camera', t.camera, switchView), dev && !sheet && parts.numbers,
    !sensors && !match.between && h('div', {class: 'pad'}, press('left', '◀'), h('div', {class: 'column'}, press('run', '▲', 'run'), retreatButton()), press('right', '▶'), press('hit', t.hit, 'hit main')),
    dev && !link && !sheet && !match.between && h('div', {class: 'tools'}, button(t.fetch, fetchBall, {id: 'fetch'}), button(t.penalty, () => give('penalty'), {id: 'penalty'}), button(t.free, () => give('free'), {id: 'free'}), button(t.knobs, () => open('knobs'), {id: 'knobs'})),
    !sheet && match.between && pauseSheet(), sheet === 'settings' && settings(), sheet === 'help' && h('div', {class: 'sheet'}, h('h2', {}, t.help), h('ul', {}, about().map(x => h('li', {}, x))), resume()), sheet === 'knobs' && panel()].filter(Boolean))
}
function open(next) { sheet = next; held = 0; swipe = null; Object.assign(pad, {run: 0, left: 0, right: 0}); draw() }
const resume = () => button(t.resume, () => open(''), {class: 'main', id: 'resume'})
function settings() {
  const row = (name, value, act, id) => h('button', {class: 'row', id, onclick: () => { act(); draw() }}, h('span', {}, name), h('b', {}, value))
  return h('div', {class: 'sheet'}, h('h2', {}, t.settings), row(t.sound, muted() ? t.off : t.on, () => mute(!muted()), 'sound'),
    link && h('p', {class: 'row', id: 'linked'}, h('span', {}, t.connection), h('b', {}, link.way ? t.connected(t.ways[link.way], link.lag === null ? null : Math.round(link.lag)) : t.left)), button(t.help, () => open('help'), {id: 'help'}), button(link ? t.matchEnd : t.leave, () => link ? quit() : home(), {id: 'leave'}), resume())
}
/** The map: the opponents' goal at the top, the player's at the bottom, each in the color of its team, and the player as an arrow that turns, with a wedge for what they see */
function chart() {
  const [ours, theirs] = side ? ['#ff5347', '#58aaff'] : ['#58aaff', '#ff5347'], [ourGoal, theirGoal] = side ? ['#ff6a5e', '#7cc0ff'] : ['#7cc0ff', '#ff6a5e'], {x, z, edgeX, edgeZ, circle} = FIELD, box = document.createElement('div'), wide = Math.min(115, 172 * edgeX / edgeZ), u = 2 * edgeX / wide * 4.6, line = 0.35 * u; const bots = [...[0, 1, 2].map(i => [`mate${i || ''}`, () => play.mates[i]]), ...[0, 1, 2, 3].map(i => [`foe${i || ''}`, () => play.foes[i]])], all = [['keeper', () => play.keeper], ['guard', () => play.guard], ...bots]; box.className = 'map'; box.style.width = `${wide}px`; box.setAttribute('role', 'img'); box.setAttribute('aria-label', t.map) // u: as large as on a map of 25 m
  box.innerHTML = `<svg viewBox="${-edgeX} ${-edgeZ} ${2 * edgeX} ${2 * edgeZ}"><rect x="${-edgeX + 0.2}" y="${-edgeZ + 0.2}" width="${2 * edgeX - 0.4}" height="${2 * edgeZ - 0.4}" rx="${2.4 * u}" fill="#1f6b36" stroke="#fff" stroke-width="${line}"/><g fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="${line}"><path d="M${-x} ${-z}h${2 * x}v${2 * z}h${-2 * x}zM${-x} 0h${2 * x}"/><circle r="${circle}"/></g><path d="M${-GOAL.x} ${-z}h${2 * GOAL.x}" stroke="${theirGoal}" stroke-width="${1.3 * u}"/><path d="M${-GOAL.x} ${z}h${2 * GOAL.x}" stroke="${ourGoal}" stroke-width="${1.3 * u}"/><circle data-at="guard" r="1.3" fill="${ours}" stroke="#0c1c3f" stroke-width=".3"/><circle data-at="keeper" r="1.3" fill="${theirs}" stroke="#0c1c3f" stroke-width=".3"/>${bots.map(([n]) => `<circle data-at="${n}" r="1.3" fill="${n.startsWith('mate') ? ours : theirs}" stroke="#0c1c3f" stroke-width=".3"/>`).join('')}<g data-at="me"><path d="M0 0L-5-9H5z" fill="#ffe04d" fill-opacity=".3"/><path d="M0-2.300L2 2 0 .9-2 2z" fill="#ffe04d" stroke="#0c1c3f" stroke-width=".5"/></g><circle data-at="ball" r=".95" fill="#fff" stroke="#000" stroke-width=".35"/></svg>`
  const at = Object.fromEntries([...box.querySelectorAll('[data-at]')].map(e => [e.dataset.at, e])), put = (e, p, turn = '') => e.setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.z.toFixed(2)})${turn}scale(${u.toFixed(2)})`)
  return {el: box, show() { for (const [n, of] of all) { const who = of(); at[n].style.display = who.plays ? '' : 'none'; if (who.plays) put(at[n], who) } put(at.ball, play.ball); put(at.me, play.player, `rotate(${(-look.yaw * 180 / Math.PI).toFixed(1)})`) }}
}
function panel() {
  const write = (name, x) => { const unit = KNOBS[name][4]; return unit === 'deg' ? `${x}°` : unit === '%' ? `${x}%` : unit ? `${x} ${t[unit]}` : `${Math.round(x * 100)}%` }
  const row = name => {
    const [usual, by, least, most] = KNOBS[name], label = name === 'step' ? t.steps : t[name], value = h('b', {})
    const put = x => { store.set(`knob.${name}`, x); tune(); show() }, change = d => put(Math.round(clamp(knob(name) + d, least, most) * 10) / 10)
    const back = button(t.usual(write(name, usual)), () => put(null), {class: 'usual'}), show = () => { value.textContent = write(name, knob(name)); back.hidden = knob(name) === usual }; show()
    return h('div', {class: 'row', 'data-knob': name}, h('span', {}, label, back), button('−', () => change(-by), {'aria-label': `${label}: ${t.less}`}), value, button('+', () => change(by), {'aria-label': `${label}: ${t.more}`}))
  }
  const group = (name, ...rows) => [h('h3', {}, name), ...rows]
  const people = h('div', {class: 'who'}, Object.entries(t.who).map(([key, name]) => button(name, () => { store.set('who', key); gather(play); draw() }, {id: `who-${key}`, 'aria-pressed': String(who() === key)})))
  const fields = h('div', {class: 'who'}, Object.entries(t.fields).map(([key, name]) => button(name, () => { if (key !== which()) { changeField(key); draw() } }, {id: `field-${key}`, 'aria-pressed': String(which() === key)})))
  const heights = h('div', {class: 'who'}, h('span', {}, t.height), Object.entries(t.heights).map(([key, name]) => button(name, () => { store.set('height', key); draw() }, {id: `height-${key}`, 'aria-pressed': String(high() === key)})))
  const reset = button(t.reset, () => { for (const n of Object.keys(KNOBS)) store.set(`knob.${n}`, null); store.set('who', null); store.set('height', null); if (which() !== 'futsal') changeField(null); gather(play); tune(); draw() }, {id: 'reset'})
  const copy = button(t.copy, async () => { const ok = await navigator.clipboard.writeText(JSON.stringify({phone: navigator.userAgent, knobs: Object.fromEntries(Object.keys(KNOBS).map(n => [n, knob(n)])), columns: 't alpha beta gamma ax ay az gx gy gz steps pushes', rows: record})).then(() => true, () => false); copy.textContent = ok ? t.copied : t.failed })
  return h('div', {class: 'panel'}, h('h2', {}, t.knobs), group(t.field, fields, row('half')), group(t.whoPlays, people, row('foeSpeed'), row('rear'), row('keeper')), group(t.run, sensors && row('stride'), sensors && row('step'), sensors && row('wait'), row('brake'), row('carry')), group(t.shot, parts.last, sensors && row('from'), sensors && row('full'), row('weak'), row('strong'), sensors && heights, sensors && high() === 'push' && row('top'), sensors && row('aside'), sensors && row('passAngle'), row('scatter')), reset, sensors && copy, resume())
}
for (const b of document.querySelectorAll('[data-lang]')) b.onclick = () => { setLang(b.dataset.lang); languages(); draw() }
const languages = () => { for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang) }

// Every frame
let before = performance.now(), frames = 0, fps = 0, counted = before, rest = 0
const eye = new T.Vector3(), text = (el, s) => { if (el.textContent !== s) el.textContent = s }
function frame(time) {
  requestAnimationFrame(frame); now = performance.now(); const dt = Math.min(0.1, (now - before) / 1000), s = now / 1000; before = now
  frames++; if (now - counted > 1000) { fps = Math.round(frames * 1000 / (now - counted)); frames = 0; counted = now; if (small && document.visibilityState === 'visible' && fps < 42 && pixels > 1) { pixels = Math.max(1, pixels - 0.25); size() } }
  let moods = false; if (mode === 'host') moods = hosting?.frame(time, dt, pixels) ?? false; else if (mode === 'play') { playing(dt, s); moods = play.celebrating || match.winner !== null } else posing(s)
  sounds.crowd(hosting ? hosting.thrill() : mode === 'play' && !link ? thrill() : 0) // with a PC the crowd is there
  world.live(s, moods, pixels); renderer.render(world.scene, camera)
}
function playing(dt, s) {
  const a = sensors && motion.attitude, busy = motion.busy(now)
  if (a) { // smoothed, and held while the arm pushes, so that the shot can be seen
    const fast = 1 - Math.exp(-dt / 0.055), k = busy ? 1 - Math.exp(-dt / 0.3) : fast; look.yaw += turn(look.yaw, a.yaw - center.yaw) * k; look.pitch += (clamp(a.pitch - center.pitch, -1.2, 1.1) - look.pitch) * k; look.roll += turn(look.roll, a.roll) * fast // the horizon stays level, also in a twist
  }
  if (!busy) steady = {yaw: look.yaw, pitch: look.pitch}
  if (swipe && !swipe.moves && !swipe.back && now - swipe.at > HOLD) { swipe.back = true; navigator.vibrate?.(15) }
  const view = look.yaw, backwards = sensors ? !!swipe?.back : back && now - back >= TAP
  const input = {yaw: look.yaw, ...(idle() ? {run: 0, side: 0} : sensors ? course(pace(motion.cadence(now), stride), motion.side(), backwards) : {run: backwards ? -0.8 : pad.run * 0.8, side: pad.right - pad.left})}
  for (rest += dt; rest > 1 / 120; rest -= 1 / 120) match.tick(1 / 120, input)
  link?.move(now); const me = selves[side], shoe = shoes[side]
  const {player: p, ball: b} = play, speed = Math.hypot(p.vx, p.vz); if (!sensors && (way += speed * dt) > 1.6) { way = 0; step() }
  camera.position.set(p.x, EYES + Math.abs(Math.sin(s * 8)) * 0.025 * Math.min(1, speed / 3), p.z); bow += ((play.hasBall ? 0.2 : 0) - bow) * (1 - Math.exp(-dt * 4)); camera.rotation.set(look.pitch - bow, view, look.roll) // the eyes go down a little to the ball at the feet
  rise = clamp(rise + (behind ? dt : -dt) / 0.45, 0, 1); if (behind) away = rise > 0.05 ? clamp(away + (behind === 2 ? dt : -dt) / 0.35, 0, 1) : behind - 1; const up = rise * rise * (3 - 2 * rise), far = away * away * (3 - 2 * away), [BACK, UP, DOWN] = ['back', 'up', 'down'].map(k => BEHIND[0][k] + (BEHIND[1][k] - BEHIND[0][k]) * far), kicking = clamp((s - kicked) / 0.45, 0, 1), top = play.celebrating || match.winner === 'us' ? 1 : 0; me.root.visible = up > 0.3
  if (up) { const f = ahead(view); camera.position.x -= f.x * BACK * up; camera.position.z -= f.z * BACK * up; camera.position.y += (UP - camera.position.y) * up; camera.rotation.x += (clamp(look.pitch + 0.1, -0.6, 0.8) * 0.3 - DOWN - camera.rotation.x) * up }
  const since = s - jolt.at; if (since < 0.3 && !calmly.matches) { const by = (0.005 + 0.014 * jolt.by) * (1 - since / 0.3) ** 2, w = since * 2 * Math.PI; camera.rotation.x += by * Math.cos(w * 13); camera.rotation.z += by * 0.7 * Math.sin(w * 10) }
  world.own(me.root.visible ? p : null)
  if (me.root.visible) { me.root.position.set(p.x, 0, p.z); me.root.rotation.y = look.yaw + Math.PI; me.animate({t: s, run: speed > 0.4 ? Math.min(1, speed / 5) : 0, kick: kicking < 1 ? kicking : 0, cheer: top}) }
  world.ball.position.set(b.x, b.y, b.z); const roll = Math.hypot(b.vx, b.vz) * dt / 0.2; if (roll > 1e-4) world.ball.rotateOnWorldAxis(new T.Vector3(b.vz, 0, -b.vx).normalize(), roll); if (b.spin) world.ball.rotateOnWorldAxis(new T.Vector3(0, 1, 0), -b.spin * 22 * dt); world.tail(s, b, pixels)
  const apart = Math.hypot(b.x - p.x, b.z - p.z), lit = Math.min(0.5, 6 / Math.max(1, apart)); world.light({x: p.x + (b.x - p.x) * lit, z: p.z + (b.z - p.z) * lit}) // the shadows: between the player and the ball, and near the player when it is far
  const k = (s - kicked) / 0.38; shoe.visible = k < 1 && !up; if (shoe.visible) { shoe.position.set(0.12, -0.72 + Math.sin(k * Math.PI) * 0.34, -0.55 - Math.sin(k * Math.PI) * (0.5 + power * 0.3)); shoe.rotation.set(0.2 + Math.sin(k * Math.PI) * 0.7, Math.PI, 0) }
  const near = o => clamp(Math.hypot(camera.position.x - o.x, camera.position.z - o.z) / 6, 0.3, 1) // a name close to the eyes is no larger than one further away
  for (const [k, who, cheer] of [[play.keeper, keepers[1 - side], 0], [play.guard, keepers[side], top]]) { poseKeeper(who, k, b, {t: s, stopped: play.stopped, cheer}); who.rename(called(KEEPERS[keepers.indexOf(who)]), near(k)); who.root.visible &&= up > 0.3 || Math.hypot(p.x - k.x, p.z - k.z) > 0.75 }
  for (const [bots, made, cheer] of [[play.mates, teams[side], top], [play.foes, teams[1 - side], (play.stopped || match.winner === 'them') && !top ? 1 : 0]]) bots.forEach((o, i) => { pose(made[i], o, {t: s, kick: play.kicks(o), cheer}); made[i].rename(nameOf(o), near(o)) })
  const holder = play.carrier, passing = play.canHit && play.passing(look.yaw), mine = holder?.end > 0, theirBall = holder?.end < 0; const given = byPush() && s - kicked < 1 && play.mates.find(m => m.waits); world.circle(s, given || passing || play.mate, Boolean(given || passing)) // under the one who gets the pass
  const quiet = !!sheet || match.between; text(parts.score, `${match.score.us} : ${match.score.them}`); text(parts.clock, clock()); parts.clock.className = !match.paused && match.phase !== 'penalties' && match.left <= 10 ? 'clock late' : 'clock'; if (match.phase === 'rest') text(parts.count, t.restLeft(Math.ceil(match.left))); parts.felt.hidden = !dev || quiet || s - felt.at > 4; text(parts.felt, t.felt(felt.up, felt.right)); if (sheet === 'knobs') text(parts.last, t.last(motion.peak.toFixed(0), shotSpeed)); parts.big.hidden = !play.celebrating; parts.call.hidden = quiet || play.celebrating || s - said.at > 2; text(parts.call, said.text); parts.call.className = said.good ? 'call' : 'call bad'; const kickOff = play.taking, theirs = play.set?.kind === 'penalty' && !kickOff && play.set.taker && play.set.taker !== p; const halt = link && (match.stands || match.silent || !link.connected); parts.wait.hidden = !halt || !!sheet || match.between; if (halt) text(parts.wait, match.stands && !match.silent ? t.stands : link.connected ? t.silent : t.lostPC); text(parts.big, link && play.scorer && play.scorer !== p ? `${t.goal}\n${nameOf(play.scorer)}` : t.goal); parts.tip.hidden = quiet || match.paused || play.stopped || (play.goals > 1 && speed > 1 && !passing && !holder && !backwards && !kickOff && !theirs); parts.map.show()
  const close = play.canHit && !match.paused; text(parts.tip, kickOff ? t.take(play.set.kind, Math.ceil(play.set.left), sensors) : theirs ? t.shoots(nameOf(play.set.taker), called(KEEPERS[play.set.to === 'us' ? 1 - side : side])) : sensors && backwards ? t.backwards : theirBall ? (sensors ? t.rob : t.robHands)(nameOf(holder)) : mine ? t.mate(nameOf(holder)) : passing ? (sensors ? t.pass : t.passHands)(nameOf(passing)) : sensors ? close ? t.shoot : t.find : close ? t.shootHands : t.findHands)
  world.path(close && !play.celebrating && Math.abs(curl) >= 0.1 ? play.way(look.yaw, look.pitch, curl, world.path.n) : null)
  parts.aim.hidden = !close || passing || play.celebrating
  if (!parts.aim.hidden) { // a circle, or, while the height is not known before the push, as high as the goal
    const open = byPush() && high() === 'push', a = play.target(look.yaw, look.pitch, open ? 0 : null); if (open) a.y = GOAL.y / 2
    const metre = innerHeight / 2 / Math.tan(camera.fov * Math.PI / 360) / camera.position.distanceTo(eye.set(a.x, a.y, a.z)), wide = Math.max(12, play.spread(a) * metre), tall = open ? Math.max(wide, GOAL.y / 2 * metre) : wide; eye.project(camera); parts.aim.hidden = eye.z > 1; parts.aim.className = open ? 'aim open' : 'aim'; parts.aim.style.width = `${Math.round(2 * wide)}px`; parts.aim.style.height = `${Math.round(2 * tall)}px`; parts.aim.style.transform = `translate(${(eye.x + 1) * innerWidth / 2}px, ${(1 - eye.y) * innerHeight / 2}px) translate(-50%, -50%)` }
  eye.set(b.x, b.y, b.z).project(camera); const f = ahead(view), before = up ? eye.z < 1 : (b.x - p.x) * f.x + (b.z - p.z) * f.z > 0, seen = before && Math.abs(eye.x) < 0.95 && Math.abs(eye.y) < 0.95
  parts.arrow.hidden = seen || close || play.stopped || match.paused
  if (!parts.arrow.hidden) { const side = turn(view, Math.atan2(p.x - b.x, p.z - b.z)), w = innerWidth / 2 - 40; parts.arrow.style.transform = `translate(${-Math.sign(side) * w}px, 0) rotate(${side > 0 ? -90 : 90}deg)` }
  most.speed = Math.max(most.speed, speed); if (sensors && motion.steady) most.cadence = Math.max(most.cadence, motion.cadence(now))
  if (dev && !sheet && !(frames % 6)) { const n = x => x.toFixed(1); text(parts.numbers, t.numbers({ steps: motion.steps, cadence: n(motion.cadence(now)), run: Math.round(speed * 3.6), fastest: Math.round(most.speed * 3.6), most: n(most.cadence), side: n(input.side), pushes: motion.pushes, peak: n(motion.peak), up: n(motion.vertical), ahead: n(motion.forward), fps, rate: rate.length})) }
}
function posing(s) { // the two footballers in the middle of the field
  const friend = teams[0][0], keeper = keepers[1]; hide(); keeper.root.visible = friend.root.visible = true; world.path(null); world.circle(s, friend, false); world.tail(s, {x: 0, y: -1, z: 0, vx: 0, vy: 0, vz: 0, spin: 0}, pixels); const cycle = s % 9, run = cycle < 4 ? 1 : 0, kick = cycle > 4.6 && cycle < 5.2 ? (cycle - 4.6) / 0.6 : 0, cheer = cycle > 5.8 && cycle < 8 ? 1 : 0
  friend.root.position.set(-0.75, 0, 0); friend.root.rotation.y = 0.15; keeper.root.position.set(0.75, 0, 0); keeper.root.rotation.y = -0.15; for (const x of [friend, keeper]) x.animate({t: s, run, kick, cheer})
  world.ball.position.set(-0.1, 0.2, 0.85); world.light({x: 0, z: 0})
  const a = mode === 'menu' ? Math.sin(s * 0.15) * 0.5 : orbit.a, b = mode === 'menu' ? 0.08 : orbit.b, d = innerWidth < innerHeight ? 5 : 3.9
  camera.position.set(Math.sin(a) * Math.cos(b) * d, 1.05 + Math.sin(b) * d, Math.cos(a) * Math.cos(b) * d); camera.up.set(0, 1, 0); camera.lookAt(0, 1.05, 0)
}
setLang(lang, false); languages(); if (roomCode) go('join'); else if (small) go('menu'); else openHost(); requestAnimationFrame(frame)
if (location.search.includes('test')) globalThis.test = {hit, flash, get jolt() { return jolt }, teams, keepers, get guard() { return keepers[side] }, get me() { return selves[side] }, get side() { return side }, get link() { return link }, get host() { return hosting }, FIELD, GOAL, world, renderer, get play() { return play }, get match() { return match }, get motion() { return motion }, get curl() { return curl }, look, get back() { return !!swipe?.back }, get sheet() { return sheet }, get fps() { return fps }, get rise() { return rise }, get away() { return away }, get behind() { return behind }, camera, orbit, heard, output}
