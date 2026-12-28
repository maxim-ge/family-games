# Family Games

Browser games for a family in one room: the PC is the shared screen, and everyone plays on their own phone or tablet. There is nothing to install, no account, and no server of the games: the devices talk to each other.

**[Play Family Games](https://maxim-ge.github.io/family-games/)**

## How to start

1. Open a game on a PC, or on a laptop connected to a TV
2. Scan its QR code with the phones and the tablets, and enter your names
3. Press Start on the PC. With few people, or none, bots can play too

All the devices need the internet, and a current browser.

## The games

### [Christmas words](https://maxim-ge.github.io/family-games/word-game/)

Two teams make words from the letters of one big word, and the first to enter a word wins it for their team. In English, Russian, Spanish, and Dutch. [More](word-game/README.md)

[![Christmas words: a big word, and the words of the Snowmen and the Reindeer](screenshots/word-game.png)](https://maxim-ge.github.io/family-games/word-game/)

### [Snowball fight](https://maxim-ge.github.io/family-games/snowball-fight/)

Two teams, the Snowmen and the Reindeer, throw snowballs at each other's fortress, each player with a slingshot on their phone. In English and Russian. [More](snowball-fight/README.md)

[![Snowball fight: the fortresses of the Snowmen and the Reindeer](screenshots/snowball-fight.png)](https://maxim-ge.github.io/family-games/snowball-fight/)

## For developers

Each game is a single HTML page, built from its folder. The games share [connection](connection/README.md), the library that connects the devices, by WebRTC or, where no direct link is possible, through public servers, encrypted; and `shared/`, the drawings and the helpers of the screens and the tests.

In this folder: `npm install`, `npm run build`, `npm test`. The tests play whole games in Chrome, over the internet.

## License

The code is under the [MIT license](LICENSE). What is taken from others keeps its own license:

- The word lists: several sources, some of them under CC BY-SA 4.0, see [Dictionaries](word-game/words/README.md)
- The recorded sounds: CC0, see those of [Christmas words](word-game/sounds/README.md), of the [Snowball fight](snowball-fight/sounds/README.md), and of [Football](football/sounds/README.md)
- The libraries built into the pages: credited at the bottom of each game
