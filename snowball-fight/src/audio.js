// Turns the sound on with the first tap, as browsers ask, and off when a person wants it so.
import {createSound} from './sound.js'
import {store} from './ui.js'

/** set: 'pc' for the shared screen, 'phone' for a player's device */
export function createAudio(set) {
  let ctx = null, sound = null, muted = store.get('muted') ?? false
  async function wake() {
    if (ctx) { if (ctx.state !== 'running' && !document.hidden) await ctx.resume(); return }
    // An iPhone in silent mode plays what it takes for media
    if (navigator.audioSession) try { navigator.audioSession.type = 'playback' } catch { /* not supported */ }
    ctx = new AudioContext(); ctx.resume()
    const made = await createSound(ctx); made.set(set, !muted); sound = made
  }
  for (const event of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(event, () => wake().catch(e => console.warn('no sound', e)), {passive: true})
  document.addEventListener('visibilitychange', () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}) })
  return {
    play: (name, ...args) => { if (sound && ctx.state === 'running') sound[set][name](...args) },
    get muted() { return muted }, get on() { return !!sound },
    toggle() { muted = !muted; store.set('muted', muted); sound?.set(set, !muted) },
  }
}
