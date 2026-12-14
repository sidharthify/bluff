import { act, Action, Card, Charm, ClassId, countsAs, Game, GameEvent, heatOf, inPlay, kitOf, MAX_PLAY, OPENER, PARCEL_MAX, pendingActors, Player, Rank, RANKS, rankOf, rankValue, realAces, Rules, shuffle } from './engine'

export type BotLevel = 'easy' | 'normal' | 'hard'
export const BOT_LEVELS: BotLevel[] = ['easy', 'normal', 'hard']

export type BotMove =
  | { t: 'call' }
  | { t: 'pass' }
  | { t: 'play'; cards: Card[]; claim: Rank; parcel?: Card[]; parcelClaim?: Rank }
  | { t: 'dump'; card: Card }
  | { t: 'transmute'; card: Card; rank: Rank }
  | { t: 'jam'; target: string }
  | { t: 'spy'; card: Card }
  | { t: 'customs'; inspect: boolean }
  | { t: 'charm'; charm: Charm; target?: string; card?: Card }
  | { t: 'peek'; slot: number }
  | { t: 'force'; rank: Rank }
  | { t: 'wager'; rank: Rank }
  | { t: 'give'; cards: Card[] }

export interface BotPlan {
  move: BotMove
  pace: number
}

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
type Ctx = 'lead' | 'follow' | 'last'

interface Profile {
  told: Record<Ctx, number>
  caught: Record<Ctx, number>
  chances: number
  calls: number
  thinks: number[]
  caughtBy: string | null
}

interface RoundPlay {
  by: string
  claim: Rank
  n: number
  ctx: Ctx
  think: number | null
}

interface Plan {
  rank: Rank
  real: Card[]
}

interface Mind {
  me: string
  shell: Game
  done: number
  tail: Action | null
  where: Map<Card, Where>
  lack: Map<string, Map<Rank, number>>
  round: RoundPlay[]
  profiles: Map<string, Profile>
  lastAt: number | null
  plan: Plan | null
}

export interface Seen {
  where: Map<Card, Where>
  lies: Map<string, { told: number; caught: number }>
  calls: Map<string, { chances: number; calls: number }>
}

function cloneGameShell(game: Game): Game {
  const players: Player[] = game.players.slice(0, game.opening.hands.length).map((p, i) => ({ id: p.id, name: p.name, hand: [...game.opening.hands[i]], cls: game.opening.classes?.[i] ?? null }))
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
    dueled: false,
    openingRound: true,
  }
}

function moveOff(w: Where, from: string, to: string) {
  if (w.has(from)) {
    w.delete(from)
    w.add(to)
  }
}

function blankProfile(): Profile {
  return { told: { lead: 0, follow: 0, last: 0 }, caught: { lead: 0, follow: 0, last: 0 }, chances: 0, calls: 0, thinks: [], caughtBy: null }
}

function profileOf(mind: Mind, id: string): Profile {
  let p = mind.profiles.get(id)
  if (!p) {
    p = blankProfile()
    mind.profiles.set(id, p)
  }
  return p
}

function freshMind(game: Game, me: string): Mind {
  const where = new Map<Card, Where>()
  const others = game.opening.hands.map((_, i) => game.players[i].id).filter((id) => id !== me)
  for (let i = 0; i < 52; i++) {
    const c = `${RANKS[i % 13]}${'SHDC'[Math.floor(i / 13)]}` as Card
    where.set(c, new Set(others))
  }
  const myIdx = game.players.findIndex((p) => p.id === me)
  for (const c of game.opening.hands[myIdx] ?? []) {
    where.set(c, new Set([me]))
  }
  return { me, shell: cloneGameShell(game), done: 0, tail: null, where, lack: new Map(), round: [], profiles: new Map(), lastAt: null, plan: null }
}

function syncMine(mind: Mind, loser: string | null) {
  const me = mind.me
  const hand = mind.shell.players.find((p) => p.id === me)?.hand ?? []
  for (const [c, w] of mind.where) {
    if (hand.includes(c)) {
      continue
    }
    if (w.size === 1 && w.has(me)) {
      mind.where.set(c, new Set([loser ?? 'pile']))
    }
  }
  for (const c of hand) {
    mind.where.set(c, new Set([me]))
  }
}

function ctxOf(shell: Game, a: Action & { t: 'play' }): Ctx {
  const p = shell.players.find((x) => x.id === a.id)
  if (p && p.hand.length === a.cards.length) {
    return 'last'
  }
  return shell.pile.length === 0 ? 'lead' : 'follow'
}

function step(mind: Mind, a: Action) {
  const shell = mind.shell
  const me = mind.me
  let think: number | null = null
  if ('at' in a && typeof a.at === 'number' && a.at > 0) {
    if (mind.lastAt !== null) {
      think = a.at - mind.lastAt
    }
    mind.lastAt = a.at
  }
  if ((a.t === 'play' || a.t === 'pass' || a.t === 'call') && shell.callOpen && shell.lastPlay && shell.lastPlay.by !== a.id) {
    const p = profileOf(mind, a.id)
    p.chances += 1
    if (a.t === 'call') {
      p.calls += 1
    }
  }
  if (a.t === 'pass' && shell.rank && shell.lastPlay && shell.lastPlay.by !== a.id) {
    const m = mind.lack.get(a.id) ?? new Map<Rank, number>()
    m.set(shell.rank, 0.95)
    mind.lack.set(a.id, m)
  }
  let played: RoundPlay | null = null
  if (a.t === 'play') {
    played = { by: a.id, claim: a.claim, n: a.cards.length, ctx: ctxOf(shell, a), think }
    if (think !== null && a.id !== me && played.ctx !== 'lead') {
      const p = profileOf(mind, a.id)
      p.thinks.push(think)
      if (p.thinks.length > 24) {
        p.thinks.shift()
      }
    }
  }
  const lastBefore = mind.round.length ? mind.round[mind.round.length - 1] : null
  const r = act(shell, a)
  if (!r.ok) {
    return false
  }
  if (played) {
    if (shell.pile.length === 1) {
      mind.round = []
    }
    mind.round.push(played)
  }
  applyEvents(mind, a, r.events, lastBefore)
  syncMine(mind, null)
  return true
}

