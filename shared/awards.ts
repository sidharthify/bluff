import { countsAs, OPENER, Replay, replaySteps } from './engine'

export interface Stats {
  plays: number
  lies: number
  biggestLie: number
  gotAway: number
  caught: number
  framed: number
  rightCalls: number
  wrongCalls: number
  pickedUp: number
  biggestPickup: number
  passes: number
  bestStreak: number
  duelsWon: number
  place: number
  left: number
  quit: boolean
}

export interface Verdict {
  title: string
  line: string
}

function blank(): Stats {
  return {
    plays: 0,
    lies: 0,
    biggestLie: 0,
    gotAway: 0,
    caught: 0,
    framed: 0,
    rightCalls: 0,
    wrongCalls: 0,
    pickedUp: 0,
    biggestPickup: 0,
    passes: 0,
    bestStreak: 0,
    duelsWon: 0,
    place: 0,
    left: 0,
    quit: false,
  }
}

export function statsOf(r: Replay): Map<string, Stats> {
  const stats = new Map<string, Stats>()
  for (const p of r.players) {
    stats.set(p.id, blank())
  }
  const streak = new Map<string, number>()
  const steps = replaySteps(r)
  for (const step of steps) {
    const a = step.action
    for (const e of step.events) {
      if (e.type === 'play' && a && a.t === 'play') {
        const s = stats.get(e.by)!
        s.plays += 1
        const fake = a.cards.filter((c) => !(e.opener && c === OPENER) && !countsAs(c, a.claim, r.rules)).length
        if (fake > 0) {
          s.lies += 1
          s.biggestLie = Math.max(s.biggestLie, fake)
        }
      } else if (e.type === 'pass' && !step.events.some((x) => x.type === 'skip')) {
        stats.get(e.by)!.passes += 1
      } else if (e.type === 'call') {
        const caller = stats.get(e.caller)!
        const target = stats.get(e.target)!
        const loser = stats.get(e.loser)!
        if (e.bluff) {
          caller.rightCalls += 1
          target.caught += 1
          const run = (streak.get(e.caller) ?? 0) + 1
          streak.set(e.caller, run)
          caller.bestStreak = Math.max(caller.bestStreak, run)
        } else {
          caller.wrongCalls += 1
          target.framed += 1
          streak.set(e.caller, 0)
        }
        const took = e.taken + e.given
        loser.pickedUp += took
        loser.biggestPickup = Math.max(loser.biggestPickup, took)
      } else if (e.type === 'quit') {
        stats.get(e.by)!.quit = true
      } else if (e.type === 'duelEnd' && e.winner) {
        stats.get(e.winner)!.duelsWon += 1
      }
    }
  }
  const last = steps[steps.length - 1]
  r.players.forEach((p, i) => {
    const s = stats.get(p.id)!
    s.gotAway = s.lies - s.caught
    s.left = last ? last.hands[i].length : 0
    s.place = last ? last.finished.indexOf(p.id) + 1 : 0
  })
  return stats
}

interface Award {
  title: string
  score: (s: Stats) => number
  min: number
  line: (n: number, s: Stats) => string
}

const AWARDS: Award[] = [
  { title: 'smooth criminal', score: (s) => s.gotAway, min: 3, line: (n) => `got away with ${n} lies` },
  { title: 'lie detector', score: (s) => s.rightCalls, min: 2, line: (n) => `caught ${n} bluffs` },
  { title: 'pathological liar', score: (s) => s.lies, min: 4, line: (n) => `lied ${n} times in one game` },
  { title: 'caught red handed', score: (s) => s.caught, min: 2, line: (n) => `got caught lying ${n} times` },
  { title: 'trust issues', score: (s) => s.wrongCalls, min: 2, line: (n) => `called ${n} plays that were actually true` },
  { title: 'wrongly accused', score: (s) => s.framed, min: 2, line: (n) => `got called ${n} times while telling the truth` },
  { title: 'on fire', score: (s) => s.bestStreak, min: 3, line: (n) => `caught ${n} bluffs in a row` },
  { title: 'audacity', score: (s) => s.biggestLie, min: 3, line: (n) => `lied about ${n} cards in one go` },
  { title: 'heist gone wrong', score: (s) => s.biggestPickup, min: 10, line: (n) => `ate a ${n} card pile in one go` },
  { title: 'human vacuum', score: (s) => s.pickedUp, min: 10, line: (n) => `picked up ${n} cards all game` },
  { title: 'snap champion', score: (s) => s.duelsWon, min: 1, line: (n) => (n === 1 ? 'won a snap duel' : `won ${n} snap duels`) },
  {
    title: 'saint',
    score: (s) => (s.plays >= 4 && s.lies === 0 ? s.plays : 0),
    min: 4,
    line: (n) => `${n} plays, not a single lie`,
  },
  {
    title: 'safest pair of hands',
    score: (s) => (s.plays >= 4 && s.pickedUp === 0 ? s.plays : 0),
    min: 4,
    line: () => 'never picked up a single card',
  },
  { title: 'professional passer', score: (s) => s.passes, min: 6, line: (n) => `passed ${n} times` },
  { title: 'escape artist', score: (s) => (s.place === 1 ? 1 : 0), min: 1, line: () => 'out first, no questions asked' },
]

const FALLBACKS: Verdict[] = [
  { title: 'background character', line: 'did nothing suspicious, which is suspicious' },
  { title: 'npc energy', line: 'was there, technically' },
  { title: 'poker face', line: 'nobody could read them, including us' },
  { title: 'mysterious', line: 'kept their cards and their secrets' },
]

export function verdictsOf(r: Replay, loser: string | null): Map<string, Verdict> {
  const stats = statsOf(r)
  const won = new Map<string, Verdict[]>()
  for (const p of r.players) {
    won.set(p.id, [])
  }
  for (const award of AWARDS) {
    let best = 0
    for (const s of stats.values()) {
      best = Math.max(best, award.score(s))
    }
    if (best < award.min) {
      continue
    }
    for (const [id, s] of stats) {
      if (award.score(s) === best) {
        won.get(id)!.push({ title: award.title, line: award.line(best, s) })
      }
    }
  }
  const out = new Map<string, Verdict>()
  const taken = new Set<string>()
  for (const [id, s] of stats) {
    if (s.quit) {
      out.set(id, { title: 'walked out', line: 'left in the middle of the game' })
    }
  }
  for (const p of r.players) {
    if (out.has(p.id)) {
      continue
    }
    const pick = won.get(p.id)!.find((v) => !taken.has(v.title)) ?? won.get(p.id)![0]
    if (pick) {
      out.set(p.id, pick)
      taken.add(pick.title)
    }
  }
  let f = 0
  r.players.forEach((p) => {
    if (out.has(p.id)) {
      return
    }
    if (p.id === loser) {
      const left = stats.get(p.id)!.left
      out.set(p.id, { title: 'left holding the bag', line: `finished with ${left} ${left === 1 ? 'card' : 'cards'}` })
      return
    }
    out.set(p.id, FALLBACKS[f % FALLBACKS.length])
    f += 1
  })
  return out
}
