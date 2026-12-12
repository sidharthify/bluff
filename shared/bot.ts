import { act, Card, countsAs, Game, heatOf, MAX_PLAY, OPENER, pendingActors, Player, Rank, RANKS, rankOf, rankValue, Rules, snapDeck, snapMatch } from './engine'

export type BotLevel = 'easy' | 'normal' | 'hard'
export const BOT_LEVELS: BotLevel[] = ['easy', 'normal', 'hard']

export type BotMove =
  | { t: 'call' }
  | { t: 'pass' }
  | { t: 'play'; cards: Card[]; claim: Rank }
  | { t: 'dump'; card: Card }
  | { t: 'peek'; slot: number }
  | { t: 'force'; rank: Rank }
  | { t: 'snap'; taps: number[] }

const NAMES: Record<BotLevel, string[]> = {
  easy: ['Pip', 'Biscuit', 'Noodle', 'Dot', 'Mochi', 'Bean'],
  normal: ['Marlow', 'Rook', 'Juno', 'Sable', 'Otto', 'Wren'],
  hard: ['Viper', 'Ghost', 'Hex', 'Raven', 'Onyx', 'Vex'],
}

export function botName(level: BotLevel, taken: string[], rand: () => number): string {
  const free = NAMES[level].filter((n) => !taken.includes(n))
  const pool = free.length ? free : NAMES[level]
  return pool[Math.floor(rand() * pool.length)]
}

type Where = Set<string>

export interface Seen {
  where: Map<Card, Where>
  lies: Map<string, { told: number; caught: number }>
}

function cloneGameShell(game: Game): Game {
  const players: Player[] = game.players.slice(0, game.opening.hands.length).map((p, i) => ({ id: p.id, name: p.name, hand: [...game.opening.hands[i]] }))
  return {
    players,
    turn: game.opening.turn,
    rank: null,
    pile: [],
    lastPlay: null,
    callOpen: false,
    passes: [],
    discarded: 0,
    winner: null,
    finished: [],
    loser: null,
    openerPending: true,
    rules: { ...game.rules },
    seed: game.opening.seed,
    opening: game.opening,
    history: [],
    pending: null,
    peeks: [],
    shield: null,
    dueled: false,
    lastDuel: null,
    openingRound: true,
  }
}

function moveOff(w: Where, from: string, to: string) {
  if (w.has(from)) {
    w.delete(from)
    w.add(to)
  }
}

export function seenBy(game: Game, me: string, deep: boolean): Seen {
  const where = new Map<Card, Where>()
  const lies = new Map<string, { told: number; caught: number }>()
  const others = game.players.map((p) => p.id).filter((id) => id !== me)
  const myIdx = game.players.findIndex((p) => p.id === me)
  const sync = (hand: Card[], loser: string | null) => {
    for (const [c, w] of where) {
      if (hand.includes(c)) {
        continue
      }
      if (w.size === 1 && w.has(me)) {
        where.set(c, new Set([loser ?? 'pile']))
      }
    }
    for (const c of hand) {
      where.set(c, new Set([me]))
    }
  }
  for (let i = 0; i < 52; i++) {
    const c = `${RANKS[i % 13]}${'SHDC'[Math.floor(i / 13)]}` as Card
    where.set(c, new Set(others))
  }
  if (!deep || !game.opening || !game.history) {
    for (const c of game.players[myIdx].hand) {
      where.set(c, new Set([me]))
    }
    return { where, lies }
  }
  sync(game.opening.hands[myIdx], null)
  const shell = cloneGameShell(game)
  for (const a of game.history) {
    const lead = shell.pile.length === 1
    const r = act(shell, a)
    if (!r.ok) {
      break
    }
    for (const e of r.events) {
      if (e.type === 'play') {
        if (e.by === me && a.t === 'play') {
          for (const c of a.cards) {
            where.set(c, new Set(['pile']))
          }
        } else {
          for (const w of where.values()) {
            if (w.has(e.by)) {
              w.add('pile')
            }
          }
          if (e.opener) {
            where.set(OPENER, new Set(['pile']))
          }
        }
      } else if (e.type === 'call') {
        if (!lead) {
          const rec = lies.get(e.target) ?? { told: 0, caught: 0 }
          rec.told += 1
          if (e.bluff) {
            rec.caught += 1
          }
          lies.set(e.target, rec)
        }
        for (const c of e.cards) {
          where.set(c, new Set(['pile']))
        }
        for (const w of where.values()) {
          moveOff(w, 'pile', e.loser)
        }
        if (e.given > 0) {
          const giver = e.loser === e.caller ? e.target : e.caller
          for (const w of where.values()) {
            if (w.has(giver)) {
              w.add(e.loser)
            }
          }
        }
        sync(shell.players[myIdx].hand, e.loser)
      } else if (e.type === 'clear') {
        for (const w of where.values()) {
          moveOff(w, 'pile', 'gone')
        }
      } else if (e.type === 'dump') {
        where.set(e.card, new Set(['pile']))
      } else if (e.type === 'quit') {
        for (const w of where.values()) {
          moveOff(w, e.by, 'gone')
        }
      } else if (e.type === 'deal') {
        for (const w of where.values()) {
          if (w.size > 1 || !w.has(me)) {
            w.add(e.by)
          }
        }
        sync(shell.players[myIdx].hand, e.by)
      }
    }
    sync(shell.players[myIdx].hand, null)
  }
  return { where, lies }
}

