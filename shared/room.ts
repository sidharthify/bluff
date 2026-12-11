import { BOT_LEVELS, botName, BotLevel } from './bot'
import { act, Card, CALL_WINDOW_MS, DEFAULT_RULES, Game, GameEvent, MAX_PLAYERS, MIN_PLAYERS, newGame, OPENER, Rank, Replay, replayOf, Rules } from './engine'

export interface Seat {
  id: string
  token: string
  name: string
  connected: boolean
  wins: number
  bot?: BotLevel
}

export interface RoomState {
  code: string
  host: string | null
  seats: Seat[]
  game: Game | null
  phase: 'lobby' | 'playing' | 'over'
  starter: string | null
  round: number
  owner: string | null
  rules: Rules
  replay: Replay | null
}

export type Notice =
  | { type: 'joined'; id: string; name: string }
  | { type: 'left'; id: string; name: string }
  | { type: 'back'; id: string; name: string }
  | { type: 'host'; id: string; name: string }
  | { type: 'kicked'; id: string; name: string }

export type ClientMsg =
  | { t: 'hello'; token: string; name: string }
  | { t: 'start' }
  | { t: 'play'; cards: Card[]; claim: Rank }
  | { t: 'pass' }
  | { t: 'call' }
  | { t: 'lobby' }
  | { t: 'kick'; id: string }
  | { t: 'skip' }
  | { t: 'rules'; rules: Partial<Rules> }
  | { t: 'bot'; level: BotLevel }

export interface SeatView {
  id: string
  name: string
  connected: boolean
  wins: number
  count: number
  bot?: BotLevel
}

export interface PileView {
  by: string
  count: number
  claim: Rank
  opener: boolean
}

export interface View {
  code: string
  phase: RoomState['phase']
  host: string | null
  you: string
  seats: SeatView[]
  hand: Card[]
  turn: string | null
  rank: Rank | null
  pile: PileView[]
  callOpen: boolean
  passes: string[]
  windowLeft: number
  discarded: number
  winner: string | null
  finished: string[]
  loser: string | null
  openerPending: boolean
  starter: string | null
  round: number
  rules: Rules
  replay: Replay | null
}

export type ServerMsg =
  | { t: 'state'; view: View; events: GameEvent[]; notices: Notice[] }
  | { t: 'error'; error: string }
  | { t: 'denied'; error: string }

export function emptyRoom(code: string): RoomState {
  return { code, host: null, seats: [], game: null, phase: 'lobby', starter: null, round: 0, owner: null, rules: { ...DEFAULT_RULES }, replay: null }
}

function cleanName(name: string): string {
  const n = (name || '').replace(/\s+/g, ' ').trim().slice(0, 16)
  if (n) {
    return n
  }
  return 'someone'
}

function randomId(): string {
  return Math.random().toString(36).slice(2, 10)
}

export type Outcome = { events: GameEvent[]; notices?: Notice[]; error?: string; denied?: string; seat?: Seat; drop?: string }

function setHost(room: RoomState, seat: Seat | undefined, notices: Notice[]) {
  const next = seat ? seat.id : null
  if (room.host === next) {
    return
  }
  room.host = next
  if (seat) {
    notices.push({ type: 'host', id: seat.id, name: seat.name })
  }
}

export function join(room: RoomState, token: string, name: string): Outcome {
  const notices: Notice[] = []
  const existing = room.seats.find((s) => s.token === token)
  if (existing) {
    const wasGone = !existing.connected
    existing.connected = true
    if (room.phase === 'lobby') {
      existing.name = cleanName(name)
    }
    if (wasGone) {
      notices.push({ type: 'back', id: existing.id, name: existing.name })
    }
    if (room.owner === token || !room.host) {
      setHost(room, existing, notices)
    }
    return { events: [], notices, seat: existing }
  }
  if (room.phase !== 'lobby') {
    return { events: [], denied: "they've already started, wait for this game to end" }
  }
  if (room.seats.filter((s) => s.connected).length >= MAX_PLAYERS) {
    return { events: [], denied: 'room is full' }
  }
  if (room.seats.length >= MAX_PLAYERS) {
    const gone = room.seats.findIndex((s) => !s.connected)
    room.seats.splice(gone, 1)
  }
  const seat: Seat = { id: randomId(), token, name: cleanName(name), connected: true, wins: 0 }
  room.seats.push(seat)
  notices.push({ type: 'joined', id: seat.id, name: seat.name })
  if (!room.owner) {
    room.owner = token
    room.host = seat.id
  }
  if (room.owner === token || !room.host) {
    setHost(room, seat, notices)
  }
  return { events: [], notices, seat }
}

