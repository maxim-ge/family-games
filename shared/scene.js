// The drawings, all SVG made here: the winter scene behind the page, the garland,
// the snow, and the characters of the teams. No text of a person ever goes in.
const r = (from, to) => from + Math.random() * (to - from)
const n = x => Math.round(x * 10) / 10
const BULBS = ['#ff4d4d', '#ffd23f', '#4fd17c', '#53b4ff', '#ff8ad1']

// Characters and icons, each in a box of 100 by 100

const SNOWMAN = `<ellipse cx="50" cy="93" rx="33" ry="6" fill="#0003"/>
<path d="M22 60Q8 50 5 36M8 45l-7-2M78 60q14-10 17-24M92 45l7-2" stroke="#6b432c" stroke-width="3" fill="none" stroke-linecap="round"/>
<circle cx="50" cy="71" r="25" fill="url(#g-snow)"/><circle cx="50" cy="38" r="20" fill="url(#g-snow)"/>
<path d="M33 51q17 11 34 0l2 7q-19 12-38 0z" fill="#e23b43"/><path d="M60 56l9 21-9 3-7-21z" fill="#c22831"/><path d="M61 76l7-2" stroke="#fff" stroke-width="2"/>
<circle cx="43" cy="34" r="2.7" fill="#1e2a38"/><circle cx="57" cy="34" r="2.7" fill="#1e2a38"/><circle cx="44" cy="33" r=".9" fill="#fff"/><circle cx="58" cy="33" r=".9" fill="#fff"/>
<circle cx="37" cy="42" r="3.6" fill="#ffb3b3" opacity=".7"/><circle cx="63" cy="42" r="3.6" fill="#ffb3b3" opacity=".7"/>
<path d="M49 37l18 4.500-17 3.500q-4-4-1-8z" fill="#ff8a2a"/><path d="M41 45q8 7 15 2.500" stroke="#1e2a38" stroke-width="2" fill="none" stroke-linecap="round"/>
<circle cx="45" cy="70" r="2.600" fill="#1e2a38"/><circle cx="45" cy="80" r="2.600" fill="#1e2a38"/>
<path d="M27 21q23 8 46 0l1 4q-24 9-48 0z" fill="#22324a"/><path d="M34 3q16-4 32 0l1 19q-17 5-34 0z" fill="#2d4162"/><path d="M33.200 15q17 5 33.600 0l.2 7q-17 5-34 0z" fill="#e23b43"/>`

const DEER_HEAD = `<ellipse cx="50" cy="94" rx="26" ry="5" fill="#0003"/>
<g fill="none" stroke="#d9a566" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M38 32Q28 26 26 6M29 21Q17 20 13 9M33 27q-10 4-18 0"/><path d="M62 32q10-6 12-26M71 21q12-1 16-12M67 27q10 4 18 0"/></g>
<path d="M30 41Q12 32 8 44q8 12 23 9zM70 41q18-9 22 3-8 12-23 9z" fill="#9a5f34"/><path d="M27 43q-9-4-14 1 6 6 15 5zM73 43q9-4 14 1-6 6-15 5z" fill="#f0b9a0"/>
<path d="M50 27c-17 0-23 13-21 27 2 12 6 17 6 25 0 9 7 14 15 14s15-5 15-14c0-8 4-13 6-25 2-14-4-27-21-27z" fill="url(#g-deer)"/>
<path d="M50 59c-10 0-16 7-16 17s7 17 16 17 16-7 16-17-6-17-16-17z" fill="#f3d9b8"/><path d="M44 28q6 8 12 0-2 12-6 13-4-1-6-13z" fill="#7b4826"/>
<ellipse cx="39" cy="51" rx="4" ry="5" fill="#2a1a12"/><ellipse cx="61" cy="51" rx="4" ry="5" fill="#2a1a12"/><circle cx="40.500" cy="49" r="1.500" fill="#fff"/><circle cx="62.500" cy="49" r="1.500" fill="#fff"/>
<circle cx="50" cy="69" r="13" fill="#ff3b3b" opacity=".25" class="nose"/><ellipse cx="50" cy="69" rx="8" ry="6.500" fill="#e8262e"/><ellipse cx="47.500" cy="66.500" rx="2.500" ry="1.600" fill="#fff" opacity=".8"/>
<path d="M42 81q8 7 16 0" stroke="#7b4826" stroke-width="2.400" fill="none" stroke-linecap="round"/>`

