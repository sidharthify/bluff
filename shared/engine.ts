export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'] as const
export const SUITS = ['S', 'H', 'D', 'C'] as const
export type Rank = (typeof RANKS)[number]
export type Suit = (typeof SUITS)[number]
export type Card = `${Rank}${Suit}` | `${Rank}${Suit}*${number}`

export const OPENER: Card = 'AS'
export const MAX_PLAY = 4
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 6
export const CALL_WINDOW_MS = 1500
export const PICK_MS = 20000
export const TURN_MS = 60000
export const CLASSES = ['alchemist', 'jammer', 'smuggler', 'spy'] as const
export type ClassId = (typeof CLASSES)[number]
export const PARCEL_MAX = 2
export const CLASS_USES: Partial<Record<ClassId, number>> = { alchemist: 1, smuggler: 2, spy: 3 }
export const SPY_FIRST = 3
export const SPY_EVERY = 2
export const SPY_SHOW = 2
export const JAM_CHARGE = [1, 4] as const
export const JAM_TURNS = [1, 3] as const
export const OMENS = ['drought', 'whisper', 'flood', 'eclipse', 'mercy', 'fog'] as const
export type Omen = (typeof OMENS)[number]
export const CHARMS = ['lantern', 'swap', 'hush', 'toss'] as const
export type Charm = (typeof CHARMS)[number]
export const CHARM_HOLD = [1, 3] as const
export const OMEN_WEIGHT = [0, 3] as const
const OMEN_DEFAULT = Object.fromEntries(OMENS.map((o) => [o, 2])) as Record<Omen, number>

export interface Rules {
  heat: boolean
  odd: boolean
  halves: boolean
  jacks: boolean
  queens: boolean
  kings: boolean
  aces: boolean
  classes: boolean
  omens: boolean
  charms: boolean
  omenWeights: Record<Omen, number>
  charmPool: Charm[]
  charmMax: number
  jamCharge: number
  jamTurns: number
}

export const DEFAULT_RULES: Rules = { heat: true, odd: false, halves: false, jacks: false, queens: false, kings: false, aces: false, classes: false, omens: false, charms: false, omenWeights: OMEN_DEFAULT, charmPool: [...CHARMS], charmMax: 2, jamCharge: 2, jamTurns: 2 }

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

export function forged(card: Card): boolean {
  return card.includes('*')
}

export function isClass(v: unknown): v is ClassId {
  return typeof v === 'string' && (CLASSES as readonly string[]).includes(v)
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
  cls?: ClassId | null
  shown?: boolean
}

export interface Play {
  by: string
  cards: Card[]
  claim: Rank
  opener: boolean
  at: number
  shown?: Card[]
  hushed?: boolean
}

export type Pending =
  | { kind: 'dump'; by: string; until: number }
  | { kind: 'peek'; by: string; of: string; hand: Card[]; until: number }
  | { kind: 'force'; by: string; next: string; until: number }
  | { kind: 'give'; by: string; to: string; count: number; until: number }
  | { kind: 'duel'; by: string; vs: string; judge: string; until: number; picks: Record<string, Rank> }
  | { kind: 'customs'; by: string; from: string; cards: Card[]; claim: Rank; until: number }

export interface Spy {
  owner: string
  card: Card
  holder: string | null
  turns: number
  seen: Card[]
}

export interface Peek {
  by: string
  of: string
  from: 'hand' | 'spy' | 'lantern'
  cards: Card[]
  at: number
}

