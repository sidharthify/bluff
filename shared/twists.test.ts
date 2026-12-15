import { describe, expect, it } from 'vitest'
import { act, Card, Charm, DEFAULT_RULES, Game, newGame, Omen, pendingActors, Rules } from './engine'
import { actionOf, BotLevel, decide } from './bot'
import { emptyRoom, handle, join, viewFor } from './room'

const T = 100000
const RULES: Rules = { ...DEFAULT_RULES, heat: false, omens: true, charms: true }

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

function rig(hands: Card[][], rules: Rules = RULES, omen: Omen | null = null): Game {
  const g = newGame(hands.map((_, i) => ({ id: `p${i}`, name: `P${i}` })), seeded(7), rules).game
  g.players.forEach((p, i) => {
    p.hand = hands[i]
  })
  g.openerPending = false
  g.openingRound = false
  g.turn = 0
  g.omen = omen
  return g
}

describe('omens', () => {
  it('draws a new omen when a round ends, only when on', () => {
    const g = rig([['9S', '9D'], ['5C', '6C'], ['7C', '8C']])
    act(g, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T })
    act(g, { t: 'call', id: 'p1', at: T + 5000 })
    expect(g.omen).not.toBeNull()
    const off = rig([['9S', '9D'], ['5C', '6C'], ['7C', '8C']], { ...RULES, omens: false })
    act(off, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T })
    act(off, { t: 'call', id: 'p1', at: T + 5000 })
    expect(off.omen).toBeNull()
  })
  it('draws by the host weights', () => {
    const weights = { drought: 0, whisper: 0, flood: 0, eclipse: 0, mercy: 1, fog: 3 }
    const seen: Record<string, number> = {}
    for (let i = 0; i < 400; i++) {
      const g = rig([['9S', '9D'], ['5C', '6C'], ['7C', '8C']], { ...RULES, omenWeights: weights })
      g.seed = i * 7919
      act(g, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T })
      act(g, { t: 'call', id: 'p1', at: T + 5000 })
      seen[g.omen!] = (seen[g.omen!] ?? 0) + 1
    }
    expect(Object.keys(seen).sort()).toEqual(['fog', 'mercy'])
    expect(seen.fog).toBeGreaterThan(seen.mercy * 2)
    for (let i = 0; i < 10; i++) {
      const g = rig([['9S', '9D'], ['5C', '6C'], ['7C', '8C']], { ...RULES, omenWeights: { ...weights, fog: 0 } })
      g.seed = i * 7919
      act(g, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T })
      act(g, { t: 'call', id: 'p1', at: T + 5000 })
      expect(g.omen).toBe('mercy')
    }
    const empty = rig([['9S', '9D'], ['5C', '6C'], ['7C', '8C']], { ...RULES, omenWeights: { ...weights, mercy: 0, fog: 0 } })
    act(empty, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T })
    act(empty, { t: 'call', id: 'p1', at: T + 5000 })
    expect(empty.omen).toBeNull()
  })
  it('blocks passing in a drought', () => {
    const g = rig([['9S', '9D'], ['5C', '6C'], ['7C', '8C']], RULES, 'drought')
    act(g, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T })
    expect(act(g, { t: 'pass', id: 'p1', at: T + 5000 }).ok).toBe(false)
  })
  it('holds plays to 1 card in a whisper and 2 or more in a flood', () => {
    const w = rig([['9S', '9D'], ['5C'], ['7C']], RULES, 'whisper')
    expect(act(w, { t: 'play', id: 'p0', cards: ['9S', '9D'], claim: '9', at: T }).ok).toBe(false)
    const f = rig([['9S', '9D'], ['5C'], ['7C']], RULES, 'flood')
    expect(act(f, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T }).ok).toBe(false)
    expect(act(f, { t: 'play', id: 'p0', cards: ['9S', '9D'], claim: '9', at: T }).ok).toBe(true)
  })
  it('halves the pickup under mercy and doubles heat under eclipse', () => {
    const m = rig([['3S', '4S', '5S', '6S', 'KD'], ['5C', '6C'], ['7C']], RULES, 'mercy')
    act(m, { t: 'play', id: 'p0', cards: ['3S', '4S', '5S', '6S'], claim: '9', at: T })
    act(m, { t: 'call', id: 'p1', at: T + 5000 })
    expect(m.players[0].hand).toHaveLength(3)
    expect(m.discarded).toBe(2)
    const e = rig([['3S', '9S', '9D', '4S'], ['5C', '6C', '8C'], ['7C', '9C', 'TC']], { ...RULES, heat: true }, 'eclipse')
    act(e, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T })
    act(e, { t: 'play', id: 'p1', cards: ['5C'], claim: '9', at: T + 5000 })
    const r = act(e, { t: 'call', id: 'p2', at: T + 10000 })
    expect(r.ok && r.events[0].type === 'call' && r.events[0].heat).toBe(2)
  })
  it('hides hand counts in fog', () => {
    const room = emptyRoom('FOGG')
    const a = join(room, 'ta', 'A').seat!
    const b = join(room, 'tb', 'B').seat!
    handle(room, a.id, { t: 'start' }, 0)
    room.game!.omen = 'fog'
    const seats = viewFor(room, a.id, 0).seats
    expect(seats.find((s) => s.id === b.id)?.fogged).toBe(true)
    expect(seats.find((s) => s.id === b.id)?.count).toBe(0)
    expect(seats.find((s) => s.id === a.id)?.count).toBeGreaterThan(0)
  })
})

