// The match of several phones on the PC: who joins, the match itself, and its broadcast
import * as T from 'three'
import qrcode from 'qrcode-generator'
import {join, newRoomName} from 'connection'
import {h, paint, sureButton, stayAwake, theOnlyTab} from 'shared/ui.js'
import {Play, FIELD, FIELDS} from './play.js'
import {Match, LEVELS} from './match.js'
import {Room, PLACES, inPlay, slotOf} from './room.js'
import {told} from './remote.js'
import {Director} from './tv.js'
import {pose, poseKeeper} from './characters.js'
import {t, lang, store} from './i18n.js'
import {sounds, muted, mute} from './sound.js'
import {APP} from './link.js'

const SILENT = 3000, EVERY = 50, PATIENCE = 10000 // ms: a phone that says nothing for so long has a bot for a while; between two states; without any server before it is called a problem
const numbers = (list, n) => Array.isArray(list) && list.length === n && list.every(x => typeof x === 'number' && Number.isFinite(x))
/** look: what there is to draw with: {world, camera, teams, keepers, names, keeperNames}; speeds: those of the match; field: {name(), change(name) or null}: what is played on, and how to choose another; wanted: whether this screen is still open; show: the look at the footballers, instead */
export async function startHost(main, {look, speeds, half, field, wanted, show}) {
  const {world, camera, teams, keepers} = look, saved = store.get('group'), name = saved?.name ?? newRoomName(); main.className = 'host'
  main.replaceChildren(h('p', {class: 'wait'}, t.connecting)); await theOnlyTab('football-host', () => main.replaceChildren(h('div', {class: 'wait'}, h('p', {class: 'bad'}, t.twoTabs)))); if (!wanted()) return null
  const net = await join({app: APP, room: name, isHost: true}), room = new Room(saved?.people), phones = new Map() // id -> {at: when it moved last, sent, got: its clock and ours, heard: its last hit}
  const link = `${location.origin}${location.pathname}#join=${net.roomCode}`, qr = qrcode(0, 'M'); qr.addData(link); qr.make(); const picture = qr.createSvgTag({cellSize: 4, margin: 2, scalable: true}) // from the library, of our own link
  let play = null, match = null, director = null, round = saved?.round ?? 0, sheet = false, said = {text: '', at: -9}, now = performance.now(), sentAt = 0, rest = 0, stopped = false, onlineAt = now, shown = -1
  const level = () => { const n = store.get('level'); return LEVELS[n] ? n : 'medium' }, size = () => FIELD.team, names = () => room.names(look.names.flatMap(list => list.slice(0, size())).map(n => t.names[n] ?? n), size())
  const phone = id => { if (!phones.has(id)) phones.set(id, {at: 0, got: null, heard: 0}); return phones.get(id) }
  const idOf = o => room.slots[slotOf(play.all.indexOf(o), size())], nameOf = o => names()[play.all.indexOf(o)], slot = o => o ? play.all.indexOf(o) : null, say = text => { said = {text, at: now} }

  // The phones
  const send = (id, data, options) => net.send(data, id, options).catch(() => {}), here = () => Object.keys(room.people).filter(id => room.people[id].here)
  const view = id => ({type: 'room', round: match ? round : null, field: field.name(), slot: room.slot(id), names: names(), people: room.slots.map(x => x && {here: room.people[x].here, back: room.people[x].back})})
  const tell = data => here().forEach(id => send(id, data)), changed = () => { store.set('group', {name, round, people: room.people}); apply(); render(); for (const id of here()) send(id, view(id)) }
  net.on.message = (data, id) => {
    if (data?.type === 'hello') { room.join(id, data.name); Object.assign(phone(id), {at: now, heard: 0}); return changed() }
    const p = room.people[id]; if (!p) return; const f = phone(id), i = inPlay(room.slot(id), size()), o = play && i !== null ? play.all[i] : null
    if (data?.type === 'choose' && !match) { room.choose(id, data.team); return changed() }
    if (data?.type === 'bye') { room.remove(id); return changed() }
    if (data?.type === 'move' && numbers(data.p, 5) && data.round === round) { f.at = now; f.got = [data.t, performance.now()]; if (!p.here) { p.here = true; changed() } if (o?.person) play.moved(o, data.n, data.p); return }
    if (!o?.person || sheet || match.paused) return void (data?.type === 'kick' && (f.heard = data.n))
    if (data?.type === 'tackle' && Number.isFinite(data.yaw)) play.tackle(o, data.yaw, 1)
    if (data?.type === 'kick') { f.heard = data.n; if (numbers(data.ball, 7) && (data.curl === null || numbers(data.curl, 3)) && numbers([data.x, data.power], 2)) play.launched(o, data) }
  }
  net.on.leave = id => { room.leave(id); changed() }
  /** Everybody who is there plays in their place, and bots in the others */
  function apply() {
    if (!play) return
    room.slots.forEach((id, i) => { const p = room.people[id], person = Boolean(p?.here) && now - phone(id).at < SILENT, k = inPlay(i, size()), o = play.all[k]; if (o.person !== person) play.seat(k, person); o.back = person && p.back })
  }

  // The match
  const middle = () => ({pan: -play.ball.z / FIELD.z * 0.8, near: 0.9}), others = who => id => id !== idOf(who)
  const event = (data, to = () => true) => here().filter(to).forEach(id => send(id, {type: 'event', ...data}))
  function begin() {
    round += 1; const missed = past => { director.missed(play.ball.z < 0 ? 0 : 1, past && !match.paused && match.phase !== 'penalties') }
    const on = Object.fromEntries(['post', 'bounce', 'net'].map(n => [n, x => sounds[n](middle(), x)]))
    play = new Play({...on, save: () => { sounds.save(middle()); missed(false) }, wide: () => { sounds.wide(middle()); missed(true) }, restart: () => sounds.restart(), clash: () => { sounds.tackle(middle()); event({kind: 'clash'}) },
      kick: (p, speed, who) => { director?.tape.hit(play); sounds.kick(middle(), p); event({kind: 'kick', power: p}, others(who)) }, pass: who => { director?.tape.hit(play); sounds.pass(middle()); event({kind: 'pass'}, others(who)) }, goal: () => sounds.goal(), conceded: () => sounds.goal(),
      tackle: ({who, from}) => { sounds.tackle(middle()); event({kind: 'tackle', who: slot(who), from: slot(from)}) },
      foul: ({penalty, who, from}) => { sounds.tackle(middle()); sounds.restart(); say(t.foulOf(nameOf(who), penalty)); event({kind: 'foul', penalty, who: slot(who), from: slot(from)}) },
    }, Math.random, {...speeds(), ...LEVELS[level()]}).crowd(); play.joy = 5.5; for (const id of here()) phone(id).at = now
    match = null; room.slots.forEach((id, i) => { if (id && room.people[id].here) { const k = inPlay(i, size()); play.seat(k, true); play.all[k].back = room.people[id].back } })
    match = new Match(play, {half: half(), on: {
      phase(to) { to === 'second' ? sounds.restart() : sounds.end(); if (to === 'second') say(t.secondHalf); if (to === 'penalties') say(t.penalties); if (to === 'over' && match.winner) sounds.goal(); render() },
      kick(who) { sounds.restart(); say(t.penaltyFor(t.teams[who === 'us' ? 0 : 1])) }, missed(who) { event({kind: 'missed', team: who === 'us' ? 0 : 1}) },
    }}); director = new Director(); sheet = false; rest = 0; sounds.restart(); changed()
  }
  /** Back to the teams */
  function lobby() { play = match = director = null; sheet = false; changed() }
  function states() {
    sentAt = now; const s = play.state(), m = told(match, sheet)
    for (const id of here()) { const f = phone(id); if (room.slot(id) !== null) send(id, {type: 'state', round, me: inPlay(room.slot(id), size()), s, m, at: performance.now(), sent: f.got?.[0] ?? null, held: f.got ? performance.now() - f.got[1] : 0, heard: f.heard}, {latest: true}) }
  }

  // The screen
  const parts = {score: h('div', {class: 'board'}), call: h('p', {class: 'call', role: 'status', hidden: true}), who: h('p', {class: 'caption', hidden: true}), replay: h('p', {class: 'replay', hidden: true}), big: h('p', {class: 'big', hidden: true}), panel: h('div', {class: 'lobby'}), gear: h('button', {class: 'gear', id: 'settings', 'aria-label': t.pause, onclick: () => { sheet = !sheet; render() }}, '⚙'), problem: h('p', {class: 'offline bad', role: 'alert', hidden: true})}
  main.replaceChildren(...Object.values(parts))
  const act = fn => () => { fn(); changed() }, button = (text, onclick, props) => h('button', {onclick, ...props}, text)
  const joinBox = () => { const box = h('div', {id: 'qr'}); box.innerHTML = picture; const copy = button(t.copyLink, async () => { copy.textContent = await navigator.clipboard.writeText(link).then(() => t.copied, () => t.failed) }, {class: 'quiet'}); return h('div', {class: 'join'}, h('h2', {}, t.scan), box, h('p', {class: 'link'}, h('a', {id: 'link', href: link, target: '_blank', rel: 'noopener'}, link)), copy) }
  const person = (id, p) => h('li', {class: p.here ? '' : 'away', 'data-id': id}, match ? h('b', {class: 'name'}, p.name) : button(p.name, act(() => room.choose(id, 1 - p.team)), {class: 'name', title: t.hint}),
    button(t.roles[p.back ? 1 : 0], act(() => room.role(id)), {class: `role ${p.back ? 'back' : ''}`}), !p.here && h('small', {}, t.left), !p.here && button('×', act(() => { room.remove(id); phones.delete(id) }), {class: 'quiet x', 'aria-label': t.remove(p.name)}))
  const team = side => { const list = room.team(side).sort((a, b) => a.place - b.place), all = names(), ids = room.slots
    return h('div', {class: `team t${side}`}, h('h2', {}, t.teams[side]), h('ul', {}, list.map(p => person(p.id, p)), [0, 1, 2, 3].filter(i => !ids[side * PLACES + i]).map(i => h('li', {class: 'bot'}, h('span', {class: 'name'}, all[side * size() + i]), h('small', {}, t.bot)))), room.needsDefender(side) && h('p', {class: 'advice'}, t.advice)) }
  const levels = () => h('div', {class: 'levels', role: 'group'}, h('span', {}, t.botLevel), Object.keys(LEVELS).map(n => button(t.levels[n], () => { store.set('level', n); if (play) Object.assign(play.speeds, LEVELS[n]); render() }, {id: `level-${n}`, 'aria-pressed': String(level() === n)})))
  /** Only in the developer mode */
  const fields = () => field.change && h('div', {class: 'levels', role: 'group'}, h('span', {}, t.field), Object.keys(FIELDS).map(n => button(t.fields[n], act(() => { if (n !== field.name()) field.change(n) }), {id: `field-${n}`, 'aria-pressed': String(field.name() === n)})))
  const sound = () => button(`${t.sound}: ${muted() ? t.off : t.on}`, () => { mute(!muted()); render() }, {class: 'quiet', id: 'sound'})
  const n = list => list.filter(Boolean).length, clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, computer = () => [0, 1].some(side => !room.team(side).some(p => p.here))
  function render() {
    const phase = match?.phase ?? 'lobby', open = !match || sheet || match.between; main.dataset.phase = phase; main.dataset.open = open; parts.score.hidden = parts.gear.hidden = !match; parts.panel.hidden = !open
    if (match) { const {us, them} = match.score, time = phase === 'penalties' ? `${t.penaltyScore} ${n(match.kicks.us)} : ${n(match.kicks.them)}` : match.between ? '' : `${t.halves[phase === 'first' ? 0 : 1]} ${clock(Math.ceil(match.left))}`; paint(parts.score, [lang, us, them, time], () => [h('b', {class: 't0'}, t.teams[0]), h('strong', {id: 'goals'}, `${us} : ${them}`), h('b', {class: 't1'}, t.teams[1]), time && h('span', {class: 'clock', id: 'clock'}, time)]) }
    paint(parts.panel, [lang, phase, field.name(), sheet, room.people, level(), muted(), match?.phase === 'rest' && Math.ceil(match.left), match?.score], () => {
      if (!open) return null; const both = h('div', {class: 'teams'}, team(0), team(1)), waiting = Object.values(room.people).filter(p => p.team === null && p.here), full = waiting.length > 0 && h('p', {class: 'hint'}, t.waiting(waiting.map(p => p.name).join(', ')))
      if (phase === 'lobby') return h('div', {class: 'card first'}, joinBox(), h('div', {class: 'side'}, h('h1', {}, t.title), both, full, h('p', {class: 'hint'}, here().length ? t.hint : t.nobody), computer() && levels(), fields(), h('p', {class: 'care'}, t.space), h('div', {class: 'actions'}, button(t.begin, begin, {class: 'main', id: 'begin'}), sound()), h('div', {class: 'actions small'}, button(t.show, show, {class: 'quiet', id: 'show'}))))
      const {winner, score, kicks} = match, text = sheet && !match.between ? t.paused : phase === 'rest' ? t.halfTime : winner ? t.winner[winner === 'us' ? 0 : 1] : t.drawn
      return h('div', {class: 'card', id: phase === 'rest' ? 'rest' : phase === 'over' ? 'over' : 'paused'}, h('h2', {}, text), h('p', {class: 'result'}, `${score.us} : ${score.them}`), kicks.us.length > 0 && h('p', {class: 'count'}, `${t.penaltyScore} ${n(kicks.us)} : ${n(kicks.them)}`), phase === 'rest' && !sheet && h('p', {class: 'count'}, t.restLeft(Math.ceil(match.left))), both, h('p', {class: 'hint'}, t.roleHint), computer() && levels(),
        h('div', {class: 'actions'}, phase === 'over' ? button(t.again, begin, {class: 'main', id: 'again'}) : phase === 'rest' && !sheet ? button(t.goOn, () => match.goOn(), {class: 'main', id: 'go-on'}) : button(t.resume, () => { sheet = false; render() }, {class: 'main', id: 'resume'}), phase === 'over' ? button(t.change, lobby, {id: 'change'}) : sureButton(t.endMatch, t.endSure, lobby), sound()),
        h('details', {}, h('summary', {}, t.late), joinBox()))
    })
  }

  // Every frame
  const eye = new T.Vector3(), Y = new T.Vector3(0, 1, 0), text = (el, s) => { if (el.textContent !== s) el.textContent = s }
  function models(s, dt) {
    const again = director.again, shown = again ?? play, stopped = play.stopped && !again // in a replay everybody is where they were
    const cheer = team => match && !again && (match.phase === 'over' ? match.winner === (team ? 'them' : 'us') : play.stopped && play.celebrating === !team) ? 1 : 0, all = names(), {ball: b} = shown, near = o => Math.min(1, Math.max(0.22, Math.hypot(camera.position.x - o.x, camera.position.z - o.z) / 14)) // no larger in a close-up
    shown.all.forEach((o, i) => { const n = size(), side = i < n ? 0 : 1, made = teams[side][i % n]; pose(made, o, {t: s, kick: again ? o.kick : play.kicks(o), cheer: cheer(side)}); made.rename(all[i], (o.person ? 1.7 : 0.9) * (n > 4 ? 1.5 : 1) * near(o)) })
    ;[[shown.guard, 0], [shown.keeper, 1]].forEach(([k, side]) => { poseKeeper(keepers[side], k, b, {t: s, stopped, cheer: cheer(side)}); keepers[side].rename(t.names[look.keeperNames[side]] ?? look.keeperNames[side], 0.9 * near(k)) })
    world.ball.position.set(b.x, b.y, b.z); const roll = Math.hypot(b.vx, b.vz) * dt / 0.2 * (again ? 0.45 : 1); if (roll > 1e-4 && !sheet) world.ball.rotateOnWorldAxis(eye.set(b.vz, 0, -b.vx).normalize(), roll); if (b.spin && !sheet) world.ball.rotateOnWorldAxis(Y, -b.spin * 22 * dt)
  }
  const idle = {x: 0, y: -1, z: 0, vx: 0, vy: 0, vz: 0, spin: 0}
  function frame(time, dt, pixels) {
    now = performance.now(); const s = now / 1000, still = !match || sheet; if (net.online()) onlineAt = now; parts.problem.hidden = now - onlineAt < PATIENCE; text(parts.problem, t.offline)
    if (match && !still) { apply(); for (rest += dt; rest > 1 / 120; rest -= 1 / 120) match.tick(1 / 120); director.tick(dt, play, match) }
    if (match && now - sentAt >= EVERY) states()
    let shot, moods = null
    if (match) { models(s, dt); shot = director.shot; moods = director.moods(play, match); const b = director.again?.ball ?? play.ball; world.tail(s, still ? idle : b, pixels); world.light({x: b.x * (FIELD.team > 4 ? 0.8 : 0.4), z: director.kind === 'player' ? director.who.z : b.z * (FIELD.team > 4 ? 0.95 : 0.8)}) }
    else { // the teams wait in the middle, and the camera goes around them
      const all = names(), a = s * 0.12; teams.forEach((list, side) => list.forEach((made, i) => { made.root.visible = i < PLACES; made.root.position.set((side ? 1 : -1) * 1.1 + (side ? 1 : -1) * (i % 2) * 1.1, 0, (i - 1.5) * 1.2); made.root.rotation.y = side ? -Math.PI / 2 + 0.6 : Math.PI / 2 - 0.6; const p = room.people[room.slots[side * PLACES + i]]; made.rename(all[side * size() + i] ?? '', 1); made.animate({t: s + i, cheer: p?.here ? 0.5 : 0}) })); for (const k of keepers) k.root.visible = false; world.ball.position.set(0, 0.2, 0); world.tail(s, idle, pixels); world.light({x: 0, z: 0}); shot = {eye: {x: Math.sin(a) * 9, y: 3.2, z: Math.cos(a) * 9}, to: {x: 0, y: 0.9, z: 0}, fov: 42}
    }
    const wide = innerWidth / innerHeight, fov = wide >= 1.7 ? shot.fov : Math.min(100, 2 * Math.atan(Math.tan(shot.fov * Math.PI / 360) * 1.7 / wide) * 180 / Math.PI) // as wide on every screen
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix() } camera.up.set(0, 1, 0); camera.position.set(shot.eye.x, shot.eye.y, shot.eye.z); camera.lookAt(shot.to.x, shot.to.y, shot.to.z)
    world.path(null); world.circle(s, null, false); if (match) { overlay(); if (Math.ceil(match.left) !== shown || match.phase !== main.dataset.phase || play.stopped !== stopped) { shown = Math.ceil(match.left); stopped = play.stopped; render() } }
    return moods
  }
  function overlay() {
    const goal = play.stopped && match.phase !== 'over', person = director.kind === 'player' && !sheet && !match.between ? director.who : null; parts.big.hidden = !goal || director.kind !== 'main'; text(parts.big, t.goal)
    parts.replay.hidden = director.kind !== 'replay' || sheet; text(parts.replay, t.replay); parts.call.hidden = goal || sheet || match.between || now - said.at > 2500; text(parts.call, said.text); parts.who.hidden = !person; if (person) { text(parts.who, `${goal && person === play.scorer ? '⚽ ' : ''}${nameOf(person)}`); parts.who.className = `caption t${person.end > 0 ? 0 : 1}` }
  }
  const timers = [setInterval(() => { for (const id of here()) send(id, view(id)) }, 3000)]
  world.build({deer: false, fans: true}); world.shadows(19); stayAwake(); render(); net.start()
  return {frame, render, thrill: () => match && !sheet ? 0.35 + (Director.hot(play.ball) ? 0.35 : 0) : 0.2, stop() { timers.forEach(clearInterval); net.leave() }, room, begin, lobby, link, net, get play() { return play }, get match() { return match }, get director() { return director }, get sheet() { return sheet }}
}
