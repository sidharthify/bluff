import { describe, expect, it } from 'vitest'
import { act, Card, ClassId, DEFAULT_RULES, forged, Game, kitOf, newGame, OPENER, pendingActors, Rules } from './engine'
import { actionOf, BotLevel, decide } from './bot'
import { handle, emptyRoom, join, viewFor } from './room'

const T = 100000
const RULES: Rules = { ...DEFAULT_RULES, heat: false, classes: true }

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

function rig(hands: Card[][], classes: (ClassId | null)[], rules: Rules = RULES): Game {
  const seats = hands.map((_, i) => ({ id: `p${i}`, name: `P${i}`, cls: classes[i] }))
  const g = newGame(seats, seeded(7), rules).game
  g.players.forEach((p, i) => {
    p.hand = hands[i]
  })
  g.openerPending = false
  g.openingRound = false
  g.turn = 0
  return g
}

describe('alchemist', () => {
  it('turns one card into another rank once a game', () => {
    const g = rig([['4H', '2C', '6S'], ['3H'], ['5H']], ['alchemist', null, null])
    const r = act(g, { t: 'transmute', id: 'p0', card: '4H', rank: '2' })
    expect(r.ok).toBe(true)
    const hand = g.players[0].hand
    expect(hand).toHaveLength(3)
    expect(hand).not.toContain('4H')
    expect(hand.filter((c) => c[0] === '2')).toHaveLength(2)
    expect(hand.some(forged)).toBe(true)
    expect(g.players[0].shown).toBe(true)
    expect(act(g, { t: 'transmute', id: 'p0', card: '6S', rank: '2' }).ok).toBe(false)
  })
  it('lets two of the same card exist and play', () => {
    const g = rig([['3C', 'KC', '5D'], ['3H'], ['5H']], ['alchemist', null, null])
    act(g, { t: 'transmute', id: 'p0', card: '3C', rank: 'K' })
    const kings = g.players[0].hand.filter((c) => c[0] === 'K')
    expect(kings).toHaveLength(2)
    expect(act(g, { t: 'play', id: 'p0', cards: kings, claim: 'K', at: T }).ok).toBe(true)
    expect(act(g, { t: 'call', id: 'p1', at: T + 5000 }).ok).toBe(true)
    expect(g.players[1].hand).toHaveLength(3)
  })
  it("won't touch the ace of spades or work for other classes", () => {
    const g = rig([[OPENER, '2C'], ['3H'], ['5H']], ['alchemist', 'jammer', null])
    expect(act(g, { t: 'transmute', id: 'p0', card: OPENER, rank: 'K' }).ok).toBe(false)
    g.turn = 1
    expect(act(g, { t: 'transmute', id: 'p1', card: '3H', rank: 'K' }).ok).toBe(false)
  })
  it('lets a forged ace complete a duel', () => {
    const g = rig([['AH', 'AD', 'AC', '2C', '9S'], ['3H'], ['5H']], ['alchemist', null, null], { ...RULES, aces: true })
    g.rank = '9'
    act(g, { t: 'transmute', id: 'p0', card: '2C', rank: 'A' })
    const aces = g.players[0].hand.filter((c) => c[0] === 'A')
    expect(aces).toHaveLength(4)
    expect(act(g, { t: 'play', id: 'p0', cards: aces, claim: 'A', at: T }).ok).toBe(true)
    expect(g.pending?.kind).toBe('duel')
  })
})

