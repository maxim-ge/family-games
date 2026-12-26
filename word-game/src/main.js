import {startHost} from './host.js'
import {startPlayer} from './player.js'
import {t, lang, setLang} from './i18n.js'
import {decorate} from 'shared/scene.js'

const main = document.querySelector('main'), bar = document.getElementById('status')
const status = (text, kind = '') => { if (bar.textContent !== text) bar.textContent = text; bar.className = kind; bar.hidden = !text }
let render = () => {}
const show = () => {
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === lang)
  document.querySelector('footer summary').textContent = t.credits
  render()
}
for (const b of document.querySelectorAll('[data-lang]')) b.onclick = () => { setLang(b.dataset.lang); show() }
setLang(lang); show(); decorate()
addEventListener('hashchange', () => location.reload())

const code = new URLSearchParams(location.hash.slice(1)).get('join')
if (!isSecureContext || !globalThis.RTCPeerConnection || !globalThis.DecompressionStream) status(t.old, 'bad')
else {
  status(t.starting)
  try {
    render = await (code ? startPlayer(main, status, code) : startHost(main, status))
    if (bar.textContent === t.starting) status('')
  } catch (error) { console.error(error); status(t.failed(error.message), 'bad') }
}
