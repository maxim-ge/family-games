// The night stadium: the field, the goal, floodlights, a crowd of small Snowmen and Reindeer, trees, hills, and snow
import * as T from 'three'
import {FIELD, GOAL, R} from './play.js'

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t }
const std = (color, more) => new T.MeshStandardMaterial({color, roughness: 0.9, ...more}), rnd = (a, b) => a + Math.random() * (b - a)
const mesh = (to, geometry, material, x, y, z) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); to.add(m); return m }

function grass() {
  const W = 2 * FIELD.edgeX, H = 2 * FIELD.edgeZ, k = 1400 / W
  return canvas(1400, Math.round(H * k), (g, w, h) => {
    const X = x => (x + FIELD.edgeX) * k, Z = z => (z + FIELD.edgeZ) * k
    for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? '#2f7d3f' : '#3a9149'; g.fillRect(0, i * h / 14, w, h / 14 + 1) }
    for (let i = 0; i < 60000; i++) { g.fillStyle = Math.random() < 0.5 ? '#1d5c2c33' : '#8fdc7a26'; g.fillRect(rnd(0, w), rnd(0, h), 1.5, rnd(2, 7)) }
    const snow = (x, y, r) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, '#f4f9ffcc'); s.addColorStop(1, '#f4f9ff00'); g.fillStyle = s; g.fillRect(x - r, y - r, 2 * r, 2 * r) }
    for (let i = 0; i < 46; i++) snow(rnd(0, w), rnd(0, h), rnd(12, 46))
    for (let i = 0; i < 420; i++) { const side = i % 4, d = Math.random() ** 2 * 80; snow(side < 2 ? (side ? w - d : d) : rnd(0, w), side < 2 ? rnd(0, h) : side === 2 ? d : h - d, rnd(30, 90)) }
    g.strokeStyle = '#ffffffe8'; g.lineWidth = 0.1 * k; g.strokeRect(X(-FIELD.x), Z(-FIELD.z), 2 * FIELD.x * k, 2 * FIELD.z * k)
    g.beginPath(); g.moveTo(X(-FIELD.x), Z(0)); g.lineTo(X(FIELD.x), Z(0)); g.stroke(); g.beginPath(); g.arc(X(0), Z(0), 2.6 * k, 0, 7); g.stroke()
    for (const s of [-1, 1]) g.strokeRect(X(-4.6), s < 0 ? Z(-FIELD.z) : Z(FIELD.z - 4), 9.2 * k, 4 * k)
    g.fillStyle = '#fff'; for (const z of [0, -FIELD.z + 5.5, FIELD.z - 5.5]) { g.beginPath(); g.arc(X(0), Z(z), 0.12 * k, 0, 7); g.fill() }
  })
}
function goal(to) {
  const g = new T.Group(), white = std('#ffffff', {roughness: 0.35, emissive: '#ffffff', emissiveIntensity: 0.12}); to.add(g); g.position.z = GOAL.z
  const post = (x, y, z, l, turned) => { const m = mesh(g, new T.CylinderGeometry(0.07, 0.07, l, 16), white, x, y, z); if (turned) m.rotation.z = Math.PI / 2; m.castShadow = true }
  post(-GOAL.x, GOAL.y / 2, 0, GOAL.y); post(GOAL.x, GOAL.y / 2, 0, GOAL.y); post(0, GOAL.y, 0, 2 * GOAL.x + 0.14, true)
  const web = canvas(64, 64, c => { c.strokeStyle = '#ffffff'; c.lineWidth = 5; c.strokeRect(0, 0, 64, 64) }); web.wrapS = web.wrapT = T.RepeatWrapping
  const net = (w, h, x, y, z, rx, ry) => { const map = web.clone(); map.repeat.set(w * 6, h * 6); const m = mesh(g, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({map, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false}), x, y, z); m.rotation.set(rx, ry, 0) }
  net(2 * GOAL.x, GOAL.y, 0, GOAL.y / 2, -GOAL.deep, 0, 0); net(2 * GOAL.x, GOAL.deep, 0, GOAL.y, -GOAL.deep / 2, Math.PI / 2, 0); for (const s of [-1, 1]) net(GOAL.deep, GOAL.y, s * GOAL.x, GOAL.y / 2, -GOAL.deep / 2, 0, Math.PI / 2)
}
/** Rows of small ones on steps of snow, on three sides; they bob, and jump at a goal */
function crowd(to) {
  const seats = [], step = std('#c9dcf2')
  const stand = (x, z, turned, width) => { for (let row = 0; row < 3; row++) {
    const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = turned; to.add(g); const y = 0.7 + row * 0.75
    const s = mesh(g, new T.BoxGeometry(width, y, 1.3), step, 0, y / 2, -row * 1.3); s.receiveShadow = true
    for (let i = 0; i < width / 1.15; i++) if (Math.random() < 0.86) { const p = new T.Vector3(-width / 2 + 0.6 + i * 1.15 + rnd(-0.15, 0.15), y, -row * 1.3).applyAxisAngle(new T.Vector3(0, 1, 0), turned); seats.push({x: x + p.x, y, z: z + p.z, turned, size: rnd(0.8, 1.05), at: rnd(0, 7), deer: Math.random() < 0.5}) }
  } }
  stand(0, -FIELD.edgeZ - 1.6, 0, 23); stand(-FIELD.edgeX - 1.6, 0, Math.PI / 2, 30); stand(FIELD.edgeX + 1.6, 0, -Math.PI / 2, 30)
  const ball = new T.SphereGeometry(1, 12, 9), n = seats.length, white = new T.Color('#eef6ff'), brown = new T.Color('#a0653a'), blue = new T.Color('#2f86e0'), red = new T.Color('#d8303c'), dark = new T.Color('#22324a'), horn = new T.Color('#e2c08c')
  const parts = [ // where, how large, the color for a Snowman and for a Reindeer, and, when only one of them has it, 0 or 1
    [ball, [0, 0.3, 0], [0.33, 0.32, 0.31], white, brown], [ball, [0, 0.78, 0], [0.24, 0.23, 0.22], white, brown], [new T.TorusGeometry(1, 0.3, 6, 14).rotateX(Math.PI / 2), [0, 0.58, 0], [0.19, 0.19, 0.19], blue, red],
    [new T.ConeGeometry(1, 1, 8).rotateX(Math.PI / 2), [0, 0.76, 0.3], [0.045, 0.045, 0.2], new T.Color('#ff8a2a'), red], [new T.CylinderGeometry(1, 1, 1, 10), [0, 1.06, 0], [0.16, 0.24, 0.16], dark, dark, 0], [new T.CylinderGeometry(1.5, 1.5, 0.1, 12), [0, 0.95, 0], [0.16, 0.24, 0.16], dark, dark, 0],
    ...[-1, 1].flatMap(s => [[new T.CylinderGeometry(0.03, 0.035, 0.4, 5).rotateZ(s * -0.5), [s * 0.17, 1.12, 0], [1, 1, 1], horn, horn, 1], [new T.CylinderGeometry(0.022, 0.025, 0.2, 5).rotateZ(s * -1.3), [s * 0.27, 1.12, 0], [1, 1, 1], horn, horn, 1]]),
  ].map(([geometry, where, size, a, b, only]) => { const m = new T.InstancedMesh(geometry, std('#ffffff'), n); seats.forEach((s, i) => m.setColorAt(i, s.deer ? b : a)); m.frustumCulled = false; to.add(m); return {m, where: new T.Vector3(...where), size, only} })
  const o = new T.Object3D(), v = new T.Vector3(), Y = new T.Vector3(0, 1, 0); let next = 0
  return (t, joy) => {
    if (!joy && t < next) return; next = t + 0.06
    seats.forEach((s, i) => { const y = s.y + (joy ? Math.abs(Math.sin(t * 7 + s.at)) * 0.45 : Math.max(0, Math.sin(t * 1.7 + s.at)) * 0.05); for (const p of parts) { v.copy(p.where).multiplyScalar(s.size).applyAxisAngle(Y, s.turned); o.position.set(s.x + v.x, y + v.y, s.z + v.z); o.rotation.y = s.turned; const k = p.only === undefined || p.only === Number(s.deer) ? s.size : 0; o.scale.set(p.size[0] * k, p.size[1] * k, p.size[2] * k); o.updateMatrix(); p.m.setMatrixAt(i, o.matrix) } })
    for (const p of parts) p.m.instanceMatrix.needsUpdate = true
  }
}
function around(to) {
  const snow = std('#dbe9fb'); const ground = mesh(to, new T.CircleGeometry(120, 48).rotateX(-Math.PI / 2), snow, 0, -0.03, 0); ground.receiveShadow = true
  for (const [w, d, x, z] of [[27, 1, 0, -FIELD.edgeZ - 0.4], [27, 1, 0, FIELD.edgeZ + 0.4], [1, 37, -FIELD.edgeX - 0.4, 0], [1, 37, FIELD.edgeX + 0.4, 0]]) { const b = mesh(to, new T.CapsuleGeometry(0.42, Math.max(w, d) - 1, 6, 14), snow, x, 0.12, z); b.rotation[w > d ? 'z' : 'x'] = Math.PI / 2; b.castShadow = b.receiveShadow = true }
  const hill = std('#8fa9d6'); for (let i = 0; i < 16; i++) { const a = i / 16 * 7 + rnd(0, 0.3), h = mesh(to, new T.SphereGeometry(1, 20, 12), hill, Math.cos(a) * 95, -6, Math.sin(a) * 95); h.scale.set(rnd(24, 38), rnd(14, 26), rnd(24, 34)) }
  const spots = Array.from({length: 90}, () => { const a = rnd(0, 7), d = rnd(31, 62); return [Math.cos(a) * d, Math.sin(a) * d, rnd(1, 1.9), rnd(0, 7)] }), o = new T.Object3D()
  const layers = [[new T.CylinderGeometry(0.2, 0.25, 1, 7), '#5a3a26', 0.5, 1], ...[0, 1, 2].flatMap(i => [[new T.ConeGeometry(1.6 - i * 0.4, 1.9, 9), '#1f6048', 1.7 + i * 1.05, 1], [new T.ConeGeometry(1.2 - i * 0.32, 1.1, 9), '#eef6ff', 2.17 + i * 1.05, 1]])]
  for (const [geometry, color, y] of layers) { const m = new T.InstancedMesh(geometry, std(color), spots.length); spots.forEach(([x, z, s, a], i) => { o.position.set(x, y * s, z); o.scale.setScalar(s); o.rotation.y = a; o.updateMatrix(); m.setMatrixAt(i, o.matrix) }); m.computeBoundingSphere(); to.add(m) }
}
function floodlights(to) {
  const glow = canvas(128, 128, g => { const s = g.createRadialGradient(64, 64, 0, 64, 64, 64); s.addColorStop(0, '#fffdf2ff'); s.addColorStop(0.18, '#fff4cfaa'); s.addColorStop(0.5, '#cfe0ff26'); s.addColorStop(1, '#cfe0ff00'); g.fillStyle = s; g.fillRect(0, 0, 128, 128) })
  const pole = std('#6c7c99', {metalness: 0.4, roughness: 0.5}), lamp = new T.MeshBasicMaterial({color: '#fffbea', fog: false})
  for (const x of [-19, 19]) for (const z of [-23, 20]) {
    mesh(to, new T.CylinderGeometry(0.16, 0.28, 15, 10), pole, x, 7.5, z); const g = new T.Group(); g.position.set(x, 15.3, z); g.lookAt(0, 0, 0); to.add(g)
    mesh(g, new T.BoxGeometry(3.6, 2, 0.3), pole, 0, 0, -0.2); for (let i = 0; i < 8; i++) mesh(g, new T.CircleGeometry(0.36, 18), lamp, -1.2 + (i % 4) * 0.8, i < 4 ? 0.45 : -0.45, 0.02)
    const s = new T.Sprite(new T.SpriteMaterial({map: glow, blending: T.AdditiveBlending, depthWrite: false, fog: false})); s.scale.setScalar(13); s.position.set(x, 15.3, z); to.add(s)
  }
  const moon = new T.Sprite(new T.SpriteMaterial({map: glow, color: '#fff3d0', blending: T.AdditiveBlending, depthWrite: false, fog: false})); moon.scale.setScalar(42); moon.position.set(-38, 52, -90); to.add(moon); const disc = new T.Sprite(new T.SpriteMaterial({map: canvas(128, 128, g => { g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#ead9a6'; for (const [x, y, r] of [[42, 46, 13], [80, 72, 17], [52, 92, 8]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() } }), depthWrite: false, fog: false})); disc.scale.setScalar(10); disc.position.set(-38.5, 52.7, -91.2); disc.renderOrder = -1; to.add(disc)
}
function sky(to) {
  const map = canvas(1024, 512, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h / 2 + 20); for (const [at, c] of [[0, '#060d26'], [0.5, '#14265c'], [0.8, '#3b478c'], [1, '#8a6ea8']]) s.addColorStop(at, c); g.fillStyle = s; g.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0.3, 1)})`; const r = rnd(0.4, 1.2); g.fillRect(rnd(0, w), rnd(0, h * 0.4), r, r) } })
  mesh(to, new T.SphereGeometry(140, 32, 20), new T.MeshBasicMaterial({map, side: T.BackSide, fog: false, depthWrite: false}), 0, 0, 0)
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
  const m = new T.MeshBasicMaterial({color: '#ffe04d', transparent: true, opacity: 0.95, depthWrite: false, side: T.DoubleSide}), g = new T.Group(); g.visible = false; to.add(g)
  mesh(g, new T.RingGeometry(0.62, 0.78, 40).rotateX(-Math.PI / 2), m, 0, 0.03, 0)
  const light = canvas(4, 64, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#ffe04d00'); s.addColorStop(1, '#ffe04d99'); c.fillStyle = s; c.fillRect(0, 0, w, h) })
  mesh(g, new T.CylinderGeometry(0.7, 0.7, 1.7, 32, 1, true), new T.MeshBasicMaterial({map: light, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending}), 0, 0.87, 0)
  return (t, at, on) => { g.visible = on; if (on) { g.position.set(at.x, 0, at.z); g.scale.set(1 + Math.sin(t * 6) * 0.06, 1, 1 + Math.sin(t * 6) * 0.06) } }
}

export function stadium(small) {
  const scene = new T.Scene(); scene.fog = new T.Fog('#4a5590', 45, 150); sky(scene); around(scene); goal(scene); floodlights(scene)
  const field = mesh(scene, new T.PlaneGeometry(2 * FIELD.edgeX, 2 * FIELD.edgeZ).rotateX(-Math.PI / 2), std('#ffffff', {map: grass()}), 0, 0, 0); field.receiveShadow = true; field.material.map.anisotropy = 8
  scene.add(new T.HemisphereLight('#b9ccff', '#5d7a78', 1.5))
  const sun = new T.DirectionalLight('#fff3dc', 2.6), fill = new T.DirectionalLight('#a9c4ff', 0.9), offset = new T.Vector3(9, 15, 8); fill.position.set(-12, 9, 14); scene.add(sun, sun.target, fill)
  sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); Object.assign(sun.shadow.camera, {left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 45}); sun.shadow.normalBias = 0.03; sun.shadow.radius = 3
  const bob = crowd(scene), flakes = snowfall(scene), ball = football(scene), tail = trail(scene), circle = ring(scene), path = dots(scene); bob(0, false)
  return {scene, ball, tail, circle, path, light: at => { sun.target.position.set(at.x, 0, at.z); sun.position.copy(sun.target.position).add(offset) }, live(t, joy, pixels) { bob(t, joy); flakes.t.value = t; flakes.px.value = pixels }}
}
