// Phones with no direct connection play through the relays; and what a phone says when nothing works
import {family} from './devices.mjs'

await family('blocked', async ({host, browser, until, enter, step}) => {
  const pc = await host(), link = await pc.textContent('#link')
  const block = page => page.addInitScript(() => { // introductions pass, and nothing direct does
    const P = RTCPeerConnection.prototype, strip = d => d && {type: d.type, sdp: d.sdp?.replace(/a=candidate.*\r?\n/g, '')}
    const get = Object.getOwnPropertyDescriptor(P, 'localDescription').get
    Object.defineProperty(P, 'localDescription', {get() { return strip(get.call(this)) }})
    P.addIceCandidate = async () => {}
  })
  const join = async (url, prepare) => { const p = await (await browser.newContext({locale: 'ru-RU', isMobile: true, hasTouch: true, viewport: {width: 390, height: 760}})).newPage(); await prepare?.(p); await p.goto(url); await p.fill('#name', 'x'); await p.click('#join button'); return p }
  await block(pc); await pc.reload(); await pc.waitForSelector('#qr svg')
  const sent = []; pc.on('websocket', ws => ws.on('framesent', f => { if (String(f.payload).startsWith('["EVENT"')) sent.push({url: ws.url(), size: f.payload.length}) }))
  await pc.reload(); await pc.waitForSelector('#qr svg')
  const lost = Promise.all([
    join(link.replace(/join=[a-z0-9]{12}/, 'join=nosuchroomxx')).then(async p => { await until(p, '#status', 'Компьютер не найден'); return p }),
    join(link, p => p.routeWebSocket(/.*/, ws => ws.close())).then(async p => { await until(p, '#status', 'Службы соединения'); return p }),
  ])
  const phones = await Promise.all([0, 1, 2, 3].map(async i => { const p = await join(link, block); await p.waitForSelector('.player[data-phase]:not([data-phase=connecting])', {timeout: 20000}); return p }))
  step('four phones joined with no direct connection')
  await until(pc, '.links', 'through the public relays'); step(await pc.textContent('.links li'))
  await pc.fill('#own', 'виноградник'); await pc.click('#start')
  for (const p of phones) await p.waitForSelector('.letters .tile')
  const [a, b] = phones, from = Date.now(), before = sent.length
  await enter(a, 'дракон'); const at = Date.now(); await until(a, '.verdict', '+6'); step(`a word was scored in ${Date.now() - at} ms`)
  await until(b, '.list', 'дракон')
  for (const [p, w] of [[b, 'виноград'], [a, 'вино'], [phones[2], 'родник'], [phones[3], 'град'], [b, 'год'], [a, 'вода']]) { await enter(p, w); await p.waitForFunction(x => document.querySelector('.verdict')?.textContent.includes(x), w, {timeout: 20000}) }
  const part = sent.slice(before), secs = (Date.now() - from) / 1000
  step(`7 words of four phones: the PC sent ${(part.length / 8 / secs).toFixed(1)} messages a second to a relay, the largest ${Math.max(...part.map(x => x.size))} bytes`)
  await a.reload(); await until(a, '.list', 'дракон'); step('a phone reloaded and is back')
  await pc.reload(); await pc.waitForSelector('.big'); await pc.waitForFunction(() => document.querySelectorAll('.chip:not(.away)').length === 4, null, {timeout: 20000})
  step('the PC reloaded, and all four are back')
  await b.close(); await pc.waitForFunction(() => document.querySelectorAll('.chip.away').length === 1, null, {timeout: 25000}); step('one who left is shown as away')
  for (const p of await lost) step(await p.textContent('#status'))
})
