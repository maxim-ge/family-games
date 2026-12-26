// What happens when a device goes away in the middle of a round, and comes back
import assert from 'node:assert/strict'
import {family} from 'shared/devices.mjs'
import {throwBall} from './game.e2e.mjs'

await family('reconnect', async ({step, host, player, until, shot}) => {
  const pc = await host('?test'), link = (await pc.textContent('#link')).replace('?test', ''), url = pc.url()
  const [anna, bob] = await Promise.all([player('Анна', link), player('Боб', link)])
  await pc.waitForFunction(() => document.querySelectorAll('.chip:not(.bot)').length === 2); await pc.click('#start'); await anna.waitForSelector('#sling')
  const place = () => pc.evaluate(() => Object.entries(test.game.state.players).filter(([, p]) => p.name === 'Анна').map(([id]) => test.game.placeOf(id))[0])
  const before = await place()
  await throwBall(anna, before.side ? [60, 45] : undefined); await anna.waitForTimeout(400); await anna.reload(); await anna.waitForSelector('#sling')
  assert.deepEqual(await place(), before); await until(anna, '.say', 'Лепим'); step('a phone reloaded: the same place, and its snowball still rolls')

  await bob.close()
  await pc.waitForFunction(() => Object.values(test.game.state.players).some(p => !p.connected), null, {timeout: 40000}); step('one who left is noticed')
  await pc.evaluate(() => { globalThis.byBot = 0; const old = test.world.throwBall, [side, index] = [0, 1].flatMap(s => test.game.state.round.places[s].map((p, i) => [p, s, i])).filter(([p]) => p.id && !test.game.state.players[p.id].connected).map(([, s, i]) => [s, i])[0]; test.world.throwBall = (...a) => { if (a[0] === side && a[1] === index) byBot++; return old(...a) } })
  await pc.waitForFunction(() => byBot > 0 || test.game.state.phase !== 'round', null, {timeout: 40000}); assert.ok(await pc.evaluate(() => byBot > 0)); step('and a bot plays for them')

  await pc.reload(); await pc.waitForSelector('#field'); assert.equal(await pc.evaluate(() => test.game.state.round.number), 1)
  await pc.waitForFunction(() => Object.values(test.game.state.players).some(p => p.connected), null, {timeout: 40000}); assert.deepEqual(await place(), before)
  await throwBall(anna, before.side ? [60, 45] : undefined); await until(anna, '.say', 'Лепим'); step('the PC reloaded: the round started again, and Anna plays on')

  await pc.goto('about:blank'); await until(anna, '#status', 'Нет связи'); await shot(anna, 'phone-lost'); await pc.goto(url)
  await anna.waitForFunction(() => document.getElementById('status').hidden, null, {timeout: 40000}); step('the PC was gone and came back: the phone said so, and plays again')
  const second = await pc.context().newPage(); await second.goto(url); await until(second, '#status', 'Игра уже открыта'); step('a second tab on the PC waits')
})
