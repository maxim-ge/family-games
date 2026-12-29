// The footballers, made of simple shapes: a Snowman and a Reindeer, about 1.6 m high, who look at +z
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const mat = (color, more) => new T.MeshStandardMaterial({color, roughness: 0.75, ...more})
const M = {
  snow: mat('#f4f9ff', {roughness: 0.9, emissive: '#5d7fae', emissiveIntensity: 0.16}), coal: mat('#1b2430', {roughness: 0.35}), carrot: mat('#ff8a2a'), wood: mat('#6b432c'),
  hat: mat('#22324a', {roughness: 0.5}), fur: mat('#a5683a'), dark: mat('#6e4023'), cream: mat('#efd2a8'), horn: mat('#e2c08c'), hoof: mat('#33231a'), white: mat('#ffffff', {roughness: 0.3}),
  nose: mat('#ff2a2a', {roughness: 0.25, emissive: '#ff1a1a', emissiveIntensity: 0.9}), pink: mat('#ffb0b0'),
}
const TEAM = [{main: mat('#2f86e0'), trim: mat('#ffffff')}, {main: mat('#d8303c'), trim: mat('#ffe08a')}]
const ball = new T.SphereGeometry(1, 28, 20), bead = new T.SphereGeometry(1, 10, 8), stick = new T.CylinderGeometry(1, 1, 1, 14), cone = new T.ConeGeometry(1, 1, 16)

function add(to, geometry, material, [x, y, z], size, [rx, ry, rz] = [0, 0, 0]) {
  if (geometry === ball && Math.max(...[size].flat()) < 0.08) geometry = bead // so small that nobody sees the difference
  if (simple) geometry = {[ball.uuid]: few, [bead.uuid]: tiny, [stick.uuid]: rod}[geometry.uuid] ?? geometry
  const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.rotation.set(rx, ry, rz)
  Array.isArray(size) ? m.scale.set(...size) : m.scale.setScalar(size); m.castShadow = m.receiveShadow = true; to.add(m); return m
}
/** While a simple figure is made, for one far away: the same shapes with fewer corners */
let simple = false
const few = new T.SphereGeometry(1, 12, 8), tiny = new T.SphereGeometry(1, 5, 4), rod = new T.CylinderGeometry(1, 1, 1, 7)
const ringOf = (r, tube, a, b, arc) => new T.TorusGeometry(r, tube, simple ? 5 : a, simple ? 12 : b, arc), pill = (r, h, a, b) => new T.CapsuleGeometry(r, h, simple ? 3 : a, simple ? 10 : b)
const group = (to, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); to.add(g); return g }
/** A stick from one point to another */
function branch(to, material, a, b, r) {
  const [p, q] = [new T.Vector3(...a), new T.Vector3(...b)], m = add(to, stick, material, p.clone().add(q).multiplyScalar(0.5).toArray(), [r, p.distanceTo(q), r])
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.sub(p).normalize()); return m
}
function scarf(to, y, r, team) {
  const ring = add(to, ringOf(r, 0.065, 12, 32), team.main, [0, y, 0], [1, 1, 1.25], [Math.PI / 2, 0, 0])
  const tail = group(to, r * 0.75, y, r * 0.55)
  add(tail, new T.BoxGeometry(0.13, 0.36, 0.045), team.main, [0, -0.19, 0], 1); for (const d of [-0.27, -0.33]) add(tail, new T.BoxGeometry(0.134, 0.025, 0.05), team.trim, [0, d, 0], 1)
  return {ring, tail}
}
function eyes(to, x, y, z, size) {
  const l = [-1, 1].map(s => { const e = group(to, s * x, y, z); add(e, ball, M.white, [0, 0, 0], [size, size * 1.25, size * 0.6]); add(e, ball, M.coal, [-s * size * 0.12, 0, size * 0.42], size * 0.55); add(e, ball, M.white, [size * 0.12, size * 0.28, size * 0.88], size * 0.16); return e })
  return l
}
function label(name, color) {
  const s = new T.Sprite(new T.SpriteMaterial({transparent: true, depthWrite: false})); s.scale.set(1.3, 0.325, 1); s.draw = name => { s.material.map?.dispose(); s.material.map = written(name, color); s.material.needsUpdate = true; s.visible = Boolean(name) }; s.draw(name); return s
}
function written(name, color) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 128
  g.font = '800 72px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 16; g.lineJoin = 'round'
  g.strokeStyle = '#0c1c3f'; g.strokeText(name, 256, 64, 490); g.fillStyle = color; g.fillText(name, 256, 64, 490)
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; return map
}

