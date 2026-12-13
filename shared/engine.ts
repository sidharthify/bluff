export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'] as const
export const SUITS = ['S', 'H', 'D', 'C'] as const
export type Rank = (typeof RANKS)[number]
export type Suit = (typeof SUITS)[number]
export type Card = `${Rank}${Suit}`

export const OPENER: Card = 'AS'
export const MAX_PLAY = 4
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 6
export const CALL_WINDOW_MS = 1500
export const PICK_MS = 20000
export const TURN_MS = 60000

export interface Rules {
  heat: boolean
  odd: boolean
  halves: boolean
  jacks: boolean
  queens: boolean
  kings: boolean
  aces: boolean
}

export const DEFAULT_RULES: Rules = { heat: true, odd: false, halves: false, jacks: false, queens: false, kings: false, aces: false }

export function rankValue(rank: Rank): number {
  return RANKS.indexOf(rank) + 1
}

export function countsAs(card: Card, claim: Rank, rules: Rules): boolean {
  const r = rankOf(card)
  if (r === claim) {
    return true
  }
  const v = rankValue(claim)
  return rules.halves && v % 2 === 0 && rankValue(r) * 2 === v
}

export function heatOf(plays: number, rules: Rules): number {
  if (!rules.heat) {
    return 0
  }
  return Math.min(4, Math.floor(plays / 2))
}

export function rankOf(card: Card): Rank {
  return card[0] as Rank
}

export function suitOf(card: Card): Suit {
  return card[1] as Suit
}

export function rankLabel(rank: Rank): string {
  if (rank === 'T') {
    return '10'
  }
  return rank
}

export function rankName(rank: Rank, count: number): string {
  const names: Record<Rank, string> = {
    A: 'ace', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven',
    '8': 'eight', '9': 'nine', T: 'ten', J: 'jack', Q: 'queen', K: 'king',
  }
  const base = names[rank]
  if (count === 1) {
    return base
  }
  if (rank === '6') {
    return 'sixes'
  }
  return base + 's'
}

export function fullDeck(): Card[] {
  const deck: Card[] = []
  for (const s of SUITS) {
    for (const r of RANKS) {
      deck.push(`${r}${s}` as Card)
    }
  }
  return deck
}

export function sortHand(hand: Card[]): Card[] {
  const suitOrder = { S: 0, H: 1, C: 2, D: 3 }
  return [...hand].sort((a, b) => {
    const dr = RANKS.indexOf(rankOf(a)) - RANKS.indexOf(rankOf(b))
    if (dr !== 0) {
      return dr
    }
    return suitOrder[suitOf(a)] - suitOrder[suitOf(b)]
  })
}

export interface Player {
  id: string
  name: string
  hand: Card[]
}

export interface Play {
  by: string
  cards: Card[]
  claim: Rank
  opener: boolean
  at: number
  shown?: Card[]
}

export type Pending =
  | { kind: 'dump'; by: string; until: number }
  | { kind: 'peek'; by: string; of: string; hand: Card[]; until: number }
  | { kind: 'force'; by: string; next: string; until: number }
  | { kind: 'give'; by: string; to: string; count: number; until: number }
  | { kind: 'duel'; by: string; vs: string; judge: string; until: number; picks: Record<string, Card[]> }

export interface Peek {
  by: string
  of: string
  from: 'hand'
  cards: Card[]
  at: number
}

export type GameEvent =
  | { type: 'start'; starter: string }
  | { type: 'play'; by: string; count: number; claim: Rank; opener: boolean; fresh: boolean }
  | { type: 'pass'; by: string }
  | { type: 'clear'; by: string; count: number; next: string }
  | { type: 'call'; caller: string; target: string; cards: Card[]; claim: Rank; bluff: boolean; loser: string; taken: number; heat: number; odd: number; given: number; next: string }
  | { type: 'out'; by: string; place: number }
  | { type: 'over'; loser: string }
  | { type: 'skip'; by: string }
  | { type: 'quit'; by: string; count: number }
  | { type: 'deal'; by: string; count: number }
  | { type: 'dump'; by: string; card: Card }
  | { type: 'peek'; by: string; of: string; from: 'hand'; count: number }
  | { type: 'force'; by: string; next: string; rank: Rank }
  | { type: 'give'; by: string; to: string; count: number }
  | { type: 'duel'; by: string; vs: string; judge: string }
  | { type: 'duelEnd'; by: string; vs: string; winner: string | null }
  | { type: 'split'; by: string; vs: string }
  | { type: 'burn'; winner: string; loser: string; taken: number; given: number }
  | { type: 'timeout'; by: string }