function applyEvents(mind: Mind, a: Action, events: GameEvent[], lastBefore: RoundPlay | null) {
  const me = mind.me
  const where = mind.where
  for (const e of events) {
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
      const called = lastBefore && lastBefore.by === e.target ? lastBefore : null
      const ctx: Ctx = called ? called.ctx : 'follow'
      const p = profileOf(mind, e.target)
      p.told[ctx] += 1
      if (e.bluff) {
        p.caught[ctx] += 1
        p.caughtBy = e.caller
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
      mind.lack.delete(e.loser)
      mind.round = []
      syncMine(mind, e.loser)
    } else if (e.type === 'clear') {
      for (const w of where.values()) {
        moveOff(w, 'pile', 'gone')
      }
      mind.round = []
    } else if (e.type === 'dump') {
      where.set(e.card, new Set(['gone']))
    } else if (e.type === 'transmute') {
      if (e.by === me && a.t === 'transmute') {
        where.set(a.card, new Set(['gone']))
      }
      syncMine(mind, null)
    } else if (e.type === 'customs') {
      for (const c of e.cards) {
        where.set(c, new Set([e.right ? e.from : 'gone']))
      }
      syncMine(mind, null)
    } else if (e.type === 'give') {
      for (const w of where.values()) {
        if (w.has(e.by)) {
          w.add(e.to)
        }
      }
      syncMine(mind, e.to)
    } else if (e.type === 'burn') {
      for (const w of where.values()) {
        if (w.has('pile')) {
          w.delete('pile')
          w.add(e.loser)
          w.add('gone')
        }
        if (w.has(e.winner)) {
          w.add(e.loser)
        }
      }
      mind.lack.delete(e.loser)
      mind.round = []
      syncMine(mind, e.loser)
    } else if (e.type === 'split') {
      for (const w of where.values()) {
        if (w.has('pile')) {
          w.add(e.by)
          w.add(e.vs)
        }
      }
      syncMine(mind, null)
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
      syncMine(mind, e.by)
    }
  }
}

const MINDS = new Map<string, Mind>()

function mindKey(game: Game, me: string): string {
  return `${me}|${game.opening.seed}|${game.opening.hands.map((h) => h.join('')).join('/')}`
}

function mindOf(game: Game, me: string): Mind {
  const key = mindKey(game, me)
  let mind = MINDS.get(key)
  const history = game.history ?? []
  if (mind && (mind.done > history.length || (mind.done > 0 && history[mind.done - 1] !== mind.tail))) {
    mind = undefined
  }
  if (!mind) {
    mind = freshMind(game, me)
    MINDS.set(key, mind)
    if (MINDS.size > 48) {
      const oldest = MINDS.keys().next().value
      if (oldest !== undefined) {
        MINDS.delete(oldest)
      }
    }
  } else {
    MINDS.delete(key)
    MINDS.set(key, mind)
  }
  while (mind.done < history.length) {
    const a = history[mind.done]
    if (!step(mind, a)) {
      break
    }
    mind.done += 1
    mind.tail = a
  }
  return mind
}

export function seenBy(game: Game, me: string, deep: boolean): Seen {
  const lies = new Map<string, { told: number; caught: number }>()
  const calls = new Map<string, { chances: number; calls: number }>()
  if (!deep) {
    const where = new Map<Card, Where>()
    const others = game.players.map((p) => p.id).filter((id) => id !== me)
    for (let i = 0; i < 52; i++) {
      const c = `${RANKS[i % 13]}${'SHDC'[Math.floor(i / 13)]}` as Card
      where.set(c, new Set(others))
    }
    for (const c of game.players.find((p) => p.id === me)?.hand ?? []) {
      where.set(c, new Set([me]))
    }
    return { where, lies, calls }
  }
  const mind = mindOf(game, me)
  for (const [id, p] of mind.profiles) {
    lies.set(id, { told: p.told.follow + p.told.last, caught: p.caught.follow + p.caught.last })
    calls.set(id, { chances: p.chances, calls: p.calls })
  }
  return { where: mind.where, lies, calls }
}

export interface Persona {
  nerve: number
  suspicion: number
  trick: number
  temper: number
  calls: number
  tell: number
  fake: number
}

function hashOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967296
}

function personaOf(me: string, level: BotLevel): Persona {
  const a = hashOf(`${me}a`)
  const b = hashOf(`${me}b`)
  const c = hashOf(`${me}c`)
  const d = hashOf(`${me}d`)
  if (level === 'easy') {
    return { nerve: 0.8 + a * 0.8, suspicion: (b - 0.5) * 0.3, trick: 0, temper: 0.5 + c, calls: 1, tell: 1.7, fake: 0 }
  }
  return {
    nerve: 0.75 + a * 0.55,
    suspicion: (b - 0.5) * 0.12,
    trick: level === 'hard' ? 0.5 + c * 0.7 : 0.3 + c * 0.4,
    temper: 0.3 + d * 0.6,
    calls: 1,
    tell: level === 'normal' ? 1.25 : 1,
    fake: level === 'hard' ? 0.15 : 0,
  }
}

