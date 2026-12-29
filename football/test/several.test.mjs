// Several people in one match: the room, and a PC with phones, linked by a delay instead of a network
import test from 'node:test'
import assert from 'node:assert/strict'
import {Play, FIELD, FIELDS, useField} from '../src/play.js'
import {Match} from '../src/match.js'
import {Room, inPlay, slotOf} from '../src/room.js'
import {Clock, RemoteMatch, told} from '../src/remote.js'
useField(FIELDS.futsal)

const lucky = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647, far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), T = 1 / 120
const SPEEDS = {weak: 5.5, strong: 27.8, scatter: 0, carry: 0.2, rear: 0.4, look: 0.35}

test('new ones go to the smaller team, eight at the most, and a place is kept for who comes back', () => {
  const r = new Room(); for (const n of 'abcdefgh') r.join(n, n.toUpperCase()); assert.deepEqual([r.team(0).map(p => p.name).join(''), r.team(1).map(p => p.name).join('')], ['ACEG', 'BDFH']); assert.deepEqual([r.slot('a'), r.slot('b'), r.slot('h')], [0, 4, 7])
  assert.equal(r.join('i', 'I').team, null); assert.equal(r.slot('i'), null); assert.ok(!r.choose('a', 1), 'the other team is full')
  r.leave('c'); assert.equal(r.slot('c'), 1); r.join('c', ''); assert.equal(r.slot('c'), 1); assert.equal(r.people.c.name, '?')
  r.remove('d'); assert.equal(r.slot('i'), 5, 'who waits gets the place'); const again = new Room(JSON.parse(JSON.stringify(r.people))); assert.equal(again.slot('h'), 7); assert.ok(!again.people.h.here)
  r.leave('b'); r.join('x', 'X'); assert.equal(r.slot('x'), 4, 'the place of one who went away, when there is no other')
})
test('teams, roles, and the names of the bots', () => {
  const r = new Room(); for (const n of 'ab') r.join(n, n); assert.ok(r.choose('b', 0)); assert.deepEqual([r.slot('a'), r.slot('b')], [0, 1]); assert.ok(!r.choose('b', 0) && !r.choose('nobody', 1) && !r.choose('b', 7))
  assert.deepEqual(r.names([...'01234567']), ['a', 'b', '2', '3', '4', '5', '6', '7']); r.join('c', 'c'); r.choose('c', 0); r.join('d', 'd'); r.choose('d', 0); assert.ok(r.needsDefender(0) && !r.needsDefender(1)); r.role('a'); assert.ok(!r.needsDefender(0))
})
test('the clock tells how old the news is, whatever the clocks say, and however long it waited', () => {
  const c = new Clock(); let old = 0; const ahead = 5e6; for (let now = 1000; now < 6000; now += 50) old = c.hear({at: now - 30 + ahead, sent: now - 80, held: 20}, now); assert.ok(Math.abs(old - 0.03) < 0.005, String(old)); assert.ok(Math.abs(c.lag - 60) < 2)
  old = c.hear({at: 6000 - 230 + ahead, sent: 5700, held: 20}, 6000); assert.ok(Math.abs(old - 0.23) < 0.02, String(old)); assert.equal(new Clock().hear({at: 5, sent: null, held: 0}, 9), 0)
})

