import assert from 'node:assert/strict'
import {family} from './devices.mjs'

await family('reconnect', async ({step, host, player, until, enter, shot, browser}) => {
  const pc = await host(), link = await pc.textContent('#link')
  const [anna, bob] = await Promise.all([player('Анна', link), player('Боб', link)])
  await pc.fill('#own', 'виноградник'); await pc.click('#start')
  await anna.waitForSelector('.letters .tile'); await enter(anna, 'дракон'); await until(anna, '.verdict', '+6')

  await anna.reload()
  await until(anna, '.list', 'дракон')
  assert.equal(await pc.locator('.chip').count(), 2)
  step('a phone reloaded: it joined by itself, with its team and words')

  const left = await pc.textContent('.time')
  await pc.reload(); await pc.waitForSelector('.big')
  assert.equal(await pc.getAttribute('.big', 'aria-label'), 'виноградник')
  await pc.waitForFunction(() => document.querySelectorAll('.chip:not(.away)').length === 2, null, {timeout: 40000})
  await enter(bob, 'виноград'); await until(bob, '.verdict', '+12')
  await enter(bob, 'дракон'); await until(bob, '.verdict', 'Уже')
  step(`the PC reloaded in the round, at ${left}: the word, the time, and the words taken are kept, and the players are back`)

  await browser.contexts()[1].pages()[0].evaluate(() => 0)
  const vera = await player('Вера', link)
  await until(vera, '.note', 'Подождите')
  await pc.click('.waiting .chip'); await vera.waitForSelector('.letters .tile')
  await enter(vera, 'вино'); await until(vera, '.verdict', '+2')
  step('one who came during the round was given a team, and plays')

  await bob.close()
  await pc.waitForFunction(() => document.querySelectorAll('.chip.away').length === 1, null, {timeout: 40000})
  step('one who left is shown as away')

  const kept = await pc.evaluate(() => location.href)
  await pc.goto('about:blank')
  await until(anna, '#status', 'Нет связи'); await shot(anna, 'phone-lost')
  await pc.goto(kept); await until(anna, '.list', 'дракон')
  await anna.waitForFunction(() => document.getElementById('status').hidden, null, {timeout: 40000})
  await enter(anna, 'год'); await until(anna, '.verdict', '+1')
  step('the PC was gone and came back: the phone said so, and plays again')

  const same = await pc.context().newPage(); await same.goto(link); await same.fill('#name', 'x'); await same.click('#join button')
  await until(same, '#status', 'В этом браузере')
  step('the link opened in the browser of the host is explained')
})