function maxOf(rules: Rules, rank: Rank): number {
  return 4 + (rules.halves && rankValue(rank) % 2 === 0 ? 4 : 0)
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

interface Hold {
  dist: number[]
  possible: number
}

function holdOf(mind: Mind, game: Game, who: string, rank: Rank, extra: number): Hold {
  const rules = game.rules
  let possible = 0
  let sure = 0
  let pool = 0
  for (const [c, w] of mind.where) {
    if (!w.has(who)) {
      continue
    }
    pool += 1
    if (countsAs(c, rank, rules)) {
      possible += 1
      if (w.size === 1) {
        sure += 1
      }
    }
  }
  const h = (game.players.find((p) => p.id === who)?.hand.length ?? 0) + extra
  const draws = Math.max(0, h - sure)
  const free = Math.max(draws, pool - sure)
  const good = possible - sure
  const dist: number[] = []
  for (let k = 0; k <= Math.min(possible, MAX_PLAY * 2); k++) {
    dist.push(exactly(free, good, draws, k - sure))
  }
  const lack = mind.lack.get(who)?.get(rank) ?? 0
  if (lack > 0 && sure === 0) {
    for (let k = 1; k < dist.length; k++) {
      dist[k] *= 1 - lack
    }
  }
  const sum = dist.reduce((s, x) => s + x, 0)
  if (sum > 0) {
    for (let k = 0; k < dist.length; k++) {
      dist[k] /= sum
    }
  } else {
    dist.length = 0
    dist.push(1)
  }
  return { dist, possible }
}

function atLeast(hold: Hold, n: number): number {
  let s = 0
  for (let k = n; k < hold.dist.length; k++) {
    s += hold.dist[k]
  }
  return s
}

const LIQUID = 3.5
const W_OPP = 0.3
const LEAD_CALL = 0.45
const LEAD_LIE = [0, 0.13, 0.32, 0.4, 0.17]
const FOLLOW_TRUE = 0.86
const FAKE_WHEN_SHORT = 0.28
const FAKE_SIZE = [0, 0.72, 0.16, 0.04, 0.08]
const LAST_LIE = 0.2

function styleOf(mind: Mind, who: string): number {
  const p = mind.profiles.get(who)
  if (!p) {
    return 1
  }
  const told = p.told.follow + p.told.last + p.told.lead
  const caught = p.caught.follow + p.caught.last + p.caught.lead
  return Math.max(0.5, Math.min(2.2, (caught + 1.5) / (told + 5) / 0.3))
}

function tellOf(mind: Mind, who: string): number {
  const p = mind.profiles.get(who)
  const last = mind.round.length ? mind.round[mind.round.length - 1] : null
  if (!p || !last || last.by !== who || last.think === null || last.ctx === 'lead' || p.thinks.length < 6) {
    return 1
  }
  const sorted = [...p.thinks].sort((x, y) => x - y)
  const mid = sorted[sorted.length >> 1]
  const spread = sorted[Math.floor(sorted.length * 0.85)] - sorted[Math.floor(sorted.length * 0.15)]
  if (spread < 250) {
    return 1
  }
  if (last.think > mid * 1.5) {
    return 2.2
  }
  if (last.think < mid * 0.6) {
    return 0.75
  }
  return 1
}

function hardLie(mind: Mind, game: Game): number {
  const last = game.lastPlay!
  const claimer = last.by
  const real = last.cards.length - (last.opener ? 1 : 0)
  if (real <= 0) {
    return 0
  }
  const mine: (RoundPlay & { before: number })[] = []
  let running = 0
  for (const p of mind.round) {
    if (p.by === claimer && p.claim === last.claim) {
      mine.push({ ...p, before: running })
    }
    running += p.n
  }
  if (!mine.length || mine[mine.length - 1].n !== last.cards.length) {
    mine.push({ by: claimer, claim: last.claim, n: last.cards.length, ctx: game.pile.length === 1 ? 'lead' : 'follow', think: null, before: running - last.cards.length })
  }
  const max = maxOf(game.rules, last.claim)
  const playedThisRound = mine.reduce((s, p) => s + p.n, 0)
  const hold = holdOf(mind, game, claimer, last.claim, playedThisRound)
  if (real > hold.possible) {
    return 1
  }
  const style = styleOf(mind, claimer)
  const tell = tellOf(mind, claimer)
  const withTell = (p: number) => {
    if (tell === 1 || p <= 0 || p >= 1) {
      return p
    }
    const odds = (p / (1 - p)) * tell
    return odds / (1 + odds)
  }
  const now = mine[mine.length - 1]
  if (mine.length > 1 && now.before + now.n > max) {
    return withTell(Math.min(0.9, 0.15 * style))
  }
  const k = mine.length
  let lieW = 0
  let total = 0
  for (let mask = 0; mask < 1 << k; mask++) {
    let need = 0
    let leadNeed = 0
    let w = 1
    for (let i = 0; i < k; i++) {
      const p = mine[i]
      const honest = (mask & (1 << i)) !== 0
      const size = Math.min(MAX_PLAY, p.n)
      const q = Math.min(0.9, (LEAD_LIE[size] ?? 0.2) * style)
      const own = p.n - (i === 0 && last.opener && k === 1 ? 1 : 0)
      if (honest) {
        need += own
        if (p.ctx === 'lead') {
          leadNeed += own
          w *= 1 - q
        } else if (p.ctx === 'last') {
          w *= 1 - Math.min(0.9, LAST_LIE * style)
        } else {
          w *= FOLLOW_TRUE
        }
      } else {
        if (p.ctx === 'lead') {
          w *= q
        } else if (p.ctx === 'last') {
          w *= Math.min(0.9, LAST_LIE * style)
        } else {
          w *= FAKE_WHEN_SHORT * style * (FAKE_SIZE[size] ?? 0.04)
        }
        if (p.before + p.n > max) {
          w *= 0.5
        }
      }
    }
    let have = atLeast(hold, need)
    if (leadNeed > 0) {
      const base = atLeast(hold, leadNeed)
      have = base > 0 ? Math.min(1, have / base) : 0
    }
    w *= have
    total += w
    if ((mask & (1 << (k - 1))) === 0) {
      lieW += w
    }
  }
  const p = withTell(total > 0 ? lieW / total : 0.5)
  return Math.max(0, Math.min(1, p))
}

function claimedThisRound(mind: Mind, rank: Rank): number {
  return mind.round.filter((p) => p.claim === rank).reduce((s, p) => s + p.n, 0)
}

function normalLie(mind: Mind, game: Game, me: string): number {
  const last = game.lastPlay!
  const rules = game.rules
  const n = last.cards.length - (last.opener ? 1 : 0)
  if (n <= 0) {
    return 0
  }
  const myHand = game.players.find((p) => p.id === me)!.hand
  const mine = myHand.filter((c) => countsAs(c, last.claim, rules)).length
  const claimed = claimedThisRound(mind, last.claim)
  if (claimed + mine > maxOf(rules, last.claim)) {
    return 0.97
  }
  const lead = game.pile.length === 1
  let p = lead ? 0.25 : [0, 0.32, 0.3, 0.42, 0.55][Math.min(4, n)]
  if (mine >= 2 && !lead) {
    p += 0.12 * (mine - 1)
  }
  const claimer = game.players.find((x) => x.id === last.by)!
  if (claimer.hand.length === 0) {
    p += 0.15
  }
  const prof = mind.profiles.get(last.by)
  if (prof) {
    const told = prof.told.follow + prof.told.last
    const caught = prof.caught.follow + prof.caught.last
    p *= Math.max(0.6, Math.min(1.7, (caught + 1) / (told + 3.3) / 0.3))
  }
  return Math.max(0, Math.min(1, p))
}

function stakes(game: Game) {
  const pile = game.pile.reduce((s, x) => s + x.cards.length + (x.shown ?? []).length, 0)
  const heat = heatOf(game.pile.length, game.rules)
  return { pile, heat }
}

function shouldCall(game: Game, me: string, level: BotLevel, mind: Mind, persona: Persona, rand: () => number): boolean {
  const last = game.lastPlay
  if (!last || !game.callOpen || last.by === me || last.hushed) {
    return false
  }
  const lit = (game.peeks ?? []).filter((p) => p.by === me && p.from === 'lantern' && p.of === last.by && last.cards.includes(p.cards[0])).pop()
  if (lit) {
    return !countsAs(lit.cards[0], last.claim, game.rules)
  }
  if (level === 'easy') {
    const n = last.cards.length - (last.opener ? 1 : 0)
    const myHand = game.players.find((x) => x.id === me)!.hand
    const mine = myHand.filter((c) => countsAs(c, last.claim, game.rules)).length
    const counted = claimedThisRound(mind, last.claim)
    if (n > 0 && counted + mine > maxOf(game.rules, last.claim)) {
      return rand() < 0.85 * Math.min(1, persona.calls)
    }
    const claimer = game.players.find((x) => x.id === last.by)!
    let p = n <= 0 ? 0 : [0, 0.1, 0.13, 0.2, 0.28][Math.min(4, n)] * persona.calls
    if (claimer.hand.length === 0) {
      p += 0.3
    }
    return rand() < p
  }
  const p = level === 'hard' ? hardLie(mind, game) : normalLie(mind, game, me)
  if (p >= 0.995) {
    return true
  }
  const { pile, heat } = stakes(game)
  const claimer = game.players.find((x) => x.id === last.by)!
  const myHand = game.players.find((x) => x.id === me)!.hand
  const oddExtra = game.rules.odd && rankValue(last.claim) % 2 === 1 ? 2 : 0
  const lose = pile + heat + oddExtra
  let win = pile * 0.55 + heat + 1.2
  if (claimer.hand.length === 0) {
    win += 7
  } else if (claimer.hand.length <= 2) {
    win += 2.5
  }
  if (myHand.length <= 3) {
    win += 1.5
  }
  let bar = lose / (lose + win)
  bar += level === 'hard' ? 0.07 : 0.14
  bar += persona.suspicion
  const grudge = mind.profiles.get(me)?.caughtBy === last.by
  if (grudge && level === 'normal') {
    bar -= 0.06 * persona.temper
  }
  return p > bar
}

function groupsOf(hand: Card[]): Map<Rank, Card[]> {
  const m = new Map<Rank, Card[]>()
  for (const c of hand) {
    const r = rankOf(c)
    m.set(r, [...(m.get(r) ?? []), c])
  }
  return m
}

function junkCards(hand: Card[], keep: Card[], count: number, rand: () => number, smart: boolean, avoid: Rank | null, rules: Rules): Card[] {
  const out: Card[] = []
  let spare = hand.filter((c) => !keep.includes(c) && c !== OPENER && !(avoid && countsAs(c, avoid, rules)))
  for (let i = 0; i < count && spare.length; i++) {
    let pick: Card
    if (!smart) {
      pick = spare[Math.floor(rand() * spare.length)]
    } else {
      const g = groupsOf(spare)
      const sorted = [...spare].sort((a, b) => (g.get(rankOf(a))?.length ?? 0) - (g.get(rankOf(b))?.length ?? 0) || rand() - 0.5)
      pick = sorted[0]
    }
    out.push(pick)
    spare = spare.filter((c) => c !== pick)
  }
  return out
}

function junk(hand: Card[], keep: Card[], rand: () => number, smart: boolean): Card | null {
  const spare = hand.filter((c) => !keep.includes(c) && c !== OPENER)
  if (!spare.length) {
    return null
  }
  if (!smart) {
    return spare[Math.floor(rand() * spare.length)]
  }
  const groups = groupsOf(spare)
  const sorted = [...spare].sort((a, b) => (groups.get(rankOf(a))?.length ?? 0) - (groups.get(rankOf(b))?.length ?? 0))
  return sorted[0]
}

function seatsAfter(game: Game, me: string): string[] {
  const seat = game.players.findIndex((p) => p.id === me)
  const out: string[] = []
  for (let i = 1; i < game.players.length; i++) {
    const p = game.players[(seat + i) % game.players.length]
    if (inPlay(game, p.id)) {
      out.push(p.id)
    }
  }
  return out
}

function callRateOf(mind: Mind, who: string): number {
  const p = mind.profiles.get(who)
  const chances = p ? p.chances : 0
  const calls = p ? p.calls : 0
  return (calls + 0.9) / (chances + 6)
}

interface Option {
  move: BotMove
  lie: boolean
  value: number
  plan?: Plan | null
}

function callChance(mind: Mind, game: Game, who: string, claim: Rank, n: number, lead: boolean, out: boolean, level: BotLevel): number {
  const rules = game.rules
  const max = maxOf(rules, claim)
  const before = lead ? 0 : claimedThisRound(mind, claim)
  const room = max - before - n
  let prove = 0
  if (level === 'hard') {
    const hold = holdOf(mind, game, who, claim, 0)
    prove = room < 0 ? 1 : atLeast(hold, room + 1)
  } else if (room < 0) {
    prove = 1
  } else {
    const share = Math.max(1, game.players.filter((p) => inPlay(game, p.id)).length - 1)
    prove = room === 0 ? 0.5 / share + 0.2 : room === 1 ? 0.15 : 0.04
  }
  let base = callRateOf(mind, who)
  base *= 1 + 0.25 * (n - 1)
  if (lead) {
    base *= LEAD_CALL
  }
  if (out) {
    base = Math.max(base * 3, 0.55)
  }
  return Math.min(0.97, prove * 0.92 + (1 - prove) * Math.min(0.9, base))
}

function rate(game: Game, me: string, mind: Mind, level: BotLevel, persona: Persona, cards: Card[], claim: Rank, lead: boolean): { value: number; lie: boolean } {
  const rules = game.rules
  const hand = game.players.find((p) => p.id === me)!.hand
  const lie = cards.some((c) => !countsAs(c, claim, rules) && !(game.openerPending && c === OPENER))
  const n = cards.length
  const left = hand.length - n
  const out = left === 0
  const { pile } = stakes(game)
  const plays = game.pile.length + 1
  const heat = heatOf(plays, rules)
  const odd = rules.odd && rankValue(claim) % 2 === 1 ? 2 : 0
  const after = seatsAfter(game, me)
  let pc = 0
  let carry = 1
  for (let i = 0; i < Math.min(3, after.length); i++) {
    const c = callChance(mind, game, after[i], claim, n, lead, out, level) * (i === 0 ? 1 : 0.55)
    pc += carry * c
    carry *= 1 - c
  }
  const pileAfter = pile + n
  const wOpp = W_OPP
  const groups = groupsOf(hand)
  let shed = 0
  for (const c of cards) {
    shed += 1 + LIQUID / (groups.get(rankOf(c))?.length ?? 1)
  }
  let value: number
  if (lie) {
    const caught = -(pileAfter - n + heat) - n * 0.15
    const free = shed + (out ? 8 : 0)
    value = pc * caught + (1 - pc) * free
  } else {
    const wrong = shed + heat + odd + wOpp * (pileAfter + heat + odd)
    const free = shed + (out ? 8 : 0)
    value = pc * wrong + (1 - pc) * free
  }
  for (const c of cards) {
    const g = groups.get(rankOf(c))?.length ?? 1
    if (lie && !countsAs(c, claim, rules) && g >= 2) {
      value -= 0.35 * (g - 1)
    }
  }
  if (left === 1) {
    const exit = hand.filter((c) => !cards.includes(c))[0]
    if (exit) {
      value += 0.3
    }
  }
  if (lie) {
    value += (persona.nerve - 1) * 4
  }
  return { value, lie }
}

function leadOptions(game: Game, me: string, mind: Mind, level: BotLevel, persona: Persona, rand: () => number): Option[] {
  const rules = game.rules
  const hand = game.players.find((p) => p.id === me)!.hand
  const groups = groupsOf(hand)
  const opts: Option[] = []
  const add = (cards: Card[], claim: Rank, bonus = 0, plan: Plan | null = null) => {
    if (!cards.length || cards.length > MAX_PLAY) {
      return
    }
    const r = rate(game, me, mind, level, persona, cards, claim, true)
    opts.push({ move: { t: 'play', cards, claim }, lie: r.lie, value: r.value + bonus, plan })
  }
  const next = seatsAfter(game, me)[0]
  for (const [rank, cs] of groups) {
    const all = cs.slice(0, MAX_PLAY)
    let lackBonus = 0
    if (next && level === 'hard') {
      const hold = holdOf(mind, game, next, rank, 0)
      lackBonus = hold.dist[0] * 0.6
    }
    add(all, rank, lackBonus)
    if (level === 'hard' && all.length >= 3 && hand.length > all.length + 1) {
      add(all.slice(0, all.length - 1), rank, lackBonus + 0.5 * persona.trick)
    }
    if (all.length < MAX_PLAY && hand.length > all.length + 1) {
      const pad = junkCards(hand, all, 1, rand, level === 'hard', rank, rules)
      add([...all, ...pad], rank, lackBonus)
    }
    if (level !== 'easy' && cs.length >= 2 && hand.length >= cs.length + 3) {
      const fake = junkCards(hand, cs, Math.min(cs.length, MAX_PLAY), rand, true, rank, rules)
      if (fake.length === Math.min(cs.length, MAX_PLAY)) {
        const trap = (level === 'hard' ? 0.55 : 0.3) * persona.trick * (Math.min(cs.length, MAX_PLAY) - 1)
        add(fake, rank, trap, { rank, real: cs.slice(0, MAX_PLAY) })
      }
    }
  }
  if (hand.length >= 4) {
    const missing = RANKS.filter((r) => !hand.some((c) => countsAs(c, r, rules)))
    for (let i = 0; i < Math.min(3, missing.length); i++) {
      const claim = missing[Math.floor(rand() * missing.length)]
      for (const count of [1, 2]) {
        const fake = junkCards(hand, [], count, rand, true, claim, rules)
        add(fake, claim)
      }
    }
  }
  return opts
}

function followOptions(game: Game, me: string, mind: Mind, level: BotLevel, persona: Persona, rand: () => number): Option[] {
  const rules = game.rules
  const hand = game.players.find((p) => p.id === me)!.hand
  const rank = game.rank!
  const honest = hand.filter((c) => countsAs(c, rank, rules)).slice(0, MAX_PLAY)
  const opts: Option[] = []
  const lead = !game.lastPlay
  const add = (cards: Card[], bonus = 0) => {
    if (!cards.length || cards.length > MAX_PLAY) {
      return
    }
    const r = rate(game, me, mind, level, persona, cards, rank, lead)
    opts.push({ move: { t: 'play', cards, claim: rank }, lie: r.lie, value: r.value + bonus })
  }
  const plan = mind.plan && mind.plan.rank === rank ? mind.plan : null
  if (honest.length) {
    add(honest)
    if (honest.length >= 2 && level === 'hard') {
      add(honest.slice(0, honest.length - 1), 0.2 * persona.trick)
    }
    if (honest.length < MAX_PLAY && hand.length > honest.length + 1) {
      add([...honest, ...junkCards(hand, honest, 1, rand, level === 'hard', rank, rules)])
    }
  }
  if (hand.length > honest.length) {
    for (const count of [1, 2, 3]) {
      if (count > hand.length - honest.length) {
        break
      }
      add(junkCards(hand, honest, count, rand, level === 'hard', rank, rules))
    }
  }
  if (!lead) {
    const { pile } = stakes(game)
    let pass = -0.6 - Math.min(2, hand.length / 12)
    if (game.lastPlay && game.lastPlay.by === me) {
      pass = 0.4 + pile * 0.05
    }
    opts.push({ move: { t: 'pass' }, lie: false, value: pass })
  }
  return opts
}

function pick(opts: Option[], temp: number, rand: () => number): Option {
  let best = opts[0]
  for (const o of opts) {
    if (o.value > best.value) {
      best = o
    }
  }
  if (temp <= 0) {
    return best
  }
  const ws = opts.map((o) => Math.exp((o.value - best.value) / temp))
  const sum = ws.reduce((s, w) => s + w, 0)
  let r = rand() * sum
  for (let i = 0; i < opts.length; i++) {
    r -= ws[i]
    if (r <= 0) {
      return opts[i]
    }
  }
  return best
}

function opener(game: Game, me: string, level: BotLevel, rand: () => number): BotMove {
  const hand = game.players.find((p) => p.id === me)!.hand
  const aces = hand.filter((c) => rankOf(c) === 'A')
  const cards = [OPENER, ...aces.filter((c) => c !== OPENER)].slice(0, MAX_PLAY)
  let extra = 0
  if (level === 'easy') {
    extra = rand() < 0.5 ? 2 : 0
  } else if (level === 'normal') {
    extra = rand() < 0.3 ? 1 : 0
  } else if (rand() < 0.35) {
    extra = 1
  }
  for (let i = 0; i < extra && cards.length < MAX_PLAY; i++) {
    const j = junk(hand, cards, rand, level === 'hard')
    if (j) {
      cards.push(j)
    }
  }
  return { t: 'play', cards, claim: 'A' }
}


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
  if (p.kind === 'give') {
    return { t: 'give', cards: junkCards(hand, [], p.count, rand, level !== 'easy', null, game.rules) }
  }
  if (p.kind === 'peek') {
    return { t: 'peek', slot: Math.floor(rand() * p.hand.length) }
  }
  if (p.kind === 'customs') {
    return { t: 'customs', inspect: inspectOf(hand, p.cards.length, p.claim, level, game.rules, rand) }
  }
  if (p.kind === 'force') {
    if (level === 'easy') {
      return { t: 'force', rank: RANKS[Math.floor(rand() * RANKS.length)] }
    }
    const held = groupsOf(hand)
    let score = (r: Rank) => held.get(r)?.length ?? 0
    if (level === 'hard') {
      const mind = mindOf(game, me)
      const fromHold = (r: Rank) => holdOf(mind, game, p.next, r, 0).dist[0] ?? 0
      score = (r: Rank) => fromHold(r) * 3 + (held.get(r)?.length ?? 0) * 0.5
    }
    const ranks = [...RANKS].sort((a, b) => score(b) - score(a) || rand() - 0.5)
    return { t: 'force', rank: ranks[0] }
  }
  return { t: 'wager', rank: wagerOf(game, me, hand, level, rand) }
}

