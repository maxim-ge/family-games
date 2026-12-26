# Dictionaries

`ru.txt` and `en.txt` are built by `build.py`, a word on a line, with `+` when it is a frequent word, which the game uses itself, and `!` when it can be a big word too. A word with `-` is a plural that the game refuses, saying why.

Only singular common nouns are accepted, and nouns with no everyday singular, such as "ножницы" or "scissors". What the sources cannot tell is in files edited by hand, one for each language: `keep-*.txt`, the plurals to accept, such as "люди", and `refuse-*.txt`, the names, the plurals, and other words to refuse, such as "дина" or "john". `extra-*.txt` are the words that the sources miss, and `unsuitable-*.txt` the words that the game never offers by itself.

To build them, put the sources in a folder, and run `uv run words/build.py <folder>`.

| File | Source | License |
|------|--------|---------|
| `ru_nouns.txt` | `dist/russian_nouns.txt` of [Harrix/Russian-Nouns](https://github.com/Harrix/Russian-Nouns) at `6f0ae9f` | MIT |
| `or_nouns.csv` | `nouns.csv` of [OpenRussian](https://github.com/Badestrand/russian-dictionary) at `50e210c` | CC BY-SA 4.0 |
| none, a package | [OpenCorpora](https://opencorpora.org), by `pymorphy3-dicts-ru` 2.4.417150 | CC BY-SA 3.0, whose works may be shared under a later version |
| `enable1.txt` | ENABLE, from [dolph/dictionary](https://github.com/dolph/dictionary) at `233d25a` | public domain |
| `esdb35.txt`, `esdb50.txt`, `esdb60.txt` | [ESDB](https://github.com/en-wl/wordlist) at `92f7c7b`, `./scowl word-list <size> A,B,Z 5 --deaccent --wo-poses=abbr` | Copyright 2000-2026 by Kevin Atkinson, free with its notice |
| `scowl.db` | the same ESDB, its database built by `make`: the parts of speech and the plurals | the same |
| `ru_50k.txt`, `en_50k.txt` | [FrequencyWords](https://github.com/hermitdave/FrequencyWords) at `525f9b5`, only to tell the frequent words | CC BY-SA 4.0 |

`ru.txt` is shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), as its sources ask.