export type GameEvent =
  | { type: 'start'; starter: string }
  | { type: 'play'; by: string; count: number; claim: Rank; opener: boolean; fresh: boolean }
  | { type: 'pass'; by: string }
  | { type: 'clear'; by: string; count: number; next: string }
  | { type: 'call'; caller: string; target: string; cards: Card[]; claim: Rank; bluff: boolean; loser: string; taken: number; heat: number; odd: number; given: number; next: string; charmed: boolean }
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
  | { type: 'transmute'; by: string }
  | { type: 'jam'; by: string; target: string; turns: number }
  | { type: 'jammed'; by: string; left: number }
  | { type: 'parcel'; by: string; to: string; count: number; claim: Rank }
  | { type: 'customs'; by: string; from: string; inspect: boolean; right: boolean; truth: boolean; cards: Card[]; claim: Rank; count: number }
  | { type: 'spy'; by: string }
  | { type: 'charm'; by: string; charm: Charm; target?: string }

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
  openingRound?: boolean
  gone?: string[]
  streaks?: Record<string, number>
  jams?: Record<string, number>
  forges?: number
  spies?: Spy[]
  uses?: Record<string, number>
  omen?: Omen | null
  charms?: Record<string, Charm[]>
  hushed?: string | null
}

export interface Opening {
  hands: Card[][]
  turn: number
  seed: number
  classes?: (ClassId | null)[]
}

export type Action =
  | { t: 'play'; id: string; cards: Card[]; claim: Rank; at: number; parcel?: Card[]; parcelClaim?: Rank }
  | { t: 'pass'; id: string; at: number }
  | { t: 'call'; id: string; at?: number }
  | { t: 'skip'; at: number }
  | { t: 'dump'; id: string; card: Card; at?: number }
  | { t: 'peek'; id: string; slot: number; at?: number }
  | { t: 'force'; id: string; rank: Rank; at?: number }
  | { t: 'give'; id: string; cards: Card[]; at: number }
  | { t: 'wager'; id: string; rank: Rank; at?: number }
  | { t: 'auto'; at: number }
  | { t: 'quit'; id: string; at: number }
  | { t: 'deal'; id: string; name: string; at: number }
  | { t: 'transmute'; id: string; card: Card; rank: Rank; at?: number }
  | { t: 'jam'; id: string; target: string; at?: number }
  | { t: 'spy'; id: string; card: Card; at?: number }
  | { t: 'customs'; id: string; inspect: boolean; at?: number }
  | { t: 'charm'; id: string; charm: Charm; target?: string; card?: Card; at?: number }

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

