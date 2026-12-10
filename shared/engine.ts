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

export interface Rules {
  heat: boolean
  odd: boolean
  halves: boolean
}

export const DEFAULT_RULES: Rules = { heat: true, odd: false, halves: false }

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
}

export interface Opening {
  hands: Card[][]
  turn: number
  seed: number
}

export type Action =
  | { t: 'play'; id: string; cards: Card[]; claim: Rank; at: number }
  | { t: 'pass'; id: string; at: number }
  | { t: 'call'; id: string }
  | { t: 'skip'; at: number }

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
}

export type Result = { ok: true; events: GameEvent[] } | { ok: false; error: string }

function shuffle<T>(arr: T[], rand: () => number): T[] {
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
  }
}

function nextRand(game: Game): number {
  game.seed = (game.seed + 0x6d2b79f5) | 0
  let t = game.seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function act(game: Game, a: Action): Result {
  let r: Result
  if (a.t === 'play') {
    r = play(game, a.id, a.cards, a.claim, a.at)
  } else if (a.t === 'pass') {
    r = pass(game, a.id, a.at)
  } else if (a.t === 'call') {
    r = callBluff(game, a.id)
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
  const players: Player[] = r.players.map((p, i) => ({ id: p.id, name: p.name, hand: [...r.opening.hands[i]] }))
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

function nextSeat(game: Game, seat: number): number {
  let s = seat
  for (let i = 0; i < game.players.length; i++) {
    s = (s + 1) % game.players.length
    if (!game.finished.includes(game.players[s].id)) {
      return s
    }
  }
  return seat
}

function pileCards(game: Game): Card[] {
  return game.pile.flatMap((p) => p.cards)
}

function finish(game: Game, id: string, events: GameEvent[]): boolean {
  game.finished.push(id)
  if (!game.winner) {
    game.winner = id
  }
  events.push({ type: 'out', by: id, place: game.finished.length })
  const left = game.players.filter((p) => !game.finished.includes(p.id))
  const winners = Math.max(1, Math.floor(game.players.length / 2))
  if (left.length > 1 && game.finished.length < winners) {
    return false
  }
  const worst = [...left].sort((a, b) => b.hand.length - a.hand.length)
  game.loser = worst.length ? worst[0].id : null
  if (game.loser) {
    events.push({ type: 'over', loser: game.loser })
  }
  return true
}

function settle(game: Game, events: GameEvent[]): boolean {
  if (!game.lastPlay || !game.callOpen) {
    return false
  }
  game.callOpen = false
  const by = game.players[seatOf(game, game.lastPlay.by)]
  if (by.hand.length === 0) {
    return finish(game, by.id, events)
  }
  return false
}

function endRound(game: Game) {
  game.pile = []
  game.lastPlay = null
  game.callOpen = false
  game.rank = null
  game.passes = []
}

export function play(game: Game, id: string, cards: Card[], claim: Rank, now: number): Result {
  if (game.loser) {
    return { ok: false, error: 'game is over' }
  }
  const seat = seatOf(game, id)
  if (seat !== game.turn) {
    return { ok: false, error: 'not your turn' }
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
  } else if (game.rank && claim !== game.rank) {
    return { ok: false, error: `it's ${rankName(game.rank, 2)} right now` }
  }
  const events: GameEvent[] = []
  if (settle(game, events)) {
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
    return { ok: true, events }
  }
  const nxt = nextSeat(game, seat)
  if (game.players[nxt].id === game.lastPlay.by) {
    if (settle(game, events)) {
      return { ok: true, events }
    }
    if (game.finished.includes(game.players[nxt].id)) {
      const count = pileCards(game).length
      game.discarded += count
      endRound(game)
      game.turn = nextSeat(game, nxt)
      events.push({ type: 'clear', by: game.players[nxt].id, count, next: game.players[game.turn].id })
      return { ok: true, events }
    }
  }
  game.turn = nxt
  return { ok: true, events }
}

export function callBluff(game: Game, id: string, rand?: () => number): Result {
  if (game.loser) {
    return { ok: false, error: 'game is over' }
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
  const loser = game.players[loserSeat]
  loser.hand = sortHand([...loser.hand, ...taken])
  const heat = heatOf(game.pile.length, rules)
  let odd = 0
  if (rules.odd && !bluff && rankValue(last.claim) % 2 === 1) {
    odd = 2
  }
  const winnerPlayer = game.players[winnerSeat]
  const given = shuffle(winnerPlayer.hand, rand ?? (() => nextRand(game))).slice(0, heat + odd)
  winnerPlayer.hand = winnerPlayer.hand.filter((c) => !given.includes(c))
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
  return { ok: true, events }
}

export function skip(game: Game, now: number): Result {
  if (game.loser) {
    return { ok: false, error: 'game is over' }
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
