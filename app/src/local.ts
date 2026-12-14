import { useCallback, useEffect, useRef, useState } from 'react'
import { BotMove, decide, plan } from '../../shared/bot'
import type { ClassId, Game, GameEvent, Rules } from '../../shared/engine'
import { botTurn, botWait, ClientMsg, emptyRoom, handle, join, Notice, RoomState, viewFor } from '../../shared/room'
import { Frame, RoomConn, useToasts } from './net'

export interface Scripted {
  id: string
  move: BotMove
}

export interface LocalSetup {
  name: string
  bots: string[]
  rules: Partial<Rules>
  cls?: ClassId | null
  rig?: (game: Game, ids: string[]) => void
}

export class LocalTable {
  room: RoomState
  me: string
  frames: Frame[] = []
  script: Scripted[] = []
  gate: ((msg: ClientMsg) => string | null) | null = null
  onFrame: (f: Frame) => void = () => {}
  onError: (text: string) => void = () => {}
  private paused = false
  private timer = 0
  private count = 0

  constructor(private setup: LocalSetup) {
    this.room = emptyRoom('LERN')
    this.me = join(this.room, 'local', setup.name).seat!.id
    handle(this.room, this.me, { t: 'rules', rules: setup.rules }, 0)
    for (const who of setup.bots) {
      handle(this.room, this.me, { t: 'bot', who }, 0)
    }
    if (setup.cls !== undefined) {
      handle(this.room, this.me, { t: 'pick', cls: setup.cls }, 0)
    }
    this.deal()
  }

  deal() {
    const out = handle(this.room, this.me, { t: 'start' }, Date.now())
    const g = this.room.game
    if (g && this.setup.rig) {
      this.setup.rig(g, g.players.map((p) => p.id))
    }
    this.record(out.events, out.notices ?? [])
  }

  idOf(bot: string): string {
    return this.room.seats.find((s) => s.bot === bot)?.id ?? ''
  }

  send(msg: ClientMsg) {
    const block = this.gate?.(msg)
    if (block) {
      this.onError(block)
      return
    }
    const out = handle(this.room, this.me, msg, Date.now())
    if (out.error) {
      this.onError(out.error)
      return
    }
    this.commit(out.events, out.notices ?? [])
  }

  pause() {
    this.paused = true
    window.clearTimeout(this.timer)
  }

  resume() {
    if (this.paused) {
      this.paused = false
      this.kick()
    }
  }

  kick() {
    this.wake(this.frames[this.frames.length - 1]?.events ?? [])
  }

  dispose() {
    window.clearTimeout(this.timer)
  }

  private record(events: GameEvent[], notices: Notice[]) {
    this.count += 1
    const frame = { id: this.count, view: viewFor(this.room, this.me, Date.now()), events, notices, at: performance.now() }
    this.frames.push(frame)
    this.onFrame(frame)
  }

  private commit(events: GameEvent[], notices: Notice[]) {
    this.record(events, notices)
    this.wake(events)
  }

  private wake(events: GameEvent[]) {
    window.clearTimeout(this.timer)
    const turn = botTurn(this.room)
    const g = this.room.game
    if (this.paused || !turn || !g) {
      return
    }
    let think = 900 + Math.random() * 900
    if (!g.pending) {
      think *= plan(g, turn.id, turn.level, Math.random, turn.persona)?.pace ?? 1
    }
    this.timer = window.setTimeout(() => this.botMove(), botWait(this.room, events, Date.now(), think))
  }

  private botMove() {
    const turn = botTurn(this.room)
    const g = this.room.game
    if (this.paused || !turn || !g) {
      return
    }
    const head = this.script[0]
    let move: BotMove | null
    if (head && head.id === turn.id) {
      this.script.shift()
      move = head.move
    } else {
      move = decide(g, turn.id, turn.level, Math.random, turn.persona)
    }
    const hand = g.players.find((p) => p.id === turn.id)?.hand ?? []
    const tries: BotMove[] = move ? [move] : []
    if (!g.pending) {
      tries.push({ t: 'pass' })
      if (hand.length) {
        tries.push({ t: 'play', cards: [hand[0]], claim: g.rank ?? 'A' })
      }
    }
    for (const m of tries) {
      const out = handle(this.room, turn.id, m, Date.now())
      if (!out.error) {
        this.commit(out.events, out.notices ?? [])
        return
      }
      if (out.error === 'hold on a sec') {
        this.wake([])
        return
      }
    }
  }
}

export function useLocalTable(make: () => LocalTable): { table: LocalTable; room: RoomConn } {
  const ref = useRef<LocalTable | null>(null)
  if (!ref.current) {
    ref.current = make()
  }
  const table = ref.current
  const frames = useRef<Frame[]>(table.frames)
  const [tick, setTick] = useState(table.frames.length)
  const { toasts, toast } = useToasts()
  useEffect(() => {
    table.onFrame = (f) => setTick(f.id)
    table.onError = (text) => toast(text, 'gold')
    table.kick()
    return () => table.dispose()
  }, [table, toast])
  const send = useCallback((msg: ClientMsg) => table.send(msg), [table])
  return { table, room: { frames, tick, status: 'open', toasts, denied: null, send } }
}
