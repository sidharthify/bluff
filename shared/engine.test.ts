import { describe, expect, it } from 'vitest'
import { act, Action, auto, callBluff, Card, countsAs, deal, dump, force, fullDeck, Game, heatOf, newGame, OPENER, pass, peek, PICK_MS, play, quit, RANKS, replayOf, replaySteps, Rules, skip, wager, duelReady, give } from './engine'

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

const PLAIN: Rules = { heat: false, odd: false, halves: false, jacks: false, queens: false, kings: false, aces: false }

function rig(hands: Card[][], rules: Rules = PLAIN): Game {
  const g = setup(hands.length)
  g.rules = rules
  g.players.forEach((p, i) => {
    p.hand = hands[i]
  })
  g.turn = hands.findIndex((h) => h.includes(OPENER))
  return g
}

function lead(hands: Card[][], rules: Rules): Game {
  const g = rig(hands, rules)
  g.openerPending = false
  g.turn = 0
  return g
}

function total(g: Game) {
  return g.players.reduce((n, p) => n + p.hand.length, 0) + g.pile.reduce((n, p) => n + p.cards.length + (p.shown ?? []).length, 0) + g.discarded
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
    const g = rig([['AS'], ['3H', '3D'], ['4H', '4D'], ['5H', '5D']])
    play(g, 'p0', ['AS'], 'A', T)
    expect(pass(g, 'p1', T + 2000).ok).toBe(true)
    expect(pass(g, 'p2', T + 2500).ok).toBe(true)
    expect(g.winner).toBe(null)
    const r = pass(g, 'p3', T + 3000)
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
    const g = rig([['AS', 'AH'], ['3H', '3D'], ['4H', '4D'], ['5H', '5D']])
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
    const g = rig([['AS'], ['AH'], ['3H', '3D'], ['4H', '4D', '4C']])
    play(g, 'p0', ['AS'], 'A', T)
    const r1 = play(g, 'p1', ['AH'], 'A', T + 2000)
    expect(r1.ok && r1.events.map((e) => e.type)).toEqual(['out', 'play'])
    expect(g.finished).toEqual(['p0'])
    expect(g.turn).toBe(2)
    pass(g, 'p2', T + 4000)
    const r2 = pass(g, 'p3', T + 5000)
    expect(r2.ok && r2.events.map((e) => e.type)).toEqual(['pass', 'out', 'over'])
    expect(g.finished).toEqual(['p0', 'p1'])
    expect(g.winner).toBe('p0')
    expect(g.loser).toBe('p3')
    expect(play(g, 'p2', ['3H'], 'A', T + 6000).ok).toBe(false)
  })
  it('keeps going with five players until two are left', () => {
    const g = rig([['AS'], ['AH'], ['AD'], ['3H', '3D'], ['4H', '4D', '4C']])
    play(g, 'p0', ['AS'], 'A', T)
    play(g, 'p1', ['AH'], 'A', T + 2000)
    const r1 = play(g, 'p2', ['AD'], 'A', T + 4000)
    expect(r1.ok && r1.events.map((e) => e.type)).toEqual(['out', 'play'])
    expect(g.finished).toEqual(['p0', 'p1'])
    expect(g.loser).toBeNull()
    pass(g, 'p3', T + 6000)
    const r2 = pass(g, 'p4', T + 7000)
    expect(r2.ok && r2.events.map((e) => e.type)).toEqual(['pass', 'out', 'over'])
    expect(g.finished).toEqual(['p0', 'p1', 'p2'])
    expect(g.loser).toBe('p4')
  })
  it('ends once two players are left', () => {
    const g = rig([['AS'], ['3H', '3D'], ['4H', '4D', '4C']])
    play(g, 'p0', ['AS'], 'A', T)
    pass(g, 'p1', T + 2000)
    const r = pass(g, 'p2', T + 3000)
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['pass', 'out', 'over'])
    expect(g.finished).toEqual(['p0'])
    expect(g.loser).toBe('p2')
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

describe('quit', () => {
  it('throws out their hand and moves the turn on', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D'], ['5H', '5D']])
    play(g, 'p0', ['AS'], 'A', T)
    const r = quit(g, 'p1', T + 10)
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['quit'])
    expect(g.turn).toBe(2)
    expect(g.discarded).toBe(2)
    expect(g.loser).toBe(null)
    expect(total(g)).toBe(8)
  })
  it('clears the pile when the last play was theirs', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D'], ['5H', '5D']])
    play(g, 'p0', ['AS'], 'A', T)
    const r = quit(g, 'p0', T + 10)
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['quit', 'clear'])
    expect(g.turn).toBe(1)
    expect(g.lastPlay).toBe(null)
    expect(total(g)).toBe(8)
  })
  it('skips them from then on', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D'], ['5H', '5D']])
    play(g, 'p0', ['AS'], 'A', T)
    quit(g, 'p2', T + 10)
    pass(g, 'p1', T + 2000)
    expect(g.turn).toBe(3)
  })
  it('ends the game once only two are left, most cards comes last', () => {
    const g = rig([['AS', '2H'], ['3H', '3D', '3C'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    const r = quit(g, 'p2', T + 10)
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['quit', 'out', 'over'])
    expect(g.winner).toBe('p0')
    expect(g.loser).toBe('p1')
  })
  it('makes the quitter last in a 2 player game', () => {
    const g = rig([['AS', '2H'], ['3H', '3D']])
    play(g, 'p0', ['AS'], 'A', T)
    const r = quit(g, 'p0', T + 10)
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['quit', 'out', 'over'])
    expect(g.winner).toBe('p1')
    expect(g.loser).toBe('p0')
  })
  it('drops the opener lock when the opener leaves', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D'], ['5H', '5D']])
    quit(g, 'p0', T)
    expect(g.turn).toBe(1)
    expect(g.openerPending).toBe(false)
    expect(play(g, 'p1', ['3H'], 'K', T).ok).toBe(true)
  })
})