function inspectOf(hand: Card[], count: number, claim: Rank, level: BotLevel, rules: Rules, rand: () => number): boolean {
  if (level === 'easy') {
    return rand() < 0.5
  }
  const held = hand.filter((c) => countsAs(c, claim, rules) && rankOf(c) === claim).length
  if (held + count > MAX_PLAY) {
    return true
  }
  return rand() < 0.3 + held * 0.2
}

type ClassBrain = (game: Game, me: Player, level: BotLevel, rand: () => number) => BotMove | null

const CLASS_MOVES: Record<ClassId, ClassBrain> = {
  jammer: (game, me, _level, rand) => {
    const targets = game.players.filter((x) => x.id !== me.id && inPlay(game, x.id) && !game.jams?.[x.id])
    if (!targets.length) {
      return null
    }
    targets.sort((a, b) => a.hand.length - b.hand.length || rand() - 0.5)
    return { t: 'jam', target: targets[0].id }
  },
  alchemist: (game, me, level, rand) => {
    const rank = game.rank
    if (!rank || game.openerPending || me.hand.length < 3 || rand() > (level === 'hard' ? 0.5 : 0.3)) {
      return null
    }
    const have = me.hand.filter((c) => rankOf(c) === rank)
    if (have.length === 0 || have.length >= MAX_PLAY) {
      return null
    }
    const j = junk(me.hand.filter((c) => c !== OPENER), have, rand, level !== 'easy')
    return j ? { t: 'transmute', card: j, rank } : null
  },
  spy: (_game, me, level, rand) => {
    if (me.hand.length < 3 || rand() > 0.6) {
      return null
    }
    const j = junk(me.hand, [], rand, level !== 'easy')
    return j ? { t: 'spy', card: j } : null
  },
  smuggler: () => null,
}

