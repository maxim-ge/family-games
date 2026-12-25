# Christmas words

A game for a family in two teams: everyone gets the same big word, and makes derived words from its letters; the first to enter a word wins it for their team. In Russian or in English.

The page opened on a PC runs the game and is the shared screen; the phones and the tablets join by its QR code. They talk to each other directly, by WebRTC, with no server of the game; public relays introduce them. Where the network lets no direct connection through, the same relays carry the messages, encrypted (`src/relayed.js`).

- `npm install`, then `npm run build`: makes `index.html`, everything inside
- `npm run serve`: serves it to this computer; phones need it published, as browsers ask for HTTPS
- `npm test`: the rules, then a whole game and reconnecting, in Chrome, over the internet
- `src/`: `game.js` the rules, `dictionary.js`, `connection.js`, `host.js` the PC, `player.js` the phones, `i18n.js` the texts
- `src/scene.js`: the drawings of the Christmas theme; `src/festive.js`: its big words; the colors are in `style.css`
- `src/lanes.js` the sleds and the lists of words, `src/sound.js` the sounds, `src/bots.js` the bots
- `words/`: the [dictionaries](words/README.md), with their sources and licenses