describe('deal in', () => {
  it('takes cards from the biggest hands', () => {
    const g = rig([['AS', '2H', '2D', '2C', '2S', '3H'], ['3D', '3C'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    const r = deal(g, 'p3', 'P3')
    expect(r.ok).toBe(true)
    expect(g.players[3].hand.length).toBe(2)
    expect(g.players[0].hand.length).toBe(3)
    expect(total(g)).toBe(10)
    expect(new Set(g.players.flatMap((p) => p.hand)).size).toBe(9)
  })
  it('waits for the first play', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D']])
    expect(deal(g, 'p3', 'P3').ok).toBe(false)
  })
  it('refuses someone already in', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H', '4D']])
    play(g, 'p0', ['AS'], 'A', T)
    expect(deal(g, 'p1', 'P1').ok).toBe(false)
  })
})

describe('heat', () => {
  it('gives nothing extra on the first play', () => {
    const g = rig([['AS', '2H'], ['3H', '3D'], ['4H']], { ...PLAIN, heat: true, odd: false, halves: false })
    play(g, 'p0', ['AS', '2H'], 'A', T)
    const r = callBluff(g, 'p1')
    expect(r.ok && r.events[0].type === 'call' && r.events[0].given).toBe(0)
    expect(g.players[0].hand.length).toBe(2)
  })
  it('scales with the pile and caps at 4', () => {
    const on = { ...PLAIN, heat: true, odd: false, halves: false }
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 12].map((n) => heatOf(n, on))).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 4])
    expect(heatOf(8, PLAIN)).toBe(0)
  })
  it('makes the call winner hand cards to the loser', () => {
    const g = rig([['AS', '2H', '5C'], ['3H', '3D', '4C'], ['4H', '4D', '6C']], { ...PLAIN, heat: true, odd: false, halves: false })
    play(g, 'p0', ['AS'], 'A', T)
    play(g, 'p1', ['3H'], 'A', T + 2000)
    const r = callBluff(g, 'p2', () => 0.5)
    expect(r.ok && r.events[0].type === 'call' && r.events[0].heat).toBe(1)
    expect(g.players[1].hand.length).toBe(5)
    expect(g.players[2].hand.length).toBe(2)
    expect(total(g)).toBe(9)
  })
  it('only hands over what the winner has', () => {
    const g = rig([['AS', '2H', '9C'], ['3H', '3D'], ['4H', '4D'], ['5H', '5D']], { ...PLAIN, heat: true, odd: false, halves: false })
    play(g, 'p0', ['AS'], 'A', T)
    play(g, 'p1', ['3H'], 'A', T + 2000)
    play(g, 'p2', ['4H'], 'A', T + 4000)
    pass(g, 'p3', T + 6000)
    play(g, 'p0', ['2H'], 'A', T + 8000)
    const r = callBluff(g, 'p1')
    expect(r.ok && r.events[0].type === 'call' && r.events[0].heat).toBe(2)
    expect(r.ok && r.events[0].type === 'call' && r.events[0].given).toBe(1)
    expect(g.finished).toEqual(['p1'])
  })
})

