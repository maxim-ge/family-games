// Runs inside the page: the made-up sensors of a phone
// A person who holds the phone: person.jog steps a second, person.yaw degrees to the left, person.push() once
export const holding = () => {
  const p = globalThis.person = {jog: 0, yaw: 0, beta: 75, twist: 0, up: 0, right: 0, push: (twist = 0, up = 0, right = 0) => { p.pushed = performance.now(); Object.assign(p, {twist, up: Math.tan(up * Math.PI / 180), right: Math.tan(right * Math.PI / 180)}) }, pushed: -9999}, start = performance.now()
  p.timer = setInterval(() => {
    const now = performance.now(), b = p.beta * Math.PI / 180, d = now - p.pushed, up = p.jog ? 4 * Math.sin(2 * Math.PI * p.jog * (now - start) / 1000) : 0, ahead = d < 120 ? 26 * Math.sin(Math.PI * d / 120) : d < 260 ? -20 * Math.sin(Math.PI * (d - 120) / 140) : 0
    const high = up + ahead * p.up, [y, z] = [high * Math.sin(b) + ahead * Math.cos(b), high * Math.cos(b) - ahead * Math.sin(b)], g = [9.8 * Math.sin(b), 9.8 * Math.cos(b)]
    // A twist like a key: around the axis that comes out of the screen, more to the right
    const w = -(d < 200 ? p.twist * d / 200 : d < 400 ? p.twist * (400 - d) / 200 : 0) * Math.PI / 180, {sin, cos} = Math, deg = 180 / Math.PI, felt = (y, z) => ({x: y * sin(w) + ahead * p.right, y: y * cos(w), z})
    dispatchEvent(new DeviceOrientationEvent('deviceorientation', {alpha: (p.yaw + Math.atan2(sin(w), cos(b) * cos(w)) * deg + 720 + 40) % 360, beta: Math.asin(sin(b) * cos(w)) * deg, gamma: Math.atan2(-sin(b) * sin(w), cos(b)) * deg})); dispatchEvent(new DeviceMotionEvent('devicemotion', {acceleration: felt(y, z), accelerationIncludingGravity: felt(y + g[0], z + g[1]), interval: 16}))
  }, 16)
}
/** Puts the phone down: the test itself says where the player looks */
export const letGo = () => { clearInterval(person.timer); Object.defineProperty(test.motion, 'attitude', {get: () => null, configurable: true}); Object.assign(test.look, {yaw: 0, pitch: -0.1, roll: 0}) }
