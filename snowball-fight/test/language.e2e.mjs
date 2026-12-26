// The games share the language: one that only another game has is English here, and stays chosen for the other
import {family} from 'shared/devices.mjs'

await family('language', async ({host, until, step}) => {
  const pc = await host(); await pc.evaluate(() => localStorage.setItem('games.lang', '"es"'))
  await pc.reload(); await pc.waitForSelector('#qr svg'); await until(pc, 'main h1', 'Snowball fight')
  const kept = () => pc.evaluate(() => localStorage.getItem('games.lang'))
  if (await kept() !== '"es"') throw new Error(`kept: ${await kept()}`); step('Spanish is shown in English, and kept')
  await pc.click('[data-lang=ru]'); await until(pc, 'main h1', 'Битва снежками')
  if (await kept() !== '"ru"') throw new Error(`kept: ${await kept()}`); step('and another choice is remembered')
})