describe('brvtal', () => {
  it('adds two more for a wrong call on an odd rank', () => {
    const g = rig([['AS', 'AH', '2H', '5C', '6C'], ['3H', '3D'], ['4H']], { ...PLAIN, heat: false, odd: true, halves: false })
    play(g, 'p0', ['AS', 'AH'], 'A', T)
    const r = callBluff(g, 'p1', undefined, T + 2000)
    expect(r.ok && r.events[0]).toMatchObject({ type: 'call', odd: 0, given: 0 })
    expect(g.pending).toMatchObject({ kind: 'give', by: 'p0', to: 'p1', count: 2 })
    expect(give(g, 'p1', ['3H', '3D'], T + 3000).ok).toBe(false)
    expect(give(g, 'p0', ['2H'], T + 3000).ok).toBe(false)
    const out = give(g, 'p0', ['2H', '6C'], T + 3000)
    expect(out.ok && out.events).toEqual([{ type: 'give', by: 'p0', to: 'p1', count: 2 }])
    expect(g.players[0].hand).toEqual(['5C'])
    expect(g.players[1].hand.length).toBe(6)
    expect(g.players[1].hand).toEqual(expect.arrayContaining(['2H', '6C']))
    expect(g.pending).toBe(null)
  })
  it('hands over the last cards without asking', () => {
    const g = rig([['AS', 'AH', '2H', '5C'], ['3H', '3D'], ['4H']], { ...PLAIN, heat: false, odd: true, halves: false })
    play(g, 'p0', ['AS', 'AH'], 'A', T)
    const r = callBluff(g, 'p1', undefined, T + 2000)
    expect(r.ok && r.events[0]).toMatchObject({ type: 'call', odd: 2, given: 2 })
    expect(g.pending).toBeFalsy()
    expect(g.finished).toContain('p0')
  })
  it('holds the king peek until the odd pick is done', () => {
    const g = lead([['KH', 'KC', '2H', '5C', '6C'], ['3H', '3D'], ['4H']], { ...FACES, odd: true })
    play(g, 'p0', ['KH', 'KC'], 'K', T)
    callBluff(g, 'p1', undefined, T + 2000)
    expect(g.pending?.kind).toBe('give')
    give(g, 'p0', ['2H', '5C'], T + 10000)
    expect(g.pending).toMatchObject({ kind: 'peek', by: 'p0', of: 'p1', until: T + 10000 + PICK_MS })
  })
  it('does not add anything for even ranks or caught bluffs', () => {
    const g = lead([['4H', '4D', '9C'], ['3H', '3D'], ['5H']], { ...PLAIN, heat: false, odd: true, halves: false })
    play(g, 'p0', ['4H', '4D'], '4', T)
    callBluff(g, 'p1')
    expect(g.players[1].hand.length).toBe(4)
    const h = lead([['3C', '4D', '9C'], ['3H', '3D'], ['5H']], { ...PLAIN, heat: false, odd: true, halves: false })
    play(h, 'p0', ['3C', '4D'], '3', T)
    callBluff(h, 'p1')
    expect(h.players[0].hand.length).toBe(3)
    expect(h.players[1].hand.length).toBe(2)
  })
  it('counts a half rank card as the claim', () => {
    const rules = { ...PLAIN, heat: false, odd: false, halves: true }
    expect(countsAs('2H', '4', rules)).toBe(true)
    expect(countsAs('4C', '8', rules)).toBe(true)
    expect(countsAs('AH', '2', rules)).toBe(true)
    expect(countsAs('6D', 'Q', rules)).toBe(true)
    expect(countsAs('5S', 'T', rules)).toBe(true)
    expect(countsAs('3H', '7', rules)).toBe(false)
    expect(countsAs('2H', '4', PLAIN)).toBe(false)
    const g = lead([['2H', '4C', '9C'], ['3H', '3D'], ['5H']], rules)
    play(g, 'p0', ['2H', '4C'], '4', T)
    const r = callBluff(g, 'p1')
    expect(r.ok && r.events[0].type === 'call' && r.events[0].bluff).toBe(false)
    const h = lead([['2H', '4C', '9C'], ['3H', '3D'], ['5H']], PLAIN)
    play(h, 'p0', ['2H', '4C'], '4', T)
    const s = callBluff(h, 'p1')
    expect(s.ok && s.events[0].type === 'call' && s.events[0].bluff).toBe(true)
  })
})

