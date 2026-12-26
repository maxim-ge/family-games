// Every sound sounds, and is not too loud; both pages sound after a click; a bird that is hit screams, and turns the snowball
import assert from 'node:assert/strict'
import {family} from 'shared/devices.mjs'
import {throwBall} from './game.e2e.mjs'

const spy = () => { globalThis.heard = {n: 0}; const A = AudioContext; globalThis.AudioContext = class extends A { constructor() { super(); heard.ctx = this } }; for (const P of [AudioBufferSourceNode, OscillatorNode]) { const start = P.prototype.start; P.prototype.start = function (...a) { heard.n++; return start.apply(this, a) } } }
await family('sound', async ({step, host, player}) => {
  const pc = await host('?test'); await pc.context().addInitScript(spy); await pc.reload(); await pc.waitForSelector('#qr svg')
  const wrong = await pc.evaluate(async () => {
    const tries = {pc: {wind: [1], chirp: [], birdLands: [], birdUp: [], snowball: ['small'], clash: [], collapse: [], out: [], start: [], win: []}, phone: {roll: ['big', 1], ready: [], stretch: [0.8], shoot: ['big'], hit: [], hitAgain: [], out: []}}, list = []
    for (const set in tries) for (const name in tries[set]) list.push([set, name, tries[set][name]])
    for (const m of ['snow', 'ice', 'wood', 'gift']) list.push(['pc', 'broken', [m]]); for (const word in test.CRIES) list.push(['pc', 'birdHit', [0, word, 1.2]]); list.push(['pc', 'snowball', ['big']], ['phone', 'hit', [1, true]])
    const wrong = []
    for (const [set, name, args] of list) { const c = new OfflineAudioContext(2, 44100 * 2, 44100), s = await test.createSound(c); s[set][name](...args); const x = (await c.startRendering()).getChannelData(0); let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v)); if (peak < 0.03 || peak > 0.95) wrong.push(`${set} ${name} ${args}: ${peak.toFixed(2)}`) }
    return wrong
  }); assert.deepEqual(wrong, []); step('every sound sounds, and none is too loud')

  const link = (await pc.textContent('#link')).replace('?test', ''), anna = await player('Анна', link)
  await anna.context().addInitScript(spy); await anna.reload(); await pc.waitForFunction(() => document.querySelectorAll('.chip:not(.bot):not(.away)').length === 1, null, {timeout: 20000})
  await pc.click('#start'); await anna.waitForSelector('#sling'); const side = await pc.evaluate(() => test.game.placeOf(Object.keys(test.game.state.players)[0]).side)
  await throwBall(anna, side ? [60, 45] : undefined); await anna.waitForTimeout(300); await anna.tap('[data-size=small]'); await anna.waitForTimeout(2500)
  for (const page of [pc, anna]) { const [state, n] = await page.evaluate(() => [heard.ctx?.state, heard.n]); assert.equal(state, 'running'); assert.ok(n > 3, String(n)) }
  await anna.tap('.sound'); assert.equal(await anna.getAttribute('.sound', 'aria-pressed'), 'false'); step('both pages sound, and the button turns the sound off')

  await pc.evaluate(() => { globalThis.turned = 0; const old = test.world.deflect; test.world.deflect = (b, at) => { const v = {...b.velocity}; old(b, at); if (Math.hypot(b.velocity.x - v.x, b.velocity.y - v.y) > 1) turned++ } })
  await pc.waitForFunction(() => { const {world, field} = test, s = world.origin(0, 0), bird = field.birds.find(b => !b.fall && b.x > s.x + 200 && b.x < 1300); if (bird) { const a = world.aim(s, {x: bird.x, y: bird.sy}, 0.95); world.throwBall(0, 0, a.angle, a.power, 'big') } return turned > 0 }, null, {timeout: 40000, polling: 400})
  await pc.waitForFunction(() => { const words = [...document.querySelectorAll('.shout')].map(e => e.textContent); return words.some(w => /!$/.test(w)) }, null, {timeout: 5000}); assert.ok(await pc.evaluate(() => test.field.birds.length === 5)); step('a bird was hit: it screamed, and turned the snowball')
})
