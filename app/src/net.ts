import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClientMsg, Notice, ServerMsg, View } from '../../shared/room'
import type { GameEvent } from '../../shared/engine'

export function httpBase(): string {
  return serverBase().replace(/^ws/, 'http')
}

function serverBase(): string {
  const env = import.meta.env.VITE_SERVER as string | undefined
  if (env) {
    return env.replace(/\/$/, '')
  }
  const proto = location.protocol === 'https:' ? 'wss' : 'ws'
  if (import.meta.env.DEV) {
    return `${proto}://${location.hostname}:8787`
  }
  return `${proto}://${location.host}`
}

export interface SavedSeat {
  token: string
  name: string
  at: number
}

function readSeats(): Record<string, SavedSeat> {
  try {
    return JSON.parse(localStorage.getItem('bluff.seats') || '{}')
  } catch {
    return {}
  }
}

export function savedSeat(code: string): SavedSeat | null {
  return readSeats()[code] ?? null
}

function saveSeat(code: string, seat: SavedSeat) {
  const all = readSeats()
  all[code] = seat
  const keep = Object.entries(all)
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, 20)
  localStorage.setItem('bluff.seats', JSON.stringify(Object.fromEntries(keep)))
}

export function forgetTab(code: string) {
  sessionStorage.removeItem(`bluff.tab.${code}`)
}

export function tabSeat(code: string): SavedSeat | null {
  const t = sessionStorage.getItem(`bluff.tab.${code}`)
  if (!t) {
    return null
  }
  try {
    return JSON.parse(t)
  } catch {
    return null
  }
}

export function freshToken(): string {
  return crypto.randomUUID()
}

export interface Frame {
  id: number
  view: View
  events: GameEvent[]
  notices: Notice[]
  at: number
}

export interface Toast {
  id: number
  text: string
  tone: 'red' | 'plain' | 'gold'
}

export type Status = 'connecting' | 'open' | 'retrying' | 'denied'

export function noticeText(n: Notice, you: string): string {
  const me = n.id === you
  switch (n.type) {
    case 'joined':
      return me ? "you're in" : `${n.name} joined`
    case 'left':
      return `${n.name} left`
    case 'back':
      return me ? "you're back" : `${n.name} is back`
    case 'host':
      return me ? "you're the host now" : `${n.name} is the host now`
    case 'kicked':
      return `${n.name} got kicked`
  }
}

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([])
  const counter = useRef(0)
  const toast = useCallback((text: string, tone: Toast['tone']) => {
    counter.current += 1
    const id = counter.current
    setToasts((t) => [...t.slice(-3), { id, text, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'red' ? 2200 : 2800)
  }, [])
  return { toasts, toast }
}

export interface RoomConn {
  frames: React.RefObject<Frame[]>
  tick: number
  status: Status
  toasts: Toast[]
  denied: string | null
  send: (msg: ClientMsg) => void
}

export function useRoom(code: string, seat: SavedSeat): RoomConn {
  const frames = useRef<Frame[]>([])
  const [tick, setTick] = useState(0)
  const [status, setStatus] = useState<Status>('connecting')
  const { toasts, toast } = useToasts()
  const [denied, setDenied] = useState<string | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const counter = useRef(0)

  useEffect(() => {
    let alive = true
    let tries = 0
    let timer: number | undefined
    let saved = false
    const connect = () => {
      const ws = new WebSocket(`${serverBase()}/room/${code}`)
      wsRef.current = ws
      setStatus(tries === 0 ? 'connecting' : 'retrying')
      ws.onopen = () => {
        tries = 0
        setStatus('open')
        ws.send(JSON.stringify({ t: 'hello', token: seat.token, name: seat.name }))
      }
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data) as ServerMsg
        if (msg.t === 'state') {
          if (!saved) {
            saved = true
            const s = { ...seat, at: Date.now() }
            saveSeat(code, s)
            sessionStorage.setItem(`bluff.tab.${code}`, JSON.stringify(s))
          }
          counter.current += 1
          frames.current.push({ id: counter.current, view: msg.view, events: msg.events, notices: msg.notices, at: performance.now() })
          setTick(counter.current)
          for (const n of msg.notices) {
            if ((n.type === 'joined' || n.type === 'back') && n.id === msg.view.you) {
              continue
            }
            toast(noticeText(n, msg.view.you), n.type === 'host' ? 'gold' : 'plain')
          }
        } else if (msg.t === 'error') {
          toast(msg.error, 'red')
        } else if (msg.t === 'denied') {
          setDenied(msg.error)
          setStatus('denied')
          alive = false
          forgetTab(code)
        }
      }
      ws.onclose = () => {
        if (!alive) {
          return
        }
        tries += 1
        setStatus('retrying')
        timer = window.setTimeout(connect, Math.min(4000, 400 * tries))
      }
    }
    connect()
    return () => {
      alive = false
      window.clearTimeout(timer)
      wsRef.current?.close()
    }
  }, [code, seat, toast])

  const send = useCallback((msg: ClientMsg) => {
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg))
    }
  }, [])

  return { frames, tick, status, toasts, denied, send }
}
