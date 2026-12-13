import { DurableObject } from 'cloudflare:workers'
import { anyoneHere, botTurn, CallSummary, ClientMsg, emptyRoom, expire, handle, join, leave, Notice, RoomState, RoomSummary, ServerMsg, stampTurn, summaryOf, tick, turnDeadline, viewFor } from '../../shared/room'
import { CALL_WINDOW_MS, GameEvent } from '../../shared/engine'
import { BotMove, decide, plan } from '../../shared/bot'

interface Env {
  ROOMS: DurableObjectNamespace<Room>
  REGISTRY: DurableObjectNamespace<Registry>
  ADMIN_PASSWORD?: string
}

const IDLE_MS = 3 * 60 * 60 * 1000
const EMPTY_MS = 20 * 60 * 1000
const LEAVE_GRACE_MS = 4000
const STALE_MS = IDLE_MS + 10 * 60 * 1000

export class Room extends DurableObject<Env> {
  room: RoomState | null = null
  lastCall: CallSummary | null = null
  botTimer: ReturnType<typeof setTimeout> | null = null
  botPlan: { id: string; seen: number; move: BotMove } | null = null
  pendTimer: ReturnType<typeof setTimeout> | null = null
  turnTimer: ReturnType<typeof setTimeout> | null = null

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.room = (await ctx.storage.get<RoomState>('room')) ?? null
    })
  }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade') !== 'websocket') {
      return new Response('expected websocket', { status: 426 })
    }
    const code = new URL(req.url).pathname.split('/').pop() || ''
    if (!this.room) {
      this.room = emptyRoom(code.toUpperCase())
    }
    const pair = new WebSocketPair()
    this.ctx.acceptWebSocket(pair[1])
    pair[1].serializeAttachment({ id: null })
    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 4000 || !this.room) {
      return
    }
    let msg: ClientMsg
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    const att = ws.deserializeAttachment() as { id: string | null }
    const now = Date.now()
    if (msg.t === 'hello') {
      const out = join(this.room, String(msg.token || ''), String(msg.name || ''))
      if (out.denied || !out.seat) {
        this.send(ws, { t: 'denied', error: out.denied || 'nope' })
        ws.close(1000, 'denied')
        return
      }
      for (const other of this.ctx.getWebSockets()) {
        const a = other.deserializeAttachment() as { id: string | null }
        if (other !== ws && a.id === out.seat.id) {
          this.send(other, { t: 'denied', error: 'you opened this seat in another tab, so this one got closed' })
          other.serializeAttachment({ id: null })
          other.close(1000, 'replaced')
        }
      }
      ws.serializeAttachment({ id: out.seat.id })
      await this.commit([], now, out.notices ?? [])
      return
    }
    if (!att.id) {
      return
    }
    const out = handle(this.room, att.id, msg, now)
    if (out.error) {
      this.send(ws, { t: 'error', error: out.error })
      return
    }
    if (out.drop) {
      for (const other of this.ctx.getWebSockets()) {
        const a = other.deserializeAttachment() as { id: string | null }
        if (a.id === out.drop) {
          this.send(other, { t: 'denied', error: 'the host kicked you' })
          other.serializeAttachment({ id: null })
          other.close(1000, 'kicked')
        }
      }
    }
    await this.commit(out.events, now, out.notices ?? [])
  }

  async webSocketClose(ws: WebSocket) {
    await this.dropSocket(ws)
  }

  async webSocketError(ws: WebSocket) {
    await this.dropSocket(ws)
  }

  async dropSocket(ws: WebSocket) {
    const att = ws.deserializeAttachment() as { id: string | null } | null
    if (!att || !att.id || !this.room) {
      return
    }
    const id = att.id
    setTimeout(() => {
      this.ctx.blockConcurrencyWhile(async () => {
        await this.finishLeave(id, ws)
      })
    }, LEAVE_GRACE_MS)
  }

  async finishLeave(id: string, gone: WebSocket) {
    if (!this.room) {
      return
    }
    const stillHere = this.ctx.getWebSockets().some((o) => {
      if (o === gone || o.readyState !== WebSocket.OPEN) {
        return false
      }
      const a = o.deserializeAttachment() as { id: string | null } | null
      return a !== null && a.id === id
    })
    if (stillHere) {
      return
    }
    const notices = leave(this.room, id)
    await this.commit([], Date.now(), notices, gone)
  }

  async commit(events: GameEvent[], now: number, notices: Notice[] = [], skip?: WebSocket) {
    if (!this.room) {
      return
    }
    const room = this.room
    for (const e of events) {
      if (e.type === 'call') {
        const nameOf = (id: string) => room.seats.find((s) => s.id === id)?.name ?? '?'
        this.lastCall = { caller: nameOf(e.caller), target: nameOf(e.target), claim: e.claim, cards: e.cards, bluff: e.bluff, loser: nameOf(e.loser), at: now }
      } else if (e.type === 'start') {
        this.lastCall = null
      }
    }
    stampTurn(this.room, now)
    await this.ctx.storage.put('room', this.room)
    await this.ctx.storage.setAlarm(now + (anyoneHere(this.room) ? IDLE_MS : EMPTY_MS))
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === skip) {
        continue
      }
      const att = ws.deserializeAttachment() as { id: string | null }
      if (!att.id) {
        continue
      }
      this.send(ws, { t: 'state', view: viewFor(this.room, att.id, now), events, notices })
    }
    try {
      await registry(this.env).report(summaryOf(this.room, now, this.lastCall))
    } catch {
    }
    this.wakeBot(events, now)
    this.watchPending(now)
    this.watchTurn(now)
  }

  watchTurn(now: number) {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer)
      this.turnTimer = null
    }
    const room = this.room
    const deadline = room ? turnDeadline(room) : null
    if (!room || deadline === null || !anyoneHere(room)) {
      return
    }
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null
      this.ctx.blockConcurrencyWhile(async () => {
        if (!this.room) {
          return
        }
        const t = Date.now()
        const out = expire(this.room, t)
        if (out.events.length) {
          await this.commit(out.events, t)
        } else {
          this.watchTurn(t)
        }
      })
    }, Math.max(0, deadline - now) + 50)
  }

  watchPending(now: number) {
    if (this.pendTimer) {
      clearTimeout(this.pendTimer)
      this.pendTimer = null
    }
    const g = this.room?.game
    if (!g || !g.pending || this.room?.phase !== 'playing') {
      return
    }
    this.pendTimer = setTimeout(() => {
      this.pendTimer = null
      this.ctx.blockConcurrencyWhile(async () => {
        if (!this.room) {
          return
        }
        const t = Date.now()
        const out = tick(this.room, t)
        if (out.events.length) {
          await this.commit(out.events, t)
        }
      })
    }, Math.max(0, g.pending.until - now) + 50)
  }

  wakeBot(events: GameEvent[], now: number) {
    if (this.botTimer) {
      clearTimeout(this.botTimer)
      this.botTimer = null
    }
    this.botPlan = null
    const room = this.room
    const turn = room ? botTurn(room) : null
    if (!room || !anyoneHere(room) || !turn) {
      return
    }
    let think = 900 + Math.random() * 900
    const g0 = room.game
    if (g0 && !g0.pending) {
      const p = plan(g0, turn.id, turn.level, Math.random, turn.persona)
      if (p) {
        this.botPlan = { id: turn.id, seen: g0.history.length, move: p.move }
        think *= p.pace
      }
    }
    let wait = think
    for (const e of events) {
      if (e.type === 'call') {
        wait += 3200 + e.cards.length * 420
      } else if (e.type === 'start') {
        wait += 1800
      } else if (e.type === 'clear' || e.type === 'out') {
        wait += 900
      }
    }
    const g = room.game
    if (g && g.pending) {
      wait += 600
    } else if (g && g.callOpen && g.lastPlay) {
      wait = Math.max(wait, CALL_WINDOW_MS - (now - g.lastPlay.at) + 300 + Math.max(0, think - 1350))
    }
    this.botTimer = setTimeout(() => {
      this.botTimer = null
      this.ctx.blockConcurrencyWhile(async () => {
        await this.botMove()
      })
    }, wait)
  }

  async botMove() {
    const room = this.room
    const turn = room ? botTurn(room) : null
    if (!room || !room.game || !turn) {
      return
    }
    const now = Date.now()
    const tries: BotMove[] = []
    const held = this.botPlan
    this.botPlan = null
    const pick = held && held.id === turn.id && held.seen === room.game.history.length ? held.move : decide(room.game, turn.id, turn.level, Math.random, turn.persona)
    if (pick) {
      tries.push(pick)
    }
    if (room.game.pending) {
      tries.length = Math.min(tries.length, 1)
      for (const msg of tries) {
        const out = handle(room, turn.id, msg, now)
        if (!out.error) {
          await this.commit(out.events, now, out.notices ?? [])
        }
      }
      return
    }
    tries.push({ t: 'pass' })
    const hand = room.game.players.find((p) => p.id === turn.id)?.hand ?? []
    if (hand.length) {
      tries.push({ t: 'play', cards: [hand[0]], claim: room.game.rank ?? 'A' })
    }
    for (const msg of tries) {
      const out = handle(room, turn.id, msg, now)
      if (!out.error) {
        await this.commit(out.events, now, out.notices ?? [])
        return
      }
      if (out.error === 'hold on a sec') {
        this.wakeBot([], now)
        return
      }
    }
  }

  send(ws: WebSocket, msg: ServerMsg) {
    try {
      ws.send(JSON.stringify(msg))
    } catch {
    }
  }

  async alarm() {
    for (const ws of this.ctx.getWebSockets()) {
      ws.close(1001, 'idle')
    }
    if (this.room) {
      try {
        await registry(this.env).forget(this.room.code)
      } catch {
      }
    }
    this.room = null
    await this.ctx.storage.deleteAll()
  }
}

