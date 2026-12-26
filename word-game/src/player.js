// The page on a phone, a tablet, or another PC.
import {join} from 'connection'
import {APPEALABLE, LANGUAGES} from './dictionary.js'
import {t, lang} from './i18n.js'
import {crest, icon} from 'shared/scene.js'
import {APP, store, h, paint, clock, tiles, stayAwake} from './ui.js'

const GIVE_UP = 60000 // then the page reloads, which joins again

export async function startPlayer(main, status, roomCode) {
  let name = store.get('name') ?? '', net = null, view = null, connected = false
  let endsAt = 0, lostAt = 0, delay = null // delay: ms, there and back
  let letters = [], chosen = [], message = null // letters: [{c, i}] in the order shown; chosen: their i
  const pending = new Map() // id -> what was sent and has no verdict yet

  const parts = Object.fromEntries(['head', 'note', 'stage', 'typed', 'keys', 'list'].map(n => [n, h('section', {class: n})]))
  const time = h('div', {class: 'time', role: 'timer'})
  main.replaceChildren(...Object.values(parts))
  main.className = 'player'

  const enter = async () => {
    store.set('name', name); store.set('joined', roomCode)
    lostAt = performance.now()
    status(t.connecting)
    try { net = await join({app: APP, room: roomCode}) } catch (error) {
      return status(error.message === 'same-browser' ? t.sameBrowser : error.message === 'bad-room-code' ? t.badCode : t.failed(error.message), 'bad')
    }
    Object.assign(net.on, {message: receive, join: register, leave: lose, way: () => { showWay(); sendPending(); measure() }})
    net.start()
    render()
  }
  const register = () => net.send({type: 'register', name}).catch(() => {})
  const sendPending = () => { for (const p of pending.values()) net.send(p).catch(() => {}) }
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
    if (data?.type === 'view') {
      const was = view?.round?.key
      view = data.view
      endsAt = performance.now() + (view.round?.left ?? 0)
      if (view.round && view.round.key !== was) {
        letters = [...view.round.bigWord].map((c, i) => ({c, i})); chosen = []; message = null; pending.clear()
      }
      if (!connected) { connected = true; status(''); sendPending(); showWay(); measure() }
    } else if (data?.type === 'verdict') {
      const {verdict} = data
      pending.delete(verdict.id)
      message = verdict
      if (verdict.points) navigator.vibrate?.(30)
    }
    render()
  }

  const typed = () => chosen.map(i => letters.find(l => l.i === i).c).join('')
  const choose = i => { if (!chosen.includes(i)) { chosen.push(i); message = null; render() } }
  const send = data => { pending.set(data.id, data); net.send(data).catch(lose) }
  const submit = () => {
    if (!chosen.length) return
    if (chosen.length < 3) { message = {word: typed(), refused: 'short'}; return render() }
    send({type: 'submit', id: crypto.randomUUID(), key: view.round.key, word: typed()})
    chosen = []; message = null; render()
  }
  const back = () => { chosen.pop(); render() }
  const mix = () => { for (let i = letters.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [letters[i], letters[j]] = [letters[j], letters[i]] } render() }
  document.addEventListener('keydown', e => { // for tablets with a keyboard, and PCs
    if (view?.phase !== 'round' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, select')) return
    if (e.key === 'Enter') { e.preventDefault(); return submit() }
    if (e.key === 'Backspace') return back()
    if (e.key.length !== 1) return
    const c = LANGUAGES[view.language].normalize(e.key), letter = letters.find(l => l.c === c && !chosen.includes(l.i))
    if (letter) choose(letter.i)
  })

  function render() {
    if (!net) return paint(parts.stage, [lang, 'name'], () => {
      const input = h('input', {id: 'name', value: name, placeholder: t.name, 'aria-label': t.name, maxlength: 20, autocomplete: 'given-name', required: true})
      return h('form', {id: 'join', onsubmit: e => { e.preventDefault(); name = input.value.trim(); if (name) enter() }}, h('h1', {class: 'title'}, icon('tree'), t.title), input, h('button', {class: 'main'}, t.join))
    })
    const phase = view?.phase, round = view?.round, team = view?.team
    main.dataset.phase = phase ?? 'connecting'
    const playing = phase === 'round' && team !== null
    paint(parts.head, [lang, phase, team, view?.scores], () => !view ? null : [
      h('span', {class: `badge ${team === null ? '' : 't' + team}`}, team !== null && crest(team), name),
      phase === 'round' ? time : null,
      h('span', {class: 'scores'}, h('b', {class: 't0'}, String(view.scores[0])), ' : ', h('b', {class: 't1'}, String(view.scores[1])))])
    paint(parts.note, [lang, phase, message, playing, round?.counts], () =>
      phase === 'round' && !playing ? h('p', {class: 'hint'}, t.noTeam)
      : !playing ? null
      : h('div', {class: 'counts'}, [0, 1].map(n => h('span', {class: `t${n}`}, crest(n), `${t.teams[n]}: ${round.counts[n]}`))))
    paint(parts.stage, [lang, phase, team, view?.players, phase === 'round' ? null : round && {...round, left: 0}], () =>
      !view || phase === 'round' ? null
      : phase === 'lobby' ? [h('h1', {}, team !== null && crest(team), team === null ? t.noTeam : t.youIn(t.teams[team])),
        h('div', {class: 'two'}, [0, 1].map(n => h('div', {class: `team t${n}`}, h('h2', {}, crest(n), t.teams[n]), view.players.filter(p => p.team === n).map(p => h('p', {class: p.connected ? '' : 'away'}, p.me ? h('b', {}, p.name) : p.name, p.bot && h('small', {}, ` ${t.levels[p.bot]}`)))))),
        h('p', {class: 'hint'}, t.wait), h('button', {class: 'quiet', onclick: () => { store.set('joined', null); location.reload() }}, t.rename)]
      : phase === 'review' ? h('h1', {}, t.reviewing)
      : [h('h1', {class: 'winner'}, round.points[0] === round.points[1] ? null : crest(round.points[0] > round.points[1] ? 0 : 1), round.points[0] === round.points[1] ? t.draw : t.win(t.teams[round.points[0] > round.points[1] ? 0 : 1])), tiles(round.bigWord),
        h('div', {class: 'two'}, [0, 1].map(n => h('div', {class: `team t${n}`}, h('h2', {}, crest(n), t.teams[n], h('b', {class: 'got'}, t.plus(round.points[n]))),
          round.claims.filter(c => c.team === n && c.status === 'accepted').map(c => h('p', {}, `${c.word} `, h('small', {}, c.name)))))),
        round.missed.length > 0 && h('div', {class: 'missed'}, h('h2', {}, icon('gift'), t.missed), h('p', {}, round.missed.join(', ')))])
    paint(parts.typed, [lang, playing, chosen, message, connected], () => !playing ? null : [
      h('div', {class: 'word', 'aria-live': 'polite'}, typed() || h('span', {class: 'hint'}, t.tap)),
      h('div', {class: 'verdict', role: 'status'}, message && (message.points ? h('span', {class: 'ok'}, `${message.word} ${t.plus(message.points)}`)
        : message.appealed ? h('span', {class: 'ok'}, `${message.word}: ${t.appealed}`)
        : [h('span', {class: 'bad'}, `${message.word ?? ''}: ${t.refused[message.refused]}`), APPEALABLE.includes(message.refused) && h('button', {class: 'quiet', id: 'appeal', onclick: () => {
          send({type: 'appeal', id: message.id, key: round.key}); message = null; render()
        }}, t.appeal)]))])
    paint(parts.keys, [lang, playing, letters, chosen], () => !playing ? null : [
      h('div', {class: 'letters'}, letters.map(l => h('button', {class: 'tile', disabled: chosen.includes(l.i), onclick: () => choose(l.i)}, l.c))),
      h('div', {class: 'tools'}, h('button', {'aria-label': t.mix, title: t.mix, onclick: mix}, '⤨'), h('button', {'aria-label': t.back, title: t.back, disabled: !chosen.length, onclick: back}, '⌫'),
        h('button', {'aria-label': t.clear, title: t.clear, disabled: !chosen.length, onclick: () => { chosen = []; render() }}, '✕'), h('button', {class: 'main', id: 'send', onclick: submit}, t.send))])
    paint(parts.list, [lang, playing, playing && round.claims], () => !playing ? null : [team, 1 - team].map(n => h('div', {class: `words t${n}`}, h('h2', {}, crest(n), String(round.counts[n])),
      round.claims.filter(c => c.team === n).reverse().map(c => h('p', {}, c.word, c.status === 'appealed' ? '?' : '', ' ', h('small', {}, c.name))))))
    showWay()
    paintTime()
  }
  const paintTime = () => {
    if (view?.phase !== 'round') return
    const left = Math.max(0, endsAt - performance.now())
    time.textContent = clock(left); time.classList.toggle('soon', left < 15000)
  }

  setInterval(() => {
    paintTime()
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