function classMove(game: Game, me: string, level: BotLevel, rand: () => number): BotMove | null {
  if (game.pending || game.loser || game.players[game.turn]?.id !== me) {
    return null
  }
  const kit = kitOf(game, me)
  const p = game.players.find((x) => x.id === me)
  if (!kit || !kit.ready || !p) {
    return null
  }
  return CLASS_MOVES[kit.cls](game, p, level, rand)
}

function withParcel(game: Game, me: string, move: BotMove, level: BotLevel, rand: () => number): BotMove {
  const p = game.players.find((x) => x.id === me)
  const kit = kitOf(game, me)
  if (move.t !== 'play' || !p || kit?.cls !== 'smuggler' || !kit.ready || (move.claim === 'A' && realAces(move.cards))) {
    return move
  }
  if (rand() > (level === 'hard' ? 0.45 : 0.35)) {
    return move
  }
  const rest = p.hand.filter((c) => !move.cards.includes(c))
  if (rest.length < 2) {
    return move
  }
  const n = rand() < 0.5 ? 1 : PARCEL_MAX
  if (rand() < 0.5) {
    const groups = groupsOf(rest)
    const ranks = [...groups.keys()].filter((r) => r !== move.claim)
    if (ranks.length) {
      const r = ranks[Math.floor(rand() * ranks.length)]
      const cards = groups.get(r)!.slice(0, n)
      return { ...move, parcel: cards, parcelClaim: r }
    }
  }
  const cards = shuffle(rest, rand).slice(0, n)
  const claim = RANKS[Math.floor(rand() * RANKS.length)]
  return { ...move, parcel: cards, parcelClaim: claim }
}

