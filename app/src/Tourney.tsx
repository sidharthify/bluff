import { motion } from 'motion/react'
import type { ClientMsg, View } from '../../shared/room'
import { DEFAULT_TOURNEY_ROUNDS, MAX_TOURNEY_ROUNDS, MIN_TOURNEY_ROUNDS } from '../../shared/tourney'
import { Button, MODAL_SPRING, placeName, SEAT_COLORS, useEscape } from './ui'

export function TourneySetup({ view, send, isHost }: { view: View; send: (m: ClientMsg) => void; isHost: boolean }) {
  const on = view.tourneyRounds > 0
  const rounds = on ? view.tourneyRounds : DEFAULT_TOURNEY_ROUNDS
  return (
    <div className="mode">
      <div className="mode-row">
        <div className="mode-pick" role="radiogroup" aria-label="mode">
          <button role="radio" aria-checked={!on} className={!on ? 'on' : ''} disabled={!isHost} onClick={() => on && send({ t: 'tourney', rounds: 0 })}>
            one game
          </button>
          <button role="radio" aria-checked={on} className={on ? 'on' : ''} disabled={!isHost} onClick={() => !on && send({ t: 'tourney', rounds })}>
            tournament
          </button>
        </div>
        {on ? (
          <div className="stepper" aria-label="games in the tournament">
            <button className="toggle" disabled={!isHost || rounds <= MIN_TOURNEY_ROUNDS} onClick={() => send({ t: 'tourney', rounds: rounds - 1 })} aria-label="fewer games">
              -
            </button>
            <span className="stepper-n">{rounds}</span>
            <span className="stepper-label">games</span>
            <button className="toggle" disabled={!isHost || rounds >= MAX_TOURNEY_ROUNDS} onClick={() => send({ t: 'tourney', rounds: rounds + 1 })} aria-label="more games">
              +
            </button>
          </div>
        ) : null}
      </div>
      <p className="mode-hint">{on ? 'points for every finish and a champion at the end, needs 3 players' : 'one game at a time, deal again whenever'}</p>
    </div>
  )
}

function colorOf(view: View, id: string): string {
  const i = view.seats.findIndex((s) => s.id === id)
  return SEAT_COLORS[Math.max(0, i) % SEAT_COLORS.length]
}

function badge(place: number | null, size: number): string {
  if (place === null) {
    return '-'
  }
  return place === size ? 'L' : String(place)
}

export function TourneyTable({ view }: { view: View }) {
  const t = view.tourney
  if (!t) {
    return null
  }
  const last = t.played - 1
  return (
    <div className="tourney-table">
      <div className="tourney-head">
        <span className="chip gold">{t.done ? 'final standings' : `game ${t.played} of ${t.rounds}`}</span>
      </div>
      <ol>
        {t.standings.map((s, i) => {
          const place = s.places[last]
          const got = place === null || place === undefined ? 0 : s.sizes[last] - place
          return (
            <li key={s.id}>
              <span className="tourney-rank">{i + 1}</span>
              <span className="dot" style={{ background: colorOf(view, s.id) }} />
              <span className="seat-name">{s.id === view.you ? 'you' : s.name}</span>
              {got > 0 ? <span className="tourney-gain">+{got}</span> : null}
              <span className="tourney-points">{s.points}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function TourneyResults({ view, onClose }: { view: View; onClose: () => void }) {
  useEscape(true, onClose)
  const t = view.tourney
  if (!t) {
    return null
  }
  const champ = t.standings[0]
  const won = champ && champ.id === view.you
  return (
    <motion.div className="modal-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        className="panel modal tourney-results"
        role="dialog"
        aria-label="tournament results"
        onClick={(e) => e.stopPropagation()}
        initial={{ y: 60, opacity: 0, scale: 0.96 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={MODAL_SPRING}
      >
        <div className="tourney-kicker">{t.played < t.rounds ? `ended after ${t.played} of ${t.rounds} games` : `${t.rounds} games`}</div>
        <motion.div className="over-title" initial={{ scale: 1.8, rotate: -4, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.25 }}>
          {champ ? (won ? 'you win it all' : `${champ.name} wins it all`) : 'tournament over'}
          <span className="hi" lang="hi">चैंपियन</span>
        </motion.div>
        <ol className="tourney-final">
          {t.standings.map((s, i) => {
            const v = t.verdicts[s.id]
            return (
              <motion.li
                key={s.id}
                className={i === 0 ? 'champ' : ''}
                initial={{ y: 14, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 600, damping: 30, delay: 0.45 + i * 0.08 }}
              >
                <div className="tourney-row">
                  <span className="tourney-rank">{placeName(i + 1)}</span>
                  <span className="dot" style={{ background: colorOf(view, s.id) }} />
                  <span className="seat-name">{s.id === view.you ? 'you' : s.name}</span>
                  <span className="tourney-places" aria-label="place in each game">
                    {s.places.map((p, k) => (
                      <span key={k} className={`tp${p === 1 ? ' first' : ''}${p !== null && p === s.sizes[k] ? ' last' : ''}${p === null ? ' miss' : ''}`}>
                        {badge(p, s.sizes[k])}
                      </span>
                    ))}
                  </span>
                  <span className="tourney-points">{s.points}</span>
                </div>
                {v ? (
                  <motion.div
                    className="verdict"
                    initial={{ scale: 1.3, opacity: 0, rotate: -2 }}
                    animate={{ scale: 1, opacity: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 600, damping: 16, delay: 0.9 + i * 0.15 }}
                  >
                    <span className="verdict-title">{v.title}</span>
                    <span className="verdict-line">{v.line}</span>
                  </motion.div>
                ) : null}
              </motion.li>
            )
          })}
        </ol>
        <div className="over-actions">
          <Button color="blue" onClick={onClose}>
            done
          </Button>
        </div>
      </motion.div>
    </motion.div>
  )
}
