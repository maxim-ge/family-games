// What a phone says when it cannot connect, and why
import {family} from './devices.mjs'

await family('blocked', async ({host, browser, until, step}) => {
  const pc = await host(), link = await pc.textContent('#link')
  const block = page => page.addInitScript(() => { // introductions pass, and nothing direct does
    const P = RTCPeerConnection.prototype, strip = d => d && {type: d.type, sdp: d.sdp?.replace(/a=candidate.*\r?\n/g, '')}
    const get = Object.getOwnPropertyDescriptor(P, 'localDescription').get
    Object.defineProperty(P, 'localDescription', {get() { return strip(get.call(this)) }})
    P.addIceCandidate = async () => {}
  })
  const join = async (url, prepare) => { const p = await (await browser.newContext({locale: 'ru-RU'})).newPage(); await prepare?.(p); await p.goto(url); await p.fill('#name', 'x'); await p.click('#join button'); return p }
  await block(pc); await pc.reload(); await pc.waitForSelector('#qr svg')
  const pages = await Promise.all([
    join(link, block).then(async p => { await until(p, '#status', 'Компьютер найден, но сеть'); return p }),
    join(link.replace(/join=[a-z0-9]{12}/, 'join=nosuchroomxx')).then(async p => { await until(p, '#status', 'Компьютер не найден'); return p }),
    join(link, p => p.routeWebSocket(/.*/, ws => ws.close())).then(async p => { await until(p, '#status', 'Службы соединения'); return p }),
  ])
  for (const p of pages) step(await p.textContent('#status'))
})
