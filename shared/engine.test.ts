import { describe, expect, it } from 'vitest'
import { callBluff, Card, fullDeck, Game, newGame, OPENER, pass, play, skip } from './engine'

const T = 100000

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

function setup(n = 3) {
  const seats = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }))
  return newGame(seats, seeded(7)).game
}

function rig(hands: Card[][]): Game {
  const g = setup(hands.length)
  g.players.forEach((p, i) => {
    p.hand = hands[i]
  })
  g.turn = hands.findIndex((h) => h.includes(OPENER))
  return g
}

function total(g: Game) {
  return g.players.reduce((n, p) => n + p.hand.length, 0) + g.pile.reduce((n, p) => n + p.cards.length, 0) + g.discarded
}

describe('deal', () => {
  it('deals the whole deck and starts on the ace of spades holder', () => {
    const g = setup(4)
    expect(total(g)).toBe(52)
    expect(g.players[g.turn].hand).toContain(OPENER)
    expect(new Set(g.players.flatMap((p) => p.hand)).size).toBe(52)
  })
  it('uses the full deck', () => {
    expect(fullDeck().length).toBe(52)
  })
})

describe('opening', () => {
  it('requires the ace of spades and an ace claim', () => {
    const g = rig([['AS', '2H'], ['3H'], ['4H']])
    expect(play(g, 'p0', ['2H'], 'A', T).ok).toBe(false)
    expect(play(g, 'p0', ['AS'], 'K', T).ok).toBe(false)
    expect(play(g, 'p0', ['AS'], 'A', T).ok).toBe(true)
    expect(g.rank).toBe('A')
    expect(g.turn).toBe(1)
  })
  it('does not count the shown ace when checking a bluff', () => {
    const g = rig([['AS', 'AH', '2H'], ['3H', '3D'], ['4H']])
    play(g, 'p0', ['AS', 'AH'], 'A', T)
    const r = callBluff(g, 'p1')
    expect(r.ok && r.events[0].type === 'call' && r.events[0].bluff).toBe(false)
    expect(g.players[1].hand.length).toBe(4)
    expect(g.turn).toBe(0)
  })
  it('catches extra cards slipped in with the opener', () => {
    const g = rig([['AS', 'KH', '2H'], ['3H', '3D'], ['4H']])
    play(g, 'p0', ['AS', 'KH'], 'A', T)
    const r = callBluff(g, 'p1')
    expect(r.ok && r.events[0].type === 'call' && r.events[0].bluff).toBe(true)
    expect(g.players[0].hand.length).toBe(3)
    expect(g.turn).toBe(1)
  })
})

describe('rounds', () => {
  it('must follow the round rank', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    expect(play(g, 'p1', ['3H'], '3', T + 2000).ok).toBe(false)
    expect(play(g, 'p1', ['3H'], 'A', T + 2000).ok).toBe(true)
  })
  it('waits for the call window', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    expect(pass(g, 'p1', T + 100).ok).toBe(false)
    expect(pass(g, 'p1', T + 2000).ok).toBe(true)
  })
  it('gives the last player another go when everyone passes', () => {
    const g = rig([['AS', '2H'], ['3H', '3D', 'QH'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    play(g, 'p1', ['3H', 'QH'], 'A', T + 2000)
    pass(g, 'p2', T + 4000)
    const r = pass(g, 'p0', T + 5000)
    expect(r.ok && r.events.some((e) => e.type === 'clear')).toBe(false)
    expect(g.turn).toBe(1)
    expect(g.rank).toBe('A')
    expect(g.callOpen).toBe(false)
    expect(callBluff(g, 'p1').ok).toBe(false)
    expect(play(g, 'p1', ['3D'], 'K', T + 6000).ok).toBe(false)
    expect(play(g, 'p1', ['3D'], 'A', T + 6000).ok).toBe(true)
    expect(g.pile.length).toBe(3)
    expect(g.turn).toBe(2)
  })
  it('clears the pile when the last player passes too', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    play(g, 'p1', ['3H'], 'A', T + 2000)
    pass(g, 'p2', T + 4000)
    pass(g, 'p0', T + 5000)
    const r = pass(g, 'p1', T + 6000)
    expect(r.ok && r.events.some((e) => e.type === 'clear')).toBe(true)
    expect(g.discarded).toBe(2)
    expect(g.rank).toBe(null)
    expect(g.turn).toBe(1)
    expect(pass(g, 'p1', T + 7000).ok).toBe(false)
    expect(play(g, 'p1', ['3D'], 'Q', T + 7000).ok).toBe(true)
    expect(total(g)).toBe(6)
  })
  it('only lets the next player call', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    expect(callBluff(g, 'p2').ok).toBe(false)
    expect(callBluff(g, 'p1').ok).toBe(true)
  })
  it('hands the call on when the next player passes', () => {
    const g = rig([['AS', 'KH', '2H'], ['3H', '3D'], ['4H', '4D'], ['5H']])
    play(g, 'p0', ['AS', 'KH'], 'A', T)
    pass(g, 'p1', T + 2000)
    expect(callBluff(g, 'p3').ok).toBe(false)
    const r = callBluff(g, 'p2')
    expect(r.ok && r.events[0].type === 'call' && r.events[0].bluff).toBe(true)
    expect(g.players[0].hand.length).toBe(3)
    expect(g.turn).toBe(2)
  })
  it('keeps the call going around until someone plays', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    play(g, 'p1', ['3H'], 'A', T + 2000)
    pass(g, 'p2', T + 4000)
    expect(callBluff(g, 'p0').ok).toBe(true)
    expect(g.players[1].hand.length).toBe(3)
  })
})