/** A PC with phones: people is {place: what a person does, given the phone, as an input}; late: how long each message takes, in seconds; every: how often they are sent */
function network(people, {late = 0.05, every = 0.05, seed = 5, half = 120} = {}) {
  const log = [], pc = new Play({kick: (p, v, who) => log.push(['kick', who]), pass: who => log.push(['pass', who]), foul: x => log.push(['foul', x.who]), tackle: x => log.push(['tackle', x.who])}, lucky(seed), {...SPEEDS}).crowd(), match = new Match(pc, {half}), mail = []; let time = 0
  const post = (to, x) => mail.push([time + late, to, x]), all = Object.entries(people).map(([i, act]) => {
    const me = +i, play = new Play({}, lucky(seed + me + 1), {...SPEEDS}), phone = {me, act, play, match: new RemoteMatch(play), clock: new Clock(), echo: null, heard: 0, sent: 0, off: [], jumps: []}; pc.seat(me, true); play.remote = x => post(pc, [phone, x]); return phone
  })
  const step = () => {
    time += T; const now = time * 1000
    for (let i = mail.length - 1; i >= 0; i--) if (mail[i][0] <= time) { const [[, to, x]] = mail.splice(i, 1); to(x) }
    match.tick(T)
    if (Math.floor(time / every) !== Math.floor((time - T) / every)) for (const f of all) {
      const data = JSON.parse(JSON.stringify({s: pc.state(), m: told(match, false), at: now + 1e6, echo: f.echo, heard: f.heard}))
      mail.push([time + late, () => { const t = time * 1000, old = f.clock.hear({at: data.at, sent: data.echo?.[0] ?? null, held: data.echo ? data.at - data.echo[1] : 0}, t); f.play.follow(data.s, {me: f.me, heard: data.heard, late: old}); f.match.hear(data.m, f.me < FIELD.team) }])
      const sent = now, p = f.play.whereabouts(), n = f.play.player.placed; mail.push([time + late, () => { pc.moved(pc.all[f.me], n, p); f.echo = [sent, time * 1000 + 1e6] }])
    }
    for (const f of all) f.match.tick(T, f.act(f) ?? {})
  }
  const deliver = ([f, x]) => { const who = pc.all[f.me]; if (x.type === 'tackle') pc.tackle(who, x.yaw, 1); else { f.heard = x.n; f.taken = pc.launched(who, JSON.parse(JSON.stringify(x))) } }
  const run = (seconds, each) => { for (let i = 0; i < seconds * 120; i++) { step(); each?.() } }
  for (const f of all) f.play.remote = x => { mail.push([time + late, deliver, [f, x]]); return true }
  return {pc, match, phones: all, run, log, get time() { return time }}
}
/** Where a place of the PC is on a phone, which sees the field from its own end */
const seen = (f, o) => ({x: o.x * (f.me < FIELD.team ? 1 : -1), z: o.z * (f.me < FIELD.team ? 1 : -1)}), to = (p, x) => Math.atan2(p.x - x.x, p.z - x.z)

test('two phones, one of each team, see the same match as the PC, each from its own end', () => {
  for (const [late, every, limit] of [[0.03, 0.05, 0.5], [0.15, 0.25, 1.9]]) {
    const wander = f => ({run: 0.8, yaw: Math.sin(f.play.ball.x + f.play.player.z / 9) * 3}), w = network({0: wander, 5: wander}, {late, every}); w.run(2); const off = {player: [], bots: [], ball: []}
    w.run(40, () => { if (w.pc.set || w.pc.stopped) return
      for (const f of w.phones) { off.player.push(far(seen(f, w.pc.all[f.me]), f.play.player)); off.ball.push(far(seen(f, w.pc.ball), f.play.ball)); for (const o of f.play.bots) off.bots.push(far(seen(f, w.pc.all[o.id]), o)) } })
    const typical = list => list.sort((a, b) => a - b)[Math.floor(list.length * 0.9)], all = Object.fromEntries(Object.entries(off).map(([k, v]) => [k, +typical(v).toFixed(2)])); console.log(`a delay of ${late * 1000} ms, ${1 / every} times a second: 9 of 10 are nearer than`, JSON.stringify(all), 'm'); for (const v of Object.values(all)) assert.ok(v < limit, JSON.stringify(all))
    for (const f of w.phones) { assert.ok(f.play.mates.every(m => m.id < 4 === f.me < 4) && f.play.foes.every(m => m.id < 4 !== f.me < 4)); assert.equal(f.play.bots.filter(o => o.person).length, 1); assert.deepEqual([f.play.goals, f.play.against], f.me < 4 ? [w.pc.goals, w.pc.against] : [w.pc.against, w.pc.goals]); assert.ok(Math.abs(f.match.left - w.match.left) < 0.6) }
  }
})
/** Alone on the field, but for the goalkeepers */
const empty = w => { for (const [i, o] of w.pc.all.entries()) if (!o.person) o.plays = o.has = false; return w }