function choose(n: number, k: number): number {
  if (k < 0 || k > n) {
    return 0
  }
  let r = 1
  for (let i = 1; i <= k; i++) {
    r = (r * (n - k + i)) / i
  }
  return r
}

function exactly(pool: number, good: number, draws: number, k: number): number {
  if (k < 0 || k > good || k > draws || draws - k > pool - good || pool <= 0) {
    return 0
  }
  const total = choose(pool, draws)
  if (total === 0) {
    return 0
  }
  return (choose(good, k) * choose(pool - good, draws - k)) / total
}

function byRank(hand: Card[]): Map<Rank, Card[]> {
  const m = new Map<Rank, Card[]>()
  for (const c of hand) {
    const r = rankOf(c)
    const l = m.get(r) ?? []
    l.push(c)
    m.set(r, l)
  }
  return m
}

function junk(hand: Card[], keep: Card[], rand: () => number, smart: boolean): Card | null {
  const spare = hand.filter((c) => !keep.includes(c) && c !== OPENER)
  if (!spare.length) {
    return null
  }
  if (!smart) {
    return spare[Math.floor(rand() * spare.length)]
  }
  const groups = byRank(spare)
  const sorted = [...spare].sort((a, b) => (groups.get(rankOf(a))?.length ?? 0) - (groups.get(rankOf(b))?.length ?? 0))
  return sorted[0]
}

function odd(rules: Rules, claim: Rank): number {
  return rules.odd && rankValue(claim) % 2 === 1 ? 2 : 0
}

const PAD = [0, 0, 0.25, 0.2, 0.15]
const RAW = [0, 0.2, 0.14, 0.03, 0.02]
const LEAD_LIE = 0.08

function bluffOdds(game: Game, me: string, level: BotLevel, seen: Seen, rand: () => number): number {
  const last = game.lastPlay!
  const rules = game.rules
  const claimer = last.by
  const n = last.cards.length - (last.opener ? 1 : 0)
  if (n <= 0) {
    return 0
  }
  const myHand = game.players.find((p) => p.id === me)!.hand
  const counting = [...seen.where.keys()].filter((c) => countsAs(c, last.claim, rules) && !(last.opener && c === OPENER))
  const mine = myHand.filter((c) => countsAs(c, last.claim, rules)).length
  if (level === 'easy') {
    if (mine + n > counting.length) {
      return 0.9
    }
    return [0, 0.25, 0.35, 0.5, 0.65][n] ?? 0.5
  }
  const possible = level === 'hard' ? counting.filter((c) => seen.where.get(c)!.has(claimer)).length : counting.length - mine
  if (n > possible) {
    return 1
  }
  let style = 1
  const rec = level === 'hard' ? seen.lies.get(claimer) : undefined
  if (rec) {
    style = Math.max(0.4, Math.min(2.5, ((rec.caught + 1.2) / (rec.told + 4)) / 0.3))
  }
  if (game.pile.length === 1) {
    let p = LEAD_LIE * style
    if (possible <= n) {
      p *= 3
    }
    return Math.max(0, Math.min(1, p))
  }
  const before = (game.players.find((p) => p.id === claimer)?.hand.length ?? 0) + last.cards.length
  let pool = 52 - myHand.length
  let good = possible
  if (level === 'hard') {
    pool = Math.max(before, [...seen.where.values()].filter((w) => w.has(claimer)).length)
    const earlier = game.pile
      .slice(0, -1)
      .filter((p) => p.by !== me && p.by !== claimer && p.claim === last.claim)
      .reduce((s, p) => s + p.cards.length - (p.opener ? 1 : 0), 0)
    good = Math.max(n, possible - Math.round(earlier * 0.5))
  }
  const P = (k: number) => exactly(pool, good, before, k)
  let honest = P(n)
  for (let k = n + 1; k <= Math.min(good, MAX_PLAY); k++) {
    honest += P(k) * 0.15
  }
  let lie = P(0) * RAW[n] * style
  for (let k = 1; k < n; k++) {
    lie += P(k) * PAD[n] * style
  }
  let p = lie + honest > 0 ? lie / (lie + honest) : 0.5
  if (level === 'normal') {
    p = Math.min(1, p * (0.9 + rand() * 0.3))
  }
  return Math.max(0, Math.min(1, p))
}