function wagerOf(game: Game, me: string, hand: Card[], level: BotLevel, rand: () => number): Rank {
  if (level === 'easy') {
    return RANKS[Math.floor(rand() * RANKS.length)]
  }
  const p = game.pending
  const held = groupsOf(hand)
  let score = (r: Rank) => MAX_PLAY - (held.get(r)?.length ?? 0)
  if (level === 'hard' && p && p.kind === 'duel') {
    const mind = mindOf(game, me)
    score = (r: Rank) => holdOf(mind, game, p.judge, r, 0).dist.reduce((s, x, k) => s + x * k, 0)
  }
  return [...RANKS].sort((a, b) => score(b) - score(a) || rand() - 0.5)[0]
}

function paceOf(move: BotMove, lie: boolean, rand: () => number, persona: Persona): number {
  if (move.t !== 'play' && move.t !== 'pass') {
    return 1
  }
  const noise = 0.85 + rand() * 0.3
  if (rand() < persona.fake) {
    return (lie ? 0.7 : 1.6) * noise
  }
  return (lie ? persona.tell : 1) * noise
}

const TEMP: Record<BotLevel, number> = { easy: 1.6, normal: 0.7, hard: 0.3 }

type CharmBrain = (game: Game, me: Player, rand: () => number) => BotMove | null