// Many footballers are drawn at once, and each shape of its own costs time: all that moves together, and shines alike, becomes one shape, with the colors in its corners
const PAINT = [mat('#ffffff', {vertexColors: true}), mat('#ffffff', {vertexColors: true, roughness: 0.35})]
const BAKED = new Map() // all footballers of a team have the same shapes
function bake(root, moving, name) {
  const parts = new Map(), old = [], known = BAKED.get(name); root.updateMatrixWorld(true)
  if (known) {
    root.traverse(m => { if (m.isMesh) old.push(m) }); for (const m of old) m.removeFromParent()
    for (const {at, geometry, material} of known) { const m = new T.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; moving[at].add(m) } return
  }
  root.traverse(m => {
    if (!m.isMesh) return; let to = m.parent; while (!moving.includes(to)) to = to.parent
    const own = !simple && m.material.emissiveIntensity !== 1, material = own ? m.material : PAINT[!simple && m.material.roughness < 0.6 ? 1 : 0], key = `${to.id} ${material.id}`
    const g = m.geometry.clone().applyMatrix4(to.matrixWorld.clone().invert().multiply(m.matrixWorld)), n = g.attributes.position.count, {r, g: green, b} = m.material.color; g.deleteAttribute('uv')
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).map((_, i) => [r, green, b][i % 3]), 3))
    if (!parts.has(key)) parts.set(key, {to, material, list: []}); parts.get(key).list.push(g); old.push(m)
  })
  for (const m of old) m.removeFromParent()
  BAKED.set(name, [...parts.values()].map(({to, material, list}) => ({at: moving.indexOf(to), geometry: mergeGeometries(list), material}))); for (const {list} of parts.values()) for (const g of list) g.dispose()
  for (const {at, geometry, material} of BAKED.get(name)) { const m = new T.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; moving[at].add(m) }
}

