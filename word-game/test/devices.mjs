import {family as devices} from 'shared/devices.mjs'

export const family = (name, play) => devices(name, tools => play({
  ...tools,
  // Taps the letters on the screen, as a person does
  enter: async (page, word) => {
    for (const c of word) await page.locator('.letters .tile:not([disabled])', {hasText: new RegExp(`^${c}$`)}).first().tap()
    await page.tap('#send')
  },
}))
