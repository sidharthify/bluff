import { describe, expect, it } from 'vitest'
import { act, Action, Card, Game, newGame, OPENER, pendingActors, rankOf, replayOf, replaySteps, Rules } from './engine'
import { BotLevel, decide, seenBy } from './bot'

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function moveOf(game: Game, levels: BotLevel[], rand: () => number, now: number): Action {
  let seat = game.turn
  if (game.pending) {
    seat = game.players.findIndex((p) => p.id === pendingActors(game)[0])
  }
  const id = game.players[seat].id
  const m = decide(game, id, levels[seat], rand)
  if (!m) {
    return { t: 'skip', at: now }
  }
  if (m.t === 'dump') {
    return { t: 'dump', id, card: m.card }
  }
  if (m.t === 'peek') {
    return { t: 'peek', id, slot: m.slot }
  }
  if (m.t === 'force') {
    return { t: 'force', id, rank: m.rank }
  }
  if (m.t === 'wager') {
    return { t: 'wager', id, cards: m.cards }
  }
  if (m.t === 'give') {
    return { t: 'give', id, cards: m.cards, at: now }
  }
  if (m.t === 'play') {
    return { t: 'play', id, cards: m.cards, claim: m.claim, at: now }
  }
  if (m.t === 'pass') {
    return { t: 'pass', id, at: now }
  }
  return { t: 'call', id, at: now }
}

function where(game: Game, c: Card): string {
  const p = game.players.find((x) => x.hand.includes(c))
  if (p) {
    return p.id
  }
  if (game.pile.some((x) => x.cards.includes(c) || (x.shown ?? []).includes(c))) {
    return 'pile'
  }
  return 'gone'
}

const RULES: Rules[] = [
  { heat: false, odd: false, halves: false, jacks: false, queens: false, kings: false, aces: false },
  { heat: true, odd: false, halves: false, jacks: false, queens: false, kings: false, aces: false },
  { heat: true, odd: true, halves: true, jacks: false, queens: false, kings: false, aces: false },
  { heat: true, odd: false, halves: false, jacks: true, queens: true, kings: true, aces: true },
  { heat: true, odd: true, halves: true, jacks: true, queens: true, kings: true, aces: true },
]

describe('bots', () => {
  it('finish games without illegal moves', () => {
    const lineups: BotLevel[][] = [
      ['easy', 'normal'],
      ['normal', 'hard', 'easy'],
      ['hard', 'hard', 'easy', 'normal', 'easy', 'hard'],
    ]
    let g = 0
    for (const rules of RULES) {
      for (const levels of lineups) {
        for (let n = 0; n < 4; n++) {
          g += 1
          const rand = seeded(g * 7919)
          const { game } = newGame(levels.map((l, i) => ({ id: `b${i}`, name: l })), rand, rules)
          let now = 0
          let moves = 0
          while (!game.loser && moves < 3000) {
            now += 2000
            const r = act(game, moveOf(game, levels, rand, now))
            expect(r.ok).toBe(true)
            moves += 1
          }
          expect(game.loser).not.toBeNull()
        }
      }
    }
  })

  it('only tracks cards to places they can really be', () => {
    for (let g = 0; g < 6; g++) {
      const rules = RULES[g % RULES.length]
      const levels: BotLevel[] = ['hard', 'normal', 'easy', 'hard']
      const rand = seeded(424242 + g)
      const { game } = newGame(levels.map((l, i) => ({ id: `b${i}`, name: l })), rand, rules)
      let now = 0
      let moves = 0
      while (!game.loser && moves < 400) {
        now += 2000
        act(game, moveOf(game, levels, rand, now))
        moves += 1
        if (moves % 5 !== 0) {
          continue
        }
        for (const me of ['b0', 'b3']) {
          const seen = seenBy(game, me, true)
          for (const [card, places] of seen.where) {
            expect(places.has(where(game, card)), `${me} lost track of ${card}`).toBe(true)
          }
        }
      }
    }
  })
})

describe('bots with face card rules', () => {
  it('use the abilities and the replay still lands on the same hands', () => {
    const rules = RULES[RULES.length - 1]
    const seen = new Set<string>()
    for (let g = 0; g < 60; g++) {
      const levels: BotLevel[] = ['hard', 'normal', 'easy', 'hard']
      const rand = seeded(99 + g)
      const { game } = newGame(levels.map((l, i) => ({ id: `b${i}`, name: l })), rand, rules)
      let now = 0
      let moves = 0
      while (!game.loser && moves < 3000) {
        now += 2000
        const r = act(game, moveOf(game, levels, rand, now))
        expect(r.ok).toBe(true)
        if (r.ok) {
          for (const e of r.events) {
            seen.add(e.type)
          }
        }
        moves += 1
      }
      const steps = replaySteps(JSON.parse(JSON.stringify(replayOf(game))))
      expect(steps[steps.length - 1].hands).toEqual(game.players.map((p) => p.hand))
    }
    expect([...seen].filter((t) => ['dump', 'peek', 'force', 'duel', 'duelEnd'].includes(t)).sort()).toEqual(['duel', 'duelEnd', 'dump', 'force', 'peek'])
  })
})

