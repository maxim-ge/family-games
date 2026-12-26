# Snowball fight

A game for a family in two teams, the Snowmen and the Reindeer, each in a random fortress of snow, ice, and wood. Everyone throws snowballs with a slingshot on their own phone: big ones break the fortress, small ones are for the characters in the open. The snow, the smoke, and the birds show the wind. Bots fill the empty places. In Russian or in English.

The page opened on a PC runs the game and is the shared screen; the phones and the tablets join by its QR code. There is no server of the game: the devices are connected by the [connection](../connection/README.md) library.

- `npm install` in the folder above, then `npm run build`: makes `index.html`, everything inside
- `npm run serve`: serves it to this computer; phones need it published, as browsers ask for HTTPS
- `npm test`: the rules, the physics, the balance by rounds of bots, then whole games in Chrome, over the internet: reconnecting, small screens, a phone with no direct link, the sounds
- `src/`: `game.js` the rules, `world.js` the physics, by [matter-js](https://github.com/liabru/matter-js), `bots.js`; `host.js` the PC and `field.js` its picture; `player.js` the phones and `slingshot.js`; `sound.js` and `audio.js` the sounds; `i18n.js` the texts
- `sounds/`: the [recordings](sounds/README.md), with their sources