export function leave(room: RoomState, id: string): Notice[] {
  const notices: Notice[] = []
  const seat = room.seats.find((s) => s.id === id)
  if (!seat || !seat.connected) {
    return notices
  }
  seat.connected = false
  notices.push({ type: 'left', id: seat.id, name: seat.name })
  if (room.host === id) {
    setHost(room, room.seats.find((s) => s.connected && !s.bot), notices)
  }
  return notices
}

export function anyoneHere(room: RoomState): boolean {
  return room.seats.some((s) => s.connected && !s.bot)
}

export function botTurn(room: RoomState): { id: string; level: BotLevel } | null {
  const g = room.game
  if (!g || room.phase !== 'playing' || g.loser) {
    return null
  }
  const seat = room.seats.find((s) => s.id === g.players[g.turn].id)
  if (!seat || !seat.bot) {
    return null
  }
  return { id: seat.id, level: seat.bot }
}

function rulesOf(room: RoomState): Rules {
  return { ...DEFAULT_RULES, ...room.rules }
}

const RULE_KEYS: (keyof Rules)[] = ['heat', 'odd', 'halves', 'jacks', 'queens', 'kings', 'aces']

export function handle(room: RoomState, id: string, msg: ClientMsg, now: number): Outcome {
  const g = room.game
  switch (msg.t) {
    case 'start': {
      if (room.host !== id) {
        return { events: [], error: 'only the host can start' }
      }
      if (room.phase === 'playing') {
        return { events: [], error: 'already playing' }
      }
      room.seats = room.seats.filter((s) => s.connected)
      if (room.seats.length < MIN_PLAYERS) {
        return { events: [], error: 'need at least 2 people' }
      }
      const made = newGame(room.seats.map((s) => ({ id: s.id, name: s.name })), Math.random, rulesOf(room))
      room.game = made.game
      room.phase = 'playing'
      room.round += 1
      room.starter = made.game.players[made.game.turn].id
      return { events: made.events }
    }
    case 'lobby': {
      if (room.host !== id) {
        return { events: [], error: 'only the host can do that' }
      }
      if (room.phase !== 'over') {
        return { events: [], error: 'game is still going' }
      }
      room.phase = 'lobby'
      room.game = null
      return { events: [] }
    }
    case 'rules': {
      if (room.host !== id) {
        return { events: [], error: 'only the host can change the rules' }
      }
      if (room.phase === 'playing') {
        return { events: [], error: 'wait for this game to end' }
      }
      const next = rulesOf(room)
      const r = (msg.rules || {}) as Partial<Record<keyof Rules, unknown>>
      for (const k of RULE_KEYS) {
        const v = r[k]
        if (typeof v === 'boolean') {
          next[k] = v
        }
      }
      room.rules = next
      return { events: [] }
    }
    case 'bot': {
      if (room.host !== id) {
        return { events: [], error: 'only the host can add bots' }
      }
      if (room.phase === 'playing') {
        return { events: [], error: 'wait for this game to end' }
      }
      if (!BOT_LEVELS.includes(msg.level)) {
        return { events: [], error: 'unknown bot' }
      }
      room.seats = room.seats.filter((s) => s.connected)
      if (room.seats.length >= MAX_PLAYERS) {
        return { events: [], error: 'room is full' }
      }
      const seat: Seat = {
        id: randomId(),
        token: `bot-${randomId()}${randomId()}`,
        name: botName(msg.level, room.seats.map((s) => s.name), Math.random),
        connected: true,
        wins: 0,
        bot: msg.level,
      }
      room.seats.push(seat)
      return { events: [], notices: [{ type: 'joined', id: seat.id, name: seat.name }] }
    }
    case 'kick': {
      if (room.host !== id || room.phase !== 'lobby' || msg.id === id) {
        return { events: [], error: "can't kick right now" }
      }
      const gone = room.seats.find((s) => s.id === msg.id)
      if (!gone) {
        return { events: [], error: "they're not here" }
      }
      room.seats = room.seats.filter((s) => s.id !== msg.id)
      return { events: [], notices: [{ type: 'kicked', id: gone.id, name: gone.name }], drop: gone.id }
    }
    case 'skip': {
      if (!g || room.phase !== 'playing') {
        return { events: [], error: 'no game running' }
      }
      if (room.host !== id) {
        return { events: [], error: 'only the host can skip people' }
      }
      const stuck = room.seats.find((s) => s.id === g.players[g.turn].id)
      if (!stuck || stuck.connected) {
        return { events: [], error: "they're still here, give them a sec" }
      }
      const r = act(g, { t: 'skip', at: now })
      if (!r.ok) {
        return { events: [], error: r.error }
      }
      if (g.loser) {
        room.phase = 'over'
        room.replay = replayOf(g)
        const w = room.seats.find((s) => s.id === g.winner)
        if (w) {
          w.wins += 1
        }
      }
      return { events: r.events }
    }
    case 'play':
    case 'pass':
    case 'call': {
      if (!g || room.phase !== 'playing') {
        return { events: [], error: 'no game running' }
      }
      let r
      if (msg.t === 'play') {
        r = act(g, { t: 'play', id, cards: Array.isArray(msg.cards) ? [...msg.cards] : [], claim: msg.claim, at: now })
      } else if (msg.t === 'pass') {
        r = act(g, { t: 'pass', id, at: now })
      } else {
        r = act(g, { t: 'call', id })
      }
      if (!r.ok) {
        return { events: [], error: r.error }
      }
      if (g.loser) {
        room.phase = 'over'
        room.replay = replayOf(g)
        const w = room.seats.find((s) => s.id === g.winner)
        if (w) {
          w.wins += 1
        }
      }
      return { events: r.events }
    }
    default:
      return { events: [], error: 'unknown message' }
  }
}

