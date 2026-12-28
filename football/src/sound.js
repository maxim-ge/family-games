// The sounds, all made here
import {store} from './i18n.js'
let audio, noise
export const muted = () => store.get('muted') === true
export function wake() { // after a tap, as browsers ask
  audio ??= new AudioContext(); audio.resume?.()
  if (!noise) { noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); noise.getChannelData(0).forEach((_, i, d) => { d[i] = Math.random() * 2 - 1 }) }
}
function shape(volume, at, attack, length) { const g = audio.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(volume, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + length); g.connect(audio.destination); return g }
function tone(type, from, to, volume, length, wait = 0) { const at = audio.currentTime + wait, o = audio.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + length); o.connect(shape(volume, at, 0.008, length)); o.start(at); o.stop(at + length + 0.02) }
function hiss(frequency, q, volume, length, attack = 0.01) { const at = audio.currentTime, s = audio.createBufferSource(), f = audio.createBiquadFilter(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = frequency; f.Q.value = q; s.connect(f).connect(shape(volume, at, attack, length)); s.start(at); s.stop(at + length + 0.02) }
const play = make => (...a) => { if (audio && !muted()) make(...a) }
export const sounds = {
  kick: play(p => { tone('sine', 190, 55, 0.5 + 0.4 * p, 0.16); hiss(1400, 0.8, 0.25, 0.07) }),
  pass: play(() => { tone('sine', 230, 90, 0.4, 0.11); hiss(1800, 0.9, 0.14, 0.05) }),
  miss: play(() => hiss(700, 1.2, 0.16, 0.22, 0.06)),
  bounce: play(hit => tone('sine', 150, 70, Math.min(0.35, hit * 0.04), 0.1)),
  save: play(() => { tone('sine', 130, 60, 0.6, 0.18); hiss(500, 0.9, 0.35, 0.8, 0.12) }),
  post: play(() => { tone('triangle', 880, 820, 0.35, 0.5); tone('sine', 1330, 1290, 0.18, 0.4) }),
  goal: play(() => { hiss(900, 0.6, 0.7, 2.6, 0.25); [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.32, 0.1 + i * 0.13)) }),
  step: play(() => hiss(2600, 1, 0.07, 0.06)),
}
