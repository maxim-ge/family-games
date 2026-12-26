// The games know the name, the language, and the sound setting from each other, and nothing else
import test from 'node:test'
import assert from 'node:assert/strict'
import {newStore} from '../ui.js'

const words = newStore('word-game'), snow = newStore('snowball-fight')
const start = (kept = {}) => { const m = new Map(Object.entries(kept)); globalThis.localStorage = {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v)} }

test('common settings are shared, both ways', () => {
  start(); assert.equal(snow.get('name'), null)
  words.set('name', 'Анна'); assert.equal(snow.get('name'), 'Анна'); snow.set('name', 'Аня'); assert.equal(words.get('name'), 'Аня')
  snow.set('muted', true); assert.equal(words.get('muted'), true); words.set('muted', false); assert.equal(snow.get('muted'), false)
})
test('the rest is not', () => { start(); words.set('room', 'A'); assert.equal(snow.get('room'), null); words.set('joined', 'A'); assert.equal(snow.get('joined'), null) })
test('what a game kept before is still known, its own first', () => {
  start({'word-game.name': '"Анна"', 'snowball-fight.lang': '"en"', 'word-game.lang': '"ru"'})
  assert.equal(snow.get('name'), 'Анна'); assert.equal(snow.get('lang'), 'en'); assert.equal(words.get('lang'), 'ru'); snow.set('name', 'Боб'); assert.equal(words.get('name'), 'Боб')
})
