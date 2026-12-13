import { Game, Replay } from './engine'
import { Stats, statsOf, Verdict } from './awards'

export const MIN_TOURNEY_PLAYERS = 3
export const MIN_TOURNEY_ROUNDS = 3
export const MAX_TOURNEY_ROUNDS = 9
export const DEFAULT_TOURNEY_ROUNDS = 5

export interface Totals {
  plays: number
  lies: number
  gotAway: number
  caught: number
  framed: number
  rightCalls: number
  wrongCalls: number
  pickedUp: number
  biggestPickup: number
  biggestLie: number
  passes: number
  bestStreak: number
  duelsWon: number
  quits: number
}

export interface Standing {
  id: string
  name: string
  points: number
  places: (number | null)[]
  sizes: number[]
  totals: Totals
}

export interface Tournament {
  rounds: number
  played: number
  done: boolean
  standings: Standing[]
  verdicts: Record<string, Verdict>
}

function blankTotals(): Totals {
  return { plays: 0, lies: 0, gotAway: 0, caught: 0, framed: 0, rightCalls: 0, wrongCalls: 0, pickedUp: 0, biggestPickup: 0, biggestLie: 0, passes: 0, bestStreak: 0, duelsWon: 0, quits: 0 }
}

export function newTournament(rounds: number, players: { id: string; name: string }[]): Tournament {
  return {
    rounds,
    played: 0,
    done: false,
    standings: players.map((p) => ({ id: p.id, name: p.name, points: 0, places: [], sizes: [], totals: blankTotals() })),
    verdicts: {},
  }
}

export function placesOf(g: Game): Map<string, number> {
  const gone = g.gone ?? []
  const order: string[] = [...g.finished]
  const rest = g.players.filter((p) => !order.includes(p.id) && !gone.includes(p.id) && p.id !== g.loser)
  rest.sort((a, b) => a.hand.length - b.hand.length)
  order.push(...rest.map((p) => p.id))
  if (g.loser && !gone.includes(g.loser) && !order.includes(g.loser)) {
    order.push(g.loser)
  }
  for (const p of g.players) {
    if (!order.includes(p.id)) {
      order.push(p.id)
    }
  }
  const out = new Map<string, number>()
  order.forEach((id, i) => out.set(id, i + 1))
  return out
}

function add(t: Totals, s: Stats) {
  t.plays += s.plays
  t.lies += s.lies
  t.gotAway += s.gotAway
  t.caught += s.caught
  t.framed += s.framed
  t.rightCalls += s.rightCalls
  t.wrongCalls += s.wrongCalls
  t.pickedUp += s.pickedUp
  t.passes += s.passes
  t.duelsWon += s.duelsWon
  t.biggestPickup = Math.max(t.biggestPickup, s.biggestPickup)
  t.biggestLie = Math.max(t.biggestLie, s.biggestLie)
  t.bestStreak = Math.max(t.bestStreak, s.bestStreak)
  if (s.quit) {
    t.quits += 1
  }
}

export function recordGame(t: Tournament, g: Game, replay: Replay | null) {
  const places = placesOf(g)
  const size = g.players.length
  const stats = replay ? statsOf(replay) : new Map<string, Stats>()
  for (const s of t.standings) {
    const place = places.get(s.id)
    const quit = (g.gone ?? []).includes(s.id)
    if (place === undefined) {
      s.places.push(null)
      s.sizes.push(size)
      continue
    }
    s.places.push(place)
    s.sizes.push(size)
    if (!quit) {
      s.points += size - place
    }
    const st = stats.get(s.id)
    if (st) {
      add(s.totals, st)
    }
  }
  t.played += 1
  if (t.played >= t.rounds) {
    finish(t)
  }
}

export function ranked(t: Tournament): Standing[] {
  const wins = (s: Standing) => s.places.filter((p) => p === 1).length
  const avg = (s: Standing) => {
    const ps = s.places.filter((p): p is number => p !== null)
    return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 99
  }
  return [...t.standings].sort((a, b) => b.points - a.points || wins(b) - wins(a) || avg(a) - avg(b))
}

export function finish(t: Tournament) {
  t.done = true
  t.verdicts = verdictsFor(t)
}