function shouldCall(game: Game, me: string, level: BotLevel, seen: Seen, rand: () => number): boolean {
  const last = game.lastPlay
  if (!last || !game.callOpen || last.by === me || game.shield === me) {
    return false
  }
  const saw = (game.peeks ?? []).find((p) => p.by === me && p.from === 'play' && p.of === last.by && p.at === last.at)
  if (saw && level !== 'easy') {
    return saw.cards.some((c) => !countsAs(c, last.claim, game.rules))
  }
  const p = bluffOdds(game, me, level, seen, rand)
  if (level === 'easy') {
    return rand() < p * 0.75
  }
  if (p >= 0.999) {
    return true
  }
  const claimer = game.players.find((x) => x.id === last.by)!
  const goingOut = claimer.hand.length === 0
  const pileCount = game.pile.reduce((s, x) => s + x.cards.length, 0)
  const heat = heatOf(game.pile.length, game.rules)
  if (level === 'normal') {
    const bar = goingOut ? 0.3 : 0.58
    return p > bar
  }
  const myHand = game.players.find((x) => x.id === me)!.hand
  const lose = pileCount + heat + odd(game.rules, last.claim)
  const win = pileCount + heat + 1.5 + (myHand.length <= 4 ? 2 : 0)
  let bar = lose / (lose + win) + 0.3
  if (goingOut) {
    bar = Math.min(bar, 0.22)
  }
  if (claimer.hand.length <= 2) {
    bar -= 0.08
  }
  return p > bar
}

function lead(game: Game, me: string, level: BotLevel, rand: () => number): BotMove {
  const hand = game.players.find((p) => p.id === me)!.hand
  const groups = byRank(hand)
  if (game.openerPending) {
    const aces = hand.filter((c) => rankOf(c) === 'A')
    const cards = [OPENER, ...aces.filter((c) => c !== OPENER)].slice(0, MAX_PLAY)
    const extra = level === 'easy' ? (rand() < 0.5 ? 2 : 0) : level === 'normal' && rand() < 0.3 ? 1 : 0
    for (let i = 0; i < extra && cards.length < MAX_PLAY; i++) {
      const j = junk(hand, cards, rand, level === 'hard')
      if (j) {
        cards.push(j)
      }
    }
    return { t: 'play', cards, claim: 'A' }
  }
  const ranks = [...groups.entries()]
  if (level === 'easy') {
    const [r, cs] = ranks[Math.floor(rand() * ranks.length)]
    const cards = cs.slice(0, 1 + Math.floor(rand() * Math.min(cs.length, MAX_PLAY)))
    if (rand() < 0.35 && cards.length < MAX_PLAY) {
      const j = junk(hand, cards, rand, false)
      if (j) {
        cards.push(j)
      }
    }
    return { t: 'play', cards, claim: r }
  }
  ranks.sort((a, b) => b[1].length - a[1].length || rand() - 0.5)
  if (hand.length <= MAX_PLAY && ranks.length === 1) {
    return { t: 'play', cards: [...hand], claim: ranks[0][0] }
  }
  const [r, cs] = ranks[0]
  const cards = cs.slice(0, MAX_PLAY)
  if (level === 'hard' && cards.length <= 2 && hand.length > cards.length + 3 && rand() < 0.1) {
    const j = junk(hand, cards, rand, true)
    if (j) {
      cards.push(j)
    }
  }
  if (level === 'normal' && cards.length < MAX_PLAY && hand.length > cards.length + 1 && rand() < 0.2) {
    const j = junk(hand, cards, rand, false)
    if (j) {
      cards.push(j)
    }
  }
  return { t: 'play', cards, claim: r }
}