describe('jammer', () => {
  function charged() {
    const g = rig([['9H', '9D', '9C', '9S'], ['3H', '4H', '5H', '6H'], ['7H', '8H', 'TH', 'JH'], ['QH', 'KH']], [null, 'jammer', null, null])
    g.streaks = { p1: 2 }
    g.turn = 1
    return g
  }
  it('needs the charge and 3 players', () => {
    const g = charged()
    g.streaks = { p1: 1 }
    expect(act(g, { t: 'jam', id: 'p1', target: 'p2' }).ok).toBe(false)
    const two = rig([['9H'], ['3H']], [null, 'jammer'])
    two.turn = 1
    two.streaks = { p1: 5 }
    expect(act(two, { t: 'jam', id: 'p1', target: 'p0' }).ok).toBe(false)
  })
  it('skips the jammed player for the set number of turns', () => {
    const g = charged()
    expect(act(g, { t: 'jam', id: 'p1', target: 'p2' }).ok).toBe(true)
    expect(g.streaks?.p1).toBe(0)
    act(g, { t: 'play', id: 'p1', cards: ['3H'], claim: '3', at: T })
    expect(g.players[g.turn].id).toBe('p3')
    act(g, { t: 'pass', id: 'p3', at: T + 5000 })
    act(g, { t: 'pass', id: 'p0', at: T + 6000 })
    act(g, { t: 'play', id: 'p1', cards: ['4H'], claim: '3', at: T + 7000 })
    expect(g.players[g.turn].id).toBe('p3')
    expect(g.jams?.p2 ?? 0).toBe(0)
  })
  it('charges from right calls and resets on a wrong one', () => {
    const g = rig([['9H', '9D'], ['3H', '4H', '5H'], ['7H', '8H']], [null, 'jammer', null])
    act(g, { t: 'play', id: 'p0', cards: ['9H'], claim: '3', at: T })
    act(g, { t: 'call', id: 'p1', at: T + 5000 })
    expect(g.streaks?.p1).toBe(1)
  })
})

describe('smuggler', () => {
  it('sends a parcel the next player has to judge', () => {
    const g = rig([['7H', '7D', '2C', '9S'], ['3H', '4H'], ['5H', '6H']], ['smuggler', null, null])
    const r = act(g, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T, parcel: ['7H', '7D'], parcelClaim: '7' })
    expect(r.ok).toBe(true)
    expect(g.pending?.kind).toBe('customs')
    expect(g.players[0].hand).toEqual(['2C'])
    act(g, { t: 'customs', id: 'p1', inspect: false, at: T + 1000 })
    expect(g.players[0].hand).toHaveLength(3)
    expect(g.pending).toBeNull()
  })
  it('loses the parcel when customs gets it wrong', () => {
    const g = rig([['7H', '2D', '2C', '9S'], ['3H', '4H'], ['5H', '6H']], ['smuggler', null, null])
    act(g, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T, parcel: ['2D'], parcelClaim: '7' })
    act(g, { t: 'customs', id: 'p1', inspect: false, at: T + 1000 })
    expect([...g.players[0].hand].sort()).toEqual(['2C', '7H'])
    expect(g.discarded).toBe(1)
  })
  it('allows 2 parcels a game', () => {
    const g = rig([['7H', '7D', '9S', '9D'], ['3H', '4H'], ['5H', '6H']], ['smuggler', null, null])
    act(g, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T, parcel: ['7H'], parcelClaim: '7' })
    expect(g.uses?.p0).toBe(1)
    g.uses = { p0: 2 }
    g.pending = null
    g.turn = 0
    g.callOpen = false
    expect(kitOf(g, 'p0')?.ready).toBe(false)
    expect(act(g, { t: 'play', id: 'p0', cards: ['9D'], claim: '9', at: T + 5000, parcel: ['7D'], parcelClaim: '7' }).ok).toBe(false)
  })
  it('caps parcels at 2 cards and only for smugglers', () => {
    const g = rig([['7H', '7D', '7C', '9S'], ['3H', '4H'], ['5H', '6H']], ['smuggler', null, null])
    expect(act(g, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T, parcel: ['7H', '7D', '7C'], parcelClaim: '7' }).ok).toBe(false)
    const h = rig([['7H', '9S'], ['3H'], ['5H']], [null, null, null])
    expect(act(h, { t: 'play', id: 'p0', cards: ['9S'], claim: '9', at: T, parcel: ['7H'], parcelClaim: '7' }).ok).toBe(false)
  })
})