export function viewFor(room: RoomState, id: string, now: number): View {
  const g = room.game
  const counts = new Map<string, number>()
  if (g) {
    for (const p of g.players) {
      counts.set(p.id, p.hand.length)
    }
  }
  const me = g ? g.players.find((p) => p.id === id) : undefined
  let windowLeft = 0
  if (g && g.callOpen && g.lastPlay) {
    windowLeft = Math.max(0, CALL_WINDOW_MS - (now - g.lastPlay.at))
  }
  return {
    code: room.code,
    phase: room.phase,
    host: room.host,
    you: id,
    seats: room.seats.map((s) => ({ id: s.id, name: s.name, connected: s.connected, wins: s.wins, count: counts.get(s.id) ?? 0, bot: s.bot })),
    hand: me ? me.hand : [],
    turn: g && !g.loser ? g.players[g.turn].id : null,
    rank: g ? g.rank : null,
    pile: g ? g.pile.map((p) => ({ by: p.by, count: p.cards.length, claim: p.claim, opener: p.opener })) : [],
    callOpen: g ? g.callOpen : false,
    passes: g ? g.passes : [],
    windowLeft,
    discarded: g ? g.discarded : 0,
    winner: g ? g.winner : null,
    finished: g ? g.finished : [],
    loser: g ? g.loser : null,
    openerPending: g ? g.openerPending : false,
    starter: room.starter,
    round: room.round,
    rules: rulesOf(room),
    replay: room.phase === 'playing' ? null : room.replay ?? null,
  }
}

export { OPENER }

export interface PlayerSummary {
  name: string
  connected: boolean
  host: boolean
  turn: boolean
  count: number
  wins: number
  out: boolean
  hand: Card[]
}

export interface PlaySummary {
  by: string
  claim: Rank
  cards: Card[]
  opener: boolean
}

export interface CallSummary {
  caller: string
  target: string
  claim: Rank
  cards: Card[]
  bluff: boolean
  loser: string
  at: number
}

export interface RoomSummary {
  code: string
  phase: RoomState['phase']
  round: number
  rank: Rank | null
  pile: PlaySummary[]
  rules: Rules
  players: PlayerSummary[]
  call: CallSummary | null
  at: number
}

export function summaryOf(room: RoomState, now: number, call: CallSummary | null): RoomSummary {
  const g = room.game
  const hands = new Map<string, Card[]>()
  if (g) {
    for (const p of g.players) {
      hands.set(p.id, p.hand)
    }
  }
  const nameOf = (id: string) => room.seats.find((s) => s.id === id)?.name ?? '?'
  const turn = g && !g.loser ? g.players[g.turn].id : null
  return {
    code: room.code,
    phase: room.phase,
    round: room.round,
    rank: g ? g.rank : null,
    pile: g ? g.pile.map((p) => ({ by: nameOf(p.by), claim: p.claim, cards: p.cards, opener: p.opener })) : [],
    rules: rulesOf(room),
    players: room.seats.map((s) => ({
      name: s.name,
      connected: s.connected,
      host: room.host === s.id,
      turn: turn === s.id,
      count: hands.get(s.id)?.length ?? 0,
      wins: s.wins,
      out: g ? g.finished.includes(s.id) : false,
      hand: hands.get(s.id) ?? [],
    })),
    call: room.phase === 'lobby' ? null : call,
    at: now,
  }
}
