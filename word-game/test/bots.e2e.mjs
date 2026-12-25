import assert from 'node:assert/strict'
import {family} from './devices.mjs'

await family('bots', async ({step, host, until, sure, shot}) => {
  const pc = await host()
  assert.ok(await pc.isDisabled('#start'))
  await pc.click('[data-bot="0 high"]'); await pc.click('[data-bot="1 high"]')
  await pc.click('#start'); await pc.waitForSelector('.big')
  await pc.waitForTimeout(700) // the bots have planned their first words
  await pc.evaluate(() => { const now = Date.now; Date.now = () => now() + 11000 })
  await pc.waitForFunction(() => [...document.querySelectorAll('.count')].every(c => parseInt(c.textContent) > 0), null, {timeout: 15000})
  await pc.waitForFunction(() => document.querySelectorAll('.window li').length >= 2)
  assert.ok(await pc.evaluate(async () => { // the recording inside the page can be played
    const bytes = Uint8Array.from(atob(document.getElementById('sound-wow').textContent), c => c.charCodeAt(0))
    return (await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes.buffer)).duration > 1
  }))
  await pc.click('.sound'); assert.equal(await pc.getAttribute('.sound', 'aria-pressed'), 'false')
  await pc.waitForSelector('.rider', {timeout: 15000}); await pc.waitForTimeout(450); await shot(pc, 'pc-ride')
  await sure(pc, 'Закончить'); await until(pc, 'main h1', 'Проверка'); await pc.click('#count'); await until(pc, 'main h1', 'Итоги')
  await pc.click('#start'); await until(pc, 'main h1', 'Раунд 2')
  step('bots alone played a round, with nobody else in the room, and started the next')
})
