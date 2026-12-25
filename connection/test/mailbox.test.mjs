// Messages through the real public servers, so it needs the internet
import {after, test} from 'node:test'
import assert from 'node:assert/strict'
import {mailbox} from '../src/mailbox.js'
import {mqtt} from '../src/mqtt.js'
import {nostr} from '../src/nostr.js'
import {newRoomName} from '../src/room-name.js'

const until = async (what, ok, ms = 15000) => { const end = Date.now() + ms; while (!ok()) { if (Date.now() > end) throw new Error(`no ${what}`); await new Promise(r => setTimeout(r, 20)) } }
after(() => setTimeout(() => process.exit(), 500)) // the timers of the mailboxes would hold it
for (const kind of [mqtt, nostr]) test(kind.name, {timeout: 40000}, async t => {
  const roomCode = `${newRoomName()}~host`, open = (selfId, code = roomCode) => mailbox(kind, {app: 'test', roomCode: code, selfId, hostId: 'host'})
  const [host, anna, stranger] = await Promise.all([open('host'), open('anna'), open('eve', `${newRoomName()}~host`)])
  const got = {host: [], anna: []}; let ups = 0, eve = 0
  host.on.item = (from, what, c) => got.host.push([from, what, c]); anna.on.item = (from, what, c) => got.anna.push(c); anna.on.up = () => ups++; stranger.on.up = () => eve++
  t.after(() => { host.stop(); anna.stop(); stranger.stop() })
  const from = performance.now()
  host.start(); anna.start(); stranger.start()
  await until('answer', () => ups); const joined = Math.round(performance.now() - from)
  await new Promise(r => setTimeout(r, 3000)) // all the servers have opened
  const {open: working, all} = host.servers()
  const big = 'ж'.repeat(20000), sentAt = performance.now()
  for (let i = 0; i < 5; i++) anna.send('host', 'data', i)
  await until('message', () => got.host.length >= 5); const took = Math.round(performance.now() - sentAt)
  host.send('anna', 'view', 'old', true); host.send('anna', 'view', big, true)
  await until('view', () => got.anna.length)
  await new Promise(r => setTimeout(r, 1500))
  assert.deepEqual(got.host, [0, 1, 2, 3, 4].map(i => ['anna', 'data', i]), 'once each, in order')
  assert.deepEqual(got.anna, [big], 'only the newest view'); assert.equal(eve, 0, 'another room hears nothing')
  t.diagnostic(`joined in ${joined} ms; messages took ${took} ms; ${working} of ${all} servers`)
  anna.stop(); const again = ups; anna.start(); await until('answer after a restart', () => ups > again)
})
