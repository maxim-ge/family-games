// Real football, eleven a side, in Chrome: alone on a phone, and a PC with two phones, over the real public servers, so it needs the internet. SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'
import {holding, letGo} from './person.mjs'

const server = spawn(process.execPath, [fileURLToPath(new URL('../../shared/serve.mjs', import.meta.url))], {cwd: fileURLToPath(new URL('..', import.meta.url)), env: {...process.env, PORT: '0'}})
const url = String((await once(server.stdout, 'data'))[0]).trim(), browser = await chromium.launch({channel: 'chrome', args: ['--enable-unsafe-swiftshader']}), problems = [], pages = {}, PHONE = {viewport: {width: 390, height: 760}, isMobile: true, hasTouch: true}
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({path: `${process.env.SHOTS}/${name}.png`}) }, until = (page, f, arg, timeout = 30000) => page.waitForFunction(f, arg, {timeout, polling: 50})
const open = async (who, link, options, prepare) => { const context = await browser.newContext({locale: 'en-US', ...options}); if (prepare) await context.addInitScript(prepare); const p = await context.newPage(); p.on('pageerror', e => problems.push(`${who}: ${e.message}`)); await p.goto(link); return pages[who] = p }
const football = () => localStorage.setItem('football.field', '"football"'), drawn = p => p.evaluate(() => ({calls: test.renderer.info.render.calls, triangles: test.renderer.info.render.triangles, simple: [...test.teams.flat(), ...test.keepers].filter(x => x.root.visible && x.simple).length, detailed: [...test.teams.flat(), ...test.keepers].filter(x => x.root.visible && !x.simple).length}))

const alone = async () => {
  const p = await open('alone', `${url}?test&dev`, PHONE, football); await p.evaluate(holding); await p.tap('#start'); await p.waitForSelector('#goals'); await p.evaluate(letGo); assert.deepEqual(await p.evaluate(() => [test.play.mates.length, test.play.foes.length, test.play.team().length, test.FIELD.z]), [9, 10, 20, 52.5]); assert.equal(await p.locator('.map circle[data-at]').count(), 22)
  await p.waitForTimeout(1500); await shot(p, 'e-alone'); const seen = await drawn(p); console.log('alone, eleven a side, to draw:', JSON.stringify(seen)); assert.ok(seen.simple > 8 && seen.triangles < 700000, 'most are far away, and simple')
  await p.waitForTimeout(6000); await shot(p, 'e-alone-later'); await p.tap('#camera'); await p.waitForTimeout(900); await shot(p, 'e-alone-behind'); await p.evaluate(() => test.play.give('penalty', 'us')); await p.waitForTimeout(500); await shot(p, 'e-alone-penalty')
  await p.tap('#knobs'); await p.tap('#field-futsal'); await p.tap('#resume'); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => test.play.team().length), 8); assert.equal((s => s.simple + s.detailed)(await drawn(p)), 9, 'the others are gone'); await p.close()
}
const together = async () => {
  const pc = await open('pc', `${url}?test&dev`, {viewport: {width: 1280, height: 720}}); await pc.waitForSelector('#qr svg'); assert.equal(await pc.getAttribute('#field-futsal', 'aria-pressed'), 'true'); await pc.click('#field-football'); assert.equal(await pc.getAttribute('#field-football', 'aria-pressed'), 'true'); const link = (await pc.textContent('#link')).replace('#', '?test#')
  const join = async who => { const p = await open(who, link, PHONE); await p.fill('#name', who); await p.evaluate(holding); await p.tap('#start'); await p.waitForSelector('#lobby[data-state=ready]', {timeout: 40000}); await p.evaluate(letGo); return p }, [anna, ben] = await Promise.all([join('Anna'), join('Ben')]); await pc.waitForTimeout(400); await shot(pc, 'e-lobby')
  await pc.click('#begin'); await Promise.all([anna, ben].map(p => until(p, () => test.link.match?.left > 0 && test.play?.bots.length === 19 && test.play.bots.every(o => o.plays)))); assert.deepEqual(await anna.evaluate(() => [test.FIELD.z, test.GOAL.y]), [52.5, 2.44], 'the phones play on the field of the PC')
  const me = await Promise.all([anna, ben].map(p => p.evaluate(() => test.link.me))); assert.deepEqual([...me].sort((a, b) => a - b), [0, 10]); assert.ok(await pc.evaluate(() => test.host.play.all[0].person && test.host.play.all[10].person && test.host.play.people().length === 2)); await pc.waitForTimeout(900); await shot(pc, 'e-kick-off'); await shot(anna, 'e-anna'); await shot(ben, 'e-ben'); console.log('the PC, to draw:', JSON.stringify(await drawn(pc)))
  await pc.waitForTimeout(6000); await shot(pc, 'e-match')
  const first = me[0] < 10 ? [anna, 'Anna', me[0]] : [ben, 'Ben', me[1]], [p, name, i] = first; await p.evaluate(() => { test.look.yaw = 0; test.look.pitch = -0.1 }); await pc.evaluate(i => { const {play, match} = test.host; match.left = 100; play.set = null; for (const o of play.all) { o.has = false; if (Math.hypot(o.x, o.z + 36) < 9) Object.assign(o, {x: o.x + 14}) } play.keeper.plays = false; const o = play.all[i]; Object.assign(o, {x: 0, z: -34, vx: 0, vz: 0, free: 0, gap: null}); o.placed++; Object.assign(play.ball, {x: 0, y: 0.2, z: -35.7, vx: 0, vy: 0, vz: 0, spin: 0}) }, i)
  await until(p, () => test.play.hasBall && test.play.canHit); await p.evaluate(() => { test.play.speeds.scatter = 0; test.hit(0.8) }); await until(pc, () => test.host.play.goals === 1); await until(pc, () => test.host.director.kind === 'replay', null, 9000); for (const n of [1, 2, 3]) { await pc.waitForTimeout(450); await shot(pc, `e-replay-${n}`) } assert.match(await pc.textContent('.board'), /1 : 0/); await until(pc, () => !test.host.play.stopped); assert.equal(await pc.evaluate(() => test.host.director.kind), 'main'); console.log(`${name} scores from 16 m, and the PC shows it again`)
}
try { await Promise.all([alone(), together()]); assert.deepEqual(problems, []); console.log('eleven PASSED') }
catch (error) { console.error('eleven FAILED', error, problems); for (const [who, p] of Object.entries(pages)) await shot(p, `e-failed-${who}`).catch(() => {}); process.exitCode = 1 } finally { await browser.close(); server.kill() }
