import { describe, expect, it } from 'vitest'
import { emptyRoom, expire, handle, join, stampTurn, turnDeadline } from './room'
import { OPENER, rankOf, TURN_MS } from './engine'
import { CAST } from './cast'

function lobby() {
  const room = emptyRoom('TEST')
  const host = join(room, 'tok-host', 'host').seat!
  return { room, host: host.id }
}

describe('bots in the lobby', () => {
  it('seats a character under its own name', () => {
    const { room, host } = lobby()
    const out = handle(room, host, { t: 'bot', who: 'ghost' }, 0)
    expect(out.error).toBeUndefined()
    expect(room.seats.map((s) => [s.name, s.bot])).toEqual([
      ['host', undefined],
      ['Ghost', 'ghost'],
    ])
  })
  it('keeps each character to one seat', () => {
    const { room, host } = lobby()
    handle(room, host, { t: 'bot', who: 'raven' }, 0)
    expect(handle(room, host, { t: 'bot', who: 'raven' }, 0).error).toBe('Raven is already here')
  })
  it('refuses characters that do not exist', () => {
    const { room, host } = lobby()
    expect(handle(room, host, { t: 'bot', who: 'nobody' }, 0).error).toBe('unknown bot')
  })
  it('fills the table with different characters', () => {
    const { room, host } = lobby()
    handle(room, host, { t: 'bot', who: 'random' }, 0)
    handle(room, host, { t: 'fill' }, 0)
    const bots = room.seats.filter((s) => s.bot).map((s) => s.bot)
    expect(room.seats.length).toBe(6)
    expect(new Set(bots).size).toBe(5)
    expect(bots.every((b) => CAST.some((c) => c.id === b))).toBe(true)
  })
  it('only lets the host add bots', () => {
    const { room } = lobby()
    const guest = join(room, 'tok-guest', 'guest').seat!
    expect(handle(room, guest.id, { t: 'fill' }, 0).error).toBe('only the host can add bots')
  })
})

describe('turn clock', () => {
  function started() {
    const room = emptyRoom('TEST')
    const a = join(room, 'tok-a', 'a').seat!
    join(room, 'tok-b', 'b')
    handle(room, a.id, { t: 'start' }, 1000)
    stampTurn(room, 1000)
    return room
  }

  it('waits out the full minute', () => {
    const room = started()
    expect(expire(room, 1000 + TURN_MS - 1).events).toEqual([])
    expect(room.game!.history.length).toBe(0)
  })

  it('plays the ace of spades for a stalled opener', () => {
    const room = started()
    const g = room.game!
    const opener = g.players[g.turn].id
    const out = expire(room, 1000 + TURN_MS)
    expect(out.events[0]).toEqual({ type: 'timeout', by: opener })
    expect(g.pile[0].cards).toEqual([OPENER])
  })

  it('passes when passing is allowed', () => {
    const room = started()
    const g = room.game!
    handle(room, g.players[g.turn].id, { t: 'play', cards: [OPENER], claim: 'A' }, 2000)
    stampTurn(room, 2000)
    const stalled = g.players[g.turn].id
    const out = expire(room, 2000 + TURN_MS)
    expect(out.events.map((e) => e.type)).toEqual(['timeout', 'pass'])
    expect(g.passes).toContain(stalled)
  })

  it('leads one honest card when it has to play', () => {
    const room = started()
    const g = room.game!
    const first = g.players[g.turn].id
    handle(room, first, { t: 'play', cards: [OPENER], claim: 'A' }, 2000)
    handle(room, g.players[g.turn].id, { t: 'pass' }, 4000)
    handle(room, first, { t: 'pass' }, 6000)
    expect(g.lastPlay).toBe(null)
    stampTurn(room, 6000)
    const before = g.players[g.turn].hand.length
    const out = expire(room, 6000 + TURN_MS)
    expect(out.events.map((e) => e.type)).toEqual(['timeout', 'play'])
    const p = g.pile[0]
    expect(p.cards.length).toBe(1)
    expect(rankOf(p.cards[0])).toBe(p.claim)
    expect(g.players.find((x) => x.id === p.by)!.hand.length).toBe(before - 1)
  })

  it('restarts after every move', () => {
    const room = started()
    const g = room.game!
    handle(room, g.players[g.turn].id, { t: 'play', cards: [OPENER], claim: 'A' }, 30000)
    stampTurn(room, 30000)
    expect(turnDeadline(room)).toBe(30000 + TURN_MS)
  })
})