const SMALL = 48
/** The shapes of a footballer; far: the simple ones, of which only the feet move by themselves */
function figure(kind, far = false) {
  simple = far; const all = new T.Group(), body = group(all, 0, 0, 0), made = (kind ? reindeer : snowman)(all, body, TEAM[kind])
  bake(all, far ? [all, body, ...made.feet] : [all, body, made.head, made.scarf.tail, ...made.arms, ...made.feet, ...made.eyes], `${kind} ${far}`); simple = false; return {all, body, made}
}
/** kind: 0 a Snowman, 1 a Reindeer. rename(name, size): the name over the head, and how large it is; animate({t, run, kick, cheer}): time in seconds, the rest 0 to 1 */
export function footballer(kind, name) {
  const root = new T.Group(), near = figure(kind), tag = label(name, kind ? '#ffc2b5' : '#a9dcff'); tag.position.y = kind ? 2.2 : 2.02; root.add(tag)
  let shown = near, distant = null, phase = Math.random() * 6, before = 0, called = name; root.add(near.all)
  return {root, get simple() { return shown === distant },
    /** How high it is on the screen, in points: a small one is drawn in a simpler shape, which is a twentieth of the work */
    detail(high) {
      const far = high < (shown === near ? SMALL : SMALL * 1.12); if (far === (shown === distant)) return
      if (far && !distant) { distant = figure(kind, true); root.add(distant.all) } shown = far ? distant : near; near.all.visible = !far; if (distant) distant.all.visible = far
    }, rename(name, size = 1) { if (name !== called) tag.draw(called = name); tag.scale.set(1.3 * size, 0.325 * size, 1); tag.position.y = (kind ? 2.04 : 1.86) + 0.16 * size }, animate({t, run = 0, kick = 0, cheer = 0}) {
    phase += (t - before) * (run ? 7 + 7 * run : 0); before = t
    const {body, made} = shown, {sin, cos, abs, max, PI} = Math, swing = sin(phase) * run, jump = max(0, sin(t * 7)) * cheer
    body.position.y = abs(cos(phase)) * 0.07 * run + jump * 0.35; body.rotation.x = 0.16 * run - 0.22 * sin(kick * PI); body.rotation.z = sin(phase) * 0.05 * run; body.scale.y = 1 + sin(t * 2.2) * 0.012 + jump * 0.05
    made.feet.forEach((f, i) => { const s = i ? -swing : swing, k = i ? sin(max(0, kick) * PI) : 0; f.position.z = f.home.z + s * 0.3 + k * 0.55; f.position.y = f.home.y + max(0, i ? cos(phase) : -cos(phase)) * 0.16 * run + k * 0.3 + jump * 0.35; f.rotation.x = s * -0.5 - k * 0.8 })
    made.arms.forEach((a, i) => { const s = i ? swing : -swing; a.rotation.x = -s * 0.9; a.rotation.z = (i ? 1 : -1) * (cheer * (1.5 + sin(t * 14) * 0.25) + sin(kick * PI) * 0.5) })
    made.scarf.tail.rotation.x = -0.12 - run * (0.7 + sin(phase * 2) * 0.25) - jump; made.scarf.tail.rotation.z = sin(t * 3) * 0.08
    made.head.rotation.z = sin(t * 1.3) * 0.05; made.head.rotation.x = -0.14 * run
    const blink = t % 3.4 < 0.12 ? 0.1 : 1; for (const e of made.eyes) e.scale.y = blink
  }}
}
function foot(root, x, material, trim, size) {
  const f = group(root, x, 0.1, 0.04); f.home = f.position.clone()
  add(f, ball, material, [0, 0, 0.05], size); add(f, stick, trim, [0, 0.09, -0.02], [size[0] * 0.8, 0.07, size[0] * 0.8]); return f
}
function snowman(root, body, team) {
  add(body, ball, M.snow, [0, 0.52, 0], [0.42, 0.39, 0.4]); add(body, ball, M.snow, [0, 1, 0], [0.31, 0.29, 0.3])
  for (const y of [0.92, 1.06]) add(body, ball, M.coal, [0, y, 0.29], 0.032); add(body, ball, M.coal, [0, 0.62, 0.395], 0.036)
  const head = group(body, 0, 1.36, 0); add(head, ball, M.snow, [0, 0.03, 0], [0.265, 0.25, 0.255])
  add(head, cone, M.carrot, [0.01, 0.01, 0.38], [0.048, 0.32, 0.048], [Math.PI / 2, 0, 0])
  for (let i = -2; i <= 2; i++) add(head, ball, M.coal, [i * 0.047, -0.115 + i * i * 0.012, 0.218 - i * i * 0.007], 0.0165)
  for (const s of [-1, 1]) add(head, ball, M.pink, [s * 0.155, -0.035, 0.195], [0.042, 0.03, 0.015], [0, s * 0.6, 0])
  const hat = group(head, 0, 0.22, -0.02); hat.rotation.set(-0.1, 0, 0.1); add(hat, stick, M.hat, [0, 0, 0], [0.29, 0.03, 0.29]); add(hat, new T.CylinderGeometry(0.195, 0.175, 0.27, 24), M.hat, [0, 0.14, 0], 1); add(hat, stick, team.main, [0, 0.05, 0], [0.184, 0.065, 0.184])
  const arms = [-1, 1].map(s => { const a = group(body, s * 0.27, 1.06, 0); branch(a, M.wood, [0, 0, 0], [s * 0.36, -0.13, 0.1], 0.02); branch(a, M.wood, [s * 0.26, -0.095, 0.07], [s * 0.37, 0, 0.1], 0.012); add(a, ball, team.main, [s * 0.38, -0.14, 0.11], [0.075, 0.065, 0.065]); return a })
  return {head, arms, eyes: eyes(head, 0.088, 0.075, 0.225, 0.042), scarf: scarf(body, 1.19, 0.215, team), feet: [-0.17, 0.17].map(x => foot(root, x, team.main, M.white, [0.115, 0.095, 0.18]))}
}
function reindeer(root, body, team) {
  const trunk = pill(0.25, 0.32, 10, 24)
  add(body, trunk, M.fur, [0, 0.8, 0], [1, 1, 0.92]); add(body, ball, M.cream, [0, 0.78, 0.075], [0.19, 0.29, 0.18]); add(body, ball, M.cream, [0, 0.66, -0.26], 0.075)
  const head = group(body, 0, 1.36, 0.02); add(head, ball, M.fur, [0, 0.04, 0], [0.235, 0.25, 0.225]); add(head, ball, M.cream, [0, -0.065, 0.17], [0.155, 0.115, 0.13])
  add(head, ball, M.nose, [0, -0.01, 0.315], 0.068); add(head, ringOf(0.06, 0.009, 8, 16, Math.PI), M.coal, [0, -0.085, 0.292], 1, [0.35, 0, Math.PI])
  for (const s of [-1, 1]) {
    const ear = group(head, s * 0.2, 0.1, -0.03); ear.rotation.z = s * -1.05; add(ear, ball, M.fur, [0, 0.13, 0], [0.062, 0.14, 0.035]); add(ear, ball, M.pink, [0, 0.13, 0.022], [0.034, 0.095, 0.02])
    const a = [s * 0.1, 0.25, 0], b = [s * 0.2, 0.44, -0.02], c = [s * 0.27, 0.64, 0.02]
    branch(head, M.horn, a, b, 0.023); branch(head, M.horn, b, c, 0.018); branch(head, M.horn, b, [s * 0.36, 0.5, 0.03], 0.016); branch(head, M.horn, [s * 0.155, 0.36, -0.01], [s * 0.1, 0.5, 0.07], 0.015)
    for (const [p, r] of [[b, 0.023], [c, 0.019], [[s * 0.36, 0.5, 0.03], 0.017], [[s * 0.1, 0.5, 0.07], 0.016]]) add(head, ball, M.horn, p, r)
  }
  const arms = [-1, 1].map(s => { const a = group(body, s * 0.23, 1.02, 0); branch(a, M.fur, [0, 0, 0], [s * 0.15, -0.28, 0.09], 0.062); add(a, ball, M.fur, [0, 0, 0], 0.068); add(a, ball, M.hoof, [s * 0.16, -0.31, 0.1], [0.07, 0.075, 0.07]); return a })
  for (const x of [-0.12, 0.12]) add(body, pill(0.075, 0.2, 6, 14), M.dark, [x, 0.38, 0], 1)
  return {head, arms, eyes: eyes(head, 0.088, 0.105, 0.192, 0.045), scarf: scarf(body, 1.16, 0.2, team), feet: [-0.12, 0.12].map(x => foot(root, x, team.main, M.white, [0.105, 0.09, 0.17]))}
}
/** Puts a footballer where somebody of the game is; kick and cheer: 0 to 1 */
export function pose(made, o, {t, kick = 0, cheer = 0}) {
  made.root.visible = o.plays; if (!o.plays) return; const fast = Math.min(1, Math.hypot(o.vx, o.vz) / 4.5); made.root.position.set(o.x, 0, o.z); made.root.rotation.y = o.yaw + Math.PI; made.animate({t, run: fast > 0.12 ? fast : 0, kick, cheer})
}
/** The same for a goalkeeper, who looks at the ball, and holds up the arms when it is near */
export function poseKeeper(made, k, ball, {t, stopped, cheer = 0}) {
  const near = Math.hypot(ball.x - k.x, ball.z - k.z) < 2; made.root.visible = k.plays; made.root.position.set(k.x, 0, k.z); made.root.rotation.y = Math.atan2(ball.x - k.x, ball.z - k.z)
  made.animate({t, run: Math.abs(k.x - (made.was ?? k.x)) > 1e-3 && !stopped ? 0.5 : 0, kick: 0, cheer: near && !stopped ? 0.6 : cheer}); made.was = k.x
}
/** The boot of the player of a team, seen from their own eyes when they kick */
export function boot(team = 0) { const root = new T.Group(); foot(root, 0, TEAM[team].main, M.white, [0.115, 0.095, 0.2]); return root }