describe('hard bots calling', () => {
  it('trust a lead of four, since the leader picked the rank', () => {
    const rules: Rules = { heat: true, odd: false, halves: false, jacks: false, queens: false, kings: false, aces: false }
    let calls = 0
    for (let g = 0; g < 40; g++) {
      const rand = seeded(7 + g)
      const { game } = newGame(['a', 'b', 'c', 'd'].map((id) => ({ id, name: id })), rand, rules)
      game.openerPending = false
      game.openingRound = false
      const leader = game.players[game.turn]
      const counts = new Map<string, Card[]>()
      for (const c of leader.hand) {
        counts.set(rankOf(c), [...(counts.get(rankOf(c)) ?? []), c])
      }
      const best = [...counts.values()].sort((x, y) => y.length - x.length)[0]
      if (best.length < 3 || best.includes(OPENER)) {
        continue
      }
      const r = act(game, { t: 'play', id: leader.id, cards: best, claim: rankOf(best[0]), at: 0 })
      expect(r.ok).toBe(true)
      const next = game.players[game.turn]
      const m = decide(game, next.id, 'hard', rand)
      if (m && m.t === 'call') {
        calls += 1
      }
    }
    expect(calls).toBe(0)
  })
})

describe('hard bots bluffing', () => {
  it('lie on a fair share of plays in small basic games', () => {
    const rules: Rules = { heat: false, odd: false, halves: false, jacks: false, queens: false, kings: false, aces: false }
    let plays = 0
    let lies = 0
    for (let g = 0; g < 40; g++) {
      const levels: BotLevel[] = ['hard', 'hard', 'hard']
      const rand = seeded(5150 + g)
      const { game } = newGame(levels.map((l, i) => ({ id: `b${i}`, name: l })), rand, rules)
      let now = 0
      let moves = 0
      while (!game.loser && moves < 3000) {
        now += 2000
        const a = moveOf(game, levels, rand, now)
        if (a.t === 'play' && !game.openerPending) {
          plays += 1
          if (a.cards.some((c) => rankOf(c) !== a.claim)) {
            lies += 1
          }
        }
        act(game, a)
        moves += 1
      }
    }
    expect(lies / plays).toBeGreaterThan(0.15)
  })
})

describe('the four sevens trap', () => {
  function trapped(): Game {
    const rules: Rules = { heat: false, odd: false, halves: false, jacks: false, queens: false, kings: false, aces: false }
    const { game } = newGame(['p0', 'p1', 'p2'].map((id) => ({ id, name: id })), seeded(3), rules)
    const hands: Card[][] = [
      ['AS', '7S', '7H', '7D', '7C', '2S', '3S', '4S', '5S', '9S'],
      ['2H', '3H', '4H', '5H', '6H', '8H', '9H', 'TH'],
      ['2D', '3D', '4D', '5D', '6D', '8D', '9D', 'TD'],
    ]
    game.players.forEach((p, i) => {
      p.hand = [...hands[i]]
    })
    game.opening = { hands: hands.map((h) => [...h]), turn: 0, seed: game.seed }
    game.turn = 0
    const steps: Action[] = [
      { t: 'play', id: 'p0', cards: ['AS'], claim: 'A', at: 2000 },
      { t: 'pass', id: 'p1', at: 4000 },
      { t: 'pass', id: 'p2', at: 6000 },
      { t: 'pass', id: 'p0', at: 8000 },
      { t: 'play', id: 'p0', cards: ['2S', '3S', '4S', '5S'], claim: '7', at: 10000 },
      { t: 'pass', id: 'p1', at: 12000 },
      { t: 'pass', id: 'p2', at: 14000 },
      { t: 'play', id: 'p0', cards: ['7S', '7H', '7D', '7C'], claim: '7', at: 16000 },
    ]
    for (const a of steps) {
      const r = act(game, a)
      expect(r.ok, JSON.stringify(a)).toBe(true)
    }
    expect(game.players[game.turn].id).toBe('p1')
    return game
  }

  it('fools a bot that only counts claims', () => {
    const game = trapped()
    expect(decide(game, 'p1', 'normal', seeded(1))).toEqual({ t: 'call' })
  })

  it('does not fool a hard bot', () => {
    for (let s = 0; s < 20; s++) {
      const game = trapped()
      expect(decide(game, 'p1', 'hard', seeded(s))?.t).not.toBe('call')
    }
  })
})
