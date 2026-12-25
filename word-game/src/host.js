// The page on the PC: it runs the game, and is the shared screen.
import qrcode from 'qrcode-generator'
import {join, newRoomName} from 'connection'
import {loadDictionary} from './dictionary.js'
import {Game} from './game.js'
import {LEVELS, MOST_BOTS, playBots} from './bots.js'
import {t, lang} from './i18n.js'
import {crest, icon} from './scene.js'
import {Lane} from './lanes.js'
import {allowSound, muted, play, setMuted} from './sound.js'
import {APP, store, h, paint, sureButton, clock, tiles, stayAwake} from './ui.js'

// Two tabs would be two hosts of one room, and the phones would find either.
// Waits until this tab is the only one; the browser frees the lock of a closed tab.
function theOnlyTab(onWait) {
  if (!navigator.locks) return
  const timer = setTimeout(onWait, 1500) // a reloaded page gets it at once
  return new Promise(ready => navigator.locks.request('word-game-host', () => { clearTimeout(timer); ready(); return new Promise(() => {}) }))
}

const PATIENCE = 10000 // ms without any server before it is called a problem

export async function startHost(main, status) {
  const room = store.get('room') ?? newRoomName()
  store.set('room', room)
  await theOnlyTab(() => status(t.twoTabs, 'bad'))
  const [ru, en, net] = await Promise.all([loadDictionary('ru'), loadDictionary('en'), join({app: APP, room, isHost: true})])
  const dictionaries = {ru, en}
  const learned = store.get('learned') ?? {ru: [], en: []}
  for (const l of ['ru', 'en']) learned[l].forEach(w => dictionaries[l].add(w))
  const saved = store.get('game')
  const game = new Game(dictionaries, saved?.room === room ? saved.state : undefined)
  for (const p of Object.values(game.state.players)) p.connected = !!p.bot // the others, once they come back

  const link = `${location.origin}${location.pathname}#join=${net.roomCode}`
  const qr = qrcode(0, 'M'); qr.addData(link); qr.make()
  const qrSvg = qr.createSvgTag({cellSize: 4, margin: 2, scalable: true}) // from the library, of our own link
  const routes = new Map() // id -> how it is connected
  let ownWord = '', ownProblem = null

  const sendView = id => net.send({type: 'view', view: game.viewFor(id, Date.now())}, id, {latest: true}).catch(() => {})
  const people = () => Object.entries(game.state.players).filter(([, p]) => p.connected && !p.bot).map(([id]) => id)
  const sendAll = () => people().forEach(sendView)
  const changed = () => { store.set('game', {room, state: game.state}); render(); sendAll() }
  const act = fn => () => { fn(); changed() }

  net.on.message = (data, id) => {
    const now = Date.now()
    if (data?.type === 'register') { game.register(id, data.name); measure(id) }
    else if (!game.state.players[id]) return
    else if (data?.type === 'submit' || data?.type === 'appeal') {
      const verdict = data.type === 'submit' ? game.submit(id, data, now) : game.appeal(id, data, now)
      net.send({type: 'verdict', verdict}, id).catch(() => {})
      if (verdict.refused) return store.set('game', {room, state: game.state})
    } else return
    changed()
  }
  net.on.leave = id => { game.disconnect(id); changed() }
  net.on.way = id => measure(id)

  async function measure(id) {
    try { routes.set(id, {ms: await net.ping(id), way: net.way(id)}) } catch { routes.delete(id) }
    render()
  }

  // The screen

  const parts = Object.fromEntries(['head', 'join', 'teams', 'stage', 'actions', 'links'].map(n => [n, h('section', {class: n})]))
  const time = h('div', {class: 'time', role: 'timer'})
  const lanes = [new Lane(0), new Lane(1)], counts = [0, 1].map(() => h('p', {class: 'count'}))
  let was = null, ticked = null // the phase shown before, and the second that ticked last
  main.replaceChildren(...Object.values(parts))
  main.className = 'host'

  function start() {
    if (ownWord.trim()) {
      const {word, problem} = game.checkBigWord(ownWord)
      if (problem && !(problem === 'few' && ownProblem === 'few')) { ownProblem = problem; return render() }
      game.start(Date.now(), word)
    } else game.start(Date.now())
    ownWord = ''; ownProblem = null
    changed()
  }

  const joinBox = () => {
    const box = h('div', {id: 'qr'}); box.innerHTML = qrSvg
    const copy = h('button', {class: 'quiet', onclick: async () => {
      await navigator.clipboard.writeText(link).catch(() => {}); copy.textContent = t.copied
    }}, t.copy)
    return [box, h('p', {class: 'link'}, h('a', {id: 'link', href: link, target: '_blank', rel: 'noopener'}, link)), copy]
  }
  const chip = (p, phase) => h('button', {
    class: `chip ${p.connected ? '' : 'away'}`, 'data-id': p.id, disabled: p.team !== null && !['lobby', 'results'].includes(phase),
    onclick: act(() => game.move(p.id)),
  }, p.bot ? icon('bot') : null, p.name, p.bot ? h('small', {}, ` ${t.levels[p.bot]}`) : p.connected ? null : h('small', {}, ` ${t.left}`))
  const addBot = (team, level) => act(() => {
    const names = Object.values(game.state.players).map(p => p.name), free = t.bots.filter(n => !names.includes(n))
    game.addBot(team, level, free[Math.floor(Math.random() * free.length)] ?? t.bots[0])
  })
  const botButtons = (team, players) => h('div', {class: 'add-bot'}, h('small', {}, icon('bot'), `${t.addBot}:`), Object.keys(LEVELS).map(level => h('button', {
    class: 'quiet', 'data-bot': `${team} ${level}`, disabled: players.filter(p => p.bot && p.team === team).length >= MOST_BOTS, onclick: addBot(team, level),
  }, `+ ${t.levels[level]}`)))
  const winner = ([a, b]) => h('p', {class: 'winner'}, a >= b && crest(0), a === b ? t.draw : t.win(t.teams[a > b ? 0 : 1]), a <= b && crest(1))
  const settings = view => {
    const select = (label, id, value, options, set) => h('label', {}, label, h('select', {id, onchange: e => { set(e.target.value); ownProblem = null; changed() }},
      options.map(([v, text]) => h('option', {value: v, selected: String(v) === String(value)}, text))))
    return h('div', {class: 'settings'},
      view.phase === 'lobby' && select(t.wordsLang, 'words-language', view.language, [['ru', 'Русский'], ['en', 'English']], v => game.setLanguage(v)),
      select(t.minutes, 'minutes', view.minutes, [1, 2, 3, 4, 5, 7, 10].map(n => [n, n]), v => game.setMinutes(Number(v))),
      h('label', {}, t.own, h('input', {id: 'own', value: ownWord, placeholder: t.ownHint, maxlength: 20, autocomplete: 'off', oninput: e => {
        ownWord = e.target.value
        if (ownProblem) { ownProblem = null; paintProblem() }
      }}), problemText))
  }
  const problemText = h('small', {class: 'bad', role: 'alert'})
  const paintProblem = () => { problemText.textContent = ownProblem ? t.ownProblem[ownProblem] : '' }

  const claimList = (view, team) => h('div', {class: `team t${team}`},
    h('h2', {}, crest(team), t.teams[team], view.phase === 'results' && h('b', {class: 'got'}, t.plus(view.round.points[team]))),
    h('ul', {class: 'claims'}, [...view.round.claims].filter(c => c.team === team)
      .sort((a, b) => (b.status === 'appealed') - (a.status === 'appealed') || b.word.length - a.word.length)
      .map(c => h('li', {class: c.status}, view.phase === 'review' && c.status !== 'appealed'
        ? h('button', {class: 'word', onclick: act(() => game.judge(c.word, c.status === 'rejected'))}, c.word) : h('span', {class: 'word'}, c.word),
        h('small', {}, c.name), c.status === 'appealed'
          ? h('span', {class: 'judge'}, h('button', {onclick: act(() => game.judge(c.word, true))}, t.accept), h('button', {class: 'quiet', onclick: act(() => game.judge(c.word, false))}, t.reject))
          : h('b', {}, c.status === 'accepted' ? t.plus(c.points) : '0')))))

  let onlineAt = Date.now()
  function checkServers() {
    if (net.online()) onlineAt = Date.now()
    status(Date.now() - onlineAt < PATIENCE ? '' : t.offline, 'bad')
  }

  function render() {
    const view = game.hostView(Date.now()), {phase, round, players, scores} = view
    main.dataset.phase = phase
    const servers = net.servers()
    checkServers()

    if (phase === 'round') for (const team of [0, 1]) {
      counts[team].textContent = t.words(round.counts[team])
      lanes[team].show(round.key, round.claims, was === null) // after a reload, all at once
    }
    if (was && was !== phase) play({round: 'start', review: 'end', results: 'results'}[phase] ?? 'tick')
    was = phase
    paint(parts.head, [lang, phase, round?.number, scores, muted], () => [
      h('h1', phase === 'lobby' ? {class: 'title'} : {}, phase === 'lobby' ? [icon('tree'), t.title] : phase === 'round' ? t.round(round.number) : phase === 'review' ? t.review : t.results),
      phase === 'round' ? time : null,
      h('button', {class: 'quiet sound', 'aria-label': t.sound, title: t.sound, 'aria-pressed': String(!muted), onclick: () => { setMuted(!muted); render() }}, icon(muted ? 'mute' : 'sound')),
      h('div', {class: 'scores', 'aria-label': t.total}, h('b', {class: 't0'}, String(scores[0])), ' : ', h('b', {class: 't1'}, String(scores[1]))),
    ])
    paint(parts.join, [lang, phase === 'lobby', phase], () => phase === 'lobby' ? [h('h2', {}, t.scan), ...joinBox()] : h('details', {}, h('summary', {}, t.late), ...joinBox()))
    const waiting = players.filter(p => p.team === null)
    paint(parts.teams, [lang, phase, players], () => ['review'].includes(phase) ? null : [
      ...[0, 1].map(team => h('div', {class: `team t${team}`}, h('h2', {}, crest(team), t.teams[team]),
        phase === 'round' && counts[team],
        h('div', {class: 'chips'}, players.filter(p => p.team === team).map(p => h('span', {}, chip(p, phase),
          phase === 'lobby' && (p.bot || !p.connected) && h('button', {class: 'quiet x', 'aria-label': t.remove(p.name), onclick: act(() => game.remove(p.id))}, '×')))),
        phase === 'round' && lanes[team].el,
        phase === 'lobby' && botButtons(team, players))),
      waiting.length > 0 && h('div', {class: 'waiting'}, h('p', {}, t.waiting), waiting.map(p => chip(p, phase))),
      phase === 'lobby' && h('p', {class: 'hint'}, players.length ? t.moveHint : t.nobody),
    ])
    paint(parts.stage, [lang, phase, view.language, view.minutes, round && {...round, left: 0, counts: 0, claims: phase === 'round' ? 0 : round.claims}], () =>
      phase === 'lobby' ? settings(view)
      : phase === 'round' ? tiles(round.bigWord)
      : phase === 'review' ? [tiles(round.bigWord), h('p', {class: 'hint'}, game.pending() ? t.pending(game.pending()) : t.reviewHint), h('div', {class: 'two'}, [0, 1].map(team => claimList(view, team)))]
      : [tiles(round.bigWord), winner(round.points),
        h('div', {class: 'two'}, [0, 1].map(team => claimList(view, team))),
        round.missed.length > 0 && h('div', {class: 'missed'}, h('h2', {}, icon('gift'), t.missed), h('p', {}, round.missed.join(', ')), h('small', {}, t.possible(round.possible))), settings(view)])
    const ready = players.some(p => p.connected) // bots alone may play too
    paint(parts.actions, [lang, phase, ready, game.pending(), players.length > 1], () =>
      phase === 'lobby' ? [h('button', {class: 'main', id: 'start', disabled: !ready, onclick: start}, icon('gift'), t.start), h('button', {disabled: players.length < 2, onclick: act(() => game.shuffle())}, t.shuffle)]
      : phase === 'round' ? [sureButton(t.skip, t.skipSure, act(() => game.skip(Date.now()))), sureButton(t.end, t.endSure, act(() => game.end()))]
      : phase === 'review' ? h('button', {class: 'main', id: 'count', disabled: game.pending() > 0, onclick: () => {
        const l = game.state.language
        for (const w of game.confirm()) { learned[l].push(w); dictionaries[l].add(w) }
        store.set('learned', learned); changed()
      }}, t.count)
      : [h('button', {class: 'main', id: 'start', disabled: !ready, onclick: start}, icon('gift'), t.next), h('button', {onclick: act(() => game.toLobby())}, t.change), sureButton(t.restart, t.restartSure, act(() => game.restart()))])
    paint(parts.links, [lang, phase, servers, players, [...routes]], () => phase !== 'lobby' ? null : [h('details', {open: parts.links.querySelector('details')?.open}, h('summary', {}, t.connection), h('p', {}, t.servers(servers)),
      h('ul', {}, players.filter(p => p.connected && routes.has(p.id)).map(p => h('li', {}, `${p.name}: ${t.way(t.ways[routes.get(p.id).way], routes.get(p.id).ms)}`)))),
      sureButton(t.newRoom, t.newRoomSure, () => { store.set('room', newRoomName()); location.reload() })])
    paintProblem()
    paintTime()
  }
  function paintTime() {
    if (game.state.phase !== 'round') return
    const left = Math.max(0, game.state.round.endsAt - Date.now())
    const second = Math.ceil(left / 1000)
    if (second <= 10 && second > 0 && second !== ticked) { ticked = second; play('tick') }
    time.textContent = clock(left); time.classList.toggle('soon', left < 15000)
  }

  setInterval(() => { if (game.tick(Date.now()) || playBots(game, Date.now())) changed(); else paintTime(); checkServers() }, 250)
  setInterval(sendAll, 5000) // also tells the players that the host is there
  setInterval(() => { if (game.state.phase === 'lobby') people().forEach(measure); render() }, 5000)
  stayAwake()
  allowSound()
  render()
  net.start()
  return render
}
