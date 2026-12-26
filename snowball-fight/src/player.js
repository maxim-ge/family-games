// The page on a phone, a tablet, or another PC.
import {join} from 'connection'
import {crest, icon} from 'shared/scene.js'
import {createSlingshot} from './slingshot.js'
import {createAudio} from './audio.js'
import {SIZES} from './world.js'
import {t, lang} from './i18n.js'
import {APP, store, h, paint, stayAwake} from './ui.js'

const GIVE_UP = 60000 // then the page reloads, which joins again

export async function startPlayer(main, status, roomCode) {
  let name = store.get('name') ?? '', net = null, view = null, connected = false, lostAt = 0, delay = null // delay: ms, there and back
  const pending = new Map() // id -> {data, until}: throws that the host has not answered yet
  const audio = createAudio('phone')
  const sling = createSlingshot({sound: audio.play, onThrow: ({angle, power, size}) => {
    const data = {type: 'throw', id: crypto.randomUUID(), key: view.round.key, angle, power, size}
    pending.set(data.id, {data, until: performance.now() + 6000}); net.send(data).catch(() => {})
  }})

  const parts = Object.fromEntries(['head', 'stage', 'play'].map(n => [n, h('section', {class: n})]))
  const say = h('h1', {class: 'say'}), hint = h('p', {class: 'hint'}), load = h('i'), sizes = h('div', {class: 'sizes', role: 'group'}), again = h('button', {class: 'main', id: 'again', onclick: () => sling.again()})
  parts.play.append(say, h('div', {class: 'loading'}, load), hint, sling.el, sizes, again)
  main.replaceChildren(...Object.values(parts)); main.className = 'player'

  const enter = async () => {
    store.set('name', name); store.set('joined', roomCode)
    lostAt = performance.now()
    status(t.connecting)
    try { net = await join({app: APP, room: roomCode}) } catch (error) {
      return status(error.message === 'same-browser' ? t.sameBrowser : error.message === 'bad-room-code' ? t.badCode : t.failed(error.message), 'bad')
    }
    Object.assign(net.on, {message: receive, join: register, leave: lose, way: () => { showWay(); measure() }})
    net.start()
    render()
  }
  const register = () => net.send({type: 'register', name}).catch(() => {})
  const measure = async () => { try { delay = await net.ping() } catch { delay = null } showWay() }
  // The line at the top: how this device is connected, and how fast
  const line = document.getElementById('way')
  function showWay() {
    const way = connected ? net?.way() : null
    line.hidden = !way
    if (way) { line.dataset.way = way; line.textContent = `${t.linked}: ${t.way(t.ways[way], delay)}` }
  }
  const lose = () => { if (connected) { connected = false; lostAt = performance.now(); status(t.lost, 'bad'); showWay() } }

  function receive(data) {
    if (data?.type === 'thrown') return void pending.delete(data.id)
    if (data?.type === 'hit') {
      if (data.out) return audio.play('hitAgain')
      navigator.vibrate?.(60); return audio.play('hit', data.strength, data.block)
    }
    if (data?.type !== 'view') return
    const was = view?.round, next = data.view.round, place = next?.place
    if (place && (was?.key !== next.key || was.place?.side !== place.side || was.place?.index !== place.index)) { sling.reset(place.side); pending.clear() }
    else if (place && next.out && !was.out) { audio.play('out'); navigator.vibrate?.([80, 60, 160]) }
    view = data.view; sling.state.waits = view.waits
    if (place) { sling.state.out = next.out; if (!pending.size) sling.sync(next.wait) }
    if (!connected) { connected = true; status(''); showWay(); measure() }
    render()
  }

  const team = side => h('div', {class: `team t${side}`}, h('h2', {}, crest(side), t.teams[side]), view.teams[side].map(p => h('p', {}, p.me ? h('b', {}, p.name) : p.name, p.bot && h('small', {}, icon('bot')))))
  const soundButton = () => h('button', {class: 'quiet sound', 'aria-label': t.sound, title: t.sound, 'aria-pressed': String(!audio.muted), onclick: () => { audio.toggle(); render() }}, icon(audio.muted ? 'mute' : 'sound'))
  const playing = () => view?.phase === 'round' && !!view.round.place
  function render() {
    parts.play.hidden = !playing(); sling.state.on = playing()
    if (!net) return paint(parts.stage, [lang, 'name'], () => {
      const input = h('input', {id: 'name', value: name, placeholder: t.name, 'aria-label': t.name, maxlength: 20, autocomplete: 'given-name', required: true})
      return h('form', {id: 'join', onsubmit: e => { e.preventDefault(); name = input.value.trim(); if (name) enter() }}, h('h1', {class: 'title'}, icon('tree'), t.title), input, h('button', {class: 'main'}, t.join))
    })
    const {phase, round, team: mine} = view ?? {}
    main.dataset.phase = phase ?? 'connecting'
    const left = side => '●'.repeat(round.left?.[side] ?? 0) + '○'.repeat(round.size - (round.left?.[side] ?? 0))
    paint(parts.head, [lang, phase, mine, view?.scores, round?.left, audio.muted], () => !view ? null : [
      h('span', {class: `badge ${mine === null ? '' : 't' + mine}`}, mine !== null && crest(mine), name),
      phase === 'round' ? h('span', {class: 'left'}, h('b', {class: 't0'}, left(0)), h('b', {class: 't1'}, left(1))) : h('span', {class: 'scores'}, h('b', {class: 't0'}, String(view.scores[0])), ' : ', h('b', {class: 't1'}, String(view.scores[1]))), soundButton()])
    paint(parts.stage, [lang, phase, mine, view?.teams, playing(), round?.winner, round?.points], () =>
      !view || playing() ? null
      : phase === 'round' ? h('h1', {}, t.full)
      : phase === 'lobby' ? [h('h1', {}, mine === null ? t.full : t.youIn(t.teams[mine])), h('div', {class: 'two'}, team(0), team(1)), h('p', {class: 'hint'}, t.wait), h('button', {class: 'quiet', onclick: () => { store.set('joined', null); location.reload() }}, t.rename)]
      : [h('h1', {class: 'winner'}, round.winner !== null && crest(round.winner), round.winner === null ? t.draw : t.win(t.teams[round.winner])), h('p', {class: 'hint'}, round.winner === null || mine === null ? t.look : round.winner === mine ? t.won : t.lostRound), h('p', {class: 'points'}, `${t.points}: `, h('b', {class: 't0'}, `+${round.points[0]}`), ' : ', h('b', {class: 't1'}, `+${round.points[1]}`))])
    paint(sizes, [lang, sling.state.size, view?.waits], () => !view ? null : Object.keys(SIZES).map(size => h('button', {'data-size': size, 'aria-pressed': String(sling.state.size === size), onclick: () => { sling.state.size = size; render() }}, h('i', {class: size}), t.sizes[size], h('small', {}, t.seconds(view.waits[size])), h('small', {}, t.uses[size]))))
    sizes.setAttribute('aria-label', t.size); again.textContent = t.again; sling.el.firstChild.setAttribute('aria-label', t.sling)
    showWay()
  }

  const write = (el, text) => { if (el.textContent !== text) el.textContent = text }
  let last = performance.now()
  function frame(now) {
    requestAnimationFrame(frame)
    const dt = Math.min(50, now - last); last = now
    if (!playing()) return
    const {ready, wait, grown} = sling.frame(dt)
    write(say, ready ? t.ready : t.rolling(wait.toFixed(1))); write(hint, view.round.out ? t.weak : t.pull)
    load.style.width = `${grown * 100}%`; load.className = ready ? 'ready' : ''; again.disabled = !ready
  }
  requestAnimationFrame(frame)
  setInterval(() => { // what has no answer is sent again; the host knows a throw by its id
    const now = performance.now()
    for (const [id, p] of pending) if (now > p.until) pending.delete(id); else if (connected) net.send(p.data).catch(() => {})
  }, 1500)
  setInterval(() => {
    if (!net || document.visibilityState !== 'visible') return
    const now = performance.now()
    if (!connected && now - lostAt > 12000) { const {problem, code} = net.diagnose(); status(`${t.slow[problem]} ${t.code}: ${code}`, 'bad') }
    if (!connected && now - lostAt > GIVE_UP) location.reload()
  }, 250)
  setInterval(() => { if (connected && document.visibilityState === 'visible') measure() }, 15000)
  stayAwake()
  // One who reloads, or comes back to the same room, joins without asking
  if (name && store.get('joined') === roomCode) await enter()
  render()
  return render
}
