// A phone with no direct link to the PC, as in some home networks: its throws go through the public servers
import assert from 'node:assert/strict'
import {family} from 'shared/devices.mjs'
import {throwBall} from './game.e2e.mjs'

await family('blocked', async ({step, host, browser, problems}) => {
  const pc = await host('?test'), link = (await pc.textContent('#link')).replace('?test', '')
  const context = await browser.newContext({viewport: {width: 390, height: 760}, isMobile: true, hasTouch: true, locale: 'ru-RU'})
  await context.addInitScript(() => { const P = RTCPeerConnection.prototype, old = P.setRemoteDescription; P.addIceCandidate = async () => {}; P.setRemoteDescription = function (d) { return old.call(this, {type: d.type, sdp: d.sdp.replace(/a=candidate.*\r\n/g, '')}) }; Object.defineProperty(P, 'onicecandidate', {set() {}}) })
  const phone = await context.newPage(); phone.on('pageerror', e => problems.push(e.message))
  await phone.goto(link); await phone.fill('#name', 'Анна'); await phone.tap('#join button'); await phone.waitForSelector('.player[data-phase=lobby]', {timeout: 30000})
  await phone.waitForSelector('#way:not([hidden])'); assert.notEqual(await phone.getAttribute('#way', 'data-way'), 'direct')
  await pc.click('#start'); await phone.waitForSelector('#sling')
  const side = await pc.evaluate(() => { const place = test.game.placeOf(Object.keys(test.game.state.players)[0]), old = test.world.throwBall; globalThis.mine = 0; test.world.throwBall = (...a) => { if (a[0] === place.side && a[1] === place.index) mine++; return old(...a) }; return place.side })
  for (const n of [1, 2, 3]) { await phone.tap('[data-size=small]'); await throwBall(phone, side ? [60, 45] : undefined); const t = performance.now(); await pc.waitForFunction(n => mine === n, n, {polling: 20, timeout: 8000}); step(`throw ${n} came by ${await phone.getAttribute('#way', 'data-way')}, in ${Math.round(performance.now() - t)} ms`) }
})
