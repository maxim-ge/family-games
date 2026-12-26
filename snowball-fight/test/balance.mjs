// Rounds of bots, played in parallel without drawing: the sides are equal, a better level wins, big snowballs and then
// small ones win over one size alone, and a round takes about two minutes. `node test/balance.mjs [rounds of each]`
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {createWorld} from '../src/world.js'
import {usualWaits} from '../src/game.js'
import {botThrow, rest, BOTS} from '../src/bots.js'

function round([a, b], size = 3) {
  const w = createWorld(); w.build(size); let met = 0; w.on.clash = () => met++
  const level = [a, b].map(x => BOTS[x] ? x : (BOTS[x] = {...BOTS.medium, choice: x.slice(5)}, x)), next = level.map(() => Array.from({length: size}, () => 1.5 + Math.random() * 3)); let t = 0
  while (w.left(0) && w.left(1) && t < 600) {
    for (const s of [0, 1]) for (let i = 0; i < size; i++) if (t >= next[s][i]) { const z = botThrow(w, s, i, level[s]); next[s][i] = t + (z ? usualWaits()[z] : 1) + rest(level[s]) }
    w.blow(0.2); for (let k = 0; k < 24; k++) w.step(); t += 0.2
  }
  return {win: w.left(0) && !w.left(1) ? 0 : w.left(1) && !w.left(0) ? 1 : null, t, met}
}
if (!isMainThread) for (const job of workerData) parentPort.postMessage({name: job.name, swapped: job.swapped, ...round(job.swapped ? [job.b, job.a] : [job.a, job.b], job.size)})
else {
  const N = Number(process.argv[2] ?? 16), jobs = []
  const add = (name, a, b, size, n = N) => { for (let i = 0; i < n; i++) jobs.push({name, a, b, size, swapped: a !== b && i % 2 === 1}) }
  add('left : right', 'medium', 'medium', 3, N * 4); add('high : low', 'high', 'low'); add('high : medium', 'high', 'medium', 3, N * 2); add('medium : low', 'medium', 'low', 3, N * 2)
  for (const z of ['big', 'small']) add(`big then small : ${z} only`, 'medium', `only ${z}`)
  add('five in a team', 'medium', 'medium', 5, 10)
  const n = Math.max(1, availableParallelism() - 2), got = {}
  await Promise.all(Array.from({length: n}, (_, i) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), {workerData: jobs.filter((_, j) => j % n === i)}); w.on('message', r => (got[r.name] ??= []).push(r)); w.on('error', no); w.on('exit', ok) })))
  const bad = []
  for (const [name, list] of Object.entries(got)) {
    const wins = [0, 1].map(k => list.filter(r => r.win !== null && (r.swapped ? 1 - r.win : r.win) === k).length), time = list.reduce((s, r) => s + r.t, 0) / list.length
    console.log(`${name} = ${wins.join(' : ')}, ${Math.round(time)} s a round${list.some(r => r.t >= 600) ? ', SOME NEVER END' : ''}, ${(list.reduce((s, r) => s + r.met, 0) / list.length).toFixed(1)} snowballs met in the air`)
    const all = wins[0] + wins[1]
    if (/left/.test(name) ? Math.abs(wins[0] - wins[1]) > 3.3 * Math.sqrt(all) : !/five/.test(name) && wins[0] <= wins[1]) bad.push(name)
    if (list.some(r => r.t >= 600) || time < 60 || time > 260) bad.push(`${name}: the time`)
  }
  console.log(bad.length ? `balance FAILED: ${bad.join('; ')}` : 'balance PASSED'); process.exitCode = bad.length ? 1 : 0
}
