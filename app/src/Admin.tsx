import { useEffect, useState } from 'react'
import type { RoomSummary } from '../../shared/room'
import { rankName } from '../../shared/engine'
import { httpBase } from './net'
import { isLie, MiniCard } from './Replay'
import { Button } from './ui'

const KEY = 'bluff.admin'

function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) {
    return `${s}s ago`
  }
  const m = Math.round(s / 60)
  if (m < 60) {
    return `${m}m ago`
  }
  return `${Math.round(m / 60)}h ago`
}

function rulesText(r: RoomSummary['rules']): string {
  const on: string[] = []
  if (r.heat) {
    on.push('heat')
  }
  if (r.odd) {
    on.push('odd +2')
  }
  if (r.halves) {
    on.push('halves')
  }
  if (!on.length) {
    return 'no house rules'
  }
  return on.join(', ')
}

function tidy(room: RoomSummary): RoomSummary {
  return {
    ...room,
    pile: Array.isArray(room.pile) ? room.pile : [],
    call: room.call ?? null,
    players: room.players.map((p) => ({ ...p, hand: p.hand ?? [] })),
  }
}

function RoomCard({ room, now }: { room: RoomSummary; now: number }) {
  const here = room.players.filter((p) => p.connected).length
  return (
    <div className="panel admin-room">
      <div className="admin-room-head">
        <span className="admin-code">{room.code}</span>
        <span className={`admin-phase phase-${room.phase}`}>{room.phase}</span>
        <span className="muted">
          {here}/{room.players.length} here, updated {ago(now - room.at)}
        </span>
      </div>
      <div className="muted admin-meta">
        round {room.round}
        {room.phase === 'playing' && room.rank ? `, on ${rankName(room.rank, 2)}` : ''}
        {`, ${rulesText(room.rules)}`}
      </div>
      <ul className="admin-players">
        {room.players.map((p, i) => (
          <li key={i} className={p.connected ? '' : 'gone'}>
            <span className="admin-name">
              {p.turn ? '> ' : ''}
              {p.name}
            </span>
            <span className="muted">
              {p.host ? 'host ' : ''}
              {p.connected ? '' : 'away '}
              {p.out ? 'out ' : ''}
            </span>
            <span className="admin-count">{room.phase === 'lobby' ? `${p.wins} wins` : `${p.count} cards`}</span>
            {p.hand.length ? (
              <div className="mini-row admin-hand">
                {p.hand.map((c) => (
                  <MiniCard key={c} card={c} />
                ))}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {room.pile.length ? (
        <div className="admin-pile">
          <div className="label">pile</div>
          {room.pile.map((play, i) => {
            const lies = play.cards.filter((c) => isLie(play, c, room.rules)).length
            return (
              <div key={i} className="admin-play">
                <span>
                  {play.by} said {play.cards.length} {rankName(play.claim, play.cards.length)}
                </span>
                <span className={lies ? 'admin-bluff' : 'admin-true'}>{lies ? 'bluff' : 'true'}</span>
                <div className="mini-row">
                  {play.cards.map((c) => (
                    <MiniCard key={c} card={c} bad={isLie(play, c, room.rules)} />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      ) : null}
      {room.call ? (
        <div className="admin-pile">
          <div className="label">last call, {ago(now - room.call.at)}</div>
          <div className="admin-play">
            <span>
              {room.call.caller} called {room.call.target} on {room.call.cards.length} {rankName(room.call.claim, room.call.cards.length)}
            </span>
            <span className={room.call.bluff ? 'admin-bluff' : 'admin-true'}>{room.call.bluff ? 'bluff' : 'true'}</span>
            <div className="mini-row">
              {room.call.cards.map((c) => (
                <MiniCard key={c} card={c} bad={isLie({ opener: false, claim: room.call!.claim }, c, room.rules)} />
              ))}
            </div>
            <span className="muted">{room.call.loser} took the pile</span>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function Admin({ onLeave }: { onLeave: () => void }) {
  const [pass, setPass] = useState(sessionStorage.getItem(KEY) || '')
  const [draft, setDraft] = useState('')
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null)
  const [now, setNow] = useState(Date.now())
  const [error, setError] = useState('')

  useEffect(() => {
    if (!pass) {
      return
    }
    let alive = true
    const load = async () => {
      try {
        const res = await fetch(`${httpBase()}/admin/api`, { headers: { Authorization: `Bearer ${pass}` } })
        if (!alive) {
          return
        }
        if (res.status === 401) {
          sessionStorage.removeItem(KEY)
          setPass('')
          setError('wrong password')
          return
        }
        const body = (await res.json()) as { rooms: RoomSummary[]; now: number }
        sessionStorage.setItem(KEY, pass)
        setRooms(body.rooms.map(tidy))
        setNow(body.now)
        setError('')
      } catch {
        if (alive) {
          setError("can't reach the server")
        }
      }
    }
    load()
    const timer = window.setInterval(load, 3000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [pass])

  if (!pass) {
    return (
      <div className="home">
        <div className="panel home-panel">
          <label className="field">
            <span>admin password</span>
            <input
              autoFocus
              type="password"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draft) {
                  setPass(draft)
                }
              }}
            />
          </label>
          {error ? <p className="denied">{error}</p> : null}
          <Button color="blue" big disabled={!draft} onClick={() => setPass(draft)}>
            log in
          </Button>
          <button className="link" onClick={onLeave}>
            back
          </button>
        </div>
      </div>
    )
  }

  const live = rooms ? rooms.filter((r) => r.players.some((p) => p.connected)) : []
  const idle = rooms ? rooms.filter((r) => !r.players.some((p) => p.connected)) : []
  const people = live.reduce((n, r) => n + r.players.filter((p) => p.connected).length, 0)

  return (
    <div className="admin">
      <div className="admin-top">
        <h2>
          {people} playing in {live.length} {live.length === 1 ? 'room' : 'rooms'}
        </h2>
        <div className="admin-actions">
          {error ? <span className="denied">{error}</span> : null}
          <button
            className="link"
            onClick={() => {
              sessionStorage.removeItem(KEY)
              setPass('')
              setRooms(null)
            }}
          >
            log out
          </button>
          <button className="link" onClick={onLeave}>
            back
          </button>
        </div>
      </div>
      {rooms === null ? (
        <p className="muted">
          loading<span className="dots" />
        </p>
      ) : null}
      {rooms !== null && !rooms.length ? <p className="muted">nobody's around</p> : null}
      <div className="admin-grid">
        {live.map((r) => (
          <RoomCard key={r.code} room={r} now={now} />
        ))}
      </div>
      {idle.length ? (
        <>
          <h3 className="muted">empty rooms</h3>
          <div className="admin-grid">
            {idle.map((r) => (
              <RoomCard key={r.code} room={r} now={now} />
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}