function follow(game: Game, me: string, level: BotLevel, rand: () => number): BotMove {
  const last = game.lastPlay!
  if (last.by === me) {
    return { t: 'pass' }
  }
  const rank = game.rank!
  const hand = game.players.find((p) => p.id === me)!.hand
  const honest = hand.filter((c) => countsAs(c, rank, game.rules)).slice(0, MAX_PLAY)
  const pileCount = game.pile.reduce((s, x) => s + x.cards.length, 0)
  const claimed = game.pile.filter((p) => p.claim === rank).reduce((s, p) => s + p.cards.length, 0)
  const room = 4 + (game.rules.halves && rankValue(rank) % 2 === 0 ? 4 : 0) - claimed
  if (honest.length) {
    const cards = [...honest]
    if (level === 'easy' && cards.length < MAX_PLAY && rand() < 0.3) {
      const j = junk(hand, cards, rand, false)
      if (j) {
        cards.push(j)
      }
    }
    const pad = level === 'hard' && cards.length < MAX_PLAY && pileCount <= 4 && hand.length > cards.length + 2 && cards.length + 1 < room
    if (pad && rand() < 0.25) {
      const j = junk(hand, cards, rand, true)
      if (j) {
        cards.push(j)
      }
    }
    return { t: 'play', cards, claim: rank }
  }
  if (level === 'easy') {
    if (rand() < 0.6) {
      const count = 1 + Math.floor(rand() * Math.min(3, hand.length))
      const cards: Card[] = []
      for (let i = 0; i < count; i++) {
        const j = junk(hand, cards, rand, false)
        if (j) {
          cards.push(j)
        }
      }
      if (cards.length) {
        return { t: 'play', cards, claim: rank }
      }
    }
    return { t: 'pass' }
  }
  const risky = room <= 1
  let chance: number
  if (level === 'normal') {
    chance = pileCount <= 5 && !risky ? 0.4 : 0.1
  } else {
    const heat = heatOf(game.pile.length + 1, game.rules)
    const stake = pileCount + 1 + heat
    chance = risky ? 0.05 : stake <= 4 ? 0.7 : stake <= 8 ? 0.4 : 0.15
    if (hand.length >= 14) {
      chance += 0.1
    }
  }
  if (rand() < chance) {
    const j = junk(hand, [], rand, level === 'hard')
    if (j) {
      const cards = [j]
      if (level === 'hard' && room >= 3 && hand.length >= 6 && pileCount <= 5 && rand() < 0.45) {
        const k = junk(hand, cards, rand, true)
        if (k) {
          cards.push(k)
        }
      }
      return { t: 'play', cards, claim: rank }
    }
  }
  return { t: 'pass' }
}

const SNAP_HIT: Record<BotLevel, number> = { easy: 0.45, normal: 0.7, hard: 0.88 }
const SNAP_MISS: Record<BotLevel, number> = { easy: 0.12, normal: 0.05, hard: 0.02 }

function onPending(game: Game, me: string, level: BotLevel, rand: () => number): BotMove | null {
  const p = game.pending
  if (!p || !pendingActors(game).includes(me)) {
    return null
  }
  const hand = game.players.find((x) => x.id === me)!.hand
  if (p.kind === 'dump') {
    const card = junk(hand, [], rand, level !== 'easy') ?? hand[0]
    return { t: 'dump', card }
  }
  if (p.kind === 'peek') {
    return { t: 'peek', slot: Math.floor(rand() * p.hand.length) }
  }
  if (p.kind === 'force') {
    if (level === 'easy') {
      return { t: 'force', rank: RANKS[Math.floor(rand() * RANKS.length)] }
    }
    const held = byRank(hand)
    const ranks = [...RANKS].sort((a, b) => (held.get(b)?.length ?? 0) - (held.get(a)?.length ?? 0) || rand() - 0.5)
    return { t: 'force', rank: ranks[0] }
  }
  const deck = snapDeck(p.seed)
  const taps: number[] = []
  for (let i = 0; i < deck.length; i++) {
    const chance = snapMatch(deck, i) ? SNAP_HIT[level] : SNAP_MISS[level]
    if (rand() < chance) {
      taps.push(i)
    }
  }
  return { t: 'snap', taps }
}

function forced(game: Game, me: string, level: BotLevel, rand: () => number): BotMove {
  const rank = game.rank!
  const hand = game.players.find((p) => p.id === me)!.hand
  const honest = hand.filter((c) => countsAs(c, rank, game.rules)).slice(0, MAX_PLAY)
  if (honest.length) {
    return { t: 'play', cards: honest, claim: rank }
  }
  const cards: Card[] = []
  const count = level === 'easy' ? 1 + Math.floor(rand() * 2) : 1
  for (let i = 0; i < count; i++) {
    const j = junk(hand, cards, rand, level === 'hard')
    if (j) {
      cards.push(j)
    }
  }
  return { t: 'play', cards, claim: rank }
}

export function decide(game: Game, me: string, level: BotLevel, rand: () => number = Math.random): BotMove | null {
  if (game.loser) {
    return null
  }
  if (game.pending) {
    return onPending(game, me, level, rand)
  }
  if (game.players[game.turn]?.id !== me) {
    return null
  }
  const seen = seenBy(game, me, level === 'hard')
  if (shouldCall(game, me, level, seen, rand)) {
    return { t: 'call' }
  }
  if (game.rank === null || game.openerPending) {
    return lead(game, me, level, rand)
  }
  if (!game.lastPlay) {
    return forced(game, me, level, rand)
  }
  return follow(game, me, level, rand)
}
