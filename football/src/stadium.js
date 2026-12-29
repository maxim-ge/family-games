// The night stadium: the field, the goals, floodlights, a crowd of small Snowmen and Reindeer, trees, hills, and snow
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {FIELD, GOAL, R} from './play.js'

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t }
const std = (color, more) => new T.MeshStandardMaterial({color, roughness: 0.9, ...more}), rnd = (a, b) => a + Math.random() * (b - a)
const mesh = (to, geometry, material, x, y, z) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); to.add(m); return m }

/** How much larger than for the small field everything far away is: the hills, the sky, the floodlights */
const vast = () => Math.max(1, Math.hypot(FIELD.edgeX, FIELD.edgeZ) / 47)

function grass() {
  const W = 2 * FIELD.edgeX, H = 2 * FIELD.edgeZ, across = FIELD.x > 15 ? 2048 : 1400, k = across / W, bands = 2 * Math.round(H / 5.5), inch = k / 56
  return canvas(across, Math.round(H * k), (g, w, h) => {
    const X = x => (x + FIELD.edgeX) * k, Z = z => (z + FIELD.edgeZ) * k
    for (let i = 0; i < bands; i++) { g.fillStyle = i % 2 ? '#2f7d3f' : '#3a9149'; g.fillRect(0, i * h / bands, w, h / bands + 1) }
    for (let i = 0; i < 60000; i++) { g.fillStyle = Math.random() < 0.5 ? '#1d5c2c33' : '#8fdc7a26'; g.fillRect(rnd(0, w), rnd(0, h), 1.5, rnd(2, 7)) }
    const snow = (x, y, r) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, '#f4f9ffcc'); s.addColorStop(1, '#f4f9ff00'); g.fillStyle = s; g.fillRect(x - r, y - r, 2 * r, 2 * r) }
    for (let i = 0; i < W * H / 19; i++) snow(rnd(0, w), rnd(0, h), rnd(12, 46) * inch)
    for (let i = 0; i < 6 * (W + H) ; i++) { const side = i % 4, d = Math.random() ** 2 * 80 * inch; snow(side < 2 ? (side ? w - d : d) : rnd(0, w), side < 2 ? rnd(0, h) : side === 2 ? d : h - d, rnd(30, 90) * inch) }
    g.strokeStyle = '#ffffffe8'; g.lineWidth = 0.12 * k; g.lineJoin = 'round'; g.strokeRect(X(-FIELD.x), Z(-FIELD.z), 2 * FIELD.x * k, 2 * FIELD.z * k)
    g.beginPath(); g.moveTo(X(-FIELD.x), Z(0)); g.lineTo(X(FIELD.x), Z(0)); g.stroke(); g.beginPath(); g.arc(X(0), Z(0), FIELD.circle * k, 0, 7); g.stroke()
    const {area, spot, round, circle} = FIELD, corner = round ? 0.25 : 1
    for (const s of [-1, 1]) { // s: the end; drawn from its goal line towards the middle
      const line = s * FIELD.z, box = (aside, deep) => { g.beginPath(); g.moveTo(X(-aside), Z(line)); g.lineTo(X(-aside), Z(line - s * deep)); g.lineTo(X(aside), Z(line - s * deep)); g.lineTo(X(aside), Z(line)); g.stroke() }
      if (round) { g.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI, c = Math.cos(a); g.lineTo(X((i < 24 ? 1 : i > 24 ? -1 : 0) * GOAL.x + c * area), Z(line - s * Math.sin(a) * area)) } g.stroke() }
      else { box(GOAL.x + area, area); box(GOAL.x + 5.5, 5.5); const half = Math.acos((area - spot) / circle), to = s < 0 ? Math.PI / 2 : -Math.PI / 2; g.beginPath(); g.arc(X(0), Z(line - s * spot), circle * k, to - half, to + half); g.stroke() }
      for (const side of [-1, 1]) { const from = side < 0 ? (s < 0 ? 0 : -Math.PI / 2) : s < 0 ? Math.PI / 2 : Math.PI; g.beginPath(); g.arc(X(side * FIELD.x), Z(line), corner * k, from, from + Math.PI / 2); g.stroke() }
    }
    g.fillStyle = '#fff'; for (const z of [0, -FIELD.z + spot, FIELD.z - spot]) { g.beginPath(); g.arc(X(0), Z(z), 0.12 * k, 0, 7); g.fill() }
  })
}
/** The goal at an end: -1 the opponents', 1 the player's; red: whether it is that of the Reindeer. Seen well against the snow: striped, red or blue, as on the map, and dark behind the net, but only from inside, as the camera from behind looks through it. The posts look thicker than those the ball meets */
function goal(to, end, red) {
  const g = new T.Group(), stripes = canvas(4, 64, c => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 4, 64); c.fillStyle = red ? '#e01b1b' : '#1767d2'; c.fillRect(0, 0, 4, 32) }); stripes.wrapS = stripes.wrapT = T.RepeatWrapping; to.add(g); g.position.z = end * FIELD.z; if (end > 0) g.rotation.y = Math.PI
  const post = (x, y, z, l, turned) => { const map = stripes.clone(); map.repeat.set(1, l * 2); const m = mesh(g, new T.CylinderGeometry(0.11, 0.11, l, 16), std('#ffffff', {map, roughness: 0.35, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.35}), x, y, z); if (turned) m.rotation.z = Math.PI / 2; m.castShadow = true }
  post(-GOAL.x, GOAL.y / 2, 0, GOAL.y); post(GOAL.x, GOAL.y / 2, 0, GOAL.y); post(0, GOAL.y, 0, 2 * GOAL.x + 0.14, true)
  const web = canvas(64, 64, c => { c.strokeStyle = '#ffffff'; c.lineWidth = 5; c.strokeRect(0, 0, 64, 64) }); web.wrapS = web.wrapT = T.RepeatWrapping
  const dark = new T.MeshBasicMaterial({color: '#0b1838', transparent: true, opacity: 0.72, depthWrite: false})
  const net = (w, h, x, y, z, rx, ry) => { const map = web.clone(); map.repeat.set(w * 6, h * 6); const m = mesh(g, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({map, transparent: true, opacity: 0.8, side: T.DoubleSide, depthWrite: false}), x, y, z); m.rotation.set(rx, ry, 0)
    const back = mesh(g, m.geometry, dark, x, y, z); back.rotation.copy(m.rotation); back.renderOrder = -1 }
  net(2 * GOAL.x, GOAL.y, 0, GOAL.y / 2, -GOAL.deep, 0, 0); net(2 * GOAL.x, GOAL.deep, 0, GOAL.y, -GOAL.deep / 2, Math.PI / 2, 0); for (const s of [-1, 1]) net(GOAL.deep, GOAL.y, s * GOAL.x, GOAL.y / 2, -GOAL.deep / 2, 0, -s * Math.PI / 2)
}
/** How the ones of a team in the stands feel: calm, rise at a shot, joy, or sad, with their hands on their heads */
const calm = ['calm', 'calm']
/** Rows of small ones on steps of snow, on three sides; they bob, and jump at a goal. fans: those of each team sit together, near its own goal, and have arms */
function crowd(to, fans) {
  const seats = [], step = std('#c9dcf2'), wide = 2 * FIELD.edgeX - 2, long = 2 * FIELD.edgeZ - 5, gap = Math.max(1.15, 3 * (wide + 2 * long) / 420) // not too many for a phone
  const stand = (x, z, turned, width) => { for (let row = 0; row < 3; row++) {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = turned; to.add(g); const y = 0.7 + row * 0.75
    const s = mesh(g, new T.BoxGeometry(width, y, 1.3), step, 0, y / 2, -row * 1.3); s.receiveShadow = true
    for (let i = 0; i < width / gap; i++) if (Math.random() < 0.86) { const p = new T.Vector3(-width / 2 + 0.6 + i * gap + rnd(-0.15, 0.15), y, -row * 1.3).applyAxisAngle(new T.Vector3(0, 1, 0), turned); seats.push({x: x + p.x, y, z: z + p.z, turned, size: rnd(0.8, 1.05), at: rnd(0, 7), deer: fans ? z + p.z < 0 : Math.random() < 0.5}) }
  } }
  stand(0, -FIELD.edgeZ - 1.6, 0, wide); stand(-FIELD.edgeX - 1.6, 0, Math.PI / 2, long); stand(FIELD.edgeX + 1.6, 0, -Math.PI / 2, long)
  const ball = new T.SphereGeometry(1, 12, 9), n = seats.length, white = new T.Color('#eef6ff'), brown = new T.Color('#a0653a'), blue = new T.Color('#2f86e0'), red = new T.Color('#d8303c'), dark = new T.Color('#22324a'), horn = new T.Color('#e2c08c'), ONE = [1, 1, 1]
  const arm = fans && mergeGeometries([new T.CylinderGeometry(0.045, 0.045, 0.34, 7).translate(0, 0.17, 0), new T.SphereGeometry(0.075, 9, 7).translate(0, 0.36, 0)])
  const parts = [ // where, how large, the color for a Snowman and for a Reindeer, and, when only one of them has it, 0 or 1; arm: -1 or 1, its side
    [ball, [0, 0.3, 0], [0.33, 0.32, 0.31], white, brown], [ball, [0, 0.78, 0], [0.24, 0.23, 0.22], white, brown], [new T.TorusGeometry(1, 0.3, 6, 14).rotateX(Math.PI / 2), [0, 0.58, 0], [0.19, 0.19, 0.19], blue, red],
    [new T.ConeGeometry(1, 1, 8).rotateX(Math.PI / 2), [0, 0.76, 0.3], [0.045, 0.045, 0.2], new T.Color('#ff8a2a'), red], [new T.CylinderGeometry(1, 1, 1, 10), [0, 1.06, 0], [0.16, 0.24, 0.16], dark, dark, 0], [new T.CylinderGeometry(1.5, 1.5, 0.1, 12), [0, 0.95, 0], [0.16, 0.24, 0.16], dark, dark, 0],
    ...[-1, 1].flatMap(s => [[new T.CylinderGeometry(0.03, 0.035, 0.4, 5).rotateZ(s * -0.5), [s * 0.17, 1.12, 0], ONE, horn, horn, 1], [new T.CylinderGeometry(0.022, 0.025, 0.2, 5).rotateZ(s * -1.3), [s * 0.27, 1.12, 0], ONE, horn, horn, 1]]),
    ...(fans ? [-1, 1].flatMap(s => [[arm, [s * 0.27, 0.5, 0.02], ONE, blue, red, undefined, s], [ball, [s * 0.085, 0.84, 0.2], [0.035, 0.045, 0.025], dark, dark]]) : []),
  ].map(([geometry, where, size, a, b, only, arm]) => { const m = new T.InstancedMesh(geometry, std('#ffffff'), n); seats.forEach((s, i) => m.setColorAt(i, s.deer ? b : a)); m.frustumCulled = false; to.add(m); return {m, where: new T.Vector3(...where), size, only, arm} })
  const o = new T.Object3D(), v = new T.Vector3(), Y = new T.Vector3(0, 1, 0), ARMS = {calm: -2.75, rise: -1.1, joy: -0.45, sad: -0.04}; o.rotation.order = 'YXZ'; let next = 0
  return (t, moods) => {
    const lively = moods.some(m => m !== 'calm'); if (!lively && t < next) return; next = t + 0.06
    seats.forEach((s, i) => {
      const mood = moods[s.deer ? 1 : 0], y = s.y + (mood === 'joy' ? Math.abs(Math.sin(t * 7 + s.at)) * 0.45 : mood === 'rise' ? 0.2 + Math.max(0, Math.sin(t * 9 + s.at)) * 0.05 : mood === 'sad' ? -0.07 : Math.max(0, Math.sin(t * 1.7 + s.at)) * 0.05), wave = mood === 'joy' ? Math.sin(t * 13 + s.at) * 0.3 : mood === 'sad' ? Math.sin(t * 2 + s.at) * 0.05 : 0
      for (const p of parts) { v.copy(p.where).multiplyScalar(s.size).applyAxisAngle(Y, s.turned); o.position.set(s.x + v.x, y + v.y, s.z + v.z); o.rotation.set(0, s.turned, p.arm ? p.arm * (ARMS[mood] + wave) : 0); const k = p.only === undefined || p.only === Number(s.deer) ? s.size : 0; o.scale.set(p.size[0] * k, p.size[1] * k, p.size[2] * k); o.updateMatrix(); p.m.setMatrixAt(i, o.matrix) }
    })
    for (const p of parts) p.m.instanceMatrix.needsUpdate = true
  }
}
function around(to) {
  const snow = std('#dbe9fb'), k = vast(), wide = 2 * FIELD.edgeX + 2, long = 2 * FIELD.edgeZ + 2; const ground = mesh(to, new T.CircleGeometry(120 * k, 48).rotateX(-Math.PI / 2), snow, 0, -0.03, 0); ground.receiveShadow = true
  for (const [w, d, x, z] of [[wide, 1, 0, -FIELD.edgeZ - 0.4], [wide, 1, 0, FIELD.edgeZ + 0.4], [1, long, -FIELD.edgeX - 0.4, 0], [1, long, FIELD.edgeX + 0.4, 0]]) { const b = mesh(to, new T.CapsuleGeometry(0.42, Math.max(w, d) - 1, 6, 14), snow, x, 0.12, z); b.rotation[w > d ? 'z' : 'x'] = Math.PI / 2; b.castShadow = b.receiveShadow = true }
  const hill = std('#8fa9d6'); for (let i = 0; i < 16; i++) { const a = i / 16 * 7 + rnd(0, 0.3), h = mesh(to, new T.SphereGeometry(1, 20, 12), hill, Math.cos(a) * 95 * k, -6, Math.sin(a) * 95 * k); h.scale.set(rnd(24, 38), rnd(14, 26), rnd(24, 34)).multiplyScalar(k) }
  const spots = Array.from({length: Math.round(90 * k * k)}, () => { // anywhere around the stands
    let x, z; do { x = rnd(-1, 1) * (FIELD.edgeX + 40); z = rnd(-1, 1) * (FIELD.edgeZ + 40) } while (Math.abs(x) < FIELD.edgeX + 10 && Math.abs(z) < FIELD.edgeZ + 10); return [x, z, rnd(1, 1.9), rnd(0, 7)] }), o = new T.Object3D()
  const layers = [[new T.CylinderGeometry(0.2, 0.25, 1, 7), '#5a3a26', 0.5, 1], ...[0, 1, 2].flatMap(i => [[new T.ConeGeometry(1.6 - i * 0.4, 1.9, 9), '#1f6048', 1.7 + i * 1.05, 1], [new T.ConeGeometry(1.2 - i * 0.32, 1.1, 9), '#eef6ff', 2.17 + i * 1.05, 1]])]
  for (const [geometry, color, y] of layers) { const m = new T.InstancedMesh(geometry, std(color), spots.length); spots.forEach(([x, z, s, a], i) => { o.position.set(x, y * s, z); o.scale.setScalar(s); o.rotation.y = a; o.updateMatrix(); m.setMatrixAt(i, o.matrix) }); m.computeBoundingSphere(); to.add(m) }
}
function floodlights(to) {
  const glow = canvas(128, 128, g => { const s = g.createRadialGradient(64, 64, 0, 64, 64, 64); s.addColorStop(0, '#fffdf2ff'); s.addColorStop(0.18, '#fff4cfaa'); s.addColorStop(0.5, '#cfe0ff26'); s.addColorStop(1, '#cfe0ff00'); g.fillStyle = s; g.fillRect(0, 0, 128, 128) })
  const pole = std('#6c7c99', {metalness: 0.4, roughness: 0.5}), lamp = new T.MeshBasicMaterial({color: '#fffbea', fog: false})
  const far = vast(), up = 15 * far, wide = FIELD.edgeX + 6.5
  for (const x of [-wide, wide]) for (const z of [-FIELD.edgeZ - 5.5, FIELD.edgeZ + 2.5]) {
    mesh(to, new T.CylinderGeometry(0.16, 0.28, up, 10), pole, x, up / 2, z); const g = new T.Group(); g.position.set(x, up + 0.3, z); g.scale.setScalar(far); g.lookAt(0, 0, 0); to.add(g)
    mesh(g, new T.BoxGeometry(3.6, 2, 0.3), pole, 0, 0, -0.2); for (let i = 0; i < 8; i++) mesh(g, new T.CircleGeometry(0.36, 18), lamp, -1.2 + (i % 4) * 0.8, i < 4 ? 0.45 : -0.45, 0.02)
    const s = new T.Sprite(new T.SpriteMaterial({map: glow, blending: T.AdditiveBlending, depthWrite: false, fog: false})); s.scale.setScalar(13 * far); s.position.set(x, up + 0.3, z); to.add(s)
  }
  const moon = new T.Sprite(new T.SpriteMaterial({map: glow, color: '#fff3d0', blending: T.AdditiveBlending, depthWrite: false, fog: false})); moon.scale.setScalar(42 * far); moon.position.set(-38, 52, -90).multiplyScalar(far); to.add(moon); const disc = new T.Sprite(new T.SpriteMaterial({map: canvas(128, 128, g => { g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#ead9a6'; for (const [x, y, r] of [[42, 46, 13], [80, 72, 17], [52, 92, 8]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() } }), depthWrite: false, fog: false})); disc.scale.setScalar(10 * far); disc.position.set(-38.5, 52.7, -91.2).multiplyScalar(far); disc.renderOrder = -1; to.add(disc)
}
function sky(to) {
  const map = canvas(1024, 512, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h / 2 + 20); for (const [at, c] of [[0, '#060d26'], [0.5, '#14265c'], [0.8, '#3b478c'], [1, '#8a6ea8']]) s.addColorStop(at, c); g.fillStyle = s; g.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0.3, 1)})`; const r = rnd(0.4, 1.2); g.fillRect(rnd(0, w), rnd(0, h * 0.4), r, r) } })
  mesh(to, new T.SphereGeometry(140 * vast(), 32, 20), new T.MeshBasicMaterial({map, side: T.BackSide, fog: false, depthWrite: false}), 0, 0, 0)
}
/** Falls around the eyes, wherever they are: each flake is wrapped into a box that moves along */
function snowfall(to) {
  const n = 1500, p = new Float32Array(n * 3).map(() => Math.random() * 24), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3))
  const m = new T.ShaderMaterial({transparent: true, depthWrite: false, uniforms: {t: {value: 0}, px: {value: 1}},
    vertexShader: 'uniform float t, px; varying float a; void main() { vec3 p = position; p.y -= t * (1.1 + fract(p.x * 7.) * .7); p.x += sin(t * .8 + p.z) * .4; p = mod(p - cameraPosition, 24.) - 12.; float d = length(p); a = smoothstep(12., 8., d) * smoothstep(.4, 1.4, d); gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.); gl_PointSize = px * (24. + 26. * fract(position.z * 3.)) / max(gl_Position.w, .8); }',
    fragmentShader: 'varying float a; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(1., 1., 1., a * .85 * smoothstep(.5, .15, d)); }'})
  const s = new T.Points(g, m); s.frustumCulled = false; to.add(s); return m.uniforms
}
function football(to) {
  const map = canvas(512, 256, (g, w, h) => { // black spots at the corners of an icosahedron, as on a real one
    const f = (1 + Math.sqrt(5)) / 2, spots = []; for (const a of [-1, 1]) for (const b of [-f, f]) spots.push([0, a, b], [a, b, 0], [b, 0, a]); const image = g.createImageData(w, h), l = Math.hypot(1, f)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w * 2 * Math.PI, v = y / h * Math.PI, d = [-Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)], near = spots.map(s => (s[0] * d[0] + s[1] * d[1] + s[2] * d[2]) / l).sort((p, q) => q - p); const c = near[0] > 0.945 ? 32 : near[0] - near[1] < 0.02 || Math.abs(near[0] - near[2]) < 0.0 ? 190 : 250; image.data.set([c, c, c + 4, 255], (y * w + x) * 4) }
    g.putImageData(image, 0, 0) })
  const m = mesh(to, new T.SphereGeometry(R, 32, 24), new T.MeshStandardMaterial({map, roughness: 0.45, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.12}), 0, R, 0); m.castShadow = true; return m
}

/** Behind a fast ball: the last places it was at, evenly apart, however many frames a second there are */
function trail(to) {
  const n = 48, apart = 0.09, places = new Float32Array(n * 3), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(places, 3)); g.setAttribute('age', new T.BufferAttribute(new Float32Array(n).map((_, i) => i / n), 1))
  const m = new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: {tint: {value: new T.Color('#cfe6ff')}, seen: {value: 0}, px: {value: 1}},
    vertexShader: 'attribute float age; uniform float px; varying float a; void main() { a = 1. - age; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_PointSize = px * 150. * (1. - age * .8) / max(gl_Position.w, .8); }',
    fragmentShader: 'uniform vec3 tint; uniform float seen; varying float a; void main() { gl_FragColor = vec4(tint, seen * a * a * .28 * smoothstep(.5, .1, length(gl_PointCoord - .5))); }'})
  const p = new T.Points(g, m); p.frustumCulled = false; to.add(p)
  return (t, b, pixels) => {
    const speed = Math.hypot(b.vx, b.vy, b.vz), far = Math.hypot(b.x - places[0], b.z - places[2]) > 3
    if (far) for (let i = 0; i < n; i++) places.set([b.x, b.y, b.z], i * 3)
    for (let d; (d = Math.hypot(b.x - places[0], b.y - places[1], b.z - places[2])) > apart;) { const k = apart / d, next = [b.x, b.y, b.z].map((v, i) => places[i] + (v - places[i]) * k); places.copyWithin(3, 0, (n - 1) * 3); places.set(next, 0) }
    if (speed < 7 && m.uniforms.seen.value < 0.02) for (let i = 0; i < n; i++) places.set([b.x, b.y, b.z], i * 3)
    g.attributes.position.needsUpdate = true; m.uniforms.px.value = pixels
    m.uniforms.seen.value += ((speed > 7 ? 1 : 0) - m.uniforms.seen.value) * 0.15; m.uniforms.tint.value.set(Math.abs(b.spin) > 0.05 ? '#ffc94d' : '#cfe6ff')
  }
}
/** Dots on the grass: the way a curled ball would take */
function dots(to) {
  const n = 26, m = new T.InstancedMesh(new T.CircleGeometry(0.085, 16).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({color: '#ffe04d', transparent: true, opacity: 0.95, depthWrite: false}), n), o = new T.Object3D(); m.frustumCulled = false; m.visible = false; to.add(m)
  return Object.assign(points => { m.visible = Boolean(points); points?.forEach((p, i) => { o.position.set(p.x, 0.035, p.z); o.scale.setScalar(1 + i / n * 0.9); o.updateMatrix(); m.setMatrixAt(i, o.matrix) }); m.instanceMatrix.needsUpdate = true }, {n})
}
/** Under the feet of the teammate who would get a pass */
function ring(to) {
  const m = new T.MeshBasicMaterial({color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false, side: T.DoubleSide}), g = new T.Group(); g.visible = false; to.add(g)
  mesh(g, new T.RingGeometry(0.62, 0.78, 40).rotateX(-Math.PI / 2), m, 0, 0.03, 0)
  const light = canvas(4, 64, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#ffffff00'); s.addColorStop(1, '#ffffff99'); c.fillStyle = s; c.fillRect(0, 0, w, h) })
  mesh(g, new T.CylinderGeometry(0.7, 0.7, 1.7, 32, 1, true), new T.MeshBasicMaterial({map: light, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending}), 0, 0.87, 0)
  return (t, at, on) => { g.visible = on; if (on) { g.position.set(at.x, 0, at.z); g.scale.set(1 + Math.sin(t * 6) * 0.06, 1, 1 + Math.sin(t * 6) * 0.06) } }
}
/** Under the feet of the own player, seen from behind, in the yellow of the arrow on the map */
function mark(to) {
  const g = new T.Group(), flat = (color, y, inner, outer) => { mesh(g, new T.RingGeometry(inner, outer, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({color, transparent: true, depthWrite: false, toneMapped: false}), 0, y, 0).renderOrder = y > 0.03 ? 2 : 1 }
  flat('#0c1c3f', 0.028, 0.56, 0.84); flat('#ffd91a', 0.034, 0.6, 0.8); g.visible = false; to.add(g)
  return Object.assign(at => { g.visible = Boolean(at); if (at) g.position.set(at.x, 0, at.z) }, {root: g})
}

export function stadium(small) {
  const scene = new T.Scene(); scene.fog = new T.Fog('#4a5590', 45, 150); let place, bob, look = {deer: false, fans: false}
  /** Everything that depends on the size of the field, made again for another one. deer: the player is a Reindeer, and so the goal behind them is red; fans: see crowd */
  const build = more => {
    look = {...look, ...more}
    if (place) { scene.remove(place); place.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose() } if (o.isInstancedMesh) o.dispose() }) }
    place = new T.Group(); scene.add(place); scene.fog.near = 45 * vast(); scene.fog.far = 150 * vast(); sky(place); around(place); for (const end of [-1, 1]) goal(place, end, end < 0 !== look.deer); floodlights(place); lawn(place); bob = crowd(place, look.fans); bob(0, calm)
  }
  const lawn = to => { const field = mesh(to, new T.PlaneGeometry(2 * FIELD.edgeX, 2 * FIELD.edgeZ).rotateX(-Math.PI / 2), std('#ffffff', {map: grass()}), 0, 0, 0); field.receiveShadow = true; field.material.map.anisotropy = 8 }
  build()
  scene.add(new T.HemisphereLight('#b9ccff', '#5d7a78', 1.5))
  const sun = new T.DirectionalLight('#fff3dc', 2.6), fill = new T.DirectionalLight('#a9c4ff', 0.9), offset = new T.Vector3(9, 15, 8); fill.position.set(-12, 9, 14); scene.add(sun, sun.target, fill)
  sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); Object.assign(sun.shadow.camera, {left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 45}); sun.shadow.normalBias = 0.03; sun.shadow.radius = 3
  const flakes = snowfall(scene), ball = football(scene), tail = trail(scene), circle = ring(scene), own = mark(scene), path = dots(scene)
  return {scene, build, get look() { return look }, ball, tail, circle, own, path,
    /** How far from its middle the light throws shadows, in m */
    shadows(r) { const c = sun.shadow.camera; if (c.right === r) return; Object.assign(c, {left: -r, right: r, top: r, bottom: -r}); c.updateProjectionMatrix() }, light: at => { sun.target.position.set(at.x, 0, at.z); sun.position.copy(sun.target.position).add(offset) }, 
    /** moods: how the ones of each team in the stands feel, or whether all of them are happy */
    live(t, moods, pixels) { bob(t, moods === true ? ['joy', 'joy'] : moods || calm); flakes.t.value = t; flakes.px.value = pixels }}
}
