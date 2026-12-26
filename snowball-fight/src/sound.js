// The sounds of the game: pieces of recordings (birds, snow, ice, wood), and those made here (wind, slingshot, voices, tunes).
// Two sets: `pc`, of the shared screen, and `phone`, of a player's device. A browser lets a page sound only after a click on it
import * as FILES from './samples.js'
const pick = a => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a)

// What a bird screams when it is hit: the word shown over it, and its sound. Pitch: [seconds, Hz]...; shake: how fast and how much
// the pitch trembles; flutter: how fast the loudness does; vowels: bands of a voice, with none it whistles
const A = [1100, 1900], O = [700, 1300], I = [900, 3000], E = [1000, 2500]
export const CRIES = {
  'Aaaah!': [{pitch: [[0, 700], [0.12, 1250], [0.95, 420]], shake: [9, 60], vowels: [A, O]}],
  'Squawk!': [{pitch: [[0, 750], [0.08, 1050], [0.4, 520]], flutter: 38, vowels: [A, E]}],
  'Wheeee!': [{pitch: [[0, 900], [0.15, 2600], [1, 480]], shake: [7, 40]}],
  'Quack-quack!': [0, 0.2, 0.42].map(at => ({at, pitch: [[0, 430], [0.15, 300]], vowels: [E, A]})),
  'Ow-ow-ow!': [0, 0.19, 0.38].map((at, i) => ({at, pitch: [[0, 950 - i * 170], [0.05, 1150 - i * 190], [0.16, 620 - i * 110]], vowels: [A, O]})),
  'Boing!': [{pitch: [[0, 260], [0.7, 620]], shake: [16, 110]}],
  'Brrrrr!': [{pitch: [[0, 1500], [0.6, 1150]], flutter: 24}],
  'Tweet?!': [{pitch: [[0, 2300], [0.09, 1800]]}, {at: 0.17, pitch: [[0, 1700], [0.3, 3400]]}],
  'Cuckoo!': [{pitch: [[0, 1050], [0.17, 1040]]}, {at: 0.24, pitch: [[0, 830], [0.32, 820]]}],
  'Hee-hee!': [0, 0.12, 0.24, 0.36, 0.48].map((at, i) => ({at, pitch: [[0, 1250 - i * 90], [0.09, 900 - i * 60]], vowels: [I, E]})),
}
let left = [], latest = ''
/** The next scream: each comes once before any comes again, and never the same twice in a row */
export function nextCry() {
  if (!left.length) { left = Object.keys(CRIES).sort(() => Math.random() - 0.5); if (left.at(-1) === latest) left.reverse() }
  return latest = left.pop()
}

