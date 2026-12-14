import { Action, Card, countsAs, GameEvent, OPENER, Rank, Replay, replaySteps, Rules } from './engine'

export const RECORD_VERSION = 2

export interface RecordPlayer {
  seat: number
  name: string
  bot: string | null
  hand: string
}

export interface RecordTurn {
  n: number
  ms: number | null
  think: number | null
  by: string | null
  act: Action['t']
  hand: string | null
  counts: Record<string, number>
  rank: Rank | null
  pile: number
  plays: number
  last: { by: string; claim: Rank; count: number; callable: boolean } | null
  cards?: string
  claim?: Rank
  lies?: number
  fresh?: boolean
  rankPicked?: Rank
  slot?: number
  out: string[]
}

export interface GameRecord {
  format: string
  version: number
  code: string
  round: number
  startedAt: string | null
  rules: Rules
  players: RecordPlayer[]
  turns: RecordTurn[]
  result: { winner: string | null; loser: string | null; finished: string[]; left: Record<string, number> }
  replay: Replay
}

function cardsText(cards: Card[]): string {
  return cards.join(' ')
}

function actorOf(a: Action, events: GameEvent[]): string | null {
  if (a.t === 'skip') {
    const e = events.find((x) => x.type === 'skip')
    if (e && e.type === 'skip') {
      return e.by
    }
    return null
  }
  if (a.t === 'auto') {
    return null
  }
  return a.id
}

function timeOf(a: Action): number | null {
  if ('at' in a && typeof a.at === 'number' && a.at > 0) {
    return a.at
  }
  return null
}

function describe(e: GameEvent, nameOf: (id: string) => string): string {
  switch (e.type) {
    case 'start':
      return `${nameOf(e.starter)} starts`
    case 'play':
      return `${nameOf(e.by)} played ${e.count} as ${e.claim}`
    case 'pass':
      return `${nameOf(e.by)} passed`
    case 'clear':
      return `pile of ${e.count} thrown out, ${nameOf(e.next)} leads`
    case 'call':
      return `${nameOf(e.caller)} called ${nameOf(e.target)}, ${e.bluff ? 'bluff' : 'honest'} (${cardsText(e.cards)} as ${e.claim}), ${nameOf(e.loser)} takes ${e.taken + e.given}${e.given ? ` (${e.given} extra)` : ''}, ${nameOf(e.next)} leads`
    case 'out':
      return `${nameOf(e.by)} is out, place ${e.place}`
    case 'over':
      return `game over, ${nameOf(e.loser)} last`
    case 'skip':
      return `${nameOf(e.by)} skipped by host`
    case 'quit':
      return `${nameOf(e.by)} left, ${e.count} cards thrown out`
    case 'deal':
      return `${nameOf(e.by)} dealt in with ${e.count}`
    case 'dump':
      return `${nameOf(e.by)} threw out ${e.card} for jacks`
    case 'peek':
      return `${nameOf(e.by)} peeked at ${e.count} of ${nameOf(e.of)}'s cards`
    case 'give':
      return `${nameOf(e.by)} handed ${e.count} to ${nameOf(e.to)}`
    case 'force':
      return `${nameOf(e.by)} made ${nameOf(e.next)} lead ${e.rank}`
    case 'duel':
      return `${nameOf(e.by)} started a duel with ${nameOf(e.vs)}, judged by ${nameOf(e.judge)}'s hand`
    case 'timeout':
      return `${nameOf(e.by)} ran out of time`
    case 'burn':
      return `one ace burned, ${nameOf(e.loser)} took ${e.taken} from the pile and ${e.given} from ${nameOf(e.winner)}`
    case 'duelEnd':
      return e.winner ? `${nameOf(e.winner)} won the duel` : 'duel tied'
    case 'split':
      return `${nameOf(e.by)} and ${nameOf(e.vs)} took 2 of the aces each`
    case 'transmute':
      return `${nameOf(e.by)} transmuted a card`
    case 'jam':
      return `${nameOf(e.by)} jammed ${nameOf(e.target)} for ${e.turns} turns`
    case 'jammed':
      return `${nameOf(e.by)} was jammed, ${e.left} left`
    case 'parcel':
      return `${nameOf(e.by)} sent ${nameOf(e.to)} a parcel of ${e.count} as ${e.claim}`
    case 'customs':
      return `${nameOf(e.by)} ${e.inspect ? 'inspected' : 'let through'} ${nameOf(e.from)}'s parcel (${e.truth ? 'true' : 'bluff'}), ${e.right ? 'sent back' : 'gone for good'}`
    case 'spy':
      return `${nameOf(e.by)} marked a spy`
    case 'charm':
      return `${nameOf(e.by)} used ${e.charm}${e.target ? ` on ${nameOf(e.target)}` : ''}`
  }
}