const GIFT = `<rect x="12" y="42" width="76" height="50" rx="5" fill="#fff3d6"/><path d="M12 47q0-5 5-5h66q5 0 5 5v8H12z" fill="#0002"/><rect x="7" y="32" width="86" height="19" rx="5" fill="#fffaf0"/><path d="M42 32h16v60H42z" fill="#2f9e5b"/><path d="M50 32C36 6 14 10 20 24q4 8 30 8zM50 32C64 6 86 10 80 24q-4 8-30 8z" fill="none" stroke="#2f9e5b" stroke-width="7" stroke-linejoin="round"/><circle cx="50" cy="31" r="7" fill="#257d48"/>`
const BOT = `<path d="M50 20V8" stroke="#b9cad6" stroke-width="5"/><circle cx="50" cy="8" r="7" fill="#ffd23f"/><rect x="4" y="44" width="10" height="22" rx="5" fill="#8fa9ba"/><rect x="86" y="44" width="10" height="22" rx="5" fill="#8fa9ba"/><rect x="14" y="20" width="72" height="66" rx="18" fill="#cfdde6"/><rect x="23" y="33" width="54" height="28" rx="13" fill="#17384a"/><circle cx="38" cy="47" r="6" fill="#7df0c0"/><circle cx="62" cy="47" r="6" fill="#7df0c0"/><path d="M36 72h28" stroke="#5d7889" stroke-width="5" stroke-linecap="round"/>`

const SPEAKER = '<path d="M8 36h18l26-22v72L26 64H8z" fill="currentColor"/>'
const SOUND = SPEAKER + '<path d="M64 34q12 16 0 32M76 22q24 28 0 56" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>'
const MUTE = SPEAKER + '<path d="M66 38l24 24M90 38L66 62" stroke="#ff8f86" stroke-width="9" stroke-linecap="round"/>'

