// What the PC says when it opens: no false alarm, a real one, and a second tab
import {family} from './devices.mjs'

await family('start', async ({host, until, step}) => {
  const pc = await host(), url = pc.url(), context = pc.context()
  const second = await context.newPage(); await second.goto(url)
  await until(second, '#status', 'Игра уже открыта'); step('a second tab waits')
  await pc.close(); await second.waitForSelector('#qr svg'); step('and goes on when the first is closed')

  await second.addInitScript(() => { globalThis.said = []; setInterval(() => { const s = document.querySelector('#status')?.textContent; if (s && said.at(-1) !== s) said.push(s) }, 20) })
  await second.reload(); await second.waitForSelector('#qr svg'); await second.waitForTimeout(3000)
  const said = await second.evaluate(() => said)
  if (said.some(s => /Нет связи|другой вкладке/.test(s))) throw new Error(`a false alarm: ${said}`)
  step('no false alarm while it connects')

  await second.routeWebSocket(/.*/, ws => ws.close()); await second.reload()
  await until(second, '#status', 'Нет связи с интернетом'); step('without the relays it says so')
})
