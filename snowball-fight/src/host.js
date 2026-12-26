// The page on the PC: it runs the game, and is the shared screen.
import qrcode from 'qrcode-generator'
import {join, newRoomName} from 'connection'
import {crest, icon} from 'shared/scene.js'
import {Game, LEVELS, WAITS, usualWaits, checkedWaits} from './game.js'
import {createWorld, SIZES, STEP, W} from './world.js'
import {botThrow, rest} from './bots.js'
import {createField, panOf} from './field.js'
import {createAudio} from './audio.js'
import {createSound, CRIES} from './sound.js'
import {t, lang} from './i18n.js'
import {APP, store, h, paint, sureButton, stayAwake, theOnlyTab} from './ui.js'

const PATIENCE = 10000 // ms without any server before it is called a problem
const EARLY = 1 // s: how much too early a throw may come, as messages are late unevenly

export async function startHost(main, status) {
  const room = store.get('room') ?? newRoomName()
  store.set('room', room)
  await theOnlyTab('snowball-fight-host', () => status(t.twoTabs, 'bad'))
  const net = await join({app: APP, room, isHost: true}), saved = store.get('game')
  const game = new Game(saved?.room === room ? saved.state : undefined), {players} = game.state
  game.state.waits = usualWaits(); Object.assign(game.state.waits, checkedWaits(store.get('waits'))) // kept apart from the game, so also for a new room
  for (const p of Object.values(players)) Object.assign(p, {connected: false, awayAt: Date.now()}) // until they come back
  const audio = createAudio('pc'), world = createWorld()

  const link = `${location.origin}${location.pathname}#join=${net.roomCode}`
  const qr = qrcode(0, 'M'); qr.addData(link); qr.make()
  const qrSvg = qr.createSvgTag({cellSize: 4, margin: 2, scalable: true}) // from the library, of our own link
  const routes = new Map() // id -> how it is connected

  // The round: who may throw when. Time here is `clock`, in seconds, which stands still while the page is hidden
  let clock = 0, moving = false, owed = 0, overAt = null, stood = 0, lookAt = 0, chirpAt = 4
  let places = [[], []] // of each place: {ready: when it may throw, rolls: how long that takes, bot: when a bot throws}
  const seen = new Set(), hitAt = new Map()
  const nameAt = (side, index) => { const list = game.places[side]; return list[index] ? game.nameOf(list[index], side, index, t.bots) : '' }
  const field = createField(world, {
    names: nameAt, sound: audio.play,
    say: (kind, text) => kind === 'cry' ? t.cries[text] ?? text : kind === 'clash' ? t.clash : t.out(text),
    loaded: (side, i) => { const p = places[side][i]; return !p || game.state.phase !== 'round' ? 0 : 1 - (p.ready - clock) / p.rolls },
  })
  world.on.hit = (ball, other, speed) => { field.hit(ball); audio.play('snowball', ball.size, Math.min(1, speed / 18), panOf(ball.position.x), other.m) }
  world.on.clash = (a, b) => { const x = (a.position.x + b.position.x) / 2, y = (a.position.y + b.position.y) / 2; field.clash(x, y); audio.play('clash', panOf(x)) }
  world.on.broken = b => { field.broken(b); if (b.kind === 'block') audio.play('broken', b.m, panOf(b.position.x)) }
  world.on.struck = (p, force, by) => {
    const {id} = game.state.round?.places[p.side][p.index] ?? {}, key = `${p.side} ${p.index}`
    if (!id || clock - (hitAt.get(key) ?? -9) < 0.35 || (p.hp !== undefined && p.hp <= force)) return // one message for a shower of hits; the last one is told by `out`
    hitAt.set(key, clock); tell(id, {type: 'hit', strength: Math.min(1, force / 60), block: by.kind !== 'ball', out: p.hp === undefined})
  }
  world.on.out = p => { field.out(p); audio.play('out'); game.knockedOut(p.side); changed() }

  function build() {
    const size = game.state.round.places[0].length
    world.build(size)
    places = [0, 1].map(() => Array.from({length: size}, () => ({ready: clock + 1.5, rolls: 1.5, bot: clock + 2 + Math.random() * 4})))
    seen.clear(); moving = true; overAt = null; stood = 0; field.fresh(size)
  }
  function start() { game.start(); build(); audio.play('start'); changed() }
  function thrown(side, index, size) {
    const p = places[side][index]
    p.rolls = game.state.waits[size]; p.ready = Math.max(clock, p.ready) + p.rolls; moving = true
  }
  function playBots() {
    const now = Date.now()
    places.forEach((team, side) => team.forEach((p, i) => {
      if (clock < p.ready || !game.isPlayed(side, i, now)) { if (p.bot < p.ready) p.bot = p.ready + rest(game.state.levels[side]); return }
      if (clock < p.bot) return
      const size = botThrow(world, side, i, game.state.levels[side])
      if (size) { thrown(side, i, size); p.bot = p.ready + rest(game.state.levels[side]) }
    }))
  }
  /** A throw that has come from a player; checked, as anything from outside */
  function onThrow(id, {id: throwId, key, angle, power, size}) {
    const place = game.placeOf(id)
    if (typeof throwId !== 'string' || throwId.length > 60) return
    tell(id, {type: 'thrown', id: throwId})
    if (!place || key !== game.state.round.key || seen.has(throwId) || overAt !== null) return
    seen.add(throwId)
    const {side, index} = place
    if (!Number.isFinite(angle) || !Number.isFinite(power) || !Object.hasOwn(SIZES, size) || clock < places[side][index].ready - EARLY) return sendView(id)
    world.throwBall(side, index, Math.max(-0.15, Math.min(1.45, angle)), Math.max(0.15, Math.min(1, power)), size)
    thrown(side, index, size)
  }

  // The players

  const tell = (id, data, options) => net.send(data, id, options).catch(() => {})
  const people = () => Object.entries(game.state.players).filter(([, p]) => p.connected).map(([id]) => id)
  function sendView(id) {
    const place = game.placeOf(id), inRound = game.state.phase !== 'lobby' && places[0].length > 0
    const known = inRound ? {left: [world.left(0), world.left(1)], out: place ? !world.alive(place.side, place.index) : false, wait: place ? Math.max(0, places[place.side][place.index].ready - clock) : 0} : {}
    tell(id, {type: 'view', view: game.viewFor(id, t.bots, known)}, {latest: true})
  }
  const sendAll = () => people().forEach(sendView)
  const changed = () => { store.set('game', {room, state: game.state}); render(); sendAll() }
  const act = fn => () => { fn(); changed() }
  net.on.message = (data, id) => {
    if (data?.type === 'register') { game.register(id, data.name); measure(id); changed() }
    else if (data?.type === 'throw' && game.state.players[id]) onThrow(id, data)
  }
  net.on.leave = id => { game.disconnect(id, Date.now()); changed() }
  net.on.way = id => measure(id)
  async function measure(id) {
    try { routes.set(id, {ms: await net.ping(id), way: net.way(id)}) } catch { routes.delete(id) }
    render()
  }

  // The screen

  const parts = Object.fromEntries(['head', 'join', 'teams', 'stage', 'actions', 'links'].map(n => [n, h('section', {class: n})]))
  const dots = [0, 1].map(() => h('span', {class: 'dots'})), banner = h('p', {class: 'banner', role: 'status', hidden: true})
  main.replaceChildren(...Object.values(parts)); main.className = 'host'

  const joinBox = () => {
    const box = h('div', {id: 'qr'}); box.innerHTML = qrSvg
    const copy = h('button', {class: 'quiet', onclick: async () => { await navigator.clipboard.writeText(link).catch(() => {}); copy.textContent = t.copied }}, t.copy)
    return [box, h('p', {class: 'link'}, h('a', {id: 'link', href: link, target: '_blank', rel: 'noopener'}, link)), copy]
  }
  const chip = (id, p) => h('button', {class: `chip ${p.connected ? '' : 'away'}`, 'data-id': id, onclick: act(() => game.move(id))}, p.name, p.connected ? null : h('small', {}, ` ${t.left}`))
  const levels = side => h('div', {class: 'levels', role: 'group', 'aria-label': `${t.level}: ${t.teams[side]}`}, h('small', {}, icon('bot'), `${t.level}:`),
    LEVELS.map(level => h('button', {class: 'quiet', 'data-bot': `${side} ${level}`, 'aria-pressed': String(game.state.levels[side] === level), onclick: act(() => game.setLevel(side, level))}, t.levels[level])))
  const team = (side, list) => {
    const all = Object.entries(game.state.players), away = all.filter(([, p]) => p.team === side && !p.connected)
    return h('div', {class: `team t${side}`}, h('h2', {}, crest(side), t.teams[side]), h('div', {class: 'chips'},
      list.map((place, i) => place.id ? chip(place.id, game.state.players[place.id]) : h('span', {class: 'chip bot'}, icon('bot'), nameAt(side, i))),
      away.map(([id, p]) => h('span', {}, chip(id, p), h('button', {class: 'quiet x', 'aria-label': t.remove(p.name), onclick: act(() => game.remove(id))}, '×')))), levels(side))
  }

  const wait = size => {
    const {least, most, step} = WAITS[size], now = game.state.waits[size], to = by => ({class: 'quiet', disabled: now + by < least || now + by > most, onclick: act(() => { game.setWait(size, now + by); store.set('waits', game.state.waits) })})
    return h('div', {class: 'wait', role: 'group', 'aria-label': t.sizes[size], 'data-wait': size}, h('i', {class: `ball ${size}`}), t.sizes[size], h('button', {...to(-step), 'aria-label': t.less}, '−'), h('b', {}, t.seconds(now)), h('button', {...to(step), 'aria-label': t.more}, '+'))
  }

  let onlineAt = Date.now()
  function checkServers() {
    if (net.online()) onlineAt = Date.now()
    status(Date.now() - onlineAt < PATIENCE ? '' : t.offline, 'bad')
  }
  function render() {
    const {phase, scores, round, levels: botLevels, waits, players} = game.state, lobby = phase === 'lobby', servers = net.servers()
    main.dataset.phase = phase; checkServers()
    paint(parts.head, [lang, phase, round?.number, scores, audio.muted], () => [
      h('h1', lobby ? {class: 'title'} : {}, lobby ? [icon('tree'), t.title] : t.round(round.number)),
      h('button', {class: 'quiet sound', 'aria-label': t.sound, title: t.sound, 'aria-pressed': String(!audio.muted), onclick: () => { audio.toggle(); render() }}, icon(audio.muted ? 'mute' : 'sound')),
      h('div', {class: 'scores', 'aria-label': t.points, title: t.points}, h('b', {class: 't0'}, String(scores[0])), ' : ', h('b', {class: 't1'}, String(scores[1])))])
    paint(parts.join, [lang, lobby], () => lobby ? [h('h2', {}, t.scan), ...joinBox()] : h('details', {}, h('summary', {}, t.late), ...joinBox()))
    paint(parts.teams, [lang, lobby, players, botLevels, waits], () => {
      if (!lobby) return null
      const lineup = game.lineup(), waiting = Object.entries(players).filter(([, p]) => p.team === null)
      return [team(0, lineup[0]), team(1, lineup[1]), waiting.length > 0 && h('div', {class: 'waiting'}, h('p', {}, t.waiting), waiting.map(([id, p]) => chip(id, p))), h('p', {class: 'hint'}, Object.keys(players).length ? t.moveHint : t.nobody), h('div', {class: 'waits'}, h('span', {}, t.waits), Object.keys(WAITS).map(wait))]
    })
    paint(parts.stage, [lang, lobby], () => { field.el.setAttribute('aria-label', t.field); return lobby ? null : h('div', {class: 'screen'}, field.el, h('div', {class: 'bar'}, [0, 1].map(side => h('div', {class: `side t${side}`}, side ? [dots[1], t.teams[1]] : [t.teams[0], dots[0]]))), banner) })
    if (!lobby) for (const side of [0, 1]) dots[side].textContent = '●'.repeat(world.left(side)) + '○'.repeat(Math.max(0, round.places[0].length - world.left(side)))
    banner.hidden = phase !== 'results'
    if (phase === 'results') { const {winner, points} = round, text = `${winner === null ? t.draw : t.win(t.teams[winner])}  +${points[0]} : +${points[1]}`; if (banner.textContent !== text) banner.textContent = text }
    paint(parts.actions, [lang, phase], () => phase === 'round' ? sureButton(t.end, t.endSure, act(() => game.finish([world.left(0), world.left(1)])))
      : [h('button', {class: 'main', id: 'start', onclick: start}, icon('gift'), lobby ? t.start : t.next), lobby ? h('button', {id: 'shuffle', onclick: act(() => game.shuffle())}, t.shuffle)
        : [h('button', {id: 'change', onclick: act(() => game.toLobby())}, t.change), sureButton(t.restart, t.restartSure, act(() => game.restart()))]].flat())
    paint(parts.links, [lang, lobby, servers, players, [...routes]], () => !lobby ? null : [h('details', {open: parts.links.querySelector('details')?.open}, h('summary', {}, t.connection), h('p', {}, t.servers(servers)),
      h('ul', {}, Object.entries(players).filter(([id, p]) => p.connected && routes.has(id)).map(([id, p]) => h('li', {}, `${p.name}: ${t.way(t.ways[routes.get(id).way], routes.get(id).ms)}`)))),
      sureButton(t.newRoom, t.newRoomSure, () => { store.set('room', newRoomName()); location.reload() })])
  }

  // Every frame: the wind, the bots, the physics, the drawing, and the sounds that go on by themselves

  let last = performance.now()
  function frame(now) {
    requestAnimationFrame(frame)
    const dt = Math.min(50, now - last); last = now
    const {phase} = game.state
    if (phase === 'lobby') return
    clock += dt / 1000
    if (phase === 'round' && overAt === null) playBots()
    world.blow(dt / 1000)
    const drawn = moving
    if (moving) { // when all is calm, the fortresses stand still
      owed += dt; while (owed >= STEP) { owed -= STEP; world.step() }
      if (!world.balls.length && world.calm()) { world.freeze(); moving = false }
    }
    // A moment for the last two, who may knock each other out, and for the eye
    if (phase === 'round' && overAt === null && !(world.left(0) && world.left(1))) overAt = clock + 1.2
    if (phase === 'round' && overAt !== null && clock > overAt) { game.finish([world.left(0), world.left(1)]); audio.play('win'); changed() }
    field.frame(dt, drawn)
    audio.play('wind', world.wind)
    if (clock > chirpAt) { chirpAt = clock + 3 + Math.random() * 5; const bird = field.birds.find(b => !b.fall); if (bird) audio.play('chirp', panOf(bird.x)) }
    if (clock > lookAt) { lookAt = clock + 0.3; const standing = world.standing() * 100; if (stood - standing > 9) audio.play('collapse'); stood = standing }
  }

  // After a reload: the teams and the points are kept, and a round starts again
  if (game.state.phase === 'round') { game.again(); build() } else if (game.state.phase === 'results') game.toLobby()
  setInterval(sendAll, 5000) // also tells the players that the host is there
  setInterval(() => { if (game.state.phase === 'lobby') people().forEach(measure); render() }, 5000)
  setInterval(checkServers, 1000)
  stayAwake()
  render()
  requestAnimationFrame(frame)
  net.start()
  if (new URLSearchParams(location.search).has('test')) globalThis.test = {game, world, field, createSound, CRIES, places: () => places, W} // for the tests
  return render
}
