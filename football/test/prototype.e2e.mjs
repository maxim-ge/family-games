// The whole prototype in Chrome, as a phone with made-up sensors, and with buttons. SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

const server = spawn(process.execPath, [fileURLToPath(new URL('../../shared/serve.mjs', import.meta.url))], {cwd: fileURLToPath(new URL('..', import.meta.url)), env: {...process.env, PORT: '0'}})
const url = String((await once(server.stdout, 'data'))[0]).trim(), browser = await chromium.launch({channel: 'chrome', args: ['--enable-unsafe-swiftshader']}), problems = []
const open = async options => { const p = await (await browser.newContext({locale: 'en-US', ...options})).newPage(); p.on('pageerror', e => problems.push(e.message)); p.on('console', m => { if (m.type() === 'error') problems.push(m.text()) }); await p.goto(`${url}?test`); return p }
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({path: `${process.env.SHOTS}/${name}.png`}) }
const until = (page, f, arg) => page.waitForFunction(f, arg, {timeout: 20000})
try {
  const phone = await open({viewport: {width: 390, height: 760}, isMobile: true, hasTouch: true}); await phone.waitForTimeout(800); await shot(phone, 'menu')
  // A person who holds the phone: person.jog steps a second, person.yaw degrees to the left, person.push() once
  await phone.evaluate(() => {
    const p = globalThis.person = {jog: 0, yaw: 0, beta: 75, twist: 0, push: (twist = 0) => { p.pushed = performance.now(); p.twist = twist }, pushed: -9999}, start = performance.now()
    setInterval(() => {
      const now = performance.now(), b = p.beta * Math.PI / 180, d = now - p.pushed, up = p.jog ? 4 * Math.sin(2 * Math.PI * p.jog * (now - start) / 1000) : 0, ahead = d < 120 ? 26 * Math.sin(Math.PI * d / 120) : d < 260 ? -20 * Math.sin(Math.PI * (d - 120) / 140) : 0
      const [y, z] = [up * Math.sin(b) + ahead * Math.cos(b), up * Math.cos(b) - ahead * Math.sin(b)], g = [9.8 * Math.sin(b), 9.8 * Math.cos(b)]
      // A twist like a key: around the axis that comes out of the screen, more to the right
      const w = -(d < 200 ? p.twist * d / 200 : d < 400 ? p.twist * (400 - d) / 200 : 0) * Math.PI / 180, {sin, cos} = Math, deg = 180 / Math.PI, felt = (y, z) => ({x: y * sin(w), y: y * cos(w), z})
      dispatchEvent(new DeviceOrientationEvent('deviceorientation', {alpha: (p.yaw + Math.atan2(sin(w), cos(b) * cos(w)) * deg + 720 + 40) % 360, beta: Math.asin(sin(b) * cos(w)) * deg, gamma: Math.atan2(-sin(b) * sin(w), cos(b)) * deg})); dispatchEvent(new DeviceMotionEvent('devicemotion', {acceleration: felt(y, z), accelerationIncludingGravity: felt(y + g[0], z + g[1]), interval: 16}))
    }, 16)
  })
  await phone.tap('#start'); await phone.waitForSelector('#goals'); assert.ok(Math.abs(await phone.evaluate(() => test.look.yaw)) < 0.05); await shot(phone, 'start'); console.log('starts with the goal ahead, however the phone was turned')
  await phone.evaluate(() => { person.jog = 2.6 }); await until(phone, () => test.play.hasBall); await phone.waitForTimeout(500); await phone.evaluate(() => { person.jog = 0 }); await shot(phone, 'ball'); console.log('jogs to the ball, and takes it along')
  const toMate = () => phone.evaluate(() => { const {player: p, mate: m} = test.play; person.yaw = Math.atan2(p.x - m.x, p.z - m.z) * 180 / Math.PI })
  for (let i = 0; i < 12; i++) { await toMate(); await phone.waitForTimeout(150) } await until(phone, () => document.querySelector('.tip').textContent.includes('pass to Frosty')); await shot(phone, 'pass'); await phone.evaluate(() => person.push()); await until(phone, () => test.play.passes === 1); await until(phone, () => test.play.mate.has); await toMate(); await shot(phone, 'mate')
  const follow = setInterval(() => toMate().catch(() => {}), 150); await until(phone, () => test.play.hasBall); clearInterval(follow); console.log('passes to the teammate, and gets the ball back')
  await phone.evaluate(() => { const {player: p, ball: b, mate: m} = test.play; Object.assign(p, {x: 0, z: -4}); Object.assign(b, {x: 0, z: -5.7, vx: 0, vz: 0}); m.x = -7; person.yaw = 0 }); await phone.waitForTimeout(600); await shot(phone, 'aim')
  await phone.evaluate(() => { test.play.keeper.x = 1.9; person.yaw = 9; test.play.speeds.scatter = 0 }); await phone.waitForTimeout(700); const swipe = by => phone.evaluate(by => { const c = document.querySelector('#view'); c.setPointerCapture = () => {}; const send = (type, x) => c.dispatchEvent(new PointerEvent(type, {pointerId: 7, clientX: x, clientY: 420, bubbles: true})); send('pointerdown', 190); for (let i = 1; i <= 8; i++) send('pointermove', 190 + by * i / 8); send('pointerup', 190 + by) }, by)
  await swipe(120); assert.ok(await phone.evaluate(() => test.curl) > 0.7); await phone.waitForTimeout(100); await shot(phone, 'curl'); await swipe(0); assert.equal(await phone.evaluate(() => test.curl), 0); await swipe(-110); assert.ok(await phone.evaluate(() => test.curl) < -0.6); console.log('a swipe curls, and a tap makes it straight')
  await phone.evaluate(() => { test.play.keeper.x = 1.9; person.push() }); await until(phone, () => test.play.shots === 1); assert.ok(await phone.evaluate(() => test.play.ball.spin < -0.4 && test.curl === 0)); await phone.waitForTimeout(120); assert.match(await phone.textContent('.speed'), /^\d+ km\/h/); await shot(phone, 'kick'); await until(phone, () => test.play.goals === 1); await phone.waitForTimeout(250); await shot(phone, 'goal'); console.log('looks to the corner, pushes, and scores with a curl')
  await until(phone, () => !test.play.celebrating)
  const finger = (type, x) => phone.evaluate(([type, x]) => document.querySelector('#view').dispatchEvent(new PointerEvent(type, {pointerId: 8, clientX: x, clientY: 420, bubbles: true})), [type, x])
  const front = await phone.evaluate(() => test.look.yaw); await finger('pointerdown', 150); await phone.waitForTimeout(400); for (const x of [180, 210, 240]) await finger('pointermove', x); await phone.waitForTimeout(100)
  const [seen, ahead, curl] = await phone.evaluate(() => [test.glance.yaw, test.look.yaw, test.curl]); assert.ok(seen < -1.5, `looks to the right, ${seen}`); assert.ok(Math.abs(ahead - front) < 0.05); assert.equal(curl, 0); await shot(phone, 'glance'); await finger('pointerup', 240); await until(phone, () => Math.abs(test.glance.yaw) < 0.02); console.log('holds the screen to look around, and lets go to look ahead')
  const button = type => phone.evaluate(type => { const b = document.querySelector('#retreat'); b.setPointerCapture = () => {}; b.dispatchEvent(new PointerEvent(type, {pointerId: 9, bubbles: true})) }, type)
  await phone.evaluate(() => { person.yaw = 0; Object.assign(test.play.player, {x: 0, z: -8}); Object.assign(test.play.ball, {x: 9, z: -9, vx: 0, vz: 0}) }); await phone.waitForTimeout(500); await button('pointerdown'); await phone.evaluate(() => { person.jog = 2.6 }); await until(phone, () => test.play.player.z > -5); assert.ok(await phone.evaluate(() => Math.abs(test.look.yaw)) < 0.1); await button('pointerup'); await phone.evaluate(() => { person.jog = 0 })
  await phone.waitForTimeout(700); await button('pointerdown'); await phone.waitForTimeout(60); await button('pointerup'); await until(phone, () => Math.cos(test.look.yaw) < -0.98); await button('pointerdown'); await phone.waitForTimeout(60); await button('pointerup'); await until(phone, () => Math.cos(test.look.yaw) > 0.98); console.log('runs backwards, and turns right round and back')
  await phone.evaluate(() => { person.yaw = 100 }); await until(phone, () => Math.sin(test.look.yaw) > 0.9); await shot(phone, 'arrow'); await phone.evaluate(() => { Object.assign(test.play.ball, {x: 8, z: 10, y: 0.2, vx: 0, vy: 0, vz: 0}) }); await phone.tap('#fetch'); await until(phone, () => test.play.hasBall); await phone.waitForTimeout(100); assert.ok(await phone.isHidden('#fetch')); console.log('gets the ball back by the button'); await phone.tap('#center'); await phone.waitForTimeout(300)
  assert.ok(await phone.evaluate(() => Math.abs(test.look.yaw - Math.atan2(test.play.player.x, test.play.player.z + 15)) < 0.05)); await phone.tap('#settings'); await until(phone, () => /pushes 2/.test(document.querySelector('.numbers').textContent)); const knob = name => phone.textContent(`[data-knob=${name}] b`); assert.equal(await knob('scatter'), '4°'); assert.equal(await knob('weak'), '20 km/h'); await phone.tap('[data-knob=weak] button:first-of-type'); await phone.tap('[data-knob=full] button:last-of-type'); assert.equal(await knob('weak'), '18 km/h'); assert.equal(await knob('full'), '23 m/s²')
  assert.ok(await phone.evaluate(() => test.motion.full === 23 && Math.abs(test.play.speeds.weak - 5) < 1e-6)); await shot(phone, 'settings'); await phone.tap('#reset'); assert.equal(await knob('weak'), '20 km/h'); console.log('the goal ahead again, the numbers, and the knobs')

  const pc = await open({viewport: {width: 1100, height: 700}}); await pc.click('#start'); await until(pc, () => document.querySelector('#start').textContent.includes('Asking')); await until(pc, () => document.querySelector('.bad')?.textContent.includes('not a phone')); console.log('the button answers at once, and a PC with no sensors is told so')
  for (const [answer, told] of [["Promise.resolve('denied')", 'not allowed'], ["(() => { throw new Error('no gesture') })()", 'no gesture'], ["Promise.resolve('granted')", 'turning: no, movement: no']]) {
    const iphone = await open({viewport: {width: 375, height: 553}, isMobile: true, hasTouch: true}); await iphone.evaluate(a => { for (const E of [DeviceMotionEvent, DeviceOrientationEvent]) E.requestPermission = new Function(`return ${a}`) }, answer)
    assert.ok(await iphone.evaluate(() => document.querySelector('.title').getBoundingClientRect().top >= 0)); await iphone.tap('#start'); await until(iphone, told => { const b = document.querySelector('.bad'), r = b?.getBoundingClientRect(); return b?.textContent.includes(told) && r.top >= 0 && r.bottom <= innerHeight }, told); await shot(iphone, 'refused'); await iphone.close()
  }
  console.log('an iPhone that refuses, fails, or gives nothing says so')
  await pc.click('#show'); for (const [name, a] of [['front', 0], ['side', 1.2], ['back', 3.1]]) { await pc.evaluate(a => { test.orbit.a = a }, a); await pc.waitForTimeout(400); await shot(pc, `show-${name}`) }
  await pc.click('text=Back'); await pc.click('#hands'); await pc.keyboard.down('KeyW'); await until(pc, () => test.play.hasBall); await pc.keyboard.up('KeyW'); await shot(pc, 'pc')
  await pc.evaluate(() => test.play.on.kick(0.5)); await pc.waitForTimeout(100); assert.ok(await pc.isHidden('.speed'), 'a shot of the teammate shows no speed')
  await pc.keyboard.down('Space'); await pc.waitForTimeout(400); await pc.keyboard.up('Space'); await until(pc, () => test.play.shots === 1); console.log(`with the keyboard; ${await pc.evaluate(() => test.fps)} frames a second with no graphics card`)
  assert.deepEqual(problems, []); console.log('prototype PASSED')
} catch (error) { console.error('prototype FAILED', error, problems); process.exitCode = 1 } finally { await browser.close(); server.kill() }