test('a person of either team runs to the ball, shoots at the goal ahead, and the PC counts it', () => {
  for (const me of [1, 6]) {
    const w = empty(network({[me]: f => { const p = f.play; if (f.done) return {}; if (p.hasBall && p.player.z < -11 && Math.abs(p.ball.z - p.player.z) > 1.2) { f.play.kick(0.7, to(p.player, {x: p.keeper.x > 0 ? -1.1 : 1.1, z: -20}), 0.02); f.done = true; f.own = {...p.ball}; f.at = w.time; return {} } return {run: 1, yaw: p.hasBall ? to(p.player, {x: 0, z: -20}) : to(p.player, p.ball)} }}))
    w.pc.keeper.plays = w.pc.guard.plays = false; w.run(12); const [f] = w.phones; assert.ok(f.done, 'has shot'); assert.ok(f.taken, 'the PC takes the shot'); assert.deepEqual([w.pc.goals, w.pc.against], me < 4 ? [1, 0] : [0, 1]); assert.equal(w.pc.scorer?.placed, w.pc.all[me].placed); assert.deepEqual([f.play.goals, f.play.against], [1, 0]); assert.ok(w.pc.toucher === w.pc.all[me])
  }
})
test('a pass from a phone comes to the person it was meant for', () => {
  for (const [me, mate] of [[0, 2], [4, 7]]) {
    let sent = false; const w = network({[me]: f => { const p = f.play, m = p.mates.find(o => o.id === mate); if (p.hasBall && !sent && m) { sent = p.kick(0.4, to(p.player, m)) } return {yaw: m ? to(p.player, sent ? p.ball : m) : 0} }, [mate]: f => ({yaw: to(f.play.player, f.play.ball)})}); empty(w)
    const m = me < 4 ? 1 : -1, put = (i, x, z) => { Object.assign(w.pc.all[i], {x: x * m, z: z * m, vx: 0, vz: 0}); w.pc.all[i].placed++ }; w.pc.halt(); put(me, 0, 5); put(mate, 4, -3); Object.assign(w.pc.ball, {x: 0, z: 3.4 * m, vx: 0, vz: 0})
    w.run(4); assert.ok(sent && w.phones[0].taken); assert.ok(w.pc.all[mate].has, `the ball is at ${w.pc.ball.x.toFixed(1)} ${w.pc.ball.z.toFixed(1)}`); assert.ok(w.phones[1].play.hasBall && !w.phones[0].play.hasBall)
  }
})
test('one person takes the ball from another in front of them, and from behind it is a foul, and a free kick', () => {
  for (const behind of [false, true]) {
    let tried = false; const w = network({0: () => ({yaw: 0}), 4: f => { const p = f.play, o = p.carrier; if (o && !tried && w.time > 1.5) { p.kick(0.5, to(p.player, o)); tried = true } return {yaw: o ? to(p.player, o) : 0} }}); empty(w); w.pc.halt()
    for (const [i, x, z] of [[0, 0, 0], behind ? [4, 0, 1.8] : [4, 1.9, -0.3]]) { const o = w.pc.all[i]; Object.assign(o, {x, z, vx: 0, vz: 0}); o.placed++ } Object.assign(w.pc.ball, {x: 0, z: -1.5, vx: 0, vz: 0}); w.run(1.4); assert.ok(w.pc.all[0].has); w.run(0.5); assert.ok(tried); assert.equal(w.log.at(-1)[0], behind ? 'foul' : 'tackle'); assert.equal(w.log.at(-1)[1], w.pc.all[4])
    if (behind) { assert.deepEqual([w.pc.set.kind, w.pc.set.to, w.pc.set.taker === w.pc.all[0]], ['free', 'us', true]); assert.ok(w.phones[0].play.taking && !w.phones[1].play.taking); assert.equal(w.phones[1].play.set.to, 'them', 'to the other team, as its phones see it') } else { w.run(0.4); assert.ok(!w.pc.all[0].has) }
  }
})
test('a bot takes over at once from one who is lost, also with the ball, and gives the place back', () => {
  const w = network({2: () => ({yaw: 0})}); w.pc.halt(); const o = w.pc.all[2]; Object.assign(o, {x: 3, z: 6, has: true}); Object.assign(w.pc.ball, {x: 3, z: 4.4}); w.pc.seat(2, false); assert.ok(!o.person && o.has); let ran = 0
  for (let i = 0; i < 4 * 120; i++) { const at = {...o}; w.pc.tick(T); ran += far(at, o) } assert.ok(ran > 3, `the bot runs: ${ran}`); const n = o.placed; w.pc.seat(2, true); assert.ok(o.person); assert.equal(o.placed, n + 1); const at = {x: o.x, z: o.z}; w.run(0.5); const p = w.phones[0].play.player; assert.ok(far(p, at) < 1.5, 'the phone begins where the bot was'); assert.ok(far(o, p) < 0.5)
})
test('people begin in front, and a defender at the back; no bot stays back when a person does', () => {
  const p = new Play({}, lucky(3), {...SPEEDS}).crowd(); for (const i of [0, 1, 6]) p.seat(i, true); p.all[0].back = true; p.kickOff('us'); assert.ok(p.all[1].z < 3 && p.all[0].z > 10); assert.ok(p.all[6].z > -5); for (let i = 0; i < 120; i++) p.tick(T); assert.ok(!p.mates.some(o => !o.person && o.role === 'back')); assert.ok(p.foes.some(o => o.role === 'back'))
})
test('the first penalties after a draw are taken by the people of each team, one after another', () => {
  const kick = f => { const p = f.play; if (p.taking && p.set.wait === 0 && p.canHit) p.kick(0.6, 0.12) ; return {yaw: 0} }, w = network({0: kick, 3: kick, 5: kick}, {half: 0.5}); const takers = new Set(); w.match.phase = 'second'; w.match.left = 0.2
  w.run(75, () => { if (w.match.phase === 'penalties' && w.pc.set?.taker) takers.add(w.pc.all.indexOf(w.pc.set.taker)) }); assert.deepEqual([...takers].sort(), [0, 3, 5]); assert.equal(w.match.phase, 'over'); for (const f of w.phones) { assert.equal(f.match.phase, 'over'); assert.equal(f.match.winner === 'us', (w.match.winner === 'us') === f.me < 4) }
})
test('whole matches of eight people, with a poor link, never break', () => {
  const act = f => { const p = f.play, o = p.carrier; f.k = (f.k ?? 0) + 1; const near = p.hasBall || p.taking ? {x: 0, z: -20} : o?.end < 0 ? o : p.ball, yaw = to(p.player, near) + Math.sin(f.k / 90 + f.me) * 0.2; if (f.k % 40 === f.me && (p.taking || o?.end < 0 || p.player.z < -9)) p.kick(0.5, yaw); return {run: p.player.id % 2 ? 0.5 : 0.7, yaw} }
  const w = network(Object.fromEntries([...Array(8).keys()].map(i => [i, act])), {late: 0.12, every: 0.2, half: 30}); let kicks = 0; w.run(110, () => { for (const p of [w.pc, ...w.phones.map(f => f.play)]) for (const o of [p.ball, p.player, ...p.bots]) if (!Number.isFinite(o.x + o.z + o.vx + o.vz + (o.yaw ?? 0))) assert.fail(JSON.stringify(o)) })
  for (const [k] of w.log) kicks += k !== 'foul'; console.log('eight people:', JSON.stringify({score: w.match.score, kicks, phase: w.match.phase})); assert.ok(kicks > 10 && w.match.phase !== 'first')
})
test('with no word from the PC a phone stands still', () => {
  const w = network({1: () => ({run: 1, yaw: 0})}); w.run(1); const [f] = w.phones; for (let i = 0; i < 240; i++) f.match.tick(T, {run: 1}); assert.ok(f.match.silent && f.match.paused); const {z} = f.play.player; for (let i = 0; i < 60; i++) f.match.tick(T, {run: 1}); assert.equal(f.play.player.z, z)
})

