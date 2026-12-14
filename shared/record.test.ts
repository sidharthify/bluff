import { describe, expect, it } from 'vitest'
import { act, Action, newGame, OPENER, RANKS, replayOf, replaySteps } from './engine'
import { recordOf, recordText } from './record'

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

function played(seed: number) {
  const rand = seeded(seed)
  const seats = Array.from({ length: 3 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }))
  const g = newGame(seats, rand, { heat: true, odd: false, halves: false, jacks: false, queens: false, kings: false, aces: false, classes: false, jamCharge: 2, jamTurns: 2 }).game
  let now = 1000
  for (let i = 0; i < 2000 && !g.loser; i++) {
    now += 1500 + Math.floor(rand() * 3000)
    const me = g.players[g.turn]
    const roll = rand()
    let a: Action
    if (g.callOpen && g.lastPlay && g.lastPlay.by !== me.id && roll < 0.25) {
      a = { t: 'call', id: me.id, at: now }
    } else if (g.lastPlay && roll < 0.45) {
      a = { t: 'pass', id: me.id, at: now }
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

describe('record', () => {
  it('writes one turn per action with the hand before it', () => {
    const g = played(3)
    const r = replayOf(g)!
    const rec = recordOf(r, { code: 'TEST', round: 1, bots: { p2: 'hard' }, startedAt: 0, winner: g.winner, loser: g.loser })
    expect(rec.turns.length).toBe(g.history.length)
    expect(rec.players.map((p) => p.bot)).toEqual([null, null, 'hard'])
    expect(rec.players.reduce((n, p) => n + p.hand.split(' ').length, 0)).toBe(52)
    const first = rec.turns[0]
    expect(first.act).toBe('play')
    expect(first.hand).toContain(OPENER)
    expect(first.cards).toContain(OPENER)
    expect(first.lies).toBe(0)
    expect(first.think).toBe(first.ms)
    for (const t of rec.turns) {
      if (t.act === 'play') {
        expect(t.cards!.split(' ').every((c) => t.hand!.includes(c))).toBe(true)
      }
    }
    const second = rec.turns[1]
    expect(second.last).not.toBe(null)
    expect(second.last!.callable).toBe(true)
    expect(rec.turns.every((t) => t.last === null || typeof t.last.callable === 'boolean')).toBe(true)
    expect(rec.result.loser).toBe(`P${g.loser!.slice(1)}`)
  })
  it('round trips as json', () => {
    const g = played(5)
    const rec = recordOf(replayOf(g)!, { code: 'TEST', round: 2, bots: {}, startedAt: 0, winner: g.winner, loser: g.loser })
    expect(JSON.parse(recordText(rec))).toEqual(JSON.parse(JSON.stringify(rec)))
    expect(replaySteps(JSON.parse(recordText(rec)).replay).at(-1)!.hands).toEqual(g.players.map((p) => p.hand))
  })
})
