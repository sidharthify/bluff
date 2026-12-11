import { describe, expect, it } from 'vitest'
import { act, Action, Card, Game, newGame, Rules } from './engine'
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
  const seat = game.turn
  const id = game.players[seat].id
  const m = decide(game, id, levels[seat], rand)
  if (!m) {
    return { t: 'skip', at: now }
  }
  if (m.t === 'play') {
    return { t: 'play', id, cards: m.cards, claim: m.claim, at: now }
  }
  if (m.t === 'pass') {
    return { t: 'pass', id, at: now }
  }
  return { t: 'call', id }
}

function where(game: Game, c: Card): string {
  const p = game.players.find((x) => x.hand.includes(c))
  if (p) {
    return p.id
  }
  if (game.pile.some((x) => x.cards.includes(c))) {
    return 'pile'
  }
  return 'gone'
}

const RULES: Rules[] = [
  { heat: false, odd: false, halves: false, jacks: false, queens: false, kings: false, aces: false },
  { heat: true, odd: false, halves: false, jacks: false, queens: false, kings: false, aces: false },
  { heat: true, odd: true, halves: true, jacks: false, queens: false, kings: false, aces: false },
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
