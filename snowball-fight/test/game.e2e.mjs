// A whole game: a PC and three phones, over the real public servers
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {family} from 'shared/devices.mjs'

/** Pulls the snowball back and lets go, as a finger does; gives which way the path pointed */
export async function throwBall(page, pull = [-60, 45]) {
  await page.waitForSelector('.loading .ready', {timeout: 20000})
  const {k, x, y} = await page.$eval('#sling', e => { const m = e.getScreenCTM(); return {k: m.a, x: m.e + 130 * m.a, y: m.f + 95 * m.a} })
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + pull[0] * k, y + pull[1] * k, {steps: 6})
  const way = await page.$$eval('#path circle', c => Math.sign(c.at(-1).getAttribute('cx') - 130))
  await page.mouse.up(); return way
}
const ended = pc => pc.evaluate(() => { const {world, game} = test; for (const p of [...world.people]) if (p.side === 1) p.hp = 0.01; return game.state.phase })

if (process.argv[1] === fileURLToPath(import.meta.url)) await family('game', async ({step, host, player, until, sure, shot}) => {
  const pc = await host('?test'), link = (await pc.textContent('#link')).replace('?test', '')
  const [anna, bob] = await Promise.all([player('Анна', link), player('Боб', link)])
  await pc.waitForFunction(() => document.querySelectorAll('.chip:not(.bot)').length === 2)
  const teamOf = async name => await pc.locator('.team.t0', {hasText: name}).count() ? 0 : 1
  assert.notEqual(await teamOf('Анна'), await teamOf('Боб')); assert.equal(await pc.locator('.chip.bot').count(), 4)
  if (await teamOf('Анна')) { await pc.click('.chip:text-is("Анна")'); await pc.click('.chip:text-is("Боб")') }
  await pc.click('[data-bot="1 low"]'); await until(anna, '.stage h1', 'Снеговики'); await until(bob, '.stage h1', 'Олени')
  await shot(pc, 'pc-lobby'); await shot(anna, 'phone-lobby')
  await pc.click('[data-wait=big] button:last-child'); await until(pc, '[data-wait=big] b', '7 с'); assert.equal(await pc.textContent('[data-wait=small] b'), '2 с')
  step('two players and four bots; the wait after a big snowball set to 7 s')

  await pc.click('#start'); await Promise.all([anna, bob].map(p => p.waitForSelector('#sling')))
  await pc.evaluate(() => { globalThis.balls = []; const old = test.world.throwBall; test.world.throwBall = (...a) => { balls.push(a); return old(...a) } })
  const ways = [await throwBall(anna), await throwBall(bob, [60, 45])]; assert.deepEqual(ways, [1, -1])
  await shot(anna, 'phone-flight')
  await pc.waitForFunction(() => [0, 1].every(side => balls.some(b => b[0] === side && b[1] === 0)))
  const mine = await pc.evaluate(() => balls.filter(b => b[1] === 0).slice(0, 2)); assert.ok(mine.every(b => b[4] === 'big' && b[2] > 0.5 && b[2] < 0.8 && b[3] > 0.6), JSON.stringify(mine))
  await until(anna, '[data-size=big]', '7 с'); assert.equal(await pc.evaluate(() => test.places()[0][0].rolls), 7)
  assert.ok(await anna.isDisabled('#again')); await until(anna, '.say', 'Лепим')
  step('both threw toward each other; the next snowballs roll')

  await anna.tap('[data-size=small]'); await anna.waitForSelector('.loading .ready', {timeout: 12000})
  const before = await pc.evaluate(() => balls.filter(b => !b[0] && !b[1]).length); await anna.tap('#again'); await anna.waitForTimeout(300); await anna.waitForSelector('.loading .ready', {timeout: 6000}); await anna.tap('#again')
  await pc.waitForFunction(n => balls.filter(b => !b[0] && !b[1] && b[4] === 'small').length === 2, before)
  step('two small ones, quickly'); await shot(pc, 'pc-round'); await shot(bob, 'phone-round')

  const vera = await player('Вера', link); await vera.waitForSelector('#sling')
  assert.equal(await pc.evaluate(() => test.game.state.round.places.flat().filter(p => p.bot).length), 3); step('one who came during the round took the place of a bot')

  await pc.evaluate(() => { const p = test.world.people.find(p => !p.side && p.index === 0); if (p) p.hp = 0.01 })
  await pc.waitForFunction(() => { for (const p of test.world.people) if (!p.side && p.index) p.hp = 100; else if (!p.side) { p.hp = 0.01; test.world.throwBall(1, 2, ...(() => { const a = test.world.aim(test.world.origin(1, 2), p.position, 0.5); return [a.angle, a.power] })(), 'big') } return !test.world.alive(0, 0) }, null, {timeout: 40000, polling: 1500})
  await until(anna, '.play .hint', 'Вас выбили'); await throwBall(anna); await pc.waitForFunction(() => balls.at(-1)[0] === 0 || balls.some(b => b[0] === 0 && b[1] === 0)); await shot(anna, 'phone-out')
  step('Anna is knocked out, and still throws')

  await ended(pc)
  await pc.waitForFunction(() => { for (const p of test.world.people) if (!p.side) p.hp = 100; else { p.hp = 0.01; const a = test.world.aim(test.world.origin(0, 1), p.position, 0.5); test.world.throwBall(0, 1, a.angle, a.power, 'big') } return test.game.state.phase === 'results' }, null, {timeout: 50000, polling: 1500})
  await until(anna, '.winner', 'Снеговики победили'); await until(anna, '.stage .hint', 'Ваша команда'); await until(bob, '.stage .hint', 'победили они')
  await until(pc, '.banner', 'Снеговики победили'); const scores = (await pc.textContent('.scores')).split(' : ').map(Number); assert.ok(scores[0] === 3 && scores[1] >= 1, String(scores))
  await shot(pc, 'pc-results'); await shot(anna, 'phone-results'); step(`the Snowmen won, ${scores.join(' : ')}`)

  await pc.click('#start'); await anna.waitForSelector('#sling'); await until(anna, '.play .hint', 'Оттяните'); await sure(pc, 'Закончить раунд'); await until(pc, '.banner', 'Ничья')
  await pc.click('#change'); await pc.waitForSelector('#qr'); await pc.click('[data-lang=en]'); await until(pc, 'main h1', 'Snowball fight')
  await pc.reload(); await until(pc, '[data-wait=big] b', '7 s')
  step('a second round, ended early; the lobby again, in English; the wait is kept after a reload')
})
