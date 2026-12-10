import { DurableObject } from 'cloudflare:workers'
import { anyoneHere, ClientMsg, emptyRoom, handle, join, leave, Notice, RoomState, ServerMsg, viewFor } from '../../shared/room'
import { GameEvent } from '../../shared/engine'

interface Env {
  ROOMS: DurableObjectNamespace<Room>
}

const IDLE_MS = 3 * 60 * 60 * 1000
const EMPTY_MS = 20 * 60 * 1000
const LEAVE_GRACE_MS = 4000

export class Room extends DurableObject<Env> {
  room: RoomState | null = null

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
    this.room = null
    await this.ctx.storage.deleteAll()
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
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
