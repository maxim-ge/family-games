// The sounds of the shared screen: made here, but for the children's "wow", a
// recording inside the page. A browser lets a page sound only after a click on it.
import {store} from './ui.js'

let audio = null, out = null, wow = null, lastWow = 0
export let muted = store.get('muted') ?? false
export const setMuted = value => { muted = value; store.set('muted', value) }

async function unlock() {
  if (audio) return audio.resume()
  audio = new AudioContext()
  out = audio.createDynamicsCompressor(); out.connect(audio.destination) // many words at once are not too loud
  const packed = atob(document.getElementById('sound-wow').textContent)
  wow = await audio.decodeAudioData(Uint8Array.from(packed, c => c.charCodeAt(0)).buffer)
}
export const allowSound = () => { for (const event of ['pointerdown', 'keydown']) document.addEventListener(event, () => unlock().catch(() => {})) }

function tone(freq, at, length, gain, type = 'sine') {
  const wave = audio.createOscillator(), level = audio.createGain(), t = audio.currentTime + at
  wave.type = type; wave.frequency.value = freq
  level.gain.setValueAtTime(0.0001, t); level.gain.exponentialRampToValueAtTime(gain, t + 0.008); level.gain.exponentialRampToValueAtTime(0.0001, t + length)
  wave.connect(level).connect(out); wave.start(t); wave.stop(t + length + 0.02)
}
const bell = (freq, at, gain = 0.16) => [[1, 1.1, 1], [2.76, 0.6, 0.4], [5.4, 0.3, 0.2]].forEach(([k, length, part]) => tone(freq * k, at, length, gain * part))
const jingle = (at, gain) => [0, 0.09, 0.2].forEach(d => [3150, 4230, 5480].forEach(f => tone(f * (0.98 + Math.random() * 0.04), at + d, 0.16, gain, 'triangle')))
function whoosh() {
  const length = 0.8, noise = audio.createBuffer(1, audio.sampleRate * length, audio.sampleRate), data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const source = audio.createBufferSource(), band = audio.createBiquadFilter(), level = audio.createGain(), t = audio.currentTime
  source.buffer = noise; band.type = 'bandpass'; band.Q.value = 1.4
  band.frequency.setValueAtTime(2600, t); band.frequency.exponentialRampToValueAtTime(420, t + length)
  level.gain.setValueAtTime(0.0001, t); level.gain.linearRampToValueAtTime(0.2, t + 0.25); level.gain.linearRampToValueAtTime(0.0001, t + length)
  source.connect(band).connect(level).connect(out); source.start(t)
}
function shout() {
  if (!wow || audio.currentTime - lastWow < 2.5) return // a crowd of them is no fun
  lastWow = audio.currentTime
  const source = audio.createBufferSource(), level = audio.createGain()
  source.buffer = wow; source.playbackRate.value = 0.95 + Math.random() * 0.15; level.gain.value = 0.8
  source.connect(level).connect(out); source.start(audio.currentTime + 0.55) // as the sled arrives
}
const melody = (notes, beat) => { let at = 0; for (const [freq, beats] of notes) { bell(freq, at); at += beats * beat } }
const [C, D, E, G] = [523.25, 587.33, 659.25, 783.99]

const SOUNDS = {
  word: team => { whoosh(); jingle(0.1, 0.035); bell(team ? G : C, 0.75, 0.12) },
  longWord: team => { SOUNDS.word(team); shout() },
  tick: () => tone(1250, 0, 0.06, 0.1, 'square'),
  start: () => melody([[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2]], 0.19), // "Jingle Bells", of 1857
  end: () => { bell(C, 0, 0.3); bell(C / 2, 0, 0.3) },
  results: () => melody([[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 3]], 0.21),
}
export function play(name, ...args) {
  if (muted || audio?.state !== 'running') return
  SOUNDS[name](...args)
}