export interface Game {
  players: Player[]
  turn: number
  rank: Rank | null
  pile: Play[]
  lastPlay: Play | null
  callOpen: boolean
  passes: string[]
  discarded: number
  winner: string | null
  finished: string[]
  loser: string | null
  openerPending: boolean
  rules: Rules
  seed: number
  opening: Opening
  history: Action[]
  pending?: Pending | null
  queue?: Pending[]
  jackBonus?: string[]
  peeks?: Peek[]
  dueled?: boolean
  acesBurned?: boolean
  lastDuel?: string | null
  openingRound?: boolean
  gone?: string[]
}

export interface Opening {
  hands: Card[][]
  turn: number
  seed: number
}

export type Action =
  | { t: 'play'; id: string; cards: Card[]; claim: Rank; at: number }
  | { t: 'pass'; id: string; at: number }
  | { t: 'call'; id: string; at?: number }
  | { t: 'skip'; at: number }
  | { t: 'dump'; id: string; card: Card; at?: number }
  | { t: 'peek'; id: string; slot: number; at?: number }
  | { t: 'force'; id: string; rank: Rank; at?: number }
  | { t: 'give'; id: string; cards: Card[]; at: number }
  | { t: 'wager'; id: string; cards: Card[]; at?: number }
  | { t: 'auto'; at: number }
  | { t: 'quit'; id: string; at: number }
  | { t: 'deal'; id: string; name: string; at: number }

export interface Replay {
  players: { id: string; name: string }[]
  opening: Opening
  rules: Rules
  history: Action[]
}

export interface ReplayStep {
  action: Action | null
  events: GameEvent[]
  hands: Card[][]
  pile: Play[]
  turn: number
  rank: Rank | null
  finished: string[]
  discarded: number
  callOpen: boolean
}

export type Result = { ok: true; events: GameEvent[] } | { ok: false; error: string }

export function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const t = a[i]
    a[i] = a[j]
    a[j] = t
  }
  return a
}

export function newGame(seats: { id: string; name: string }[], rand: () => number = Math.random, rules: Rules = DEFAULT_RULES): { game: Game; events: GameEvent[] } {
  const deck = shuffle(fullDeck(), rand)
  const players: Player[] = seats.map((s) => ({ id: s.id, name: s.name, hand: [] }))
  const offset = Math.floor(rand() * players.length)
  deck.forEach((card, i) => {
    players[(i + offset) % players.length].hand.push(card)
  })
  for (const p of players) {
    p.hand = sortHand(p.hand)
  }
  const starter = players.findIndex((p) => p.hand.includes(OPENER))
  const seed = Math.floor(rand() * 4294967296) | 0
  const game = blankGame(players, starter, seed, rules)
  return { game, events: [{ type: 'start', starter: players[starter].id }] }
}

function blankGame(players: Player[], turn: number, seed: number, rules: Rules): Game {
  return {
    players,
    turn,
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
    rules: { ...rules },
    seed,
    opening: { hands: players.map((p) => [...p.hand]), turn, seed },
    history: [],
    pending: null,
    peeks: [],
    dueled: false,
    acesBurned: false,
    lastDuel: null,
    openingRound: true,
  }
}