const CHARM_MOVES: Record<Charm, CharmBrain> = {
  lantern: (game, me) => {
    const last = game.lastPlay
    if (!last || !game.callOpen || last.by === me.id || last.hushed) {
      return null
    }
    return { t: 'charm', charm: 'lantern' }
  },
  swap: (game, me) => {
    const target = game.players.filter((x) => x.id !== me.id && inPlay(game, x.id) && x.hand.length).sort((a, b) => a.hand.length - b.hand.length)[0]
    return target ? { t: 'charm', charm: 'swap', target: target.id } : null
  },
  hush: (game, me) => (game.hushed === me.id ? null : { t: 'charm', charm: 'hush' }),
  toss: (_game, me, rand) => {
    if (me.hand.length < 2) {
      return null
    }
    const card = junk(me.hand.filter((c) => c !== OPENER), [], rand, true)
    return card ? { t: 'charm', charm: 'toss', card } : null
  },
}

function charmMove(game: Game, me: string, rand: () => number): BotMove | null {
  const p = game.players.find((x) => x.id === me)
  if (!game.rules.charms || game.pending || game.loser || game.players[game.turn]?.id !== me || !p) {
    return null
  }
  for (const c of game.charms?.[me] ?? []) {
    const move = CHARM_MOVES[c](game, p, rand)
    if (move) {
      return move
    }
  }
  return null
}