/** A tier by tier fir: x of its trunk, y of the ground, its height */
function fir(x, y, h, {dark, light, snow = '#fff', tiers = 4}) {
  let out = `<rect x="${n(x - h * 0.035)}" y="${n(y - h * 0.12)}" width="${n(h * 0.07)}" height="${n(h * 0.13)}" fill="#4a2f22"/>`
  for (let i = tiers - 1; i >= 0; i--) {
    const step = 0.62 / tiers, top = y - h + i * h * step, bottom = top + h * 0.32, w = h * (0.12 + i * 0.24 / tiers), m = (top + bottom) / 2
    const side = (s, k = 1) => `C${n(x + s * w * 0.18)} ${n(m)} ${n(x + s * w * 0.6)} ${n(bottom - h * 0.05)} ${n(x + s * w * k)} ${n(bottom)}`
    const skirt = `Q${n(x + w * 0.72)} ${n(bottom + h * 0.035)} ${n(x + w * 0.42)} ${n(bottom + h * 0.012)}Q${n(x + w * 0.15)} ${n(bottom + h * 0.05)} ${n(x - w * 0.12)} ${n(bottom + h * 0.018)}Q${n(x - w * 0.5)} ${n(bottom + h * 0.05)} ${n(x - w)} ${n(bottom)}`
    out += `<path d="M${n(x)} ${n(top)}${side(1)}${skirt}C${n(x - w * 0.6)} ${n(bottom - h * 0.05)} ${n(x - w * 0.18)} ${n(m)} ${n(x)} ${n(top)}z" fill="${dark}"/>`
    out += `<path d="M${n(x)} ${n(top)}C${n(x - w * 0.18)} ${n(m)} ${n(x - w * 0.6)} ${n(bottom - h * 0.05)} ${n(x - w)} ${n(bottom)}Q${n(x - w * 0.5)} ${n(bottom + h * 0.03)} ${n(x - w * 0.1)} ${n(bottom)}Q${n(x - w * 0.1)} ${n(m)} ${n(x)} ${n(top)}z" fill="${light}"/>`
    if (snow) out += `<path d="M${n(x)} ${n(top - h * 0.01)}Q${n(x + w * 0.2)} ${n(m - h * 0.02)} ${n(x + w * 0.5)} ${n(bottom - h * 0.085)}Q${n(x + w * 0.36)} ${n(bottom - h * 0.09)} ${n(x + w * 0.27)} ${n(bottom - h * 0.12)}Q${n(x + w * 0.12)} ${n(bottom - h * 0.07)} ${n(x)} ${n(bottom - h * 0.125)}Q${n(x - w * 0.16)} ${n(bottom - h * 0.06)} ${n(x - w * 0.29)} ${n(bottom - h * 0.105)}Q${n(x - w * 0.4)} ${n(bottom - h * 0.07)} ${n(x - w * 0.52)} ${n(bottom - h * 0.08)}Q${n(x - w * 0.2)} ${n(m - h * 0.02)} ${n(x)} ${n(top - h * 0.01)}z" fill="${snow}"/>`
  }
  return out
}

/** The tree of the village, with its lights, balls, and star */
function christmasTree(x, y, h) {
  let out = `<ellipse cx="${x}" cy="${y - h * 0.4}" rx="${h * 0.62}" ry="${h * 0.62}" fill="url(#g-glow)"/>` + fir(x, y, h, {dark: '#125238', light: '#1f7a50', snow: null, tiers: 5})
  let k = 0
  for (let i = 0; i < 5; i++) {
    const yy = y - h * (0.79 - i * 0.135), w = h * (0.055 + i * 0.052)
    out += `<path d="M${n(x - w)} ${n(yy - h * 0.012)}Q${x} ${n(yy + h * 0.075)} ${n(x + w)} ${n(yy - h * 0.03)}" fill="none" stroke="#ffe08a" stroke-width="${n(h * 0.009)}" stroke-linecap="round"/>`
    for (let j = 0; j <= i + 1; j++) {
      const p = i + 1 ? j / (i + 1) : 0.5, bx = x - w + 2 * w * p, by = yy + h * (0.035 * Math.sin(Math.PI * p) + 0.018), c = BULBS[k % 5], s = h * 0.021
      out += `<g class="lamp" style="--w:-${(k++ * 0.7) % 3}s"><circle cx="${n(bx)}" cy="${n(by)}" r="${n(s * 2.3)}" fill="${c}" opacity=".28"/><circle cx="${n(bx)}" cy="${n(by)}" r="${n(s)}" fill="${c}"/><circle cx="${n(bx - s * 0.3)}" cy="${n(by - s * 0.35)}" r="${n(s * 0.28)}" fill="#fff" opacity=".85"/></g>`
    }
  }
  const star = Array.from({length: 10}, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = h * (i % 2 ? 0.026 : 0.062); return `${n(x + q * Math.cos(a))},${n(y - h * 1.01 + q * Math.sin(a))}` }).join(' ')
  return out + `<circle class="lamp" cx="${x}" cy="${n(y - h * 1.01)}" r="${n(h * 0.14)}" fill="url(#g-star)"/><polygon points="${star}" fill="#ffe680" stroke="#ffb400" stroke-width="2" stroke-linejoin="round"/>`
}