describe('spy', () => {
  it('reports two cards after 3 of the holder turns, then every 2', () => {
    const g = rig(
      [['2H', '3S', '4S', '5S', '6S'], ['2C', '2D', '3C', '3D', '4C', '4D', '5C', '5D', '6C', '6D'], ['7C', '7D', '8C', '8D', '9C', '9D', 'TC', 'TD']],
      ['spy', null, null],
    )
    expect(act(g, { t: 'spy', id: 'p0', card: '2H' }).ok).toBe(true)
    let at = T
    act(g, { t: 'play', id: 'p0', cards: ['2H'], claim: '2', at })
    act(g, { t: 'call', id: 'p1', at: (at += 5000) })
    expect(g.spies?.[0].holder).toBe('p1')
    g.turn = 1
    for (let i = 0; i < 3; i++) {
      const hand = g.players[1].hand.filter((c) => c !== '2H')
      act(g, { t: 'play', id: 'p1', cards: [hand[0]], claim: '2', at: (at += 5000) })
      act(g, { t: 'pass', id: 'p2', at: (at += 5000) })
      act(g, { t: 'pass', id: 'p0', at: (at += 5000) })
      act(g, { t: 'pass', id: 'p1', at: (at += 5000) })
    }
    expect(g.spies?.[0].turns).toBe(6)
    const seen = (g.peeks ?? []).filter((x) => x.from === 'spy')
    expect(seen).toHaveLength(2)
    expect(seen[0].by).toBe('p0')
    expect(seen[0].of).toBe('p1')
    expect(seen[0].cards).toHaveLength(2)
    expect(seen[0].cards).not.toContain('2H')
    expect(seen[1].cards.some((c) => seen[0].cards.includes(c))).toBe(false)
  })
  it('dies when someone else plays it and allows only one at a time', () => {
    const g = rig([['2H', '3S', '4S'], ['5C', '6C'], ['7C', '8C']], ['spy', null, null])
    act(g, { t: 'spy', id: 'p0', card: '3S' })
    expect(act(g, { t: 'spy', id: 'p0', card: '4S' }).ok).toBe(false)
    g.players[0].hand = ['2H', '4S']
    g.players[1].hand.push('3S')
    g.turn = 1
    act(g, { t: 'play', id: 'p1', cards: ['3S'], claim: '3', at: T })
    expect(g.spies).toHaveLength(0)
    g.turn = 0
    g.callOpen = false
    expect(act(g, { t: 'spy', id: 'p0', card: '4S' }).ok).toBe(true)
  })
})

describe('room', () => {
  it('hides other classes until they are used', () => {
    const room = emptyRoom('TEST')
    const a = join(room, 'ta', 'A').seat!
    const b = join(room, 'tb', 'B').seat!
    const c = join(room, 'tc', 'C').seat!
    handle(room, a.id, { t: 'rules', rules: { classes: true } }, 0)
    handle(room, a.id, { t: 'pick', cls: 'spy' }, 0)
    handle(room, b.id, { t: 'pick', cls: 'jammer' }, 0)
    expect(viewFor(room, b.id, 0).seats.find((s) => s.id === a.id)?.cls).toBeNull()
    expect(viewFor(room, b.id, 0).seats.find((s) => s.id === a.id)?.picked).toBe(true)
    expect(viewFor(room, a.id, 0).seats.find((s) => s.id === a.id)?.cls).toBe('spy')
    handle(room, a.id, { t: 'start' }, 0)
    expect(viewFor(room, a.id, 0).kit?.cls).toBe('spy')
    expect(viewFor(room, c.id, 0).kit).toBeNull()
  })
})

describe('bots with classes', () => {
  it('finish games with every class at the table', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rand = seeded(seed)
      const classes: ClassId[] = ['alchemist', 'jammer', 'smuggler', 'spy']
      const seats = classes.map((cls, i) => ({ id: `b${i}`, name: `B${i}`, cls }))
      const game = newGame(seats, rand, { ...DEFAULT_RULES, classes: true, jacks: true, queens: true, kings: true, aces: true }).game
      const levels: BotLevel[] = ['easy', 'normal', 'hard', 'hard']
      let now = 0
      let moves = 0
      while (!game.loser && moves < 4000) {
        now += 2000
        const id = game.pending ? pendingActors(game)[0] : game.players[game.turn].id
        const seat = game.players.findIndex((p) => p.id === id)
        const m = decide(game, id, levels[seat], rand)
        const r = m ? act(game, actionOf(id, m, now)) : act(game, { t: 'skip', at: now })
        if (!r.ok) {
          act(game, { t: 'skip', at: now })
        }
        moves += 1
      }
      expect(game.loser).not.toBeNull()
      const total = game.players.reduce((n, p) => n + p.hand.length, 0) + game.pile.reduce((n, p) => n + p.cards.length, 0) + game.discarded
      expect(total).toBe(52)
    }
  })
})
