// A phone in a match of several: its link to the PC
import {join} from 'connection'
import {Clock, RemoteMatch} from './remote.js'

export const APP = 'maxim-ge.github.io/sofarama/football/2' // the number changes with the messages of the game
const EVERY = 50 // ms, between two words about where the player is

/** on: room(view): who plays where; match(): a new one has begun, or this phone has another place; lobby(): it is over, and the teams are chosen again; state(): connected, or not; event(e): what happened to somebody. field(name): the PC plays on it; play(): makes a Play, and events of a match */
export async function connect(roomCode, name, {on, play: makePlay}) {
  const net = await join({app: APP, room: roomCode}), clock = new Clock()
  const link = {net, name, view: null, me: null, play: null, match: null, connected: false, since: performance.now(), get lag() { return clock.lag }, get way() { return net.way() },
    get team() { const {me} = this, slot = me ?? this.view?.slot; return slot === null || slot === undefined ? null : slot < (me === null ? 4 : this.play.all.length / 2) ? 0 : 1 }, nameOf: o => link.view?.names[o.id] ?? '',
    choose: team => send({type: 'choose', team}), leave: () => send({type: 'bye'}), move}
  const send = (data, options) => net.send(data, undefined, options).catch(() => {}); let round = null, sentAt = 0
  net.on.join = () => { link.connected = true; send({type: 'hello', name}); on.state() }
  net.on.leave = () => { link.connected = false; link.since = performance.now(); on.state() }
  net.on.way = () => on.state()
  net.on.message = data => {
    if (data?.type === 'room') { on.field(data.field); const was = link.view; link.view = data; if (data.round === null && link.match) { link.play = link.match = link.me = null; round = null; on.lobby() } else if (JSON.stringify(was) !== JSON.stringify(data)) on.room(data) }
    if (data?.type === 'event' && link.match) on.event(data)
    if (data?.type !== 'state' || !link.view || link.view.round !== data.round) return
    if (data.round !== round || data.me !== link.me) { round = data.round; link.me = data.me; const made = makePlay(); link.play = made.play; link.play.remote = x => { send(x); return x.type === 'kick' }; link.match = new RemoteMatch(link.play, made.on); follow(data); on.match() } else follow(data)
  }
  function follow(data) { const late = clock.hear(data, performance.now()); link.play.follow(data.s, {me: data.me, heard: data.heard, late}); link.match.hear(data.m, data.me < data.s.all.length / 2) }
  /** To call for every frame: tells the PC where the player is */
  function move(now = performance.now()) { if (!link.play || !link.connected || now - sentAt < EVERY) return; sentAt = now; send({type: 'move', round, n: link.play.player.placed, p: link.play.whereabouts(), t: performance.now()}, {latest: true}) }
  net.start(); return link
}