describe('winning', () => {
  it('goes out when the last play goes unchallenged and keeps playing', () => {
    const g = rig([['AS'], ['3H', '3D'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    expect(pass(g, 'p1', T + 2000).ok).toBe(true)
    expect(g.winner).toBe(null)
    const r = pass(g, 'p2', T + 3000)
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['pass', 'out', 'clear'])
    expect(g.winner).toBe('p0')
    expect(g.finished).toEqual(['p0'])
    expect(g.loser).toBe(null)
    expect(g.pile.length).toBe(0)
    expect(g.turn).toBe(1)
    expect(play(g, 'p1', ['3H'], '3', T + 4000).ok).toBe(true)
    expect(g.turn).toBe(2)
  })
  it('goes out when a call on the last play was wrong', () => {
    const g = rig([['AS', 'AH'], ['3H', '3D'], ['4H', '4D']])
    play(g, 'p0', ['AS', 'AH'], 'A', T)
    const r = callBluff(g, 'p1')
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['call', 'out'])
    expect(g.winner).toBe('p0')
    expect(g.loser).toBe(null)
    expect(g.turn).toBe(1)
  })
  it('picks the pile back up when a last-card bluff is caught', () => {
    const g = rig([['AS', 'KH'], ['3H', '3D'], ['4H', '4D']])
    play(g, 'p0', ['AS', 'KH'], 'A', T)
    callBluff(g, 'p1')
    expect(g.winner).toBe(null)
    expect(g.players[0].hand.length).toBe(2)
  })
  it('lets the next player finish too after someone goes out', () => {
    const g = rig([['AS'], ['AH'], ['3H', '3D']])
    play(g, 'p0', ['AS'], 'A', T)
    const r1 = play(g, 'p1', ['AH'], 'A', T + 2000)
    expect(r1.ok && r1.events.map((e) => e.type)).toEqual(['out', 'play'])
    expect(g.finished).toEqual(['p0'])
    expect(g.turn).toBe(2)
    const r2 = pass(g, 'p2', T + 4000)
    expect(r2.ok && r2.events.map((e) => e.type)).toEqual(['pass', 'out', 'over'])
    expect(g.finished).toEqual(['p0', 'p1'])
    expect(g.winner).toBe('p0')
    expect(g.loser).toBe('p2')
    expect(play(g, 'p2', ['3H'], 'A', T + 5000).ok).toBe(false)
  })
  it('skips players who are out', () => {
    const g = rig([['AS'], ['2H', '2D'], ['3H', '3D'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    pass(g, 'p1', T + 2000)
    pass(g, 'p2', T + 3000)
    pass(g, 'p3', T + 4000)
    expect(g.finished).toEqual(['p0'])
    expect(g.turn).toBe(1)
    play(g, 'p1', ['2H'], 'K', T + 5000)
    pass(g, 'p2', T + 7000)
    pass(g, 'p3', T + 8000)
    expect(g.turn).toBe(1)
    expect(g.callOpen).toBe(false)
  })
  it('ends right away with two players', () => {
    const g = rig([['AS'], ['3H', '3D']])
    play(g, 'p0', ['AS'], 'A', T)
    const r = pass(g, 'p1', T + 2000)
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['pass', 'out', 'over'])
    expect(g.loser).toBe('p1')
  })
})

describe('skip', () => {
  it('counts as a pass mid round, even inside the call window', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    const r = skip(g, T + 10)
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['skip', 'pass'])
    expect(g.turn).toBe(2)
    expect(g.passes).toEqual(['p1'])
  })
  it('can clear the pile like a normal pass', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    pass(g, 'p1', T + 2000)
    skip(g, T + 3000)
    expect(g.turn).toBe(0)
    const r = skip(g, T + 4000)
    expect(r.ok && r.events.some((e) => e.type === 'clear')).toBe(true)
    expect(g.turn).toBe(0)
  })
  it('hands a fresh lead to the next seat', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D']])
    const r = skip(g, T)
    expect(r.ok).toBe(true)
    expect(g.turn).toBe(1)
    expect(g.openerPending).toBe(false)
    expect(play(g, 'p1', ['3H'], 'K', T).ok).toBe(true)
  })
})
