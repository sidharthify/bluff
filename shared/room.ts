import { botName, BotLevel, Persona } from './bot'
import { CAST, characterOf, levelOf } from './cast'
import { finish, MAX_TOURNEY_ROUNDS, MIN_TOURNEY_PLAYERS, MIN_TOURNEY_ROUNDS, newTournament, ranked, recordGame, Tournament } from './tourney'
import { Action, act, Card, Charm, CHARM_HOLD, CHARMS, ClassId, countsAs, inPlay, Omen, OMEN_WEIGHT, OMENS, Peek, isClass, JAM_CHARGE, JAM_TURNS, Kit, kitOf, TURN_MS, rankOf, sortHand, CALL_WINDOW_MS, DEFAULT_RULES, duelReady, Game, GameEvent, MAX_PLAY, MAX_PLAYERS, MIN_PLAYERS, newGame, OPENER, pendingActors, Rank, Replay, replayOf, Result, Rules } from './engine'

export interface Seat {
  id: string
  token: string
  name: string
  connected: boolean
  wins: number
  bot?: string
  cls?: ClassId | null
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
  record?: boolean
  recorded?: boolean
  tourneyRounds?: number
  tourney?: Tournament | null
  tourneyGame?: boolean
  startedAt?: number | null
  turnAt?: number | null
  turnSeen?: number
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
  | { t: 'play'; cards: Card[]; claim: Rank; parcel?: Card[]; parcelClaim?: Rank }
  | { t: 'pass' }
  | { t: 'call' }
  | { t: 'lobby' }
  | { t: 'kick'; id: string }
  | { t: 'skip' }
  | { t: 'rules'; rules: Partial<Rules> }
  | { t: 'bot'; who: string }
  | { t: 'fill' }
  | { t: 'dump'; card: Card }
  | { t: 'peek'; slot: number }
  | { t: 'force'; rank: Rank }
  | { t: 'wager'; rank: Rank }
  | { t: 'give'; cards: Card[] }
  | { t: 'quit' }
  | { t: 'record'; on: boolean }
  | { t: 'tourney'; rounds: number }
  | { t: 'deal'; id: string }
  | { t: 'pick'; cls: ClassId | null }
  | { t: 'transmute'; card: Card; rank: Rank }
  | { t: 'jam'; target: string }
  | { t: 'spy'; card: Card }
  | { t: 'customs'; inspect: boolean }
  | { t: 'charm'; charm: Charm; target?: string; card?: Card }

export interface SeatView {
  id: string
  name: string
  connected: boolean
  wins: number
  count: number
  bot?: string
  watching: boolean
  quit: boolean
  cls: ClassId | null
  picked: boolean
  jammed: number
  charms: number
  fogged: boolean
}

export type KitView = Kit

export interface PileView {
  by: string
  count: number
  claim: Rank
  opener: boolean
  shown: Card[]
}

export type PendingView =
  | { kind: 'dump'; by: string; left: number }
  | { kind: 'peek'; by: string; of: string; slots: number; left: number }
  | { kind: 'force'; by: string; next: string; left: number }
  | { kind: 'give'; by: string; to: string; count: number; left: number }
  | { kind: 'duel'; by: string; vs: string; judge: string; left: number; done: string[] }
  | { kind: 'customs'; by: string; from: string; count: number; claim: Rank; left: number }

export interface SeenView {
  of: string
  from: Peek['from']
  cards: Card[]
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
  turnLeft: number | null
  discarded: number
  winner: string | null
  finished: string[]
  loser: string | null
  openerPending: boolean
  starter: string | null
  round: number
  rules: Rules
  replay: Replay | null
  pending: PendingView | null
  seen: SeenView[]
  kit: KitView | null
  omen: Omen | null
  charms: Charm[]
  duelReady: boolean
  record: boolean
  tourneyRounds: number
  tourney: TourneyView | null
  tourneyGame: boolean
  recorded: boolean
  startedAt: number | null
}

export interface TourneyView {
  rounds: number
  played: number
  done: boolean
  standings: { id: string; name: string; points: number; places: (number | null)[]; sizes: number[] }[]
  verdicts: Record<string, { title: string; line: string }>
}

function tourneyLive(room: RoomState): boolean {
  return !!room.tourney && !room.tourney.done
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
  if (room.seats.filter((s) => s.connected).length >= MAX_PLAYERS) {
    return { events: [], denied: 'room is full' }
  }
  const g = room.game
  const spare = room.seats.findIndex((s) => !s.connected && !(g && room.phase !== 'lobby' && g.players.some((p) => p.id === s.id)))
  if (room.seats.length >= MAX_PLAYERS && spare >= 0) {
    room.seats.splice(spare, 1)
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

export interface BotTurn {
  id: string
  level: BotLevel
  persona?: Persona
}

function turnOf(seat: Seat): BotTurn {
  const c = characterOf(seat.bot)
  return { id: seat.id, level: levelOf(seat.bot!), persona: c ? c.persona : undefined }
}

export function botTurn(room: RoomState): BotTurn | null {
  const g = room.game
  if (!g || room.phase !== 'playing' || g.loser) {
    return null
  }
  if (g.pending) {
    return botActor(room)
  }
  const seat = room.seats.find((s) => s.id === g.players[g.turn].id)
  if (!seat || !seat.bot) {
    return null
  }
  return turnOf(seat)
}

const EVENT_PAUSE: Partial<Record<GameEvent['type'], (e: GameEvent) => number>> = {
  call: (e) => (e.type === 'call' ? 3200 + e.cards.length * 420 : 0),
  start: () => 1800,
  clear: () => 900,
  out: () => 900,
}

export function botWait(room: RoomState, events: GameEvent[], now: number, think: number): number {
  let wait = think
  for (const e of events) {
    wait += EVENT_PAUSE[e.type]?.(e) ?? 0
  }
  const g = room.game
  if (g && g.pending) {
    return wait + 600
  }
  if (g && g.callOpen && g.lastPlay) {
    return Math.max(wait, CALL_WINDOW_MS - (now - g.lastPlay.at) + 300 + Math.max(0, think - 1350))
  }
  return wait
}

function rulesOf(room: RoomState): Rules {
  return { ...DEFAULT_RULES, ...room.rules }
}

const RULE_KEYS = ['heat', 'odd', 'halves', 'jacks', 'queens', 'kings', 'aces', 'classes', 'omens', 'charms'] as const

const RULE_RANGES = { jamCharge: JAM_CHARGE, jamTurns: JAM_TURNS, charmMax: CHARM_HOLD } as const

const RULE_LISTS = { charmPool: CHARMS } as const

function botActor(room: RoomState): BotTurn | null {
  const g = room.game
  if (!g || room.phase !== 'playing' || g.loser || !g.pending) {
    return null
  }
  for (const id of pendingActors(g)) {
    const seat = room.seats.find((s) => s.id === id)
    if (seat && seat.bot) {
      return turnOf(seat)
    }
  }
  return null
}

type GameMsg = Extract<ClientMsg, { t: Exclude<Action['t'], 'skip' | 'quit' | 'deal' | 'auto'> }>

const FIELDS: Record<GameMsg['t'], string[]> = {
  play: ['cards', 'claim', 'parcel', 'parcelClaim'],
  pass: [],
  call: [],
  dump: ['card'],
  peek: ['slot'],
  force: ['rank'],
  wager: ['rank'],
  give: ['cards'],
  transmute: ['card', 'rank'],
  jam: ['target'],
  spy: ['card'],
  customs: ['inspect'],
  charm: ['charm', 'target', 'card'],
}

function actionFrom(id: string, msg: GameMsg, now: number): Action {
  const a: Record<string, unknown> = { t: msg.t, id, at: now }
  const raw = msg as unknown as Record<string, unknown>
  for (const k of FIELDS[msg.t]) {
    const v = raw[k]
    if (k === 'cards' || k === 'parcel') {
      a[k] = Array.isArray(v) ? v.slice(0, MAX_PLAY) : []
    } else if (v !== undefined) {
      a[k] = v
    }
  }
  return a as unknown as Action
}

function settleAct(room: RoomState, g: Game, a: Action, now: number): Result {
  let early: GameEvent[] = []
  if (a.t !== 'auto' && g.pending && now >= g.pending.until) {
    const t = act(g, { t: 'auto', at: now })
    if (t.ok) {
      early = t.events
    }
  }
  const r = act(g, a)
  if (!r.ok) {
    if (early.length) {
      endCheck(room, g)
      return { ok: true, events: early }
    }
    return r
  }
  endCheck(room, g)
  return { ok: true, events: [...early, ...r.events] }
}

function endCheck(room: RoomState, g: Game) {
  if (g.loser && room.phase === 'playing') {
    room.phase = 'over'
    room.replay = replayOf(g)
    const w = room.seats.find((s) => s.id === g.winner)
    if (w) {
      w.wins += 1
    }
    if (tourneyLive(room)) {
      recordGame(room.tourney!, g, room.replay)
    }
  }
}

function clockRuns(room: RoomState): boolean {
  const g = room.game
  return !!g && room.phase === 'playing' && !g.loser && !g.pending
}

export function stampTurn(room: RoomState, now: number) {
  const g = room.game
  if (!clockRuns(room) || !g) {
    room.turnAt = null
    room.turnSeen = -1
    return
  }
  const seen = g.history.length
  if (room.turnSeen !== seen || !room.turnAt) {
    room.turnSeen = seen
    room.turnAt = now
  }
}

export function turnDeadline(room: RoomState): number | null {
  if (!clockRuns(room) || !room.turnAt) {
    return null
  }
  return room.turnAt + TURN_MS
}

function fallback(g: Game, id: string): Action {
  const now = 0
  if (g.lastPlay) {
    return { t: 'pass', id, at: now }
  }
  const hand = g.players.find((p) => p.id === id)!.hand
  if (g.openerPending) {
    return { t: 'play', id, cards: [OPENER], claim: 'A', at: now }
  }
  if (g.rank) {
    const honest = hand.find((c) => countsAs(c, g.rank!, g.rules))
    return { t: 'play', id, cards: [honest ?? hand[0]], claim: g.rank, at: now }
  }
  const low = sortHand(hand)[0]
  return { t: 'play', id, cards: [low], claim: rankOf(low), at: now }
}

export function expire(room: RoomState, now: number): Outcome {
  const g = room.game
  const deadline = turnDeadline(room)
  if (!g || deadline === null || now < deadline || room.turnSeen !== g.history.length) {
    return { events: [] }
  }
  const id = g.players[g.turn].id
  const base = fallback(g, id)
  const a = { ...base, at: now } as Action
  const r = settleAct(room, g, a, now)
  if (!r.ok) {
    const skip = settleAct(room, g, { t: 'skip', at: now }, now)
    if (!skip.ok) {
      return { events: [] }
    }
    return { events: [{ type: 'timeout', by: id }, ...skip.events] }
  }
  return { events: [{ type: 'timeout', by: id }, ...r.events] }
}

export function tick(room: RoomState, now: number): Outcome {
  const g = room.game
  if (!g || room.phase !== 'playing' || !g.pending || now < g.pending.until) {
    return { events: [] }
  }
  const r = settleAct(room, g, { t: 'auto', at: now }, now)
  if (!r.ok) {
    return { events: [] }
  }
  return { events: r.events }
}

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
      let players = room.seats
      if (tourneyLive(room)) {
        const ids = room.tourney!.standings.map((x) => x.id)
        players = room.seats.filter((s) => ids.includes(s.id))
        if (players.length < MIN_PLAYERS) {
          finish(room.tourney!)
          return { events: [], error: 'not enough players left, so the tournament ended here' }
        }
      } else if ((room.tourneyRounds ?? 0) > 0) {
        if (room.seats.length < MIN_TOURNEY_PLAYERS) {
          return { events: [], error: `a tournament needs at least ${MIN_TOURNEY_PLAYERS} people` }
        }
        room.tourney = newTournament(room.tourneyRounds!, room.seats.map((s) => ({ id: s.id, name: s.name })))
      }
      if (players.length < MIN_PLAYERS) {
        return { events: [], error: 'need at least 2 people' }
      }
      room.tourneyGame = tourneyLive(room)
      const made = newGame(players.map((s) => ({ id: s.id, name: s.name, cls: s.cls ?? null })), Math.random, rulesOf(room))
      room.game = made.game
      room.phase = 'playing'
      room.round += 1
      room.starter = made.game.players[made.game.turn].id
      room.recorded = room.record === true
      room.startedAt = now
      return { events: made.events }
    }
    case 'lobby': {
      if (room.host !== id) {
        return { events: [], error: 'only the host can do that' }
      }
      if (room.phase !== 'over') {
        return { events: [], error: 'game is still going' }
      }
      if (tourneyLive(room)) {
        finish(room.tourney!)
      }
      room.phase = 'lobby'
      room.game = null
      return { events: [] }
    }
    case 'tourney': {
      if (room.host !== id) {
        return { events: [], error: 'only the host can set up a tournament' }
      }
      if (room.phase === 'playing' || tourneyLive(room)) {
        return { events: [], error: 'wait for this one to end' }
      }
      const n = Math.round(Number(msg.rounds) || 0)
      room.tourneyRounds = n <= 0 ? 0 : Math.max(MIN_TOURNEY_ROUNDS, Math.min(MAX_TOURNEY_ROUNDS, n))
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
      for (const [k, [lo, hi]] of Object.entries(RULE_RANGES) as [keyof typeof RULE_RANGES, readonly [number, number]][]) {
        const v = r[k]
        if (typeof v === 'number' && Number.isFinite(v)) {
          next[k] = Math.max(lo, Math.min(hi, Math.round(v)))
        }
      }
      for (const [k, all] of Object.entries(RULE_LISTS) as [keyof typeof RULE_LISTS, readonly string[]][]) {
        const v = r[k]
        if (Array.isArray(v)) {
          Object.assign(next, { [k]: all.filter((x) => v.includes(x)) })
        }
      }
      const w = r.omenWeights
      if (w && typeof w === 'object') {
        const given = w as Record<string, unknown>
        const clamp = (v: unknown, keep: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(OMEN_WEIGHT[0], Math.min(OMEN_WEIGHT[1], Math.round(v))) : keep)
        next.omenWeights = Object.fromEntries(OMENS.map((o) => [o, clamp(given[o], next.omenWeights[o])])) as Rules['omenWeights']
      }
      room.rules = next
      return { events: [] }
    }
    case 'pick': {
      if (room.phase === 'playing') {
        return { events: [], error: 'wait for this game to end' }
      }
      const seat = room.seats.find((s) => s.id === id)
      if (!seat) {
        return { events: [], error: "you're not here" }
      }
      seat.cls = isClass(msg.cls) ? msg.cls : null
      return { events: [] }
    }
    case 'record': {
      if (room.host !== id) {
        return { events: [], error: 'only the host can turn recording on' }
      }
      if (room.phase === 'playing') {
        return { events: [], error: 'wait for this game to end' }
      }
      room.record = msg.on === true
      return { events: [] }
    }
    case 'bot':
    case 'fill': {
      if (room.host !== id) {
        return { events: [], error: 'only the host can add bots' }
      }
      if (room.phase === 'playing') {
        return { events: [], error: 'wait for this game to end' }
      }
      if (tourneyLive(room)) {
        return { events: [], error: 'wait for the tournament to end' }
      }
      room.seats = room.seats.filter((s) => s.connected)
      if (room.seats.length >= MAX_PLAYERS) {
        return { events: [], error: 'room is full' }
      }
      const seated = () => room.seats.map((s) => s.bot)
      const free = () => CAST.filter((c) => !seated().includes(c.id))
      const notices: Notice[] = []
      const add = (who: string) => {
        const c = characterOf(who)
        const taken = room.seats.map((s) => s.name)
        const seat: Seat = {
          id: randomId(),
          token: `bot-${randomId()}${randomId()}`,
          name: c && !taken.includes(c.name) ? c.name : botName(levelOf(who), taken, Math.random),
          connected: true,
          wins: 0,
          bot: who,
          cls: c ? c.cls : null,
        }
        room.seats.push(seat)
        notices.push({ type: 'joined', id: seat.id, name: seat.name })
      }
      const pickFree = () => {
        const left = free()
        return left.length ? left[Math.floor(Math.random() * left.length)].id : null
      }
      if (msg.t === 'fill') {
        while (room.seats.length < MAX_PLAYERS) {
          const who = pickFree()
          if (!who) {
            break
          }
          add(who)
        }
        return { events: [], notices }
      }
      const who = msg.who === 'random' ? pickFree() : String(msg.who || '')
      if (!who || !characterOf(who)) {
        return { events: [], error: 'unknown bot' }
      }
      if (seated().includes(who)) {
        return { events: [], error: `${characterOf(who)!.name} is already here` }
      }
      add(who)
      return { events: [], notices }
    }
    case 'quit': {
      if (!g || room.phase !== 'playing' || !g.players.some((p) => p.id === id) || !inPlay(g, id)) {
        return { events: [] }
      }
      const r = settleAct(room, g, { t: 'quit', id, at: now }, now)
      if (!r.ok) {
        return { events: [], error: r.error }
      }
      return { events: r.events }
    }
    case 'deal': {
      if (!g || room.phase !== 'playing') {
        return { events: [], error: 'no game running' }
      }
      if (tourneyLive(room)) {
        return { events: [], error: "can't deal people into a tournament game" }
      }
      if (room.host !== id) {
        return { events: [], error: 'only the host can deal people in' }
      }
      const seat = room.seats.find((s) => s.id === msg.id)
      if (!seat || !seat.connected) {
        return { events: [], error: "they're not here" }
      }
      const r = settleAct(room, g, { t: 'deal', id: seat.id, name: seat.name, at: now }, now)
      if (!r.ok) {
        return { events: [], error: r.error }
      }
      return { events: r.events }
    }
    case 'kick': {
      if (g && room.phase === 'playing' && room.host === id && msg.id !== id) {
        const gone = room.seats.find((s) => s.id === msg.id)
        if (!gone || gone.connected || !g.players.some((p) => p.id === msg.id) || !inPlay(g, msg.id)) {
          return { events: [], error: "can't kick right now" }
        }
        const r = settleAct(room, g, { t: 'quit', id: gone.id, at: now }, now)
        if (!r.ok) {
          return { events: [], error: r.error }
        }
        return { events: r.events }
      }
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
      const r = settleAct(room, g, { t: 'skip', at: now }, now)
      if (!r.ok) {
        return { events: [], error: r.error }
      }
      return { events: r.events }
    }
    case 'play':
    case 'pass':
    case 'call':
    case 'dump':
    case 'peek':
    case 'force':
    case 'give':
    case 'wager':
    case 'transmute':
    case 'jam':
    case 'spy':
    case 'customs':
    case 'charm': {
      if (!g || room.phase !== 'playing') {
        return { events: [], error: 'no game running' }
      }
      const a = actionFrom(id, msg, now)
      const r = settleAct(room, g, a, now)
      if (!r.ok) {
        return { events: [], error: r.error }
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
  let pending: PendingView | null = null
  const p = g ? g.pending : null
  if (p) {
    const left = Math.max(0, p.until - now)
    if (p.kind === 'peek') {
      const { hand, until, ...rest } = p
      pending = { ...rest, slots: hand.length, left }
    } else if (p.kind === 'customs') {
      const { cards, until, ...rest } = p
      pending = { ...rest, count: cards.length, left }
    } else if (p.kind === 'duel') {
      const { picks, until, ...rest } = p
      pending = { ...rest, left, done: Object.keys(picks) }
    } else {
      const { until, ...rest } = p
      pending = { ...rest, left }
    }
  }
  const seen = g ? (g.peeks ?? []).filter((x) => x.by === id).map((x) => ({ of: x.of, from: x.from, cards: x.cards })) : []
  const players = new Map((g ? g.players : []).map((x) => [x.id, x]))
  const fog = g !== null && room.phase === 'playing' && g.omen === 'fog'
  const classOn = rulesOf(room).classes
  const classOf = (s: Seat): { cls: ClassId | null; picked: boolean } => {
    const p = g && room.phase !== 'lobby' ? players.get(s.id) : undefined
    const cls = classOn ? ((p ? p.cls : s.cls) ?? null) : null
    const visible = s.id === id || room.phase === 'over' || !!p?.shown
    return { cls: visible ? cls : null, picked: cls !== null }
  }
  return {
    code: room.code,
    phase: room.phase,
    host: room.host,
    you: id,
    seats: room.seats.map((s) => ({
      id: s.id,
      name: s.name,
      connected: s.connected,
      wins: s.wins,
      count: fog && s.id !== id ? 0 : counts.get(s.id) ?? 0,
      bot: s.bot,
      watching: g !== null && room.phase !== 'lobby' && !counts.has(s.id),
      quit: g !== null && (g.gone ?? []).includes(s.id),
      ...classOf(s),
      jammed: g && room.phase === 'playing' ? g.jams?.[s.id] ?? 0 : 0,
      charms: g ? (g.charms?.[s.id] ?? []).length : 0,
      fogged: fog && s.id !== id,
    })),
    hand: me ? me.hand : [],
    turn: g && !g.loser ? g.players[g.turn].id : null,
    rank: g ? g.rank : null,
    pile: g ? g.pile.map((x) => ({ by: x.by, count: x.cards.length, claim: x.claim, opener: x.opener, shown: x.shown ?? [] })) : [],
    callOpen: g ? g.callOpen : false,
    passes: g ? g.passes : [],
    windowLeft,
    turnLeft: turnDeadline(room) === null ? null : Math.max(0, turnDeadline(room)! - now),
    discarded: g ? g.discarded : 0,
    winner: g ? g.winner : null,
    finished: g ? g.finished : [],
    loser: g ? g.loser : null,
    openerPending: g ? g.openerPending : false,
    starter: room.starter,
    round: room.round,
    rules: rulesOf(room),
    replay: room.phase === 'playing' ? null : room.replay ?? null,
    pending,
    seen,
    kit: g && room.phase === 'playing' ? kitOf(g, id) : null,
    omen: g && room.phase === 'playing' ? g.omen ?? null : null,
    charms: g ? g.charms?.[id] ?? [] : [],
    duelReady: g && me ? me.hand.filter((c) => rankOf(c) === 'A').length === MAX_PLAY && duelReady(g, id) : false,
    record: room.record === true,
    tourneyRounds: room.tourneyRounds ?? 0,
    tourneyGame: room.tourneyGame === true,
    tourney: room.tourney
      ? {
          rounds: room.tourney.rounds,
          played: room.tourney.played,
          done: room.tourney.done,
          standings: ranked(room.tourney).map((x) => ({ id: x.id, name: x.name, points: x.points, places: x.places, sizes: x.sizes })),
          verdicts: room.tourney.verdicts,
        }
      : null,
    recorded: room.recorded === true,
    startedAt: room.startedAt ?? null,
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
    pile: g ? g.pile.map((p) => ({ by: nameOf(p.by), claim: p.claim, cards: [...p.cards, ...(p.shown ?? [])], opener: p.opener })) : [],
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
