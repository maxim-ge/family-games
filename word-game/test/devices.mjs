// The devices of a family in Chrome, each with storage of its own, over the
// real public relays, so it needs the internet. SHOTS=<folder> keeps pictures.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {chromium} from 'playwright-core'

const T = {timeout: 20000}
export async function family(name, play) {
  const server = spawn(process.execPath, [new URL('../serve.mjs', import.meta.url).pathname], {env: {...process.env, PORT: '0'}})
  const url = String((await once(server.stdout, 'data'))[0]).trim()
  const browser = await chromium.launch({channel: 'chrome'})
  const started = performance.now(), problems = [], pages = {}
  const step = text => console.log(`${name} ${((performance.now() - started) / 1000).toFixed(1)}s  ${text}`)
  const open = async (who, link, options) => {
    const page = await (await browser.newContext({locale: 'ru-RU', colorScheme: process.env.DARK ? 'dark' : 'light', ...options})).newPage()
    page.on('pageerror', e => problems.push(`${who}: ${e.message}`))
    await page.goto(link)
    return pages[who] = page
  }
  const phone = {viewport: {width: 390, height: 760}, isMobile: true, hasTouch: true}
  const devices = {
    step, problems, browser,
    host: async () => { const pc = await open('pc', url, {viewport: {width: 1200, height: 800}}); await pc.waitForSelector('#qr svg'); return pc },
    player: async (who, link) => {
      const page = await open(who, link, phone)
      await page.fill('#name', who); await page.tap('#join button')
      await page.waitForSelector('.player[data-phase]:not([data-phase=connecting])', T)
      return page
    },
    until: (page, selector, text) => page.waitForFunction(([s, x]) => document.querySelector(s)?.textContent.includes(x), [selector, text], T),
    // Taps the letters on the screen, as a person does
    enter: async (page, word) => {
      for (const c of word) await page.locator('.letters .tile:not([disabled])', {hasText: new RegExp(`^${c}$`)}).first().tap()
      await page.tap('#send')
    },
    sure: async (page, text) => { const b = page.locator('.actions button', {hasText: text}); await b.click(); await page.locator('.actions button.quiet', {hasText: '?'}).click() },
    shot: async (page, file) => { if (process.env.SHOTS) await page.screenshot({path: `${process.env.SHOTS}/${file}.png`, fullPage: true}) },
  }
  try {
    await play(devices)
    if (problems.length) throw new Error('errors on the pages')
    console.log(`${name} PASSED`)
  } catch (error) {
    console.error(`${name} FAILED`, error, problems)
    for (const [who, page] of Object.entries(pages)) console.error(`--- ${who}:`, (await page.innerText('body').catch(() => '')).slice(0, 700))
    process.exitCode = 1
  } finally { await browser.close(); server.kill() }
}
