# Christmas words

A game for a family in two teams: everyone gets the same big word, and makes derived words from its letters; the first to enter a word wins it for their team. In Russian, English, Spanish, or Dutch.

The page opened on a PC runs the game and is the shared screen; the phones and the tablets join by its QR code. There is no server of the game: the devices are connected by the [connection](../connection/README.md) library, and each player's screen shows how, at the top.

- `npm install` in the folder above, then `npm run build`: makes `index.html`, everything inside
- `npm run serve`: serves it to this computer; phones need it published, as browsers ask for HTTPS
- `npm test`: the rules, then a whole game and reconnecting, in Chrome, over the internet
- `src/`: `game.js` the rules, `dictionary.js`, `host.js` the PC, `player.js` the phones, `i18n.js` the texts
- `src/scene.js`: the drawings of the Christmas theme; `src/festive.js`: its big words; the colors are in `style.css`
- `src/lanes.js` the sleds and the lists of words, `src/sound.js` the sounds, `src/bots.js` the bots
- `words/`: the [dictionaries](words/README.md), with their sources and licenses
