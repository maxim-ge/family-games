// Which way is chosen, and what happens when it stops: with ways made up for the test
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {choose} from '../src/choose.js'

const times = {step: 40, still: 40, silence: 150, wake: 50, leave: 15, better: 120, tick: 5}
const wait = ms => new Promise(r => setTimeout(r, ms))
// A pair of ends of one way, that can be cut and mended
function pair(name, works = true) {
  const wire = {works}
  const end = (me, other) => {
    const e = {name, on: {}, started: false, stops: 0, sent: 0,
      start() { if (e.started) return; e.started = true; wire.meet() },
      stop() { e.started = false; e.stops += 1; wire.met = false },
      send(to, what, content) { e.sent += 1; if (wire.works && e.started && wire[other].started) { const c = structuredClone(content); setTimeout(() => { wire[other].on.item(me, what, c) }, 2) } }}
    return e
  }
  wire.host = end('host', 'anna'); wire.anna = end('anna', 'host')
  wire.meet = () => setTimeout(() => { if (wire.works && !wire.met && wire.host.started && wire.anna.started) { wire.met = true; wire.host.on.up('anna'); wire.anna.on.up('host') } }, 2)
  wire.mend = () => { wire.works = true; wire.met = false; wire.meet() }
  return wire
}
function room(t, ...wires) {
  const log = []
  const host = choose({ways: wires.map(w => w.host), isHost: true, hostId: 'host', times})
  const anna = choose({ways: wires.map(w => w.anna), isHost: false, hostId: 'host', times})
  for (const [who, side] of [['host', host], ['anna', anna]]) for (const what of ['join', 'leave', 'message']) side.on[what] = (...a) => log.push([who, what, ...what === 'message' ? [a[0]] : []].join(' '))
  host.start(); anna.start()
  t.after(() => { host.stop(); anna.stop() })
  return {host, anna, log}
}

test('the direct link is taken when it works, and the others are left alone', async t => {
  const [d, m] = [pair('direct'), pair('mqtt')], {host, anna, log} = room(t, d, m)
  await wait(100)
  assert.equal(anna.way(), 'direct'); assert.equal(host.way('anna'), 'direct'); assert.equal(m.anna.started, false)
  await anna.send('hi'); await host.send('hello', 'anna'); await wait(20)
  assert.deepEqual(log, ['host join', 'anna join', 'host message hi', 'anna message hello'].sort((a, b) => log.indexOf(a) - log.indexOf(b)))
  assert.ok(await anna.ping() < 100); assert.ok(await host.ping('anna') < 100)
})
test('with no direct link the next is taken, and one that does not work does not hold up the one after it', async t => {
  const wires = [pair('direct', false), pair('mqtt', false), pair('nostr')], {host, anna, log} = room(t, ...wires)
  await wait(60); assert.equal(anna.way(), null)
  await wait(80); assert.equal(anna.way(), 'nostr'); assert.equal(host.way('anna'), 'nostr')
  await anna.send('hi'); await wait(20); assert.equal(log.at(-1), 'host message hi')
})
test('when the way stops, another is taken; the best is taken as soon as it appears', async t => {
  const [d, m, n] = [pair('direct', false), pair('mqtt'), pair('nostr')], {host, anna, log} = room(t, d, m, n)
  await wait(90); assert.equal(anna.way(), 'mqtt')
  m.works = false; await wait(260)
  assert.equal(anna.way(), 'nostr'); assert.equal(host.way('anna'), 'nostr')
  await host.send('1', 'anna'); await wait(20); assert.equal(log.at(-1), 'anna message 1')
  log.length = 0
  d.mend(); await wait(40)
  assert.equal(anna.way(), 'direct'); assert.equal(host.way('anna'), 'direct'); assert.equal(n.anna.started, false)
  assert.deepEqual(log, [], 'neither side saw anyone leave or join')
  await anna.send('2'); await wait(20); assert.equal(log.at(-1), 'host message 2')
})
test('a better way that is slow to appear is still taken, but not waited for', async t => {
  const [d, m, n] = [pair('direct', false), pair('mqtt', false), pair('nostr')], {anna, log} = room(t, d, m, n)
  await wait(110); assert.equal(anna.way(), 'nostr'); log.length = 0
  m.mend(); await wait(40)
  assert.equal(anna.way(), 'mqtt'); assert.equal(n.anna.started, false); assert.deepEqual(log, [])
})
test('a better way that does not appear is given up, except the direct one', async t => {
  const [d, m, n] = [pair('direct', false), pair('mqtt', false), pair('nostr')], {anna} = room(t, d, m, n)
  await wait(280); assert.equal(anna.way(), 'nostr'); assert.equal(m.anna.started, false); assert.equal(d.anna.started, true)
})
test('silence for a while is a loss, and both sides are told', async t => {
  const [d, m] = [pair('direct', false), pair('mqtt')], {anna, log} = room(t, d, m)
  await wait(90); m.works = false; await wait(200)
  assert.equal(anna.way(), null); assert.ok(log.includes('anna leave'))
  m.host.on.down('anna'); assert.ok(log.includes('host leave'))
  await assert.doesNotReject(anna.send('lost')); m.mend(); m.anna.stop(); await wait(40)
  assert.equal(anna.way(), 'mqtt'); assert.equal(log.filter(x => x === 'host join').length, 2)
})
test('a message that comes twice counts once, and an old view does not replace a newer one', async t => {
  const d = pair('direct'), {log} = room(t, d)
  await wait(20); log.length = 0
  const say = (n, data, latest) => d.anna.on.item('host', 'data', {n, data, latest})
  say(5, 'a', false); say(5, 'a', false); say(9, 'view 9', true); say(8, 'view 8', true); say(7, 'b', false)
  assert.deepEqual(log, ['anna message a', 'anna message view 9', 'anna message b'])
})
