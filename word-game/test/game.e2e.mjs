import assert from 'node:assert/strict'
import {FESTIVE} from '../src/festive.js'
import {family} from './devices.mjs'

await family('game', async ({step, host, player, until, enter, sure, shot}) => {
  const pc = await host(), link = await pc.textContent('#link')
  const [anna, bob] = await Promise.all([player('Анна', link), player('Боб', link)])
  const third = await player('Вера', link)
  await pc.waitForFunction(() => document.querySelectorAll('.chip').length === 3)
  const teams = () => pc.$$eval('.host .teams .team', l => l.map(x => [...x.querySelectorAll('.chip')].map(c => c.textContent)))
  const before = await teams()
  assert.equal(Math.abs(before[0].length - before[1].length), 1)
  // Anna and Bob on different sides, whoever came first
  if ((await teams()).some(t => t.includes('Анна') && t.includes('Боб'))) await pc.click('.chip:text-is("Боб")')
  await shot(pc, 'pc-lobby'); await shot(anna, 'phone-lobby')
  step('three players in two teams')

  await pc.selectOption('#minutes', '1')
  await pc.fill('#own', 'кот'); await pc.click('#start'); await until(pc, '.settings .bad', 'От 5')
  await pc.fill('#own', 'виноградник'); await pc.click('#start')
  await Promise.all([anna, bob].map(p => p.waitForSelector('.letters .tile')))
  assert.equal(await pc.getAttribute('.big', 'aria-label'), 'виноградник')
  step('the round started with a word of the host')

  await Promise.all([enter(anna, 'дракон'), enter(bob, 'дракон')])
  const [a, b] = await Promise.all([anna, bob].map(async p => { await p.waitForSelector('.verdict span'); return p.textContent('.verdict') }))
  assert.equal([a, b].filter(x => x.includes('+6')).length, 1); assert.equal([a, b].filter(x => x.includes('Уже занято')).length, 1)
  step(`both entered "дракон" at once: Анна "${a}", Боб "${b}"`)

  await enter(anna, 'виноград'); await until(anna, '.verdict', '+12')
  await enter(anna, 'ки'); await until(anna, '.verdict', 'Не меньше 3')
  await anna.tap('[title="Очистить"]')
  await enter(bob, 'анкод'); await until(bob, '.verdict', 'Нет в словаре')
  await shot(bob, 'phone-round'); await bob.tap('#appeal'); await until(bob, '.verdict', 'Отправлено')
  await anna.evaluate(() => { for (const key of ['г', 'О', 'д', 'Enter']) document.body.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles: true})) }); await until(anna, '.verdict', '+1')
  await pc.waitForFunction(() => document.querySelectorAll('.window li').length === 4) // each came by its sled
  assert.deepEqual((await pc.$$eval('.window li b', l => l.map(x => x.textContent))).sort(), ['анкод?', 'виноград', 'год', 'дракон'])
  await until(bob, '.list', 'год') // the words of the other team too
  await shot(pc, 'pc-round'); await shot(anna, 'phone-words')
  step('words, refusals, an appeal, a keyboard; everyone sees the words of both teams')

  await pc.evaluate(() => { const now = Date.now; Date.now = () => now() + 50000 }) // most of the minute passes
  await until(pc, 'main h1', 'Проверка') // and the rest runs out by itself
  await until(anna, 'main h1', 'Время вышло')
  assert.ok(await pc.isDisabled('#count'))
  await shot(pc, 'pc-review')
  await pc.click('.judge button:first-child'); await pc.click('#count')
  await anna.waitForSelector('.missed'); // a win or a draw
  await pc.waitForSelector('.missed')
  const scores = (await pc.textContent('.scores')).split(' : ').map(Number)
  assert.equal(scores[0] + scores[1], 6 + 12 + 1 + 4)
  await shot(pc, 'pc-results'); await shot(anna, 'phone-results')
  step(`the time ran out, the review and the results: ${scores.join(' : ')}`)

  await pc.click('#start'); await anna.waitForSelector('.letters .tile')
  const first = await pc.getAttribute('.big', 'aria-label'); assert.notEqual(first, 'виноградник')
  assert.ok(FESTIVE.ru.includes(first), `${first} is not festive`)
  await sure(pc, 'Другое слово'); await pc.waitForFunction(w => document.querySelector('.big').getAttribute('aria-label') !== w, first)
  await sure(pc, 'Закончить'); await until(pc, 'main h1', 'Проверка'); await pc.click('#count'); await until(pc, 'main h1', 'Итоги')
  step(`a second round with a random word, "${first}", skipped and ended`)

  await pc.click('text=Изменить команды'); await pc.selectOption('#words-language', 'en')
  await pc.click('[data-bot="0 low"]'); await pc.click('[data-bot="1 medium"]'); await pc.click('[data-bot="1 high"]')
  await pc.waitForFunction(() => document.querySelectorAll('.chip').length === 6); await shot(pc, 'pc-bots')
  await pc.click('.chip:has-text("средний") + .x'); await pc.waitForFunction(() => document.querySelectorAll('.chip').length === 5)
  await pc.click('[data-lang=en]'); await until(pc, 'main h1', 'Christmas words'); await pc.click('#start')
  await third.waitForSelector('.letters .tile'); assert.match(await pc.getAttribute('.big', 'aria-label'), /^[a-z]+$/)
  assert.equal(await third.textContent('#send'), 'Отправить')
  step('a round in English, with the PC in English and the phones in Russian')

  await pc.waitForTimeout(700) // the bots have planned their first words
  await pc.evaluate(() => { const now = Date.now; Date.now = () => now() + 31000 }) // time enough for a word of any bot
  await pc.waitForFunction(() => [...document.querySelectorAll('.count')].every(c => parseInt(c.textContent) > 0), null, {timeout: 20000})
  await third.waitForSelector('.list .words.t0 p'); await shot(third, 'phone-bots')
  step(`the bots of both teams play; a teammate sees: ${(await third.innerText('.list')).replace(/\s+/g, ' ')}`)
})
