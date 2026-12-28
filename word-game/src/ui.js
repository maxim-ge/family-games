// What the screens of this game need, besides the helpers that all the games share
import {newStore, h} from 'shared/ui.js'
export {h, paint, sureButton, stayAwake, theOnlyTab} from 'shared/ui.js'

export const APP = 'maxim-ge.github.io/family-games/word-game/2' // the number changes with the messages of the game
export const store = newStore('word-game')
export const clock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
export const tiles = word => h('div', {class: 'big', style: `--n:${word.length}`, 'aria-label': word}, [...word].map(c => h('span', {class: 'tile', 'aria-hidden': 'true'}, c)))