describe('replay', () => {
  function randomGame(seed: number, rules: Rules) {
    const rand = seeded(seed)
    const seats = Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }))
    const g = newGame(seats, rand, rules).game
    let now = T
    for (let i = 0; i < 2000 && !g.loser; i++) {
      now += 2000
      const me = g.players[g.turn]
      const roll = rand()
      let a: Action
      if (g.pending) {
        now = Math.max(now, g.pending.until)
        a = { t: 'auto', at: now }
      } else if (g.callOpen && g.lastPlay && g.lastPlay.by !== me.id && roll < 0.25) {
        a = { t: 'call', id: me.id }
      } else if (g.lastPlay && roll < 0.45) {
        a = { t: 'pass', id: me.id, at: now }
      } else if (roll > 0.98) {
        a = { t: 'skip', at: now }
      } else if (roll > 0.975 && !g.gone?.length) {
        a = { t: 'quit', id: g.players[Math.floor(rand() * g.players.length)].id, at: now }
      } else if (roll > 0.97 && g.players.length === 4) {
        a = { t: 'deal', id: 'p4', name: 'P4', at: now }
      } else {
        const n = 1 + Math.floor(rand() * Math.min(4, me.hand.length))
        const cards = g.openerPending ? [OPENER] : me.hand.slice(0, n)
        const claim = g.openerPending ? 'A' : g.rank ?? RANKS[Math.floor(rand() * RANKS.length)]
        a = { t: 'play', id: me.id, cards, claim, at: now }
      }
      act(g, a)
    }
    return g
  }
  it('rebuilds the exact game from the history', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const g = randomGame(seed, { ...PLAIN, heat: true, odd: true, halves: true })
      expect(g.loser).not.toBe(null)
      const r = replayOf(g)
      expect(r).not.toBe(null)
      const steps = replaySteps(JSON.parse(JSON.stringify(r)))
      expect(steps.length).toBe(g.history.length + 1)
      const end = steps[steps.length - 1]
      expect(end.hands).toEqual(g.players.map((p) => p.hand))
      expect(end.finished).toEqual(g.finished)
      expect(end.discarded).toBe(g.discarded)
      expect(steps[0].hands.flat().length).toBe(52)
    }
  })
  it('keeps every card in play at every step', () => {
    const g = randomGame(9, { ...PLAIN, heat: true, odd: false, halves: false })
    for (const s of replaySteps(replayOf(g)!)) {
      const n = s.hands.flat().length + s.pile.reduce((k, p) => k + p.cards.length, 0) + s.discarded
      expect(n).toBe(52)
    }
  })
})

const FACES: Rules = { ...PLAIN, jacks: true, queens: true, kings: true, aces: true }