describe('charms', () => {
  function holding(charm: Charm) {
    const g = rig([['9S', '9D', '3C'], ['5C', '6C'], ['7C', '8C']])
    g.charms = { p0: [charm] }
    return g
  }
  it('earns a charm for a right call, 2 at most', () => {
    const g = rig([['3S', '9D'], ['5C', '6C'], ['7C']])
    act(g, { t: 'play', id: 'p0', cards: ['3S'], claim: '9', at: T })
    act(g, { t: 'call', id: 'p1', at: T + 5000 })
    expect(g.charms?.p1).toHaveLength(1)
    g.charms = { p1: ['hush', 'toss'] }
    g.turn = 0
    act(g, { t: 'play', id: 'p0', cards: g.players[0].hand.slice(0, 1), claim: '2', at: T + 9000 })
    act(g, { t: 'call', id: 'p1', at: T + 14000 })
    expect(g.charms?.p1).toHaveLength(2)
  })
  it('respects the host charm pool and hold limit', () => {
    const g = rig([['3S', '9D'], ['5C', '6C'], ['7C']], { ...RULES, charmPool: ['toss'], charmMax: 1 })
    act(g, { t: 'play', id: 'p0', cards: ['3S'], claim: '9', at: T })
    act(g, { t: 'call', id: 'p1', at: T + 5000 })
    expect(g.charms?.p1).toEqual(['toss'])
    g.turn = 0
    act(g, { t: 'play', id: 'p0', cards: g.players[0].hand.slice(0, 1), claim: '2', at: T + 9000 })
    act(g, { t: 'call', id: 'p1', at: T + 14000 })
    expect(g.charms?.p1).toEqual(['toss'])
  })
  it('hushes your next play so nobody can call it', () => {
    const g = holding('hush')
    expect(act(g, { t: 'charm', id: 'p0', charm: 'hush' }).ok).toBe(true)
    expect(g.charms?.p0).toEqual([])
    act(g, { t: 'play', id: 'p0', cards: ['3C'], claim: '9', at: T })
    expect(act(g, { t: 'call', id: 'p1', at: T + 5000 }).ok).toBe(false)
  })
  it('tosses a card out and swaps one with another player', () => {
    const g = holding('toss')
    act(g, { t: 'charm', id: 'p0', charm: 'toss', card: '3C' })
    expect(g.players[0].hand).toEqual(['9S', '9D'])
    expect(g.discarded).toBe(1)
    const h = holding('swap')
    act(h, { t: 'charm', id: 'p0', charm: 'swap', target: 'p1' })
    expect(h.players[0].hand).toHaveLength(3)
    expect(h.players[0].hand.some((c) => c.endsWith('C') && c !== '3C')).toBe(true)
  })
  it('shows one card of the last play with a lantern', () => {
    const g = rig([['9S', '9D', '3C'], ['5C', '6C'], ['7C', '8C']])
    g.charms = { p1: ['lantern'] }
    act(g, { t: 'play', id: 'p0', cards: ['9S', '3C'], claim: '9', at: T })
    act(g, { t: 'charm', id: 'p1', charm: 'lantern' })
    const seen = (g.peeks ?? []).filter((p) => p.from === 'lantern')
    expect(seen).toHaveLength(1)
    expect(['9S', '3C']).toContain(seen[0].cards[0])
  })
})

describe('bots with every twist', () => {
  it('finish games', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rand = seeded(seed)
      const rules: Rules = { ...DEFAULT_RULES, omens: true, charms: true, classes: true, jacks: true, queens: true, kings: true, aces: true }
      const seats = ['alchemist', 'jammer', 'smuggler', 'spy'].map((cls, i) => ({ id: `b${i}`, name: `B${i}`, cls: cls as never }))
      const game = newGame(seats, rand, rules).game
      const levels: BotLevel[] = ['easy', 'normal', 'hard', 'hard']
      let now = 0
      for (let moves = 0; moves < 4000 && !game.loser; moves++) {
        now += 2000
        const id = game.pending ? pendingActors(game)[0] : game.players[game.turn].id
        const m = decide(game, id, levels[game.players.findIndex((p) => p.id === id)], rand)
        const r = m ? act(game, actionOf(id, m, now)) : act(game, { t: 'skip', at: now })
        if (!r.ok) {
          act(game, { t: 'skip', at: now })
        }
      }
      expect(game.loser).not.toBeNull()
      const total = game.players.reduce((n, p) => n + p.hand.length, 0) + game.pile.reduce((n, p) => n + p.cards.length, 0) + game.discarded
      expect(total).toBe(52)
    }
  })
})