export function recordOf(r: Replay, meta: { code: string; round: number; bots: Record<string, string | undefined>; startedAt?: number | null; winner: string | null; loser: string | null }): GameRecord {
  const steps = replaySteps(r)
  const names = new Map<string, string>()
  const used = new Set<string>()
  for (const p of r.players) {
    let n = p.name
    let k = 2
    while (used.has(n)) {
      n = `${p.name}#${k}`
      k += 1
    }
    used.add(n)
    names.set(p.id, n)
  }
  const nameOf = (id: string) => names.get(id) ?? id
  const ids = r.players.map((p) => p.id)
  const start = meta.startedAt ?? null
  let prevAt: number | null = start
  const turns: RecordTurn[] = []
  for (let i = 1; i < steps.length; i++) {
    const before = steps[i - 1]
    const step = steps[i]
    const a = step.action!
    const by = actorOf(a, step.events)
    const seat = by ? ids.indexOf(by) : -1
    const counts: Record<string, number> = {}
    before.hands.forEach((h, k) => {
      if (!before.finished.includes(ids[k])) {
        counts[nameOf(ids[k])] = h.length
      }
    })
    const top = before.pile.length ? before.pile[before.pile.length - 1] : null
    const at = timeOf(a)
    const t: RecordTurn = {
      n: i,
      ms: at !== null && start !== null ? at - start : null,
      think: at !== null && prevAt !== null ? at - prevAt : null,
      by: by ? nameOf(by) : null,
      act: a.t,
      hand: seat >= 0 && before.hands[seat] ? cardsText(before.hands[seat]) : null,
      counts,
      rank: before.rank,
      pile: before.pile.reduce((n, p) => n + p.cards.length + (p.shown ?? []).length, 0),
      plays: before.pile.length,
      last: top ? { by: nameOf(top.by), claim: top.claim, count: top.cards.length, callable: before.callOpen } : null,
      out: step.events.map((e) => describe(e, nameOf)),
    }
    if (a.t === 'play') {
      t.cards = cardsText(a.cards)
      t.claim = a.claim
      t.lies = a.cards.filter((c) => !(c === OPENER && step.events.some((e) => e.type === 'play' && e.opener)) && !countsAs(c, a.claim, r.rules)).length
      t.fresh = before.rank === null
    } else if (a.t === 'force') {
      t.rankPicked = a.rank
    } else if (a.t === 'peek') {
      t.slot = a.slot
    } else if (a.t === 'dump') {
      t.cards = a.card
    } else if (a.t === 'wager') {
      t.rankPicked = a.rank
    } else if (a.t === 'give') {
      t.cards = cardsText(a.cards)
    }
    if (at !== null) {
      prevAt = at
    }
    turns.push(t)
  }
  const last = steps[steps.length - 1]
  const left: Record<string, number> = {}
  last.hands.forEach((h, k) => {
    left[nameOf(ids[k])] = h.length
  })
  return {
    format: 'bluff-game',
    version: RECORD_VERSION,
    code: meta.code,
    round: meta.round,
    startedAt: start !== null ? new Date(start).toISOString() : null,
    rules: r.rules,
    players: r.players.map((p, k) => ({
      seat: k,
      name: nameOf(p.id),
      bot: meta.bots[p.id] ?? null,
      hand: r.opening.hands[k] ? cardsText(r.opening.hands[k]) : '',
    })),
    turns,
    result: {
      winner: meta.winner ? nameOf(meta.winner) : null,
      loser: meta.loser ? nameOf(meta.loser) : null,
      finished: last.finished.map(nameOf),
      left,
    },
    replay: r,
  }
}

export function recordText(rec: GameRecord): string {
  const { turns, replay, ...head } = rec
  const lines = turns.map((t) => `    ${JSON.stringify(t)}`)
  const top = JSON.stringify(head, null, 2).replace(/\n}$/, '')
  return `${top},\n  "turns": [\n${lines.join(',\n')}\n  ],\n  "replay": ${JSON.stringify(replay)}\n}\n`
}
