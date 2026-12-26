// The players that the host plays. Under the same rules as anyone: the same
// snowballs, the same waiting. A level is how well one aims, judges the wind, and chooses the size.
import {G, WIND, DRIFT, MAX, SIZES} from './world.js'

export const BOTS = {
  low: {spread: 0.2, wind: 0, choice: 'any', rest: [2, 5]}, // rest: seconds that it takes to throw a ready snowball
  medium: {spread: 0.11, wind: 0.6, choice: 'smart', rest: [1, 3.5]},
  high: {spread: 0.06, wind: 0.9, choice: 'smart', rest: [0.4, 1.8]},
}
export const rest = level => { const [a, b] = BOTS[level].rest; return a + Math.random() * (b - a) }

/** Throws for a place; gives the size thrown, or null when there is nobody to throw at */
export function botThrow(world, side, index, level) {
  const {spread, wind, choice} = BOTS[level] ?? BOTS.medium
  const targets = world.people.filter(p => p.side !== side)
  if (!targets.length) return null
  // Big ones at the fortress, small ones at a character in the open
  const open = targets.filter(p => !world.covered(p)), any = Object.keys(SIZES), size = choice === 'any' ? any[Math.floor(Math.random() * any.length)] : SIZES[choice] ? choice : open.length ? 'small' : 'big'
  const from = choice === 'smart' && open.length ? open : targets, target = from[Math.floor(Math.random() * from.length)]
  const at = {...target.position}, angle = 0.35 + Math.random() * 0.6, s = world.origin(side, index)
  let a = world.aim(s, at, angle)
  const time = Math.abs(at.x - s.x) / (a.power * MAX * Math.cos(angle)), judged = world.wind * wind * (0.8 + Math.random() * 0.4)
  at.x -= 0.5 * G * WIND * judged * DRIFT[size] * time * time
  a = world.aim(s, at, angle)
  const miss = () => (Math.random() + Math.random() - 1) * spread
  world.throwBall(side, index, a.angle + miss(), Math.max(0.15, Math.min(1, a.power * (1 + miss()))), size)
  return size
}
