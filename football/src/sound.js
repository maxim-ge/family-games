// The sounds: recordings, see sounds/README.md, played with the echo of a stadium
import {store} from './i18n.js'
import * as FILES from './samples.js'

const LOOP = 22 // seconds, one turn of the murmur of the crowd
let audio, out, echo, noise, murmur, level = 0, groan = null, groaned = -9, feet = 0
const buffers = {}
/** What was played last, for the tests */
export const heard = []
export const output = () => out
export const muted = () => store.get('muted') === true
export function mute(on) { store.set('muted', on); if (out) out.gain.setTargetAtTime(on ? 0 : 1, audio.currentTime, 0.03) }

let ready
export function wake() { // after a tap, as browsers ask
  if (audio) { if (audio.state !== 'running') audio.resume().catch(() => {}); return }
  // An iPhone in silent mode plays what it takes for media
  if (navigator.audioSession) try { navigator.audioSession.type = 'playback' } catch { /* not supported */ }
  audio = new AudioContext(); audio.resume().catch(() => {})
  out = audio.createGain(); out.gain.value = muted() ? 0 : 1
  const limit = audio.createDynamicsCompressor(); limit.threshold.value = -4; limit.ratio.value = 10; limit.attack.value = 0.002; limit.release.value = 0.15; out.connect(limit).connect(audio.destination)
  const fill = (length, f) => { const b = audio.createBuffer(1, audio.sampleRate * length, audio.sampleRate); b.getChannelData(0).forEach((_, i, d) => { d[i] = (Math.random() * 2 - 1) * f(i / audio.sampleRate) }); return b }
  noise = fill(1, () => 1)
  // The stands send the sound back a moment later, softer and duller
  const hall = audio.createConvolver(), dull = audio.createBiquadFilter(); hall.buffer = fill(1.4, s => s < 0.06 ? 0 : Math.exp(-(s - 0.06) * 4.5)); dull.type = 'lowpass'; dull.frequency.value = 2200; echo = audio.createGain(); echo.connect(hall).connect(dull).connect(out)
  document.addEventListener('visibilitychange', () => (document.hidden ? audio.suspend() : audio.resume()).catch(() => {}))
  document.addEventListener('pointerdown', wake, {passive: true}) // after a call, or another app
  ready = Promise.all(Object.entries(FILES).map(async ([name, bytes]) => { buffers[name] = await audio.decodeAudioData(bytes.slice().buffer) })).then(() => {
    murmur = audio.createGain(); murmur.gain.value = 0; murmur.connect(out); level = 0
    const s = audio.createBufferSource(); s.buffer = buffers.crowd; s.loop = true; s.loopStart = 0.2; s.loopEnd = 0.2 + LOOP; s.connect(murmur); s.start(0, 0.2)
  }).catch(e => console.warn('no sound', e))
}
/** Plays a recording: how loud, how fast, from which side, after how long, and how much of it echoes */
function sample(name, volume, {rate = 1, pan = 0, wait = 0, wet = 0.12, dull = 0, drive = 0} = {}) {
  if (!buffers[name]) return null
  const s = audio.createBufferSource(), g = audio.createGain(), side = audio.createStereoPanner(); s.buffer = buffers[name]; s.playbackRate.value = rate; g.gain.value = volume; side.pan.value = Math.max(-1, Math.min(1, pan)) * 0.8
  let from = s; if (dull) { const f = audio.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = dull; from = s.connect(f) }
  if (drive) { const w = audio.createWaveShaper(); w.curve = Float32Array.from({length: 1025}, (_, i) => Math.tanh((i / 512 - 1) * drive)); w.oversample = '2x'; from = from.connect(w) } // fuller, and so louder, also on the small speaker of a phone
  from.connect(g).connect(side).connect(out); if (wet) { const send = audio.createGain(); send.gain.value = wet; g.connect(send).connect(echo) }
  s.start(audio.currentTime + wait); return {stop() { g.gain.setTargetAtTime(0, audio.currentTime, 0.04); s.stop(audio.currentTime + 0.3) }}
}
const any = (name, n) => name + (1 + Math.floor(Math.random() * n)), about = x => x * (0.94 + Math.random() * 0.12)
function whoosh() { const at = audio.currentTime, s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(); s.buffer = noise; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(400, at); f.frequency.exponentialRampToValueAtTime(1100, at + 0.1); f.frequency.exponentialRampToValueAtTime(350, at + 0.25); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.22, at + 0.09); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.26); s.connect(f).connect(g).connect(out); s.start(at); s.stop(at + 0.28) }
/** The crowd groans, unless the ball goes in all the same */
function ohh() {
  if (audio.currentTime - groaned < 2) return; groaned = audio.currentTime
  groan = [[0.92, -0.6, 0.28], [1, 0.1, 0.33], [1.06, 0.6, 0.38]].map(([rate, pan, wait]) => sample('ohh', 0.3, {rate, pan, wait, wet: 0.4}))
}
/** The crowd steps back for a moment, so that the kick stands out */
function duck() { const at = audio.currentTime, g = murmur.gain; g.cancelScheduledValues(at); g.setTargetAtTime(level * 0.35, at, 0.01); g.setTargetAtTime(level, at + 0.2, 0.25) }
const here = {pan: 0, near: 1}
const all = {
  kick({pan, near}, p) { sample(any('kick', 3), (0.75 + 0.25 * p) * (0.3 + 0.7 * near), {rate: about(1.08 - 0.18 * p), pan, wet: 0.12 + 0.2 * p, drive: 4.5 + 2.5 * p}); duck() },
  pass({pan, near}) { sample(any('touch', 3), 0.8 * near, {rate: about(1), pan, drive: 4.5}) },
  miss() { whoosh() },
  bounce({pan, near}, hit = 3) { sample(any('bounce', 2), Math.min(0.8, hit * 0.09) * near, {rate: about(1), pan}) },
  save({pan, near}) { sample('kick2', 0.9 * Math.sqrt(near), {rate: about(0.75), pan, dull: 1800, wet: 0.3}); ohh() },
  post({pan, near}) { sample('post', 0.9 * Math.sqrt(near), {rate: about(0.9), pan, wet: 0.35}); sample('bounce1', 0.6 * near, {pan}); ohh() },
  net({pan, near}, hit = 10) { sample('net', Math.min(1, 0.35 + hit * 0.04) * Math.sqrt(near), {rate: about(1), pan, wet: 0.05}) },
  wide() { ohh() },
  tackle({pan, near}) { sample(any('touch', 3), 0.9 * Math.sqrt(near), {rate: about(0.8), pan, drive: 4}); sample(any('snow', 4), 0.5 * near, {rate: about(0.8), pan}) },
  goal() { for (const g of groan ?? []) g?.stop(); groan = null; groaned = audio.currentTime; const [a, b] = Math.random() < 0.5 ? [1, 2] : [2, 1]; sample(`goal${a}`, 0.75, {pan: -0.6, wait: 0.05, wet: 0}); sample(`goal${b}`, 0.6, {pan: 0.6, rate: 1.03, wait: 0.12, wet: 0}) },
  step(_, ball) { feet++; sample(any('snow', 4), 0.16, {rate: about(1), pan: feet % 2 ? 0.2 : -0.2, wet: 0}); if (ball && feet % 2) sample(any('touch', 3), 0.22, {rate: about(1.1), wet: 0}) },
}
const play = (name, ...a) => { if (!audio || !murmur || muted()) return; heard.push(name); if (heard.length > 60) heard.shift(); all[name](...a) }
export const sounds = {
  ...Object.fromEntries(Object.keys(all).map(n => [n, (at, x) => play(n, at ?? here, x)])),
  step: ball => play('step', here, ball),
  /** The whistle of the referee, at the start and after a goal */
  restart: () => ready?.then(() => { if (!audio || !murmur || muted()) return; heard.push('whistle'); sample('whistle', 0.22, {wait: 0.25, wet: 0.35}) }),
  /** The whistle at the end of a half: short, then long */
  end: () => ready?.then(() => { if (!audio || !murmur || muted()) return; heard.push('end'); for (const [wait, rate] of [[0, 1.12], [0.4, 0.94]]) sample('whistle', 0.22, {wait, rate, wet: 0.35}) }),
  /** How loud the crowd murmurs, 0 to 1; called for every frame */
  crowd(to) { if (murmur && Math.abs(to - level) > 0.02 || murmur && !to && level) { level = to; murmur.gain.setTargetAtTime(to, audio.currentTime, to ? 0.5 : 0.15) } },
}