export function newGame(seats: { id: string; name: string; cls?: ClassId | null }[], rand: () => number = Math.random, rules: Rules = DEFAULT_RULES): { game: Game; events: GameEvent[] } {
  const deck = shuffle(fullDeck(), rand)
  const players: Player[] = seats.map((s) => ({ id: s.id, name: s.name, hand: [], cls: rules.classes && isClass(s.cls) ? s.cls : null }))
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
    opening: { hands: players.map((p) => [...p.hand]), turn, seed, classes: players.map((p) => p.cls ?? null) },
    history: [],
    pending: null,
    peeks: [],
    dueled: false,
    acesBurned: false,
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

type CharmUse = (game: Game, player: Player, a: Extract<Action, { t: 'charm' }>) => string | null

const CHARM_USES: Record<Charm, CharmUse> = {
  lantern: (game, player) => {
    const last = game.lastPlay
    if (!last || !game.callOpen || last.by === player.id) {
      return 'nothing to look at'
    }
    const pool = last.cards.filter((c) => !(last.opener && c === OPENER))
    const card = pool[Math.floor(nextRand(game) * pool.length)]
    game.peeks = [...(game.peeks ?? []), { by: player.id, of: last.by, from: 'lantern', cards: [card], at: 0 }]
    return null
  },
  swap: (game, player, a) => {
    const other = game.players.find((p) => p.id === a.target)
    if (!other || other.id === player.id || !inPlay(game, other.id) || !other.hand.length) {
      return 'pick someone still playing'
    }
    const mine = player.hand[Math.floor(nextRand(game) * player.hand.length)]
    const theirs = other.hand[Math.floor(nextRand(game) * other.hand.length)]
    player.hand = sortHand([...player.hand.filter((c) => c !== mine), theirs])
    other.hand = sortHand([...other.hand.filter((c) => c !== theirs), mine])
    return null
  },
  hush: (game, player) => {
    game.hushed = player.id
    return null
  },
  toss: (game, player, a) => {
    if (!a.card || !player.hand.includes(a.card) || a.card === OPENER) {
      return 'pick one of your cards'
    }
    if (player.hand.length < 2) {
      return 'keep at least one card'
    }
    player.hand = player.hand.filter((c) => c !== a.card)
    game.discarded += 1
    return null
  },
}

function useCharm(game: Game, a: Extract<Action, { t: 'charm' }>): Result {
  const seat = seatOf(game, a.id)
  const player = game.players[seat]
  const held = game.charms?.[a.id] ?? []
  if (game.loser || !(game.rules ?? DEFAULT_RULES).charms || !player) {
    return { ok: false, error: 'charms are off' }
  }
  if (seat !== game.turn || game.pending) {
    return { ok: false, error: 'only on your turn' }
  }
  if (!held.includes(a.charm)) {
    return { ok: false, error: "you don't have that charm" }
  }
  const error = CHARM_USES[a.charm](game, player, a)
  if (error) {
    return { ok: false, error }
  }
  const i = held.indexOf(a.charm)
  game.charms = { ...game.charms, [a.id]: [...held.slice(0, i), ...held.slice(i + 1)] }
  return { ok: true, events: [{ type: 'charm', by: a.id, charm: a.charm, target: a.charm === 'swap' ? a.target : undefined }] }
}

type Handlers = { [K in Action['t']]: (game: Game, a: Extract<Action, { t: K }>) => Result }

const HANDLERS: Handlers = {
  play: (g, a) => play(g, a.id, a.cards, a.claim, a.at, a.parcel, a.parcelClaim),
  pass: (g, a) => pass(g, a.id, a.at),
  call: (g, a) => callBluff(g, a.id, undefined, a.at ?? 0),
  skip: (g, a) => skip(g, a.at),
  dump: (g, a) => dump(g, a.id, a.card, a.at ?? 0),
  peek: (g, a) => peek(g, a.id, a.slot, a.at ?? 0),
  force: (g, a) => force(g, a.id, a.rank, a.at ?? 0),
  give: (g, a) => give(g, a.id, a.cards, a.at),
  wager: (g, a) => wager(g, a.id, a.rank, a.at ?? 0),
  auto: (g, a) => auto(g, a.at),
  quit: (g, a) => quit(g, a.id, a.at),
  deal: (g, a) => deal(g, a.id, a.name),
  transmute: (g, a) => transmute(g, a.id, a.card, a.rank),
  jam: (g, a) => jam(g, a.id, a.target),
  spy: (g, a) => plant(g, a.id, a.card),
  customs: (g, a) => customs(g, a.id, a.inspect, a.at ?? 0),
  charm: useCharm,
}

export function act(game: Game, a: Action): Result {
  const before = (game.spies ?? []).map((s) => s.holder)
  const r = (HANDLERS[a.t] as (game: Game, a: Action) => Result)(game, a)
  if (r.ok && game.history) {
    game.history.push(a)
  }
  if (r.ok) {
    const took = a.t === 'play' || a.t === 'pass' || a.t === 'call' ? a.id : null
    trackSpies(game, a, before, took)
    jamSkips(game, 'at' in a && typeof a.at === 'number' ? a.at : 0, r.events)
  }
  return r
}

function classOf(game: Game, id: string): ClassId | null {
  return game.players.find((p) => p.id === id)?.cls ?? null
}

function useClass(game: Game, id: string, cls: ClassId): { player: Player } | { error: string } {
  if (game.loser) {
    return { error: 'game is over' }
  }
  if (!(game.rules ?? DEFAULT_RULES).classes) {
    return { error: 'classes are off' }
  }
  const seat = seatOf(game, id)
  const player = game.players[seat]
  if (!player || player.cls !== cls) {
    return { error: `you're not the ${cls}` }
  }
  if (seat !== game.turn) {
    return { error: 'only on your turn' }
  }
  if (game.pending) {
    return { error: waitText(game.pending) }
  }
  if (usesLeft(game, id) === 0) {
    return { error: 'none left this game' }
  }
  return { player }
}

export function usesLeft(game: Game, id: string): number | null {
  const cls = classOf(game, id)
  const limit = cls ? CLASS_USES[cls] : undefined
  if (limit === undefined) {
    return null
  }
  return Math.max(0, limit - (game.uses?.[id] ?? 0))
}

function spend(game: Game, player: Player) {
  game.uses = { ...(game.uses ?? {}), [player.id]: (game.uses?.[player.id] ?? 0) + 1 }
  player.shown = true
}

export function transmute(game: Game, id: string, card: Card, rank: Rank): Result {
  const u = useClass(game, id, 'alchemist')
  if ('error' in u) {
    return { ok: false, error: u.error }
  }
  const player = u.player
  if (!player.hand.includes(card)) {
    return { ok: false, error: "that card isn't yours" }
  }
  if (card === OPENER) {
    return { ok: false, error: "the ace of spades can't change" }
  }
  if (!RANKS.includes(rank) || rank === rankOf(card)) {
    return { ok: false, error: 'pick a different rank' }
  }
  game.forges = (game.forges ?? 0) + 1
  const made = `${rank}${suitOf(card)}*${game.forges}` as Card
  player.hand = sortHand(player.hand.map((c) => (c === card ? made : c)))
  spend(game, player)
  return { ok: true, events: [{ type: 'transmute', by: id }] }
}

export function jamOn(game: Game): boolean {
  return game.players.filter((p) => inPlay(game, p.id)).length >= 3
}

export function jamCharge(game: Game, id: string): number {
  return game.streaks?.[id] ?? 0
}

export function jam(game: Game, id: string, target: string): Result {
  const u = useClass(game, id, 'jammer')
  if ('error' in u) {
    return { ok: false, error: u.error }
  }
  const rules = game.rules ?? DEFAULT_RULES
  if (!jamOn(game)) {
    return { ok: false, error: 'jams need 3 or more players' }
  }
  if (jamCharge(game, id) < rules.jamCharge) {
    return { ok: false, error: `catch ${rules.jamCharge} bluffs in a row first` }
  }
  if (target === id || seatOf(game, target) < 0 || !inPlay(game, target)) {
    return { ok: false, error: 'pick someone still playing' }
  }
  if ((game.jams?.[target] ?? 0) > 0) {
    return { ok: false, error: "they're already jammed" }
  }
  game.jams = { ...(game.jams ?? {}), [target]: rules.jamTurns }
  game.streaks = { ...(game.streaks ?? {}), [id]: 0 }
  spend(game, u.player)
  return { ok: true, events: [{ type: 'jam', by: id, target, turns: rules.jamTurns }] }
}

function jamSkips(game: Game, now: number, events: GameEvent[]) {
  for (let guard = 0; guard < 24; guard++) {
    if (game.loser || game.pending) {
      return
    }
    const p = game.players[game.turn]
    const left = game.jams?.[p.id] ?? 0
    if (left <= 0) {
      return
    }
    const jams = { ...(game.jams ?? {}) }
    if (left > 1) {
      jams[p.id] = left - 1
    } else {
      delete jams[p.id]
    }
    game.jams = jams
    events.push({ type: 'jammed', by: p.id, left: left - 1 })
    const before = (game.spies ?? []).map((s) => s.holder)
    if (game.lastPlay) {
      const r = pass(game, p.id, now, true)
      if (r.ok) {
        events.push(...r.events)
      } else {
        return
      }
    } else {
      game.openerPending = false
      game.turn = nextSeat(game, game.turn)
    }
    trackSpies(game, null, before, p.id)
  }
}

export function plant(game: Game, id: string, card: Card): Result {
  const u = useClass(game, id, 'spy')
  if ('error' in u) {
    return { ok: false, error: u.error }
  }
  if ((game.spies ?? []).some((s) => s.owner === id)) {
    return { ok: false, error: 'your spy is still out there' }
  }
  if (!u.player.hand.includes(card)) {
    return { ok: false, error: "that card isn't yours" }
  }
  game.spies = [...(game.spies ?? []), { owner: id, card, holder: id, turns: 0, seen: [] }]
  spend(game, u.player)
  return { ok: true, events: [{ type: 'spy', by: id }] }
}

export interface Kit {
  cls: ClassId
  ready: boolean
  charge: number
  need: number
  left: number | null
  off: boolean
  spy: { card: Card; holder: string | null; turns: number; next: number } | null
}

function spyNext(turns: number): number {
  if (turns < SPY_FIRST) {
    return SPY_FIRST - turns
  }
  return SPY_EVERY - ((turns - SPY_FIRST) % SPY_EVERY)
}

export function kitOf(game: Game, id: string): Kit | null {
  const me = game.players.find((p) => p.id === id)
  const rules = game.rules ?? DEFAULT_RULES
  if (!me || !me.cls || !rules.classes) {
    return null
  }
  const charge = jamCharge(game, id)
  const off = me.cls === 'jammer' && !jamOn(game)
  const left = usesLeft(game, id)
  const sp = (game.spies ?? []).find((s) => s.owner === id)
  const can: Record<ClassId, boolean> = {
    alchemist: true,
    jammer: !off && charge >= rules.jamCharge,
    smuggler: !game.openerPending,
    spy: !sp,
  }
  return {
    cls: me.cls,
    ready: left !== 0 && can[me.cls],
    charge: Math.min(charge, rules.jamCharge),
    need: rules.jamCharge,
    left,
    off,
    spy: sp ? { card: sp.card, holder: sp.holder, turns: sp.turns, next: spyNext(sp.turns) } : null,
  }
}

function inTransit(game: Game, card: Card): boolean {
  if (pileCards(game).includes(card)) {
    return true
  }
  const p = game.pending
  return !!p && p.kind === 'customs' && p.cards.includes(card)
}

function trackSpies(game: Game, a: Action | null, before: (string | null)[], took: string | null) {
  const spies = game.spies ?? []
  if (!spies.length) {
    return
  }
  const kept: Spy[] = []
  spies.forEach((s, i) => {
    if (a && a.t === 'play' && a.cards.includes(s.card) && classOf(game, a.id) !== 'spy') {
      return
    }
    const h = game.players.find((p) => p.hand.includes(s.card))
    if (h) {
      if (h.id !== s.holder) {
        s.holder = h.id
        s.turns = 0
        s.seen = []
      }
    } else if (inTransit(game, s.card)) {
      s.holder = null
    } else {
      return
    }
    kept.push(s)
    if (h && took === h.id && before[i] === h.id && h.id !== s.owner && inPlay(game, s.owner)) {
      s.turns += 1
      if (s.turns >= SPY_FIRST && (s.turns - SPY_FIRST) % SPY_EVERY === 0) {
        const pool = shuffle(h.hand.filter((c) => c !== s.card && !s.seen.includes(c)), () => nextRand(game))
        const cards = pool.slice(0, SPY_SHOW)
        if (cards.length) {
          s.seen = [...s.seen, ...cards]
          game.peeks = [...(game.peeks ?? []), { by: s.owner, of: h.id, from: 'spy', cards, at: 0 }]
        }
      }
    }
  })
  game.spies = kept
}

function settleParcel(game: Game, p: Extract<Pending, { kind: 'customs' }>, back: boolean) {
  const from = game.players[seatOf(game, p.from)]
  if (back && from && inPlay(game, from.id)) {
    from.hand = sortHand([...from.hand, ...p.cards])
  } else {
    game.discarded += p.cards.length
  }
}

function customs(game: Game, id: string, inspect: boolean, now: number): Result {
  const p = game.pending
  if (!p || p.kind !== 'customs' || p.by !== id) {
    return { ok: false, error: 'no parcel to check' }
  }
  if (typeof inspect !== 'boolean') {
    return { ok: false, error: 'let it through or inspect it' }
  }
  const rules = game.rules ?? DEFAULT_RULES
  const truth = p.cards.every((c) => countsAs(c, p.claim, rules))
  const right = inspect === !truth
  game.pending = null
  settleParcel(game, p, right)
  advance(game, now)
  return { ok: true, events: [{ type: 'customs', by: id, from: p.from, inspect, right, truth, cards: inspect ? [...p.cards] : [], claim: p.claim, count: p.cards.length }] }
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
  const players: Player[] = r.players.slice(0, r.opening.hands.length).map((p, i) => ({ id: p.id, name: p.name, hand: [...r.opening.hands[i]], cls: r.opening.classes?.[i] ?? null }))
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

const WAITS: Record<Pending['kind'], string> = {
  dump: 'wait for the jack bonus',
  peek: 'wait for the king peek',
  force: 'wait for the queen pick',
  give: 'wait for the odd pick',
  duel: 'wait for the duel',
  customs: 'wait for customs',
}

function waitText(p: Pending): string {
  return WAITS[p.kind]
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
  const rules = game.rules ?? DEFAULT_RULES
  const lied = last.cards.some((c) => !countsAs(c, 'J', rules))
  if (rules.jacks && last.claim === 'J' && last.cards.length >= 2 && !last.opener && lied) {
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
  const rules = game.rules ?? DEFAULT_RULES
  const weights = OMENS.map((o) => (rules.omens ? rules.omenWeights?.[o] ?? OMEN_DEFAULT[o] : 0))
  const total = weights.reduce((a, b) => a + b, 0)
  let roll = total > 0 ? nextRand(game) * total : 0
  game.omen = total > 0 ? OMENS.find((_, i) => (roll -= weights[i]) < 0) ?? null : null
}

export function realAces(cards: Card[]): boolean {
  return cards.length === MAX_PLAY && cards.every((c) => rankOf(c) === 'A')
}

export function duelReady(game: Game, id: string, spend = MAX_PLAY): boolean {
  if (!(game.rules ?? DEFAULT_RULES).aces || game.acesBurned || game.openingRound || game.openerPending || game.dueled || game.pending) {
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
  return game.players[seat].hand.length - spend >= 1 && game.players[vs].hand.length >= 1
}

export function play(game: Game, id: string, cards: Card[], claim: Rank, now: number, parcel?: Card[], parcelClaim?: Rank): Result {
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
  if (game.omen === 'whisper' && cards.length !== 1) {
    return { ok: false, error: "it's a whisper round, 1 card at a time" }
  }
  if (game.omen === 'flood' && cards.length < 2 && player.hand.length > 1) {
    return { ok: false, error: "it's a flood round, play 2 or more" }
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
  const extra = Array.isArray(parcel) ? parcel : []
  if (extra.length > 0) {
    if (!(game.rules ?? DEFAULT_RULES).classes || player.cls !== 'smuggler') {
      return { ok: false, error: "you're not the smuggler" }
    }
    if (usesLeft(game, id) === 0) {
      return { ok: false, error: 'no parcels left this game' }
    }
    if (extra.length > PARCEL_MAX) {
      return { ok: false, error: `a parcel is ${PARCEL_MAX} cards at most` }
    }
    if (new Set(extra).size !== extra.length || extra.some((c) => cards.includes(c))) {
      return { ok: false, error: 'duplicate cards' }
    }
    if (!extra.every((c) => player.hand.includes(c))) {
      return { ok: false, error: "that card isn't yours" }
    }
    if (!parcelClaim || !RANKS.includes(parcelClaim)) {
      return { ok: false, error: 'pick what the parcel claims' }
    }
    if (opener || (claim === 'A' && realAces(cards))) {
      return { ok: false, error: "can't send a parcel with this play" }
    }
  }
  const events: GameEvent[] = []
  if (settle(game, events, now)) {
    return { ok: true, events }
  }
  const fresh = game.rank === null
  player.hand = player.hand.filter((c) => !cards.includes(c) && !extra.includes(c))
  const p: Play = { by: id, cards: [...cards], claim, opener, at: now }
  if (game.hushed === id) {
    game.hushed = null
    p.hushed = player.hand.length > 0
  }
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
    game.pending = { kind: 'duel', by: id, vs, judge: judge.id, until: now + PICK_MS, picks: {} }
    events.push({ type: 'duel', by: id, vs, judge: judge.id })
  } else if (extra.length > 0 && parcelClaim) {
    game.pending = { kind: 'customs', by: vs, from: id, cards: [...extra], claim: parcelClaim, until: now + PICK_MS }
    spend(game, player)
    events.push({ type: 'parcel', by: id, to: vs, count: extra.length, claim: parcelClaim })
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
  if (!force && game.omen === 'drought') {
    return { ok: false, error: "it's a drought, nobody can pass" }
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
  if (last.hushed) {
    return { ok: false, error: 'that play was hushed' }
  }
  const callerSeat = seatOf(game, id)
  if (callerSeat < 0) {
    return { ok: false, error: "you're not in this game" }
  }
  if (callerSeat !== game.turn) {
    return { ok: false, error: "only the next player can call" }
  }
  const roll = rand ?? (() => nextRand(game))
  const checked = last.cards.filter((c) => !(last.opener && c === OPENER))
  const rules = game.rules ?? DEFAULT_RULES
  const bluff = checked.some((c) => !countsAs(c, last.claim, rules))
  const targetSeat = seatOf(game, last.by)
  const loserSeat = bluff ? targetSeat : callerSeat
  const winnerSeat = bluff ? callerSeat : targetSeat
  let taken = pileCards(game)
  if (game.omen === 'mercy') {
    const keep = Math.ceil(taken.length / 2)
    game.discarded += taken.length - keep
    taken = shuffle(taken, roll).slice(0, keep)
  }
  const callerHand = [...game.players[callerSeat].hand]
  const loser = game.players[loserSeat]
  loser.hand = sortHand([...loser.hand, ...taken])
  game.streaks = { ...(game.streaks ?? {}), [id]: bluff ? (game.streaks?.[id] ?? 0) + 1 : 0 }
  const heat = heatOf(game.pile.length, rules) * (game.omen === 'eclipse' ? 2 : 1)
  const charmPool = rules.charmPool ?? CHARMS
  const charmed = rules.charms && bluff && charmPool.length > 0 && (game.charms?.[id] ?? []).length < (rules.charmMax ?? 2)
  if (charmed) {
    const won = charmPool[Math.floor(roll() * charmPool.length)]
    game.charms = { ...(game.charms ?? {}), [id]: [...(game.charms?.[id] ?? []), won] }
  }
  let odd = 0
  if (rules.odd && !bluff && rankValue(last.claim) % 2 === 1) {
    odd = 2
  }
  const winnerPlayer = game.players[winnerSeat]
  let given = shuffle(winnerPlayer.hand, roll).slice(0, heat)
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
    charmed,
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

function duelScore(judge: Card[], rank: Rank | undefined): number {
  if (!rank) {
    return 0
  }
  return judge.filter((c) => rankOf(c) === rank).length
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

export function wager(game: Game, id: string, rank: Rank, now = 0): Result {
  const p = game.pending
  if (!p || p.kind !== 'duel' || (p.by !== id && p.vs !== id)) {
    return { ok: false, error: "you're not in a duel" }
  }
  if (p.picks[id]) {
    return { ok: false, error: 'already sent' }
  }
  if (!RANKS.includes(rank)) {
    return { ok: false, error: 'pick a rank' }
  }
  p.picks = { ...p.picks, [id]: rank }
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
  if (p.kind === 'customs') {
    return customs(game, p.by, nextRand(game) < 0.5, now)
  }
  for (const id of [p.by, p.vs]) {
    if (!p.picks[id]) {
      p.picks = { ...p.picks, [id]: RANKS[Math.floor(nextRand(game) * RANKS.length)] }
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
  if (p && p.kind === 'customs' && (p.by === id || p.from === id)) {
    settleParcel(game, p, true)
    game.pending = null
  }
  if (p && (p.by === id || (p.kind === 'duel' && p.vs === id))) {
    game.pending = null
  }
  if (game.jams?.[id]) {
    const jams = { ...game.jams }
    delete jams[id]
    game.jams = jams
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