/** The same on the field of real football */
const large = f => () => { useField(FIELDS.football); try { f() } finally { useField(FIELDS.futsal) } }
test('eleven a side: the eight places of people are the first four of each team, and all have names', () => {
  assert.deepEqual([0, 3, 4, 7].map(i => inPlay(i, 10)), [0, 3, 10, 13]); assert.deepEqual([0, 3, 4, 9, 10, 13, 14, -1].map(i => slotOf(i, 10)), [0, 3, null, null, 4, 7, null, null]); for (let i = 0; i < 8; i++) { assert.equal(inPlay(i, 4), i); assert.equal(slotOf(inPlay(i, 10), 10), i) } assert.equal(inPlay(null, 10), null)
  const r = new Room(), bots = Array.from({length: 20}, (_, i) => `bot ${i}`); for (const n of 'ab') r.join(n, n); const names = r.names(bots, 10); assert.equal(names.length, 20); assert.deepEqual([names[0], names[1], names[10], names[19]], ['a', 'bot 1', 'b', 'bot 19'])
})
test('eleven a side: two phones see the same match as the PC, each from its own end', large(() => {
  const wander = f => ({run: 0.8, yaw: Math.sin(f.play.ball.x + f.play.player.z / 9) * 3}), w = network({0: wander, 11: wander}); w.run(2); const off = []
  w.run(25, () => { if (w.pc.set || w.pc.stopped) return; for (const f of w.phones) for (const o of f.play.bots) off.push(far(seen(f, w.pc.all[o.id]), o)) }); off.sort((a, b) => a - b); assert.ok(off[Math.floor(off.length * 0.9)] < 0.5, String(off[Math.floor(off.length * 0.9)]))
  for (const f of w.phones) { assert.equal(f.play.mates.length, 9); assert.equal(f.play.foes.length, 10); assert.ok(f.play.mates.every(m => m.id < 10 === f.me < 10) && f.play.foes.every(m => m.id < 10 !== f.me < 10)) }
  console.log('eleven a side, a word of the PC:', JSON.stringify(w.pc.state()).length, 'bytes')
}))
test('eleven a side: at the kick-off everybody is in their own half, a defender among the people at the back, and nobody twice in one place', large(() => {
  const p = new Play({}, lucky(3), {...SPEEDS}).crowd(); for (const i of [0, 1, 12]) p.seat(i, true); p.all[1].back = true
  for (const to of ['us', 'them']) { p.kickOff(to); for (const [i, o] of p.all.entries()) { assert.ok(o.z * o.end > 0, `${i} at ${o.z}`); for (const x of p.all) assert.ok(x === o || far(x, o) > 1.5, `${i} and ${p.all.indexOf(x)}`); if (o.end < 0 === (to === 'us')) assert.ok(Math.hypot(o.x, o.z) > FIELD.circle + 0.99, 'outside of the circle') } assert.ok(p.all[1].z > 35, 'a defender'); assert.equal(p.all.filter(o => Math.hypot(o.x, o.z) < 3).length, 1) }
}))
test('eleven a side: the bots keep their positions: some at the back, some wide, and never all at the ball', large(() => {
  let near = 0, deep = 0, wide = 0, n = 0; const p = new Play({}, lucky(8), {...SPEEDS}).crowd(); p.kickOff('us')
  for (let i = 0; i < 120 * 120; i++) { p.tick(T); if (i % 60 || p.stopped || p.set) continue; for (const end of [1, -1]) { const team = p.team(end), at = team.map(o => FIELD.z - o.z * end); n++; near += team.filter(o => far(o, p.ball) < 5).length; deep += Math.max(...at) - Math.min(...at); wide += Math.max(...team.map(o => o.x)) - Math.min(...team.map(o => o.x)) } }
  assert.ok(near / n < 2.5 && deep / n > 28 && wide / n > 28, `${(near / n).toFixed(1)} at the ball, ${(deep / n).toFixed(0)} m deep, ${(wide / n).toFixed(0)} m wide`)
}))
