// A round fits every screen without scrolling, the PC draws it smoothly, and a snowball is as fast on a phone as on the PC
import assert from 'node:assert/strict'
import {family} from 'shared/devices.mjs'
import {throwBall} from './game.e2e.mjs'

await family('screens', async ({step, host, player, shot}) => {
  const pc = await host('?test'), link = (await pc.textContent('#link')).replace('?test', ''), anna = await player('Анна', link)
  await pc.waitForFunction(() => document.querySelectorAll('.chip:not(.bot)').length === 1); await pc.click('#start'); await anna.waitForSelector('#sling')
  const fits = async (page, sizes) => { for (const [width, height] of sizes) {
    await page.setViewportSize({width, height}); await page.waitForTimeout(250)
    const [h, w] = await page.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.scrollWidth]); assert.ok(h <= height && w <= width, `${width}x${height}: the page is ${w}x${h}`)
    if (page === anna) { const [bar, sling] = await page.evaluate(() => ['.loading', '#sling'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return {top: r.top, bottom: r.bottom, height: r.height} })); assert.ok(bar.height > 12 && bar.bottom < height / 2 && (width > height || bar.bottom <= sling.top) && sling.height > 150, `${width}x${height}: ${JSON.stringify([bar, sling])}`) }
    await shot(page, `screen-${width}`)
  } }
  await fits(anna, [[360, 640], [375, 553], [740, 360], [820, 1180], [390, 760]]); await fits(pc, [[1920, 1000], [1280, 640], [1200, 800]]); step('a round fits phones, a tablet, a phone held sideways, and PCs')
  const frames = await pc.evaluate(async () => { let n = 0; const t = performance.now(); while (performance.now() - t < 3000) { await new Promise(requestAnimationFrame); n++ } return Math.round(n / 3) }); assert.ok(frames > 40, `${frames} frames a second`)

  const side = await pc.evaluate(() => test.game.placeOf(Object.keys(test.game.state.players)[0]).side)
  // The bots do not throw here: a snowball of theirs could stop hers in the air
  await pc.evaluate(side => { globalThis.way = []; const old = test.world.throwBall; test.world.throwBall = (...a) => { if (a[0] !== side || a[1]) return; old(...a); const ball = test.world.balls.at(-1), t0 = performance.now(), k = test.field.el.getScreenCTM().a; (function f() { const t = performance.now() - t0; way.push([t, ball.position.x * k, ball.position.y * k]); if (t < 330) requestAnimationFrame(f) })() } }, side)
  await anna.evaluate(() => { globalThis.way = []; const e = document.querySelector('#flyer'), k = document.querySelector('#sling').getScreenCTM().a; let t0; (function f() { if (e.getAttribute('visibility') === 'visible') { t0 ??= performance.now(); way.push([performance.now() - t0, e.getAttribute('cx') * k, e.getAttribute('cy') * k]) } requestAnimationFrame(f) })() })
  await throwBall(anna, side ? [60, 45] : undefined); await pc.waitForFunction(() => way.length && way.at(-1)[0] >= 300)
  const speed = list => { const l = list.filter(x => x[0] > 110 && x[0] < 330), a = l[0], b = l.at(-1); return Math.hypot(b[1] - a[1], b[2] - a[2]) / (b[0] - a[0]) * 1000 }, [p, q] = [speed(await anna.evaluate(() => way)), speed(await pc.evaluate(() => way))]
  assert.ok(Math.abs(p / q - 1) < 0.25, `phone ${p}, PC ${q}`); step(`${frames} frames a second; a snowball: phone ${Math.round(p)}, PC ${Math.round(q)} px/s`)
})