const gift = (x, y, s, box, ribbon) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-26" y="-38" width="52" height="38" rx="3" fill="${box}"/><path d="M8-38h18V0H8z" fill="#0002"/><rect x="-30" y="-48" width="60" height="13" rx="3" fill="${box}"/><path d="M-30-38h60v3h-60z" fill="#0003"/><path d="M-6-48H6V0H-6z" fill="${ribbon}"/><path d="M0-48C-10-68-26-62-20-53q4 5 20 5zM0-48c10-20 26-14 20-5q-4 5-20 5z" fill="none" stroke="${ribbon}" stroke-width="5" stroke-linejoin="round"/><path d="M-30-48q15-9 30-3 15-7 30 2v3h-60z" fill="#fff" opacity=".92"/></g>`

const cottage = `<g transform="translate(300 372)">
<g class="smoke" fill="#dfe9f5"><circle cx="72" cy="-176" r="9"/><circle cx="80" cy="-196" r="13"/><circle cx="72" cy="-222" r="17"/></g>
<path d="M60-160h26v55H60z" fill="#8d4a3a"/><path d="M56-168q17-9 34 0v10H56z" fill="#fff"/>
<path d="M-90-92H90V0H-90z" fill="#7a452b"/><path d="M-90-74H90M-90-55H90M-90-36H90M-90-17H90" stroke="#5e331f" stroke-width="3"/><path d="M0-172L96-88H-96z" fill="#6a3a24"/>
<circle cx="0" cy="-116" r="15" fill="#ffd977" stroke="#4d2918" stroke-width="5"/><path d="M0-131v30M-15-116h30" stroke="#4d2918" stroke-width="3"/>
${[-60, 60].map(x => `<ellipse cx="${x}" cy="-48" rx="50" ry="44" fill="url(#g-window)"/><rect x="${x - 20}" y="-68" width="40" height="38" rx="3" fill="#ffd977" stroke="#4d2918" stroke-width="5"/><path d="M${x}-68v38M${x - 20}-49h40" stroke="#4d2918" stroke-width="3"/><path d="M${x - 25}-29q25-9 50 0v6h-50z" fill="#fff"/>`).join('')}
<path d="M-17 0v-50q17-17 34 0V0z" fill="#b5303a"/><circle cx="0" cy="-36" r="9" fill="none" stroke="#2f9e5b" stroke-width="5"/><circle cx="0" cy="-27" r="3" fill="#ffd23f"/><circle cx="11" cy="-18" r="2" fill="#ffd977"/>
<path d="M0-190q8 0 14 7l100 90q8 9-2 14-9 4-15-5-9 9-18-3-8 9-17-1-9 7-16-9L0-146l-46 47q-8 15-17 8-8 11-17 2-9 11-17 1-7 9-16 4-9-6-1-13l100-88q6-5 14-5z" fill="#fff"/><path d="M0-146l46 47M0-146l-46 47" stroke="#cfe0f2" stroke-width="4" fill="none"/>
<path d="M-108 6q30-18 62-6 46-11 92 0 34-11 62 6z" fill="#fff"/></g>`

const DEER = `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M-34-44l-6 44M-22-42l0 42M24-44l-2 44M35-46l7 46" stroke="#7b4826" stroke-width="8"/><path d="M-40-3h1M-22-3h1M22-3h1M42-3h1" stroke="#33201a" stroke-width="9"/>
<path d="M58-108q-14-18-8-38M52-126q-13-2-18-15M66-108q8-18 24-28M76-123q13 3 22-6" stroke="#d9a566" stroke-width="5"/></g>
<path d="M-46-56q-8-10-3-16 8 1 10 9z" fill="#f3d9b8"/><path d="M-44-54Q-42-76-14-74h28Q32-78 40-100q6-14 24-12 9 1 13 10l14 9q7 8-2 14-11 5-23 0-6 26-16 38-12 15-46 11-47 6-48-24z" fill="url(#g-deer)"/>
<path d="M50-105q-14-9-21-1 7 10 19 9z" fill="#7b4826"/><path d="M39-88q16 12 29 8l-3 11q-17 3-32-9z" fill="#2f9e5b"/><path d="M41-74l-7 20 9 2 6-19z" fill="#257d48"/><circle cx="69" cy="-101" r="3" fill="#2a1a12"/><circle class="nose" cx="93" cy="-88" r="13" fill="#ff3b3b" opacity=".3"/><circle cx="93" cy="-88" r="6" fill="#e8262e"/>
<path d="M-30-73q8-5 16-2M-6-74q8-5 16-1" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>`