export class Registry extends DurableObject<Env> {
  async report(summary: RoomSummary) {
    await this.ctx.storage.put(`room:${summary.code}`, summary)
  }

  async forget(code: string) {
    await this.ctx.storage.delete(`room:${code}`)
  }

  async rooms(): Promise<RoomSummary[]> {
    const now = Date.now()
    const all = await this.ctx.storage.list<RoomSummary>({ prefix: 'room:' })
    const keep: RoomSummary[] = []
    const stale: string[] = []
    for (const [key, r] of all) {
      if (now - r.at > STALE_MS) {
        stale.push(key)
      } else {
        keep.push(r)
      }
    }
    if (stale.length) {
      await this.ctx.storage.delete(stale)
    }
    return keep.sort((a, b) => b.at - a.at)
  }
}

function registry(env: Env) {
  return env.REGISTRY.get(env.REGISTRY.idFromName('all'))
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
}

async function sameSecret(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder()
  const [ha, hb] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))])
  const x = new Uint8Array(ha)
  const y = new Uint8Array(hb)
  let diff = 0
  for (let i = 0; i < x.length; i++) {
    diff |= x[i] ^ y[i]
  }
  return diff === 0
}

async function admin(req: Request, env: Env): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS })
  }
  const want = env.ADMIN_PASSWORD
  const got = (req.headers.get('Authorization') || '').replace(/^Bearer /, '')
  if (!want || !got || !(await sameSecret(got, want))) {
    return Response.json({ error: 'wrong password' }, { status: 401, headers: CORS })
  }
  const rooms = await registry(env).rooms()
  return Response.json({ rooms, now: Date.now() }, { headers: { ...CORS, 'Cache-Control': 'no-store' } })
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname === '/admin/api') {
      return admin(req, env)
    }
    const m = url.pathname.match(/^\/room\/([A-Za-z]{4})$/)
    if (m) {
      const stub = env.ROOMS.get(env.ROOMS.idFromName(m[1].toUpperCase()))
      return stub.fetch(req)
    }
    if (url.pathname === '/') {
      return new Response('bluff server is up')
    }
    return new Response('not found', { status: 404 })
  },
}
