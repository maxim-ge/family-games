// Spanish and Dutch: the page, a round with a word typed by the host, and one with a Christmas word
import {family} from './devices.mjs'

const PLAY = {
  es: {title: 'Palabras de Navidad', own: 'Montañesa', word: 'montaña', points: '+9', plural: 'manos', says: 'Es un plural', appeal: 'Enviada a revisión'},
  nl: {title: 'Kerstwoorden', own: 'Ziekenhuisbed', word: 'ziekenhuis', points: '+20', plural: 'huizen', says: 'Dat is een meervoud', appeal: 'Naar de controle gestuurd'},
}
await family('languages', async ({host, player, until, enter, step, shot}) => {
  const pc = await host(), phone = await player('Anna', await pc.textContent('#link'))
  for (const [lang, {title, own, word, points, plural, says, appeal}] of Object.entries(PLAY)) {
    for (const page of [pc, phone]) { await page.click(`[data-lang=${lang}]`); if (await page.title() !== title) throw new Error(`title ${await page.title()}`) }
    await pc.selectOption('#words-language', lang); await shot(pc, `${lang}-lobby`); await shot(phone, `${lang}-phone-lobby`)
    await pc.fill('#own', own); await pc.click('#start'); await phone.waitForSelector('.letters .tile')
    await enter(phone, word); await until(phone, '.verdict', points)
    await enter(phone, plural); await until(phone, '.verdict', says); await shot(phone, `${lang}-phone`)
    await phone.click('#appeal'); await until(phone, '.verdict', appeal); await shot(pc, `${lang}-round`)
    step(`${lang}: "${word}" counts, "${plural}" is a plural, and goes to the review`)
    const end = pc.locator('.actions button.quiet').nth(1); await end.click(); await end.click()
    await pc.locator('.judge button').first().click(); await pc.click('#count'); await pc.waitForSelector('.winner'); await shot(pc, `${lang}-results`)
    await pc.click('#start'); await phone.waitForSelector('.letters .tile'); step(`${lang}: then a Christmas word, ${await pc.getAttribute('.big', 'aria-label')}`)
    await end.click(); await end.click(); if (await pc.locator('#count').count()) await pc.click('#count')
    await pc.waitForSelector('.winner'); await pc.locator('.actions button:not(.main)').first().click(); await pc.waitForSelector('#words-language')
  }
  await phone.reload(); await phone.waitForSelector('.player[data-phase=lobby]')
  if (await phone.title() !== PLAY.nl.title) throw new Error('the language is forgotten'); step('the language is kept after a reload')
})