describe('jacks', () => {
  it('waits for the round to end before letting a surviving jack lie throw a card out', () => {
    const g = lead([['JH', 'JC', '9D', '5C'], ['3H', '3D'], ['4H', '4D']], FACES)
    play(g, 'p0', ['JH', '5C'], 'J', T)
    expect(play(g, 'p1', ['3H'], 'J', T + 2000).ok).toBe(true)
    expect(g.pending).toBeFalsy()
    expect(g.jackBonus).toEqual(['p0'])
    pass(g, 'p2', T + 4000)
    pass(g, 'p0', T + 5000)
    expect(g.pending).toBeFalsy()
    const r = pass(g, 'p1', T + 6000)
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['pass', 'clear'])
    expect(g.pending).toMatchObject({ kind: 'dump', by: 'p0', until: T + 6000 + PICK_MS })
    expect(play(g, 'p1', ['3D'], '3', T + 7000).ok).toBe(false)
    expect(dump(g, 'p1', '3D').ok).toBe(false)
    const out = dump(g, 'p0', '9D', T + 8000)
    expect(out.ok && out.events).toEqual([{ type: 'dump', by: 'p0', card: '9D' }])
    expect(g.players[0].hand).toEqual(['JC'])
    expect(g.discarded).toBe(4)
    expect(g.pending).toBe(null)
  })
  it('puts you out if the thrown card was your last, and passes the lead on', () => {
    const g = lead([['JH', '5C', '9D'], ['3H', '3D'], ['4H', '4D'], ['5H', '5D']], FACES)
    play(g, 'p0', ['JH', '5C'], 'J', T)
    pass(g, 'p1', T + 2000)
    pass(g, 'p2', T + 3000)
    pass(g, 'p3', T + 4000)
    expect(g.pending).toBeFalsy()
    pass(g, 'p0', T + 5000)
    expect(g.turn).toBe(0)
    const r = dump(g, 'p0', '9D', T + 6000)
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['dump', 'out'])
    expect(g.finished).toContain('p0')
    expect(g.turn).toBe(1)
  })
  it('still throws out after the pile gets picked up by a call', () => {
    const g = lead([['JH', 'JC', '9D', '5C'], ['3H', '3D'], ['4H', '4D']], FACES)
    play(g, 'p0', ['JH', '5C'], 'J', T)
    play(g, 'p1', ['3H'], 'J', T + 2000)
    callBluff(g, 'p2', undefined, T + 4000)
    expect(g.pending).toMatchObject({ kind: 'dump', by: 'p0' })
  })
  it('does nothing for real jacks', () => {
    const g = lead([['JH', 'JC', '9D', '5C'], ['3H', '3D'], ['4H', '4D']], FACES)
    play(g, 'p0', ['JH', 'JC'], 'J', T)
    play(g, 'p1', ['3H'], 'J', T + 2000)
    expect(g.jackBonus ?? []).toEqual([])
    pass(g, 'p2', T + 4000)
    pass(g, 'p0', T + 5000)
    pass(g, 'p1', T + 6000)
    expect(g.pending).toBeFalsy()
  })
  it('needs 2 jacks and the rule on', () => {
    const one = lead([['JH', '9D'], ['3H', '3D'], ['4H']], FACES)
    play(one, 'p0', ['JH'], 'J', T)
    play(one, 'p1', ['3H'], 'J', T + 2000)
    expect(one.jackBonus ?? []).toEqual([])
    const off = lead([['JH', 'JC', '9D'], ['3H', '3D'], ['4H']], PLAIN)
    play(off, 'p0', ['JH', 'JC'], 'J', T)
    play(off, 'p1', ['3H'], 'J', T + 2000)
    expect(off.jackBonus ?? []).toEqual([])
  })
})

describe('kings', () => {
  it('lets whoever played 2 real kings peek at the caller from before the pickup', () => {
    const g = lead([['KH', 'KC', '9D'], ['3H', '3D'], ['4H']], FACES)
    play(g, 'p0', ['KH', 'KC'], 'K', T)
    callBluff(g, 'p1', undefined, T + 2000)
    const p = g.pending
    expect(p?.kind).toBe('peek')
    if (p?.kind !== 'peek') {
      return
    }
    expect([...p.hand].sort()).toEqual(['3D', '3H'])
    expect(play(g, 'p0', ['9D'], '9', T + 3000).ok).toBe(false)
    expect(peek(g, 'p0', 5).ok).toBe(false)
    expect(peek(g, 'p0', 1).ok).toBe(true)
    expect(g.peeks).toEqual([{ by: 'p0', of: 'p1', from: 'hand', cards: [p.hand[1]], at: 0 }])
    expect(play(g, 'p0', ['9D'], '9', T + 4000).ok).toBe(true)
  })
  it('does nothing on a lie', () => {
    const g = lead([['KH', '5C', '9D'], ['3H', '3D'], ['4H']], FACES)
    play(g, 'p0', ['KH', '5C'], 'K', T)
    callBluff(g, 'p1', undefined, T + 2000)
    expect(g.pending).toBeFalsy()
  })
})