const FLYING = x => `<g transform="translate(${x} 0)"><path d="M0 0q14-12 34-8 9-1 14-13l5 1 8 4 7 6-9 3q-4 13-13 18l13 5-3 3-17-5-20 0-13 9-3-3 9-10-9-6z"/><path d="M54-19q-6-8-2-15M50-26l-6-4M58-19q2-8 9-11M61-25l0-7" fill="none" stroke="#101c3a" stroke-width="2.500" stroke-linecap="round"/></g>`
const SLEIGH = `<svg viewBox="-150 -62 450 100" class="sleigh"><g fill="#101c3a"><path d="M-140-20q8 32 40 32h56q18 0 22-22l-8-2q-6 10-20 8-24 0-32-12-10-14-30-10-8-14-22-9-12 4-6 15z"/><path d="M-136 26h118q14 0 16-12" fill="none" stroke="#101c3a" stroke-width="4" stroke-linecap="round"/><path d="M-116 12v13M-46 12v13" stroke="#101c3a" stroke-width="4"/><path d="M-128-18q-14-34 14-34 22 4 14 38z"/><path d="M-90-8q-3-26 14-28 18 0 17 26z"/><circle cx="-73" cy="-42" r="9"/><path d="M-83-45q4-16 18-12-10 0-1 13z"/><circle cx="-90" cy="-45" r="3.500"/><path d="M-66-28l22 8" stroke="#101c3a" stroke-width="6" stroke-linecap="round"/>${[20, 110, 200].map(FLYING).join('')}<path d="M-45-20Q0-12 50 0t90 0 90 0" fill="none" stroke="#101c3a" stroke-width="1.500"/></g><circle class="nose" cx="268" cy="-10" r="7" fill="#ff3b3b"/></svg>`

const DEFS = `<defs>
<radialGradient id="g-snow" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#eef5fc"/><stop offset="1" stop-color="#b4cde6"/></radialGradient>
<linearGradient id="g-deer" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8763f"/><stop offset="1" stop-color="#935a30"/></linearGradient>
<radialGradient id="g-glow"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".5"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
<radialGradient id="g-star"><stop offset="0" stop-color="#fff3b0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd23f" stop-opacity="0"/></radialGradient>
<radialGradient id="g-window"><stop offset="0" stop-color="#ffc94d" stop-opacity=".6"/><stop offset="1" stop-color="#ffc94d" stop-opacity="0"/></radialGradient>
<linearGradient id="g-h1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d7fb5"/><stop offset="1" stop-color="#3f5f96"/></linearGradient>
<linearGradient id="g-h2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a3c0e2"/><stop offset="1" stop-color="#7599c8"/></linearGradient>
<linearGradient id="g-h3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f9ff"/><stop offset="1" stop-color="#b5cfea"/></linearGradient>
<linearGradient id="g-aurora" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ff0b4" stop-opacity="0"/><stop offset=".6" stop-color="#5ff0b4" stop-opacity=".5"/><stop offset="1" stop-color="#58b8ff" stop-opacity="0"/></linearGradient>
</defs>`

