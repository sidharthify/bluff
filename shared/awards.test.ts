import { describe, expect, it } from 'vitest'
import { act, Action, DEFAULT_RULES, newGame, pendingActors, replayOf, Rules } from './engine'
import { BotLevel, decide } from './bot'
import { statsOf, verdictsOf } from './awards'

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

function botGame(seed: number, levels: BotLevel[], rules: Rules) {
  const rand = seeded(seed)
  const { game } = newGame(levels.map((l, i) => ({ id: `b${i}`, name: l })), rand, rules)
  let now = 0
  let moves = 0
  while (!game.loser && moves < 3000) {
    now += 2000
    let seat = game.turn
    if (game.pending) {
      seat = game.players.findIndex((p) => p.id === pendingActors(game)[0])
    }
    const id = game.players[seat].id
    const m = decide(game, id, levels[seat], rand)
    let a: Action
    if (!m) {
      a = { t: 'skip', at: now }
    } else if (m.t === 'play') {
      a = { t: 'play', id, cards: m.cards, claim: m.claim, at: now }
    } else if (m.t === 'pass') {
      a = { t: 'pass', id, at: now }
    } else if (m.t === 'call') {
      a = { t: 'call', id, at: now }
    } else if (m.t === 'dump') {
      a = { t: 'dump', id, card: m.card }
    } else if (m.t === 'peek') {
      a = { t: 'peek', id, slot: m.slot }
    } else if (m.t === 'force') {
      a = { t: 'force', id, rank: m.rank }
    } else if (m.t === 'give') {
      a = { t: 'give', id, cards: m.cards, at: now }
    } else {
      a = { t: 'wager', id, cards: m.cards }
    }
    act(game, a)
    moves += 1
  }
  return game
}

describe('verdicts', () => {
  it('count lies, calls and pickups from the replay', () => {
    const { game } = newGame([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], seeded(3), { ...DEFAULT_RULES, heat: false })
    game.players[0].hand = ['AS', '2H', '5C']
    game.players[1].hand = ['3H', '3D', '9C']
    game.players[2].hand = ['4H', '4D']
    game.opening = { hands: game.players.map((p) => [...p.hand]), turn: 0, seed: game.opening.seed }
    game.turn = 0
    act(game, { t: 'play', id: 'a', cards: ['AS', '2H'], claim: 'A', at: 1000 })
    act(game, { t: 'call', id: 'b', at: 4000 })
    act(game, { t: 'play', id: 'b', cards: ['3H'], claim: '3', at: 5000 })
    act(game, { t: 'call', id: 'c', at: 8000 })
    const s = statsOf(replayOf(game)!)
    expect(s.get('a')).toMatchObject({ plays: 1, lies: 1, caught: 1, gotAway: 0, pickedUp: 2 })
    expect(s.get('b')).toMatchObject({ plays: 1, lies: 0, rightCalls: 1, framed: 1 })
    expect(s.get('c')).toMatchObject({ wrongCalls: 1, pickedUp: 1 })
  })

  it('gives every player exactly one verdict', () => {
    const lineups: BotLevel[][] = [
      ['easy', 'hard'],
      ['easy', 'normal', 'hard'],
      ['hard', 'easy', 'normal', 'easy', 'hard', 'normal'],
    ]
    const rules: Rules = { ...DEFAULT_RULES, jacks: true, queens: true, kings: true, aces: true }
    for (let g = 0; g < 12; g++) {
      const levels = lineups[g % lineups.length]
      const game = botGame(500 + g, levels, rules)
      const r = replayOf(game)!
      const verdicts = verdictsOf(r, game.loser)
      expect(verdicts.size).toBe(levels.length)
      for (const p of r.players) {
        const v = verdicts.get(p.id)!
        expect(v.title.length).toBeGreaterThan(0)
        expect(v.line.length).toBeGreaterThan(0)
      }
      for (const s of statsOf(r).values()) {
        expect(s.gotAway).toBeGreaterThanOrEqual(0)
        expect(s.caught).toBeLessThanOrEqual(s.lies)
      }
    }
  })
})