describe('queens', () => {
  it('lets a caught queen liar pick the rank the caller has to lead', () => {
    const g = lead([['QH', '5C', '9D'], ['3H', '3D'], ['4H']], FACES)
    play(g, 'p0', ['QH', '5C'], 'Q', T)
    callBluff(g, 'p1', undefined, T + 2000)
    expect(g.pending).toMatchObject({ kind: 'force', by: 'p0', next: 'p1' })
    expect(force(g, 'p1', '7').ok).toBe(false)
    expect(force(g, 'p0', '7').ok).toBe(true)
    expect(g.rank).toBe('7')
    expect(pass(g, 'p1', T + 3000).ok).toBe(false)
    expect(play(g, 'p1', ['3H'], '3', T + 3000).ok).toBe(false)
    expect(play(g, 'p1', ['3H'], '7', T + 3000).ok).toBe(true)
  })
  it('needs at least one real queen in there', () => {
    const g = lead([['5C', '9D', '2H'], ['3H', '3D'], ['4H']], FACES)
    play(g, 'p0', ['5C', '9D'], 'Q', T)
    callBluff(g, 'p1', undefined, T + 2000)
    expect(g.pending).toBeFalsy()
  })
  it('does nothing when the queens were real', () => {
    const g = lead([['QH', 'QC', '9D'], ['3H', '3D'], ['4H']], FACES)
    play(g, 'p0', ['QH', 'QC'], 'Q', T)
    callBluff(g, 'p1', undefined, T + 2000)
    expect(g.pending).toBeFalsy()
  })
})