const FAR = {dark: '#2b4a7d', light: '#355890', snow: '#8aa9d3'}, NEAR = {dark: '#17493f', light: '#226454', snow: '#f4f9ff'}
const village = () => `<svg class="village" viewBox="0 0 1600 480" preserveAspectRatio="xMidYMax slice">
<path d="M0 250Q160 150 330 215T700 190t340 20 300-40 260 60v250H0z" fill="url(#g-h1)"/>
${[40, 95, 150, 520, 565, 615, 660, 960, 1010, 1075, 1130, 1420, 1475, 1530, 1580].map((x, i) => fir(x, 262 + (i * 37) % 26, 84 + (i * 53) % 46, FAR)).join('')}
<path d="M0 320q200-80 420-30t420-10 380-10 380 0v210H0z" fill="url(#g-h2)"/>
${[[60, 380, 190], [140, 372, 140], [455, 362, 150], [520, 380, 205], [1120, 368, 160], [1420, 384, 215], [1510, 370, 160], [1585, 392, 200]].map(([x, y, h]) => fir(x, y, h, NEAR)).join('')}
${cottage}
<path d="M0 392q190-46 390-22 210 30 410 4t390 6 410-22v122H0z" fill="url(#g-h3)"/>
<path d="M300 372q18 30-22 52t10 56h64q-54-26-10-54t-8-54z" fill="#93b2d6" opacity=".55"/>
${christmasTree(800, 418, 330)}
<ellipse cx="800" cy="420" rx="120" ry="14" fill="#8fb0d4" opacity=".5"/>
${gift(728, 434, 1, '#d6303a', '#ffe08a')}${gift(868, 432, 0.9, '#2d6fc4', '#fff')}${gift(782, 446, 0.75, '#ffd23f', '#d6303a')}${gift(828, 448, 0.62, '#2f9e5b', '#ffe08a')}
<g transform="translate(575 312) scale(1.35)">${SNOWMAN}</g>
<g transform="translate(985 440) scale(-1.05 1.05)"><ellipse cx="0" cy="0" rx="56" ry="7" fill="#7fa3cc" opacity=".6"/>${DEER}</g>
<path d="M0 452q160-24 330-6t360 2 370 4 540-8v36H0z" fill="#fff"/></svg>`

const sky = () => `<svg class="stars">${Array.from({length: 90}, () => `<circle cx="${n(r(0, 100))}%" cy="${n(r(0, 75))}%" r="${n(r(0.6, 1.9))}" fill="#fff" class="${Math.random() < 0.3 ? 'lamp' : ''}" style="--w:-${n(r(0, 3))}s" opacity="${n(r(0.4, 1))}"/>`).join('')}</svg>
<svg class="aurora" viewBox="0 0 1000 300" preserveAspectRatio="none"><path d="M0 190Q160 60 330 150t330-40 340 50V40Q820-20 660 20T330 40 0 60z" fill="url(#g-aurora)"/><path d="M0 250Q220 130 430 210t570-70V60Q760 60 560 110T0 120z" fill="url(#g-aurora)"/></svg>
<svg class="moon" viewBox="0 0 200 200"><circle cx="100" cy="100" r="100" fill="url(#g-glow)"/><circle cx="100" cy="100" r="58" fill="#fff6d8"/><g fill="#ead9a6" opacity=".7"><circle cx="82" cy="82" r="11"/><circle cx="121" cy="100" r="15"/><circle cx="92" cy="124" r="8"/><circle cx="116" cy="66" r="6"/></g></svg>${SLEIGH}`

const FLAKE = `<g stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none">${[0, 60, 120].map(a => `<path transform="rotate(${a} 50 50)" d="M50 6v88M50 22L38 11M50 22l12-11M50 78L38 89M50 78l12 11"/>`).join('')}</g>`
const flakes = () => Array.from({length: innerWidth < 700 ? 20 : 42}, (_, i) => {
  const big = i % 3 === 0, size = big ? r(12, 24) : r(3, 7)
  return `<i class="${big ? '' : 'dot'}" style="left:${n(r(0, 100))}%;--s:${n(size)}px;--d:${n(r(11, 24))}s;--w:-${n(r(0, 24))}s;--x:${n(r(-90, 90))}px;opacity:${n(r(0.45, 0.95))}">${big ? `<svg viewBox="0 0 100 100">${FLAKE}</svg>` : ''}</i>`
}).join('')

