// Small helpers of the screens, for all the games. Text goes in as text nodes only, never as HTML.
const read = key => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
// The same in all the games: entered in one, known in the others. At first each game kept its own, so those are read too.
const COMMON = ['name', 'lang', 'muted'], GAMES = ['word-game', 'snowball-fight']
/** What a game remembers on a device; all but the common settings under a prefix of its own, as the games share one site */
export const newStore = prefix => ({
  get: key => COMMON.includes(key) ? ['games', prefix, ...GAMES].reduce((found, p) => found ?? read(`${p}.${key}`), null) : read(`${prefix}.${key}`),
  set: (key, value) => { try { localStorage.setItem(`${COMMON.includes(key) ? 'games' : prefix}.${key}`, JSON.stringify(value)) } catch { /* private mode */ } },
})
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
/** Keeps the screen on while the page is seen, where the browser can */
export function stayAwake() {
  const ask = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').catch(() => {}) }
  document.addEventListener('visibilitychange', ask)
  document.addEventListener('click', ask, {once: true})
  ask()
}
// Two tabs would be two hosts of one room, and the phones would find either.
// Waits until this tab is the only one; the browser frees the lock of a closed tab.
export function theOnlyTab(name, onWait) {
  if (!navigator.locks) return
  const timer = setTimeout(onWait, 1500) // a reloaded page gets it at once
  return new Promise(ready => navigator.locks.request(name, () => { clearTimeout(timer); ready(); return new Promise(() => {}) }))
}
