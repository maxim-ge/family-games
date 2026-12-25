// The ways to connect: each with the better ones blocked, moving from one to
// another in a round, and what a phone says when nothing works
import assert from 'node:assert/strict'
import {family} from './devices.mjs'

const NOSTR = /^wss:\/\/(relay|nostr|nostrelay)\./, MQTT = /\/mqtt$/
const noDirect = page => page.addInitScript(() => { // introductions pass, and nothing direct does
  const P = RTCPeerConnection.prototype, get = Object.getOwnPropertyDescriptor(P, 'localDescription').get
  Object.defineProperty(P, 'localDescription', {get() { const d = get.call(this); return d && {type: d.type, sdp: d.sdp?.replace(/a=candidate.*\r?\n/g, '')} }})
  P.addIceCandidate = async () => {}
})
await family('ways', async ({host, browser, until, enter, step, shot}) => {
  const pc = await host(), link = await pc.textContent('#link')
  await noDirect(pc); await pc.reload(); await pc.waitForSelector('#qr svg')
  const join = async (name, prepare, url = link) => {
    const p = await (await browser.newContext({locale: 'ru-RU', isMobile: true, hasTouch: true, viewport: {width: 390, height: 760}})).newPage()
    await prepare?.(p); await p.goto(url); await p.fill('#name', name); await p.click('#join button'); return p
  }
  const block = (p, what) => p.routeWebSocket(what, ws => ws.close())
  // A gate that can be shut in the middle of a game, after which nothing passes
  const gate = async (p, what) => { const g = {shut: false}; await p.routeWebSocket(what, ws => { if (g.shut) return ws.close(); const s = ws.connectToServer(); ws.onMessage(m => { if (!g.shut) s.send(m) }); s.onMessage(m => { if (!g.shut) ws.send(m) }) }); return g }
  const way = (p, text) => p.waitForFunction(x => { const e = document.getElementById('way'); return !e.hidden && e.textContent.includes(x) && /\d,\d\d/.test(e.textContent) }, text, {timeout: 25000})

  const lost = Promise.all([
    join('x', null, link.replace(/join=[a-z0-9]{12}/, 'join=nosuchroomxx')).then(async p => { await until(p, '#status', 'Компьютер не найден'); return p }),
    join('x', p => block(p, /.*/)).then(async p => { await until(p, '#status', 'Службы соединения'); return p }),
  ])
  let mqttGate
  const [anna, bob, vera, gleb] = await Promise.all([
    join('Анна', async p => { await noDirect(p); mqttGate = await gate(p, MQTT) }),
    join('Боб', async p => { await noDirect(p); await block(p, MQTT) }),
    join('Вера', noDirect), join('Глеб', noDirect)])
  await Promise.all([way(anna, 'через MQTT'), way(bob, 'через Nostr'), way(vera, 'через MQTT'), way(gleb, 'через MQTT')])
  step(`with no direct link: ${await anna.textContent('#way')}; with MQTT blocked too: ${await bob.textContent('#way')}`)
  await shot(anna, 'way-lobby')
  await pc.click('.links summary'); await pc.waitForFunction(() => document.querySelectorAll('.links li').length === 4, null, {timeout: 15000}); step(await pc.innerText('.links')); await shot(pc, 'way-pc')

  await pc.fill('#own', 'виноградник'); await pc.click('#start')
  for (const p of [anna, bob, vera, gleb]) await p.waitForSelector('.letters .tile')
  for (const [p, word] of [[anna, 'дракон'], [bob, 'виноград'], [vera, 'вино'], [gleb, 'родник']]) {
    await enter(p, word); const at = Date.now()
    await p.waitForFunction(x => { const v = document.querySelector('.verdict')?.textContent; return v?.includes(x) && v.includes('+') }, word, {timeout: 15000}); step(`"${word}" scored in ${Date.now() - at} ms`)
  }
  await shot(anna, 'way-round')
  mqttGate.shut = true; const at = Date.now()
  await way(anna, 'через Nostr'); step(`MQTT stopped in the round: moved to Nostr in ${((Date.now() - at) / 1000).toFixed(1)} s`)
  await enter(anna, 'год'); await until(anna, '.verdict', '+1'); await until(anna, '.list', 'дракон')
  assert.equal(await pc.locator('.chip').count(), 4)

  await vera.reload(); await until(vera, '.list', 'вино'); step('a phone reloaded and is back')
  await pc.reload(); await pc.waitForSelector('.big'); await pc.waitForFunction(() => document.querySelectorAll('.chip:not(.away)').length === 4, null, {timeout: 25000})
  await enter(gleb, 'град'); await until(gleb, '.verdict', '+2'); step('the PC reloaded, and all four are back')
  await gleb.close(); await pc.waitForFunction(() => document.querySelectorAll('.chip.away').length === 1, null, {timeout: 25000}); step('one who left is shown as away')
  for (const p of await lost) step(await p.textContent('#status'))
})