function mulberry(state: number): number {
  let t = state
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

function nextRand(game: Game): number {
  game.seed = (game.seed + 0x6d2b79f5) | 0
  return mulberry(game.seed)
}

export function act(game: Game, a: Action): Result {
  let r: Result
  if (a.t === 'play') {
    r = play(game, a.id, a.cards, a.claim, a.at)
  } else if (a.t === 'pass') {
    r = pass(game, a.id, a.at)
  } else if (a.t === 'call') {
    r = callBluff(game, a.id, undefined, a.at ?? 0)
  } else if (a.t === 'dump') {
    r = dump(game, a.id, a.card, a.at ?? 0)
  } else if (a.t === 'peek') {
    r = peek(game, a.id, a.slot, a.at ?? 0)
  } else if (a.t === 'force') {
    r = force(game, a.id, a.rank, a.at ?? 0)
  } else if (a.t === 'give') {
    r = give(game, a.id, a.cards, a.at)
  } else if (a.t === 'wager') {
    r = wager(game, a.id, a.cards, a.at ?? 0)
  } else if (a.t === 'auto') {
    r = auto(game, a.at)
  } else if (a.t === 'quit') {
    r = quit(game, a.id, a.at)
  } else if (a.t === 'deal') {
    r = deal(game, a.id, a.name)
  } else {
    r = skip(game, a.at)
  }
  if (r.ok && game.history) {
    game.history.push(a)
  }
  return r
}

export function replayOf(game: Game): Replay | null {
  if (!game.opening || !game.history) {
    return null
  }
  return {
    players: game.players.map((p) => ({ id: p.id, name: p.name })),
    opening: game.opening,
    rules: game.rules,
    history: game.history,
  }
}

export function replaySteps(r: Replay): ReplayStep[] {
  const players: Player[] = r.players.slice(0, r.opening.hands.length).map((p, i) => ({ id: p.id, name: p.name, hand: [...r.opening.hands[i]] }))
  const game = blankGame(players, r.opening.turn, r.opening.seed, r.rules)
  const snap = (action: Action | null, events: GameEvent[]): ReplayStep => ({
    action,
    events,
    hands: game.players.map((p) => [...p.hand]),
    pile: game.pile.map((p) => ({ ...p, cards: [...p.cards] })),
    turn: game.turn,
    rank: game.rank,
    finished: [...game.finished],
    discarded: game.discarded,
    callOpen: game.callOpen,
  })
  const steps: ReplayStep[] = [snap(null, [{ type: 'start', starter: players[r.opening.turn].id }])]
  for (const a of r.history) {
    const res = act(game, a)
    if (!res.ok) {
      break
    }
    steps.push(snap(a, res.events))
  }
  return steps
}

function seatOf(game: Game, id: string): number {
  return game.players.findIndex((p) => p.id === id)
}

export function inPlay(game: Game, id: string): boolean {
  return !game.finished.includes(id) && !(game.gone ?? []).includes(id)
}

function nextSeat(game: Game, seat: number): number {
  let s = seat
  for (let i = 0; i < game.players.length; i++) {
    s = (s + 1) % game.players.length
    if (inPlay(game, game.players[s].id)) {
      return s
    }
  }
  return seat
}

function pileCards(game: Game): Card[] {
  return game.pile.flatMap((p) => [...p.cards, ...(p.shown ?? [])])
}

export function pendingActors(game: Game): string[] {
  const p = game.pending
  if (!p) {
    return []
  }
  if (p.kind === 'duel') {
    return [p.by, p.vs].filter((id) => !p.picks[id])
  }
  return [p.by]
}

function waitText(p: Pending): string {
  if (p.kind === 'dump') {
    return 'wait for the jack bonus'
  }
  if (p.kind === 'peek') {
    return 'wait for the king peek'
  }
  if (p.kind === 'force') {
    return 'wait for the queen pick'
  }
  if (p.kind === 'give') {
    return 'wait for the odd pick'
  }
  return 'wait for the duel'
}

function finish(game: Game, id: string, events: GameEvent[]): boolean {
  game.finished.push(id)
  if (!game.winner) {
    game.winner = id
  }
  events.push({ type: 'out', by: id, place: game.finished.length })
  const left = game.players.filter((p) => inPlay(game, p.id))
  if (left.length > 2) {
    return false
  }
  const worst = [...left].sort((a, b) => b.hand.length - a.hand.length)
  game.loser = worst.length ? worst[0].id : null
  if (game.loser) {
    events.push({ type: 'over', loser: game.loser })
  }
  return true
}

function settle(game: Game, events: GameEvent[], now: number): boolean {
  const last = game.lastPlay
  if (!last || !game.callOpen) {
    return false
  }
  game.callOpen = false
  const by = game.players[seatOf(game, last.by)]
  if (by.hand.length === 0) {
    return finish(game, by.id, events)
  }
  if ((game.rules ?? DEFAULT_RULES).jacks && last.claim === 'J' && last.cards.length >= 2 && !last.opener) {
    game.jackBonus = [...(game.jackBonus ?? []), by.id]
  }
  return false
}

function advance(game: Game, now: number) {
  if (game.loser) {
    game.queue = []
    return
  }
  while (!game.pending && game.queue && game.queue.length > 0) {
    const [next, ...rest] = game.queue
    game.queue = rest
    const by = game.players[seatOf(game, next.by)]
    if (!by || !inPlay(game, by.id) || by.hand.length === 0) {
      continue
    }
    game.pending = { ...next, until: now + PICK_MS }
  }
}

function endRound(game: Game) {
  const bonus: Pending[] = (game.jackBonus ?? []).map((id) => ({ kind: 'dump', by: id, until: 0 }))
  game.queue = [...(game.queue ?? []), ...bonus]
  game.jackBonus = []
  game.pile = []
  game.lastPlay = null
  game.callOpen = false
  game.rank = null
  game.passes = []
  game.dueled = false
  game.openingRound = false
}

export function realAces(cards: Card[]): boolean {
  return cards.length === MAX_PLAY && cards.every((c) => rankOf(c) === 'A')
}

export function duelReady(game: Game, id: string, spend = MAX_PLAY): boolean {
  if (!(game.rules ?? DEFAULT_RULES).aces || game.acesBurned || game.openingRound || game.openerPending || game.dueled || game.lastDuel === id || game.pending) {
    return false
  }
  const seat = seatOf(game, id)
  if (seat < 0) {
    return false
  }
  const vs = nextSeat(game, seat)
  const judge = nextSeat(game, vs)
  if (vs === seat || judge === seat || judge === vs) {
    return false
  }
  return game.players[seat].hand.length - spend >= 2 && game.players[vs].hand.length >= 2
}

export function play(game: Game, id: string, cards: Card[], claim: Rank, now: number): Result {
  if (game.loser) {
    return { ok: false, error: 'game is over' }
  }
  const seat = seatOf(game, id)
  if (seat !== game.turn) {
    return { ok: false, error: 'not your turn' }
  }
  if (game.pending) {
    return { ok: false, error: waitText(game.pending) }
  }
  if (game.callOpen && game.lastPlay && now - game.lastPlay.at < CALL_WINDOW_MS) {
    return { ok: false, error: 'hold on a sec' }
  }
  const player = game.players[seat]
  if (cards.length < 1 || cards.length > MAX_PLAY) {
    return { ok: false, error: 'play 1 to 4 cards' }
  }
  if (new Set(cards).size !== cards.length) {
    return { ok: false, error: 'duplicate cards' }
  }
  for (const c of cards) {
    if (!player.hand.includes(c)) {
      return { ok: false, error: "that card isn't yours" }
    }
  }
  if (!RANKS.includes(claim)) {
    return { ok: false, error: 'bad rank' }
  }
  let opener = false
  if (game.openerPending) {
    if (!cards.includes(OPENER)) {
      return { ok: false, error: 'the first play has to have the ace of spades' }
    }
    if (claim !== 'A') {
      return { ok: false, error: 'the game always starts on aces' }
    }
    opener = true
  } else if (game.rank && claim !== game.rank && !(claim === 'A' && realAces(cards) && duelReady(game, id))) {
    return { ok: false, error: `it's ${rankName(game.rank, 2)} right now` }
  }
  const events: GameEvent[] = []
  if (settle(game, events, now)) {
    return { ok: true, events }
  }
  const fresh = game.rank === null
  player.hand = player.hand.filter((c) => !cards.includes(c))
  const p: Play = { by: id, cards: [...cards], claim, opener, at: now }
  game.pile.push(p)
  game.lastPlay = p
  game.callOpen = true
  game.rank = claim
  game.passes = []
  game.openerPending = false
  game.turn = nextSeat(game, seat)
  events.push({ type: 'play', by: id, count: cards.length, claim, opener, fresh })
  const vs = game.players[game.turn].id
  const judge = game.players[nextSeat(game, game.turn)]
  if (claim === 'A' && realAces(cards) && !opener && duelReady(game, id, 0)) {
    game.dueled = true
    game.lastDuel = id
    game.pending = { kind: 'duel', by: id, vs, judge: judge.id, until: now + PICK_MS, picks: {} }
    events.push({ type: 'duel', by: id, vs, judge: judge.id })
  }
  return { ok: true, events }
}

export function pass(game: Game, id: string, now: number, force = false): Result {
  if (game.loser) {
    return { ok: false, error: 'game is over' }
  }
  const seat = seatOf(game, id)
  if (seat !== game.turn) {
    return { ok: false, error: 'not your turn' }
  }
  if (game.pending) {
    return { ok: false, error: waitText(game.pending) }
  }
  if (!game.lastPlay) {
    return { ok: false, error: "you're starting this round, so you have to play" }
  }
  if (!force && game.callOpen && now - game.lastPlay.at < CALL_WINDOW_MS) {
    return { ok: false, error: 'hold on a sec' }
  }
  const events: GameEvent[] = []
  game.passes.push(id)
  events.push({ type: 'pass', by: id })
  if (id === game.lastPlay.by) {
    const count = pileCards(game).length
    game.discarded += count
    endRound(game)
    events.push({ type: 'clear', by: id, count, next: id })
    advance(game, now)
    return { ok: true, events }
  }
  const nxt = nextSeat(game, seat)
  if (game.players[nxt].id === game.lastPlay.by) {
    if (settle(game, events, now)) {
      return { ok: true, events }
    }
    if (game.finished.includes(game.players[nxt].id)) {
      const count = pileCards(game).length
      game.discarded += count
      endRound(game)
      game.turn = nextSeat(game, nxt)
      events.push({ type: 'clear', by: game.players[nxt].id, count, next: game.players[game.turn].id })
      advance(game, now)
      return { ok: true, events }
    }
  }
  game.turn = nxt
  return { ok: true, events }
}

export function callBluff(game: Game, id: string, rand?: () => number, now = 0): Result {
  if (game.loser) {
    return { ok: false, error: 'game is over' }
  }
  if (game.pending) {
    return { ok: false, error: waitText(game.pending) }
  }
  const last = game.lastPlay
  if (!last || !game.callOpen) {
    return { ok: false, error: 'nothing to call' }
  }
  if (last.by === id) {
    return { ok: false, error: "you can't call your own play" }
  }
  const callerSeat = seatOf(game, id)
  if (callerSeat < 0) {
    return { ok: false, error: "you're not in this game" }
  }
  if (callerSeat !== game.turn) {
    return { ok: false, error: "only the next player can call" }
  }
  const checked = last.cards.filter((c) => !(last.opener && c === OPENER))
  const rules = game.rules ?? DEFAULT_RULES
  const bluff = checked.some((c) => !countsAs(c, last.claim, rules))
  const targetSeat = seatOf(game, last.by)
  const loserSeat = bluff ? targetSeat : callerSeat
  const winnerSeat = bluff ? callerSeat : targetSeat
  const taken = pileCards(game)
  const callerHand = [...game.players[callerSeat].hand]
  const loser = game.players[loserSeat]
  loser.hand = sortHand([...loser.hand, ...taken])
  const heat = heatOf(game.pile.length, rules)
  let odd = 0
  if (rules.odd && !bluff && rankValue(last.claim) % 2 === 1) {
    odd = 2
  }
  const winnerPlayer = game.players[winnerSeat]
  let given = shuffle(winnerPlayer.hand, rand ?? (() => nextRand(game))).slice(0, heat)
  winnerPlayer.hand = winnerPlayer.hand.filter((c) => !given.includes(c))
  let pick = 0
  if (odd > 0 && winnerPlayer.hand.length > odd) {
    pick = odd
    odd = 0
  } else if (odd > 0) {
    odd = winnerPlayer.hand.length
    given = [...given, ...winnerPlayer.hand]
    winnerPlayer.hand = []
  }
  loser.hand = sortHand([...loser.hand, ...given])
  endRound(game)
  const events: GameEvent[] = []
  let next = winnerSeat
  if (winnerPlayer.hand.length === 0) {
    next = nextSeat(game, winnerSeat)
  }
  game.turn = next
  events.push({
    type: 'call',
    caller: id,
    target: last.by,
    cards: last.cards,
    claim: last.claim,
    bluff,
    loser: loser.id,
    taken: taken.length,
    heat,
    odd,
    given: given.length,
    next: game.players[next].id,
  })
  if (winnerPlayer.hand.length === 0) {
    finish(game, winnerPlayer.id, events)
  }
  const big = last.cards.length >= 2 && !last.opener
  const extra: Pending[] = []
  if (pick > 0) {
    extra.push({ kind: 'give', by: winnerPlayer.id, to: loser.id, count: pick, until: 0 })
  }
  if (big && !bluff && rules.kings && last.claim === 'K' && callerHand.length > 0 && winnerPlayer.hand.length > 0) {
    extra.push({ kind: 'peek', by: last.by, of: id, hand: shuffle(callerHand, () => nextRand(game)), until: 0 })
  }
  const queens = last.cards.some((c) => countsAs(c, 'Q', rules))
  if (big && bluff && queens && rules.queens && last.claim === 'Q' && game.players[next].id !== last.by) {
    extra.push({ kind: 'force', by: last.by, next: game.players[next].id, until: 0 })
  }
  game.queue = [...extra, ...(game.queue ?? [])]
  advance(game, now)
  return { ok: true, events }
}

export function dump(game: Game, id: string, card: Card, now = 0): Result {
  const p = game.pending
  if (!p || p.kind !== 'dump' || p.by !== id) {
    return { ok: false, error: 'nothing to dump right now' }
  }
  const seat = seatOf(game, id)
  const player = game.players[seat]
  if (!player.hand.includes(card)) {
    return { ok: false, error: "that card isn't yours" }
  }
  game.pending = null
  player.hand = player.hand.filter((c) => c !== card)
  game.discarded += 1
  const events: GameEvent[] = [{ type: 'dump', by: id, card }]
  if (player.hand.length === 0) {
    if (finish(game, id, events)) {
      return { ok: true, events }
    }
    if (game.turn === seat) {
      game.turn = nextSeat(game, seat)
    }
  }
  advance(game, now)
  return { ok: true, events }
}

export function give(game: Game, id: string, cards: Card[], now: number): Result {
  const p = game.pending
  if (!p || p.kind !== 'give' || p.by !== id) {
    return { ok: false, error: 'nothing to hand over right now' }
  }
  const player = game.players[seatOf(game, id)]
  if (!Array.isArray(cards) || cards.length !== p.count || new Set(cards).size !== cards.length) {
    return { ok: false, error: `pick ${p.count} cards` }
  }
  if (!cards.every((c) => player.hand.includes(c))) {
    return { ok: false, error: "that card isn't yours" }
  }
  player.hand = player.hand.filter((c) => !cards.includes(c))
  const to = game.players[seatOf(game, p.to)]
  if (to && inPlay(game, to.id)) {
    to.hand = sortHand([...to.hand, ...cards])
  } else {
    game.discarded += cards.length
  }
  game.pending = null
  advance(game, now)
  return { ok: true, events: [{ type: 'give', by: id, to: p.to, count: cards.length }] }
}

export function peek(game: Game, id: string, slot: number, now = 0): Result {
  const p = game.pending
  if (!p || p.kind !== 'peek' || p.by !== id) {
    return { ok: false, error: 'nothing to peek at' }
  }
  if (!Number.isInteger(slot) || slot < 0 || slot >= p.hand.length) {
    return { ok: false, error: 'pick one of their cards' }
  }
  game.pending = null
  game.peeks = [...(game.peeks ?? []), { by: id, of: p.of, from: 'hand', cards: [p.hand[slot]], at: 0 }]
  advance(game, now)
  return { ok: true, events: [{ type: 'peek', by: id, of: p.of, from: 'hand', count: 1 }] }
}

export function force(game: Game, id: string, rank: Rank, now = 0): Result {
  const p = game.pending
  if (!p || p.kind !== 'force' || p.by !== id) {
    return { ok: false, error: 'nothing to pick right now' }
  }
  if (!RANKS.includes(rank)) {
    return { ok: false, error: 'bad rank' }
  }
  game.pending = null
  game.rank = rank
  advance(game, now)
  return { ok: true, events: [{ type: 'force', by: id, next: p.next, rank }] }
}

function duelScore(judge: Card[], picked: Card[]): number {
  const ranks = new Set(picked.map(rankOf))
  return judge.filter((c) => ranks.has(rankOf(c))).length
}

function endDuel(game: Game, p: Extract<Pending, { kind: 'duel' }>, now: number): GameEvent[] {
  const judge = game.players[seatOf(game, p.judge)]?.hand ?? []
  const a = duelScore(judge, p.picks[p.by] ?? [])
  const b = duelScore(judge, p.picks[p.vs] ?? [])
  let winner: string | null = null
  if (a > b) {
    winner = p.by
  } else if (b > a) {
    winner = p.vs
  }
  game.pending = null
  const events: GameEvent[] = [{ type: 'duelEnd', by: p.by, vs: p.vs, winner }]
  const last = game.lastPlay
  if (!last) {
    return events
  }
  if (winner) {
    events.push(burn(game, winner, winner === p.by ? p.vs : p.by, last))
  } else {
    events.push(split(game, p, last))
  }
  advance(game, now)
  return events
}

function unpile(game: Game, last: Play) {
  game.pile = game.pile.filter((x) => x !== last)
  if (game.pile.length === 0) {
    endRound(game)
  } else {
    game.lastPlay = game.pile[game.pile.length - 1]
    game.rank = game.lastPlay.claim
    game.callOpen = false
  }
}

function burn(game: Game, winnerId: string, loserId: string, last: Play): GameEvent {
  const winner = game.players[seatOf(game, winnerId)]
  const loser = game.players[seatOf(game, loserId)]
  const burned = last.cards[Math.floor(nextRand(game) * last.cards.length)]
  last.cards = last.cards.filter((c) => c !== burned)
  game.discarded += 1
  const taken = pileCards(game)
  let given: Card[] = []
  if (winner.hand.length > 1) {
    given = shuffle(winner.hand, () => nextRand(game)).slice(0, 1)
    winner.hand = winner.hand.filter((c) => !given.includes(c))
  }
  loser.hand = sortHand([...loser.hand, ...taken, ...given])
  endRound(game)
  game.acesBurned = true
  game.turn = seatOf(game, winnerId)
  return { type: 'burn', winner: winnerId, loser: loserId, taken: taken.length, given: given.length }
}

function split(game: Game, p: Extract<Pending, { kind: 'duel' }>, last: Play): GameEvent {
  const aces = game.players[seatOf(game, p.by)]
  const other = game.players[seatOf(game, p.vs)]
  const cards = shuffle(last.cards, () => nextRand(game))
  aces.hand = sortHand([...aces.hand, ...cards.slice(0, 2)])
  other.hand = sortHand([...other.hand, ...cards.slice(2)])
  unpile(game, last)
  return { type: 'split', by: p.by, vs: p.vs }
}

export function wager(game: Game, id: string, cards: Card[], now = 0): Result {
  const p = game.pending
  if (!p || p.kind !== 'duel' || (p.by !== id && p.vs !== id)) {
    return { ok: false, error: "you're not in a duel" }
  }
  if (p.picks[id]) {
    return { ok: false, error: 'already sent' }
  }
  const hand = game.players[seatOf(game, id)].hand
  if (!Array.isArray(cards) || cards.length !== 2 || cards[0] === cards[1]) {
    return { ok: false, error: 'put down 2 cards' }
  }
  if (!cards.every((c) => hand.includes(c))) {
    return { ok: false, error: "that card isn't yours" }
  }
  p.picks = { ...p.picks, [id]: [...cards] }
  if (!p.picks[p.by] || !p.picks[p.vs]) {
    return { ok: true, events: [] }
  }
  return { ok: true, events: endDuel(game, p, now) }
}

export function auto(game: Game, now: number): Result {
  const p = game.pending
  if (!p) {
    return { ok: false, error: 'nothing to wait for' }
  }
  if (now < p.until) {
    return { ok: false, error: 'not yet' }
  }
  if (p.kind === 'dump') {
    const hand = game.players[seatOf(game, p.by)].hand
    return dump(game, p.by, hand[Math.floor(nextRand(game) * hand.length)], now)
  }
  if (p.kind === 'peek') {
    return peek(game, p.by, Math.floor(nextRand(game) * p.hand.length), now)
  }
  if (p.kind === 'force') {
    return force(game, p.by, RANKS[Math.floor(nextRand(game) * RANKS.length)], now)
  }
  if (p.kind === 'give') {
    const hand = game.players[seatOf(game, p.by)].hand
    return give(game, p.by, shuffle(hand, () => nextRand(game)).slice(0, p.count), now)
  }
  for (const id of [p.by, p.vs]) {
    if (!p.picks[id]) {
      const hand = game.players[seatOf(game, id)].hand
      p.picks = { ...p.picks, [id]: shuffle(hand, () => nextRand(game)).slice(0, 2) }
    }
  }
  return { ok: true, events: endDuel(game, p, now) }
}

export function skip(game: Game, now: number): Result {
  if (game.loser) {
    return { ok: false, error: 'game is over' }
  }
  if (game.pending) {
    return { ok: false, error: waitText(game.pending) }
  }
  const seat = game.turn
  const id = game.players[seat].id
  const events: GameEvent[] = [{ type: 'skip', by: id }]
  if (game.lastPlay) {
    const r = pass(game, id, now, true)
    if (!r.ok) {
      return r
    }
    return { ok: true, events: [...events, ...r.events] }
  }
  game.openerPending = false
  game.turn = nextSeat(game, seat)
  return { ok: true, events }
}

export function quit(game: Game, id: string, now: number): Result {
  if (game.loser) {
    return { ok: false, error: 'game is over' }
  }
  const seat = seatOf(game, id)
  if (seat < 0) {
    return { ok: false, error: "you're not in this game" }
  }
  if (!inPlay(game, id)) {
    return { ok: false, error: "you're already out" }
  }
  const player = game.players[seat]
  const count = player.hand.length
  game.gone = [...(game.gone ?? []), id]
  game.discarded += count
  player.hand = []
  const events: GameEvent[] = [{ type: 'quit', by: id, count }]
  const p = game.pending
  if (p && (p.by === id || (p.kind === 'duel' && p.vs === id))) {
    game.pending = null
  }
  game.queue = (game.queue ?? []).filter((q) => q.by !== id)
  game.jackBonus = (game.jackBonus ?? []).filter((x) => x !== id)
  const left = game.players.filter((x) => inPlay(game, x.id)).sort((x, y) => x.hand.length - y.hand.length)
  if (left.length <= 2) {
    game.pending = null
    const loser = left.length === 2 ? left[1].id : id
    for (const x of left) {
      if (x.id === loser) {
        continue
      }
      game.finished.push(x.id)
      if (!game.winner) {
        game.winner = x.id
      }
      events.push({ type: 'out', by: x.id, place: game.finished.length })
    }
    game.loser = loser
    events.push({ type: 'over', loser })
    return { ok: true, events }
  }
  const theirTurn = game.turn === seat
  if (theirTurn) {
    game.turn = nextSeat(game, seat)
    game.openerPending = false
  }
  if (game.lastPlay && game.lastPlay.by === id) {
    const n = pileCards(game).length
    game.discarded += n
    endRound(game)
    events.push({ type: 'clear', by: id, count: n, next: game.players[game.turn].id })
  } else if (theirTurn && game.lastPlay && game.players[game.turn].id === game.lastPlay.by) {
    if (settle(game, events, now)) {
      return { ok: true, events }
    }
  }
  advance(game, now)
  return { ok: true, events }
}

export function deal(game: Game, id: string, name: string): Result {
  if (game.loser) {
    return { ok: false, error: 'game is over' }
  }
  if (seatOf(game, id) >= 0) {
    return { ok: false, error: "they're already in this game" }
  }
  if (game.pending) {
    return { ok: false, error: waitText(game.pending) }
  }
  if (game.openerPending) {
    return { ok: false, error: 'wait for the first play' }
  }
  const live = game.players.filter((x) => inPlay(game, x.id))
  if (live.length >= MAX_PLAYERS) {
    return { ok: false, error: 'table is full' }
  }
  const total = live.reduce((n, x) => n + x.hand.length, 0)
  const want = Math.floor(total / (live.length + 1))
  if (want < 2) {
    return { ok: false, error: 'not enough cards left to deal them in' }
  }
  const hand: Card[] = []
  while (hand.length < want) {
    let donor = live[0]
    for (const x of live) {
      if (x.hand.length > donor.hand.length) {
        donor = x
      }
    }
    const i = Math.floor(nextRand(game) * donor.hand.length)
    hand.push(donor.hand[i])
    donor.hand = donor.hand.filter((_, k) => k !== i)
  }
  game.players.push({ id, name, hand: sortHand(hand) })
  return { ok: true, events: [{ type: 'deal', by: id, count: hand.length }] }
}