describe('aces', () => {
  function duel() {
    const g = lead([['AH', 'AC', 'AD', 'AS', '9D', '2C', '7C'], ['3H', 'KD', '4C', '2D'], ['9H', '9S', '2H', 'KC', 'KS', 'KH'], ['4H']], FACES)
    g.openingRound = false
    play(g, 'p0', ['AH', 'AC', 'AD', 'AS'], 'A', T)
    return g
  }
  it('skips the opening round', () => {
    const g = rig([['AS', 'AH', 'AC', 'AD', '9D'], ['3H'], ['4H']], FACES)
    play(g, 'p0', ['AS', 'AH', 'AC', 'AD'], 'A', T)
    expect(g.pending).toBeFalsy()
  })
  it('needs someone to judge it', () => {
    const g = lead([['AH', 'AC', 'AD', 'AS', '9D', '2C'], ['3H', '3D']], FACES)
    g.openingRound = false
    play(g, 'p0', ['AH', 'AC', 'AD', 'AS'], 'A', T)
    expect(g.pending).toBeFalsy()
  })
  it('starts a duel with the next player judged by the one after', () => {
    const g = duel()
    expect(g.pending).toMatchObject({ kind: 'duel', by: 'p0', vs: 'p1', judge: 'p2', until: T + PICK_MS })
    expect(callBluff(g, 'p1', undefined, T + 2000).ok).toBe(false)
  })
  it('only takes 1 of your own cards', () => {
    const g = duel()
    expect(wager(g, 'p0', []).ok).toBe(false)
    expect(wager(g, 'p0', ['9D', '2C']).ok).toBe(false)
    expect(wager(g, 'p0', ['3H']).ok).toBe(false)
    expect(wager(g, 'p2', ['9H']).ok).toBe(false)
    expect(wager(g, 'p0', ['9D']).ok).toBe(true)
    expect(wager(g, 'p0', ['7C']).ok).toBe(false)
  })
  it('burns one ace and hands the pile to the next player if the ace player wins', () => {
    const g = duel()
    const before = total(g)
    wager(g, 'p0', ['9D'])
    expect(g.pending).toBeTruthy()
    const r = wager(g, 'p1', ['3H'])
    expect(r.ok && r.events).toEqual([
      { type: 'duelEnd', by: 'p0', vs: 'p1', winner: 'p0' },
      { type: 'burn', winner: 'p0', loser: 'p1', taken: 3, given: 1 },
    ])
    expect(g.players[0].hand.length).toBe(2)
    expect(g.players[1].hand.length).toBe(8)
    expect(g.discarded).toBe(1)
    expect(g.pile.length).toBe(0)
    expect(g.rank).toBe(null)
    expect(g.turn).toBe(0)
    expect(g.acesBurned).toBe(true)
    expect(total(g)).toBe(before)
  })
  it('burns one ace and hands the pile back to the ace player if they lose', () => {
    const g = duel()
    const before = total(g)
    wager(g, 'p0', ['2C'])
    const r = wager(g, 'p1', ['KD'])
    expect(r.ok && r.events[1]).toEqual({ type: 'burn', winner: 'p1', loser: 'p0', taken: 3, given: 1 })
    expect(g.players[0].hand.length).toBe(7)
    expect(g.players[0].hand.filter((c) => ['AH', 'AC', 'AD', 'AS'].includes(c)).length).toBe(3)
    expect(g.players[1].hand.length).toBe(3)
    expect(g.turn).toBe(1)
    expect(total(g)).toBe(before)
    expect(duelReady(g, 'p1', 0)).toBe(false)
  })
  it('lets you claim 4 aces in any round, but only as a duel', () => {
    const g = duel()
    const sevens = lead([['AH', 'AC', 'AD', 'AS', '9D', '2C', '7C'], ['3H', 'KD', '4C', '2D'], ['9H', '9S', '2H', 'KC', 'KS', 'KH'], ['4H', '4S']], FACES)
    sevens.openingRound = false
    sevens.turn = 3
    play(sevens, 'p3', ['4H'], '7', T)
    pass(sevens, 'p3', T)
    expect(play(sevens, 'p0', ['AH', 'AC', 'AD'], 'A', T + 2000).ok).toBe(false)
    expect(play(sevens, 'p0', ['AH', 'AC', 'AD', '9D'], 'A', T + 2000).ok).toBe(false)
    expect(play(sevens, 'p0', ['AH', 'AC', 'AD', 'AS'], 'A', T + 2000).ok).toBe(true)
    expect(sevens.pending).toMatchObject({ kind: 'duel', by: 'p0', vs: 'p1' })
    expect(callBluff(sevens, 'p1', undefined, T + 5000).ok).toBe(false)
    wager(sevens, 'p0', ['2C'])
    wager(sevens, 'p1', ['2D'])
    expect(sevens.rank).toBe('7')
    expect(sevens.lastPlay?.by).toBe('p3')
    expect(play(sevens, 'p1', sevens.players[1].hand.slice(0, 4), 'A', T + 9000).ok).toBe(false)
    expect(g.pending).toBeTruthy()
  })
  it('splits the 4 cards 2 each on a tie', () => {
    const g = duel()
    const before = total(g)
    wager(g, 'p0', ['2C'])
    const r = wager(g, 'p1', ['2D'])
    expect(r.ok && r.events.map((e) => e.type)).toEqual(['duelEnd', 'split'])
    expect(g.acesBurned).toBeFalsy()
    expect(duelReady(g, 'p0', 0)).toBe(true)
    expect(g.players[0].hand.length).toBe(5)
    expect(g.players[1].hand.length).toBe(6)
    expect([...g.players[0].hand, ...g.players[1].hand].filter((c) => ['AH', 'AC', 'AD', 'AS'].includes(c)).length).toBe(4)
    expect(g.pile.length).toBe(0)
    expect(g.turn).toBe(1)
    expect(total(g)).toBe(before)
  })
  it('treats 4 fake aces as a normal play', () => {
    const g = lead([['AH', 'AC', 'AD', '5C', '9D', '2C', '7C'], ['3H', 'KD', '4C', '2D'], ['9H', '9S', '2H', 'KC', 'KS', 'KH'], ['4H']], FACES)
    g.openingRound = false
    play(g, 'p0', ['AH', 'AC', 'AD', '5C'], 'A', T)
    expect(g.pending).toBeFalsy()
    expect(callBluff(g, 'p1', undefined, T + 2000).ok).toBe(true)
  })
  it('picks for whoever runs out of time', () => {
    const g = duel()
    wager(g, 'p0', ['9D'])
    expect(auto(g, T + PICK_MS - 1).ok).toBe(false)
    const r = auto(g, T + PICK_MS)
    expect(r.ok && r.events[0].type).toBe('duelEnd')
    expect(g.pending).toBeFalsy()
  })

})

describe('timeouts', () => {
  it('picks for whoever sits on an ability too long', () => {
    const g = lead([['QH', '5C', '9D'], ['3H', '3D'], ['4H']], FACES)
    play(g, 'p0', ['QH', '5C'], 'Q', T)
    callBluff(g, 'p1', undefined, T + 2000)
    expect(auto(g, T + 3000).ok).toBe(false)
    expect(auto(g, T + 2000 + PICK_MS).ok).toBe(true)
    expect(g.pending).toBeFalsy()
    expect(g.rank).not.toBeNull()
  })
})
