// Small helpers of the screens. Text goes in as text nodes only, never as HTML.
export const APP = 'maximge-labs.github.io/games/word-game/2' // the number changes with the messages of the game
export const store = {
  get: key => { try { return JSON.parse(localStorage.getItem('word-game.' + key)) } catch { return null } },
  set: (key, value) => { try { localStorage.setItem('word-game.' + key, JSON.stringify(value)) } catch { /* private mode */ } },
}
export function h(tag, props, ...children) {
  const el = document.createElement(tag)
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value)
    else if (key === 'value') el.value = value
    else el.setAttribute(key, value === true ? '' : value)
  }
  el.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false))
  return el
}
/** Rebuilds a part of the screen only when what it shows has changed, so that a tap is never lost */
export function paint(el, key, build) {
  key = JSON.stringify(key)
  if (el.paintedKey === key) return
  el.paintedKey = key
  el.replaceChildren(...[build()].flat().filter(Boolean))
}
/** A button that asks once more before it acts */
export function sureButton(label, question, act) {
  let timer
  const b = h('button', {class: 'quiet', onclick: () => {
    if (timer) { clearTimeout(timer); timer = null; b.textContent = label; return act() }
    b.textContent = question
    timer = setTimeout(() => { timer = null; b.textContent = label }, 3000)
  }}, label)
  return b
}
export const clock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
export const tiles = word => h('div', {class: 'big', style: `--n:${word.length}`, 'aria-label': word}, [...word].map(c => h('span', {class: 'tile', 'aria-hidden': 'true'}, c)))
/** Keeps the screen on while the page is seen, where the browser can */
export function stayAwake() {
  const ask = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').catch(() => {}) }
  document.addEventListener('visibilitychange', ask)
  document.addEventListener('click', ask, {once: true})
  ask()
}
