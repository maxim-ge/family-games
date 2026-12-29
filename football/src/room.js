// Who plays in which team, and in which place; draws nothing, and knows nothing of the connection
export const PLACES = 4
/** The number of one of the eight places among all who play, so many in each team, and back: null for one who is always a bot */
export const inPlay = (slot, size) => slot === null ? null : Math.floor(slot / PLACES) * size + slot % PLACES
export const slotOf = (i, size) => i >= 0 && i % size < PLACES ? Math.floor(i / size) * PLACES + i % size : null

/** The people of a match of several phones. Everybody has a team, 0 the Snowmen or 1 the Reindeer, a place in it, 0 to 3, and a role:
 * back is a defender, and an attacker otherwise. here: connected now. A place is kept for who is away */
export class Room {
  people = {}
  constructor(saved) { for (const [id, p] of Object.entries(saved ?? {})) this.people[id] = {...p, here: false} }

  team(team) { return Object.entries(this.people).filter(([, p]) => p.team === team).map(([id, p]) => ({id, ...p})) }
  #free(team) { const taken = this.team(team).map(p => p.place); return [0, 1, 2, 3].find(i => !taken.includes(i)) ?? null }
  /** Into a team, when it has a place; one who has been away for long gives theirs up */
  #put(p, team) {
    let place = this.#free(team); if (place === null) { const away = this.team(team).find(x => !x.here); if (!away) return false; place = away.place; delete this.people[away.id] }
    Object.assign(p, {team, place}); return true
  }
  /** A new one goes to the smaller team, of the Snowmen when they are equal; who comes back has the same place. A ninth waits, with no team */
  join(id, name) {
    const p = this.people[id] ??= {name: '', team: null, place: null, back: false}; p.name = String(name ?? '').trim().slice(0, 20) || '?'; p.here = true
    const size = t => this.team(t).filter(x => x.here).length; if (p.team === null) { const first = size(1) < size(0) ? 1 : 0; this.#put(p, first) || this.#put(p, 1 - first) } return p
  }
  leave(id) { const p = this.people[id]; if (p) p.here = false }
  remove(id) { delete this.people[id]; const next = Object.values(this.people).find(p => p.team === null && p.here); if (next) this.#put(next, 0) || this.#put(next, 1) }
  /** To another team, if there is a place */
  choose(id, team) { const p = this.people[id]; return Boolean(p) && (team === 0 || team === 1) && p.team !== team && this.#put(p, team) }
  /** From an attacker to a defender, or back */
  role(id) { const p = this.people[id]; if (p) p.back = !p.back }

  /** 0 to 3 of the Snowmen, 4 to 7 of the Reindeer; null for one who waits */
  slot(id) { const p = this.people[id]; return p && p.team !== null ? p.team * PLACES + p.place : null }
  /** Who is in each of the eight places */
  get slots() { const all = Array(2 * PLACES).fill(null); for (const id of Object.keys(this.people)) { const i = this.slot(id); if (i !== null) all[i] = id } return all }
  /** The names of all who play: of the people, and of the bots in the others, whose names are given for both teams one after the other */
  names(bots, size = PLACES) { const {slots} = this; return Array.from({length: 2 * size}, (_, i) => { const id = slots[slotOf(i, size)]; return id ? this.people[id].name : bots[i] }) }
  /** Whether a team of four people has nobody at the back */
  needsDefender(team) { const all = this.team(team).filter(p => p.here); return all.length === PLACES && !all.some(p => p.back) }
}