export async function createSound(ctx) {
  const all = ctx.createDynamicsCompressor(); all.threshold.value = -14; all.ratio.value = 6; all.connect(ctx.destination)
  const bus = {pc: ctx.createGain(), phone: ctx.createGain()}; bus.pc.connect(all); bus.phone.connect(all)
  const buffers = {}
  await Promise.all(Object.entries(FILES).map(async ([name, bytes]) => { buffers[name] = await ctx.decodeAudioData(bytes.slice().buffer) }))
  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
  const now = () => ctx.currentTime, last = {}
  /** Whether a sound may play again: the same one does not play many times at once */
  const often = (name, gap) => { if (now() - (last[name] ?? -9) < gap) return true; last[name] = now(); return false }
  function play(to, names, {gain = 1, rate = 1, pan = 0, at = 0, low = 0} = {}) {
    const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner()
    s.buffer = buffers[Array.isArray(names) ? pick(names) : names]; s.playbackRate.value = rate * rnd(0.94, 1.06); g.gain.value = gain; p.pan.value = pan
    let end = s; if (low) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; s.connect(f); end = f }
    end.connect(g).connect(p).connect(to); s.start(now() + at)
  }
  function tone(to, {f, slide, at = 0, long = 0.2, gain = 0.1, type = 'sine', filter}) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = now() + at
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + long)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + long)
    let end = o; if (filter) { const b = ctx.createBiquadFilter(); b.type = filter[0]; b.frequency.value = filter[1]; b.Q.value = filter[2] ?? 1; o.connect(b); end = b }
    end.connect(g).connect(to); o.start(t); o.stop(t + long + 0.02)
  }
  const bell = (to, f, at, gain = 0.14) => [[1, 1, 1], [2.76, 0.5, 0.35], [5.4, 0.25, 0.18]].forEach(([k, long, part]) => tone(to, {f: f * k, at, long, gain: gain * part}))
  function hiss(to, {from, till, long, gain, q = 1.2, at = 0}) {
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), t = now() + at
    s.buffer = noise; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(from, t); b.frequency.exponentialRampToValueAtTime(till, t + long)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + long * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + long)
    s.connect(b).connect(g).connect(to); s.start(t, rnd(0, 3)); s.stop(t + long + 0.02)
  }
  /** A funny voice: a buzz through the two bands of a vowel, which change from one vowel to the next */
  function voice(to, {from, till, long, vowels, gain, at = 0}) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = now() + at
    o.type = 'sawtooth'; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(till, t + long)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.03); g.gain.setValueAtTime(gain, t + long * 0.55); g.gain.linearRampToValueAtTime(0.0001, t + long)
    for (const k of [0, 1]) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 7; b.frequency.setValueAtTime(vowels[0][k], t); b.frequency.linearRampToValueAtTime(vowels[1][k], t + long * 0.8); o.connect(b).connect(g) }
    g.connect(to); o.start(t); o.stop(t + long + 0.02)
  }
  function cry(to, {at = 0, pitch, shake, flutter, vowels}, high, gain) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = now() + at, long = pitch.at(-1)[0]
    o.type = vowels ? 'sawtooth' : 'triangle'; o.frequency.setValueAtTime(pitch[0][1] * high, t)
    for (const [s, f] of pitch.slice(1)) o.frequency.exponentialRampToValueAtTime(f * high, t + s)
    const waver = (rate, depth, param) => { const w = ctx.createOscillator(), d = ctx.createGain(); w.frequency.value = rate; d.gain.value = depth; w.connect(d).connect(param); w.start(t); w.stop(t + long + 0.05) }
    if (shake) waver(shake[0], shake[1] * high, o.frequency)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.02); g.gain.setValueAtTime(gain, t + long * 0.6); g.gain.linearRampToValueAtTime(0.0001, t + long + 0.03)
    let end = g; if (flutter) { end = ctx.createGain(); end.gain.value = 0.55; waver(flutter, 0.45, end.gain); g.connect(end) }
    if (vowels) for (const k of [0, 1]) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 4; b.frequency.setValueAtTime(vowels[0][k] * high, t); b.frequency.linearRampToValueAtTime(vowels[1][k] * high, t + long); o.connect(b).connect(g) } else o.connect(g)
    end.connect(to); o.start(t); o.stop(t + long + 0.05)
  }
  const SNOW = ['snow1', 'snow2', 'snow3', 'snow4'], CRUNCH = ['crunch1', 'crunch2', 'crunch3'], ICE = ['ice1', 'ice2', 'ice3'], WOOD = ['wood1', 'wood2', 'wood3'], CHIRP = ['chirp1', 'chirp2', 'chirp3', 'chirp4', 'chirp5', 'chirp6']
  const DEEP = {small: 1.5, big: 0.8}

  let wind = null
  function startWind() {
    const band = (type, f, q) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(bus.pc); s.start(0, rnd(0, 3)); return {b, g} }
    wind = {body: band('bandpass', 260, 0.6), howl: band('bandpass', 620, 9), gust: 1, next: 0}
  }
  const pc = {
    /** From -1 to 1, as the wind of the game; called again and again, it follows it, with gusts of its own */
    wind(strength) {
      if (!wind) startWind()
      const w = Math.min(1, Math.abs(strength)), t = now()
      if (t > wind.next) { wind.gust = rnd(0.65, 1.25); wind.next = t + rnd(0.8, 2.2) }
      const set = (p, v) => p.setTargetAtTime(v, t, 0.5)
      set(wind.body.g.gain, (0.03 + 0.42 * w ** 1.3) * wind.gust); set(wind.body.b.frequency, 220 + 480 * w * wind.gust)
      set(wind.howl.g.gain, 0.5 * w ** 2 * wind.gust); set(wind.howl.b.frequency, 420 + 520 * w * wind.gust)
    },
    chirp: (pan = 0) => play(bus.pc, CHIRP, {gain: rnd(0.16, 0.28), pan, rate: rnd(0.95, 1.1)}),
    /** word: one of CRIES; high: the voice of the bird, 1 as written */
    birdHit(pan = 0, word = nextCry(), high = 1) {
      play(bus.pc, SNOW, {gain: 0.5, rate: 1.5, pan}); const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(bus.pc)
      for (const part of CRIES[word]) cry(p, {...part, at: (part.at ?? 0) + 0.06}, high * rnd(0.95, 1.06), part.vowels ? 0.4 : 0.2)
    },
    birdLands: (pan = 0) => play(bus.pc, SNOW, {gain: 0.6, pan}),
    birdUp(pan = 0) { play(bus.pc, 'wings', {gain: 0.4, rate: 2.1, pan}); play(bus.pc, CHIRP, {gain: 0.2, at: 0.5, pan}) },
    /** strength: from 0 to 1 */
    snowball(size, strength = 1, pan = 0, on = '') {
      if (often('snowball', 0.05)) return
      play(bus.pc, SNOW, {gain: (size === 'big' ? 1.5 : 1.1) * (0.3 + 0.7 * strength), rate: DEEP[size], pan})
      if (size === 'big') tone(bus.pc, {f: 120, slide: 48, long: 0.22, gain: 0.4 * strength})
      if (on === 'wood') play(bus.pc, 'knock', {gain: 0.3 * strength, pan}); if (on === 'ice') play(bus.pc, 'ice2', {gain: 0.16 * strength, rate: 1.3, pan})
    },
    clash(pan = 0) { play(bus.pc, SNOW, {gain: 1.2, rate: 1.2, pan}); play(bus.pc, CRUNCH, {gain: 0.5, rate: 1.3, pan}); tone(bus.pc, {f: 300, slide: 90, long: 0.16, gain: 0.25}) },
    broken(material, pan = 0) {
      if (often(material, 0.07)) return
      if (material === 'snow') { play(bus.pc, CRUNCH, {gain: 0.6, rate: 0.8, pan}); play(bus.pc, SNOW, {gain: 0.7, rate: 0.9, pan}) }
      if (material === 'ice') play(bus.pc, ICE, {gain: 1.1, pan})
      if (material === 'wood') play(bus.pc, WOOD, {gain: 1.1, pan})
      if (material === 'gift') { play(bus.pc, WOOD, {gain: 0.25, rate: 1.4, pan}); [1568, 2093, 2637].forEach((f, i) => bell(bus.pc, f, i * 0.07, 0.07)) }
    },
    collapse(pan = 0) { if (often('collapse', 1)) return; play(bus.pc, ['fall1', 'fall2'], {gain: 0.8, rate: 0.75, pan}); hiss(bus.pc, {from: 160, till: 60, long: 1, gain: 0.8, q: 0.8}) },
    out() { voice(bus.pc, {from: 300, till: 130, long: 0.42, vowels: [[430, 900], [320, 750]], gain: 0.55}); play(bus.pc, SNOW, {gain: 0.5, at: 0.1}) },
    start() { [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659].forEach((f, i) => f && bell(bus.pc, f * 2, i * 0.16)) }, // Jingle Bells, 1857
    win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => bell(bus.pc, f, i * 0.13, 0.18)) },
  }
  const phone = {
    roll: (size, grown) => play(bus.phone, CRUNCH, {gain: 0.1 + 0.08 * grown, rate: DEEP[size] * (1.15 - 0.25 * grown)}),
    ready() { bell(bus.phone, 1319, 0, 0.12); bell(bus.phone, 1760, 0.09, 0.12) },
    /** The rubber: a creak for each bit that it is pulled, higher the farther */
    stretch(power) { if (often('stretch', 0.045)) return; for (const i of [0, 1]) tone(bus.phone, {f: (95 + 230 * power) * rnd(0.95, 1.05), at: i * 0.022, long: 0.04, gain: 0.9, type: 'sawtooth', filter: ['bandpass', 500 + 900 * power, 3]}) },
    shoot(size, power = 1) {
      tone(bus.phone, {f: 420, slide: 90, long: 0.13, gain: 0.5 * (0.4 + 0.6 * power), type: 'triangle'}); hiss(bus.phone, {from: 3500, till: 1500, long: 0.04, gain: 0.5})
      const k = DEEP[size]; hiss(bus.phone, {from: 700 * k, till: 1900 * k * (0.5 + power / 2), long: 0.38, gain: 0.8 * (0.4 + 0.6 * power), at: 0.03})
    },
    /** The player's own character is hit: by a snowball, or by a block; strength from 0 to 1 */
    hit(strength = 1, block = false) {
      if (often('hit', 0.35)) return
      if (block) { play(bus.phone, 'knock', {gain: 0.7, rate: 0.75}); tone(bus.phone, {f: 330, slide: 190, long: 0.25, gain: 0.25, type: 'triangle'}) } else play(bus.phone, SNOW, {gain: 0.4 + 0.5 * strength})
      voice(bus.phone, {from: 330 + 120 * strength, till: 210, long: 0.3, vowels: [[850, 1250], [400, 850]], gain: 0.3 + 0.35 * strength, at: 0.07}) // "ow!"
    },
    hitAgain: () => { if (!often('hit', 0.35)) play(bus.phone, SNOW, {gain: 0.25, low: 900}) },
    out() { last.hit = now() + 1; [[392, 370], [370, 349], [349, 330], [330, 220]].forEach(([f, slide], i) => tone(bus.phone, {f, slide, at: i * 0.27, long: i === 3 ? 0.95 : 0.26, gain: 0.28, type: 'sawtooth', filter: ['lowpass', 1100, 3]})) },
  }
  return {pc, phone, bus, set: (which, on) => bus[which].gain.setTargetAtTime(on ? 1 : 0, now(), 0.03)}
}