function fitOmen(game: Game, me: string, move: BotMove, rand: () => number): BotMove {
  const hand = game.players.find((p) => p.id === me)?.hand ?? []
  const last = game.lastPlay
  if (game.omen === 'drought' && move.t === 'pass') {
    if (last && last.by !== me && game.callOpen && !last.hushed) {
      return { t: 'call' }
    }
    const card = junk(hand, [], rand, true) ?? hand[0]
    return { t: 'play', cards: [card], claim: game.rank ?? rankOf(card) }
  }
  if (move.t !== 'play') {
    return move
  }
  if (game.omen === 'whisper' && move.cards.length > 1) {
    return { ...move, cards: move.cards.slice(0, 1) }
  }
  if (game.omen === 'flood' && move.cards.length < 2 && hand.length > 1) {
    const extra = junk(hand, move.cards, rand, true)
    return extra ? { ...move, cards: [...move.cards, extra] } : move
  }
  return move
}

export function plan(game: Game, me: string, level: BotLevel, rand: () => number = Math.random, style?: Persona): BotPlan | null {
  const p = think(game, me, level, rand, style)
  return p ? { ...p, move: fitOmen(game, me, p.move, rand) } : null
}

function think(game: Game, me: string, level: BotLevel, rand: () => number, style?: Persona): BotPlan | null {
  if (game.loser) {
    return null
  }
  if (game.pending) {
    const move = onPending(game, me, level, rand)
    return move ? { move, pace: 1 } : null
  }
  if (game.players[game.turn]?.id !== me) {
    return null
  }
  const persona = style ?? personaOf(me, level)
  const free = charmMove(game, me, rand) ?? classMove(game, me, level, rand)
  if (free) {
    return { move: free, pace: 0.8 }
  }
  const mind = mindOf(game, me)
  if (shouldCall(game, me, level, mind, persona, rand)) {
    return { move: { t: 'call' }, pace: 1 }
  }
  const rules = game.rules
  const hand = game.players.find((p) => p.id === me)!.hand
  const isLie = (m: BotMove) => m.t === 'play' && m.cards.some((c) => !countsAs(c, m.claim, rules) && !(game.openerPending && c === OPENER))
  if (game.openerPending) {
    const move = opener(game, me, level, rand)
    return { move, pace: paceOf(move, isLie(move), rand, persona) }
  }
  const m = mind
  if (game.lastPlay && game.lastPlay.by === me && game.rank) {
    const opts = followOptions(game, me, m, level, persona, rand)
    const choice = pick(opts, TEMP[level], rand)
    return { move: withParcel(game, me, choice.move, level, rand), pace: paceOf(choice.move, choice.lie, rand, persona) }
  }
  let opts: Option[]
  if (game.rank === null) {
    if (hand.length <= MAX_PLAY && new Set(hand.map(rankOf)).size === 1) {
      const move: BotMove = { t: 'play', cards: [...hand], claim: rankOf(hand[0]) }
      return { move, pace: paceOf(move, false, rand, persona) }
    }
    opts = leadOptions(game, me, m, level, persona, rand)
  } else {
    opts = followOptions(game, me, m, level, persona, rand)
  }
  if (!opts.length) {
    return { move: { t: 'play', cards: [hand[0]], claim: game.rank ?? rankOf(hand[0]) }, pace: 1 }
  }
  const choice = pick(opts, TEMP[level], rand)
  if (choice.plan !== undefined) {
    m.plan = choice.plan
  } else if (game.rank === null) {
    m.plan = null
  }
  return { move: withParcel(game, me, choice.move, level, rand), pace: paceOf(choice.move, choice.lie, rand, persona) }
}

export function decide(game: Game, me: string, level: BotLevel, rand: () => number = Math.random, style?: Persona): BotMove | null {
  const p = plan(game, me, level, rand, style)
  return p ? p.move : null
}

export function actionOf(id: string, m: BotMove, at: number): Action {
  return { ...m, id, at }
}