interface Award {
  title: string
  min: number
  score: (s: Standing) => number
  line: (n: number, s: Standing) => string
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function played(s: Standing): number[] {
  return s.places.filter((p): p is number => p !== null)
}

function lasts(s: Standing): number {
  return s.places.filter((p, i) => p !== null && p === s.sizes[i]).length
}

function ordinal(n: number): string {
  if (n === 1) {
    return '1st'
  }
  if (n === 2) {
    return '2nd'
  }
  if (n === 3) {
    return '3rd'
  }
  return `${n}th`
}

function average(s: Standing): number {
  const ps = played(s)
  return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0
}

function spread(s: Standing): number {
  const ps = played(s)
  if (ps.length < 3) {
    return 99
  }
  return Math.max(...ps) - Math.min(...ps)
}

function trend(s: Standing): number {
  const ps = played(s)
  if (ps.length < 3) {
    return 0
  }
  const half = Math.floor(ps.length / 2)
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  return avg(ps.slice(0, half)) - avg(ps.slice(ps.length - half))
}

const AWARDS: Award[] = [
  { title: 'serial winner', min: 2, score: (s) => played(s).filter((p) => p === 1).length, line: (n, s) => `won ${n} of the ${played(s).length} games they played` },
  { title: 'master of lies', min: 5, score: (s) => s.totals.gotAway, line: (n) => `got away with ${n} lies across the whole thing` },
  { title: 'bluff hunter', min: 4, score: (s) => s.totals.rightCalls, line: (n) => `caught ${n} bluffs, nobody was safe` },
  { title: 'comeback kid', min: 1, score: (s) => Math.round(trend(s) * 10) / 10, line: (n) => `climbed about ${Math.max(1, Math.round(n))} ${Math.round(n) > 1 ? 'places' : 'place'} from the first games to the last` },
  { title: 'ice cold', min: 1, score: (s) => (spread(s) <= 1 ? 10 - average(s) : 0), line: (_, s) => `finished around ${ordinal(Math.round(average(s)))} every single game` },
  { title: 'human vacuum', min: 15, score: (s) => s.totals.pickedUp, line: (n) => `picked up ${n} cards over the tournament` },
  { title: 'trust issues', min: 4, score: (s) => s.totals.wrongCalls, line: (n) => `called ${plural(n, 'play', 'plays')} that turned out to be true` },
  { title: 'caught red handed', min: 4, score: (s) => s.totals.caught, line: (n) => `got caught lying ${n} times and kept going anyway` },
  { title: 'free fall', min: 1, score: (s) => Math.round(-trend(s) * 10) / 10, line: () => 'started strong and slipped from there' },
  { title: 'always the bridesmaid', min: 2, score: (s) => played(s).filter((p) => p === 2).length, line: (n) => `came second ${n} times, so close` },
  { title: 'professional loser', min: 2, score: (s) => lasts(s), line: (n) => `came last ${n} times, a real commitment` },
  { title: 'on fire', min: 3, score: (s) => s.totals.bestStreak, line: (n) => `caught ${n} bluffs in a row at one point` },
  { title: 'audacity', min: 3, score: (s) => s.totals.biggestLie, line: (n) => `once lied about ${n} cards in a single play` },
  { title: 'heist gone wrong', min: 12, score: (s) => s.totals.biggestPickup, line: (n) => `ate a ${n} card pile in one go` },
  { title: 'saint', min: 6, score: (s) => (s.totals.plays >= 12 && s.totals.lies / Math.max(1, s.totals.plays) <= 0.1 ? 10 - (s.totals.lies / s.totals.plays) * 10 : 0), line: (_, s) => `lied on ${plural(s.totals.lies, 'play', 'plays')} out of ${s.totals.plays}, practically a monk` },
  { title: 'wrongly accused', min: 4, score: (s) => s.totals.framed, line: (n) => `got called ${n} times while telling the truth` },
  { title: 'snap champion', min: 2, score: (s) => s.totals.duelsWon, line: (n) => `won ${n} snap duels` },
  { title: 'professional passer', min: 15, score: (s) => s.totals.passes, line: (n) => `passed ${n} times, the long game` },
  { title: 'walked out', min: 1, score: (s) => s.totals.quits, line: (n) => `left ${plural(n, 'game', 'games')} halfway through` },
]

const FALLBACKS: Verdict[] = [
  { title: 'steady hand', line: 'never lit the table on fire, never got burned either' },
  { title: 'dark horse', line: 'flew under the radar the whole tournament' },
  { title: 'wildcard', line: 'nobody could work out what they were doing, maybe including them' },
  { title: 'just happy to be here', line: 'showed up, played the cards, had a nice time' },
  { title: 'the quiet one', line: "didn't say much, didn't need to" },
  { title: 'mystery guest', line: 'played every game and left no fingerprints' },
]

function verdictsFor(t: Tournament): Record<string, Verdict> {
  const out: Record<string, Verdict> = {}
  const taken = new Set<string>()
  const order = ranked(t)
  const champ = order[0]
  if (champ && champ.points > 0) {
    const wins = played(champ).filter((p) => p === 1).length
    out[champ.id] = {
      title: 'champion',
      line: wins > 0 ? `took the whole thing with ${champ.points} points and ${plural(wins, 'win', 'wins')}` : `took the whole thing with ${champ.points} points without winning a single game`,
    }
    taken.add('champion')
  }
  const options: { id: string; award: Award; value: number; margin: number }[] = []
  for (const award of AWARDS) {
    const values = t.standings.map((s) => ({ s, v: award.score(s) }))
    const best = Math.max(...values.map((x) => x.v))
    if (best < award.min) {
      continue
    }
    const second = Math.max(0, ...values.filter((x) => x.v < best).map((x) => x.v))
    for (const x of values) {
      if (x.v === best) {
        options.push({ id: x.s.id, award, value: best, margin: best > 0 ? (best - second) / best : 0 })
      }
    }
  }
  options.sort((a, b) => b.margin - a.margin || b.value - a.value)
  for (const o of options) {
    if (out[o.id] || taken.has(o.award.title)) {
      continue
    }
    const s = t.standings.find((x) => x.id === o.id)!
    out[o.id] = { title: o.award.title, line: o.award.line(o.value, s) }
    taken.add(o.award.title)
  }
  let f = 0
  for (const s of order) {
    if (out[s.id]) {
      continue
    }
    while (f < FALLBACKS.length && taken.has(FALLBACKS[f].title)) {
      f += 1
    }
    const v = FALLBACKS[f % FALLBACKS.length]
    out[s.id] = f < FALLBACKS.length ? v : { title: `${v.title} ${Math.floor(f / FALLBACKS.length) + 1}`, line: v.line }
    taken.add(out[s.id].title)
    f += 1
  }
  return out
}