/** Wire, needles, and bulbs, for the width of the page */
function garland(width) {
  const span = width / Math.max(2, Math.round(width / 210)), at = x => 9 + 26 * Math.sin(Math.PI * ((x % span) / span))
  let needles = '', bulbs = '', k = 0
  for (let x = 0; x <= width; x += 5) { const y = at(x); needles += `M${n(x)} ${n(y)}l${n(r(-7, 7))} ${n(r(5, 10))}M${n(x)} ${n(y)}l${n(r(-7, 7))} ${n(r(-9, -4))}` }
  for (let x = span / 10; x < width; x += span / 5) {
    const y = at(x), c = BULBS[k % 5]
    bulbs += `<g class="lamp" style="--w:-${(k++ * 0.6) % 3}s" transform="translate(${n(x)} ${n(y + 6)})"><circle cy="13" r="17" fill="${c}" opacity=".25"/><rect x="-3.500" y="-2" width="7" height="6" rx="1.500" fill="#caa64a"/><path d="M0 3c8 1 9 9 6 15-2 4-4 6-6 8-2-2-4-4-6-8C-9 12-8 4 0 3z" fill="${c}"/><path d="M-3 8q-2 4 0 8" stroke="#fff" stroke-width="2" fill="none" opacity=".8" stroke-linecap="round"/></g>`
  }
  return `<svg width="${width}" height="76"><path d="${needles}" stroke="#2f8a57" stroke-width="2.500" stroke-linecap="round"/><path d="${needles}" stroke="#1b5e3b" stroke-width="1.500" transform="translate(2 2)"/>${bulbs}</svg>`
}

const svg = (cls, body) => { const el = document.createElement('span'); el.className = cls; el.setAttribute('aria-hidden', 'true'); el.innerHTML = `<svg viewBox="0 0 100 100">${body}</svg>`; return el }
const TREE = () => fir(50, 98, 92, {dark: '#17613f', light: '#24895a', snow: '#fff', tiers: 3}) + '<circle cx="42" cy="62" r="4" fill="#ff4d4d"/><circle cx="60" cy="70" r="4" fill="#ffd23f"/><circle cx="50" cy="42" r="3.500" fill="#53b4ff"/><circle cx="36" cy="80" r="4" fill="#ffd23f"/><circle cx="64" cy="86" r="4" fill="#ff4d4d"/><circle cx="50" cy="7" r="6" fill="#ffd23f"/>'
export const crest = team => svg('crest', team ? DEER_HEAD : SNOWMAN)
export const icon = name => svg('icon', {gift: GIFT, bot: BOT, tree: TREE(), sound: SOUND, mute: MUTE}[name])

export function decorate() {
  const back = document.createElement('div')
  back.className = 'scene'; back.setAttribute('aria-hidden', 'true')
  back.innerHTML = `<svg width="0" height="0" class="defs">${DEFS}</svg>${sky()}${village()}<div class="snow">${flakes()}</div>`
  const top = document.createElement('div')
  top.className = 'garland'; top.setAttribute('aria-hidden', 'true')
  // On a phone it is drawn wider, and the styles scale it down
  const hang = () => { if (top.dataset.width !== String(innerWidth)) { top.dataset.width = innerWidth; top.innerHTML = garland(document.documentElement.clientWidth / (innerWidth <= 700 ? 0.75 : 1)) } }
  document.body.prepend(back, top)
  hang(); addEventListener('resize', hang)
}

export {SNOWMAN, DEER_HEAD, GIFT, fir, gift, FAR, NEAR, cottage}
