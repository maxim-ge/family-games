// The words of one language. The lists are inside the page, compressed.
import {FESTIVE} from './festive.js'

// Lower case, without accents, so ё is е, and é is e; but й and ñ are letters of their own. As norm of words/build.py does
const normalize = w => [...w.trim().toLowerCase().normalize('NFC')].map(c => 'йñ'.includes(c) ? c : c.normalize('NFD')[0]).join('')
export const LANGUAGES = {
  ru: {name: 'Русский', letters: /^[а-я]+$/, normalize},
  en: {name: 'English', letters: /^[a-z]+$/, normalize},
  es: {name: 'Español', letters: /^[a-zñ]+$/, normalize},
  nl: {name: 'Nederlands', letters: /^[a-z]+$/, normalize},
}
export const MIN_LENGTH = 3
/** The refusals that a player can send to the review */
export const APPEALABLE = ['unknown', 'plural']

export const count = word => {
  const letters = new Map()
  for (const c of word) letters.set(c, (letters.get(c) ?? 0) + 1)
  return letters
}
export const isDerived = (word, bigLetters) => {
  for (const [c, n] of count(word)) if (n > (bigLetters.get(c) ?? 0)) return false
  return true
}

export class Dictionary {
  /** @param text a word on a line, + after a frequent one, ! after a big one, - after a plural that is refused */
  constructor(language, text, festive = []) {
    Object.assign(this, LANGUAGES[language])
    this.words = new Map()
    this.plurals = new Set()
    this.bigWords = []
    this.festive = festive // the big words to play first
    for (const line of text.split('\n')) {
      const mark = line.at(-1), word = '+!-'.includes(mark) ? line.slice(0, -1) : line
      if (!word) continue
      if (mark === '-') { this.plurals.add(word); continue }
      this.words.set(word, word !== line)
      if (mark === '!') this.bigWords.push(word)
    }
  }
  has(word) { return this.words.has(word) }
  isPlural(word) { return this.plurals.has(word) }
  add(word) { if (!this.words.has(word)) this.words.set(word, false) }
  /** All the possible words of a big word, and the frequent ones of them */
  possible(bigWord) {
    const letters = count(bigWord), all = [], frequent = []
    for (const [word, isFrequent] of this.words) {
      if (word.length < MIN_LENGTH || word.length > bigWord.length || word === bigWord || !isDerived(word, letters)) continue
      all.push(word)
      if (isFrequent) frequent.push(word)
    }
    return {all, frequent}
  }
  pick(used, random = Math.random) {
    const fresh = [this.festive, this.bigWords].map(words => words.filter(w => !used.includes(w)))
    const from = fresh.find(words => words.length) ?? this.bigWords
    return from[Math.floor(random() * from.length)]
  }
}

export async function loadDictionary(language) {
  const packed = document.getElementById('words-' + language).textContent
  const bytes = Uint8Array.from(atob(packed), c => c.charCodeAt(0))
  const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
  return new Dictionary(language, text, FESTIVE[language])
}