describe('tournament', () => {
  function table(n: number) {
    const room = emptyRoom('TEST')
    const ids = Array.from({ length: n }, (_, i) => join(room, `tok-${i}`, `p${i}`).seat!.id)
    return { room, host: ids[0], ids }
  }

  function quickGame(room: ReturnType<typeof emptyRoom>, host: string, quitter: number, now: number) {
    expect(handle(room, host, { t: 'start' }, now).error).toBeUndefined()
    const g = room.game!
    for (let k = 0; room.phase === 'playing' && k < g.players.length; k++) {
      const out = handle(room, g.players[(quitter + k) % g.players.length].id, { t: 'quit' }, now + 1000 + k)
      expect(out.error).toBeUndefined()
    }
    expect(room.phase).toBe('over')
  }

  it('needs three people', () => {
    const { room, host } = table(2)
    handle(room, host, { t: 'tourney', rounds: 5 }, 0)
    expect(handle(room, host, { t: 'start' }, 0).error).toBe('a tournament needs at least 3 people')
  })

  it('keeps rounds between 3 and 9', () => {
    const { room, host } = table(3)
    handle(room, host, { t: 'tourney', rounds: 1 }, 0)
    expect(room.tourneyRounds).toBe(3)
    handle(room, host, { t: 'tourney', rounds: 40 }, 0)
    expect(room.tourneyRounds).toBe(9)
    handle(room, host, { t: 'tourney', rounds: 0 }, 0)
    expect(room.tourneyRounds).toBe(0)
  })

  it('plays the rounds, scores places and hands everyone their own verdict', () => {
    const { room, host, ids } = table(4)
    handle(room, host, { t: 'tourney', rounds: 3 }, 0)
    for (let r = 0; r < 3; r++) {
      quickGame(room, host, r % 4, 10000 * (r + 1))
      expect(room.tourney!.played).toBe(r + 1)
    }
    const t = room.tourney!
    expect(t.done).toBe(true)
    expect(t.standings.every((s) => s.places.length === 3)).toBe(true)
    const total = t.standings.reduce((n, s) => n + s.points, 0)
    expect(total).toBeGreaterThan(0)
    const titles = ids.map((id) => t.verdicts[id]?.title)
    expect(titles.every(Boolean)).toBe(true)
    expect(new Set(titles).size).toBe(ids.length)
    expect(handle(room, host, { t: 'bot', who: 'pip' }, 50000).error).toBeUndefined()
  })

  it('gives the walkout nothing for that game', () => {
    const { room, host } = table(3)
    handle(room, host, { t: 'tourney', rounds: 3 }, 0)
    quickGame(room, host, 1, 1000)
    const quitter = room.game!.players[1].id
    const s = room.tourney!.standings.find((x) => x.id === quitter)!
    expect(s.points).toBe(0)
  })

  it('ends early when the host goes back to the lobby', () => {
    const { room, host } = table(3)
    handle(room, host, { t: 'tourney', rounds: 5 }, 0)
    quickGame(room, host, 0, 1000)
    handle(room, host, { t: 'lobby' }, 2000)
    expect(room.tourney!.done).toBe(true)
    expect(room.tourney!.played).toBe(1)
    expect(Object.keys(room.tourney!.verdicts).length).toBe(3)
  })

  it('keeps people who join midway watching', () => {
    const { room, host } = table(3)
    handle(room, host, { t: 'tourney', rounds: 3 }, 0)
    quickGame(room, host, 0, 1000)
    const late = join(room, 'tok-late', 'late').seat!
    handle(room, host, { t: 'start' }, 5000)
    expect(room.game!.players.some((p) => p.id === late.id)).toBe(false)
  })
})
