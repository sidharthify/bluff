import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Card, countsAs, OPENER, Play, rankLabel, rankName, rankOf, Replay, ReplayStep, replaySteps, Rules, suitOf } from '../../shared/engine'
import { Pip, SUIT_COLOR } from './Card'
import { placeName, SEAT_COLORS } from './ui'

export function MiniCard({ card, bad }: { card: Card; bad?: boolean }) {
  const s = suitOf(card)
  return (
    <span className={`mini-card${bad ? ' bad' : ''}`} style={{ color: SUIT_COLOR[s] }}>
      <span>{rankLabel(rankOf(card))}</span>
      <Pip suit={s} size={9} />
    </span>
  )
}

export function isLie(play: Pick<Play, 'opener' | 'claim'>, card: Card, rules: Rules) {
  if (play.opener && card === OPENER) {
    return false
  }
  return !countsAs(card, play.claim, rules)
}

type Shown = ReplayStep & { rules: Rules; you: string }

function describe(step: Shown, nameOf: (id: string) => string): string[] {
  const out: string[] = []
  for (const e of step.events) {
    if (e.type === 'start') {
      out.push(`cards dealt, ${nameOf(e.starter)} has the ace of spades`)
    } else if (e.type === 'play') {
      const last = step.pile[step.pile.length - 1]
      out.push(`${nameOf(e.by)} put down ${e.count} as ${rankName(e.claim, e.count)}`)
      if (last && last.by === e.by) {
        const lies = last.cards.filter((c) => isLie(last, c, step.rules)).length
        out.push(lies ? `that's a lie, ${lies} of them ${lies === 1 ? "isn't" : "aren't"} ${rankName(e.claim, 2)}` : 'all true')
      }
    } else if (e.type === 'pass') {
      if (!step.events.some((x) => x.type === 'skip')) {
        out.push(`${nameOf(e.by)} passed`)
      }
    } else if (e.type === 'skip') {
      out.push(`${nameOf(e.by)} got skipped`)
    } else if (e.type === 'call') {
      out.push(`${nameOf(e.caller)} called bluff on ${nameOf(e.target)}`)
      out.push(`${e.bluff ? 'caught' : 'it was true'}, ${nameOf(e.loser)} took ${e.taken + e.given} ${e.taken + e.given === 1 ? 'card' : 'cards'}`)
    } else if (e.type === 'clear') {
      out.push(`pile thrown away, ${nameOf(e.next)} leads`)
    } else if (e.type === 'out') {
      out.push(`${nameOf(e.by)} ${e.by === step.you ? 'are' : 'is'} out, ${placeName(e.place)}`)
    } else if (e.type === 'over') {
      out.push(`${nameOf(e.loser)} ${e.loser === step.you ? 'are' : 'is'} last`)
    } else if (e.type === 'dump') {
      out.push(`${nameOf(e.by)} threw out ${rankName(rankOf(e.card), 1)} for their jacks`)
    } else if (e.type === 'peek') {
      out.push(`${nameOf(e.by)} peeked at one of ${nameOf(e.of)}'s cards`)
    } else if (e.type === 'give') {
      out.push(`${nameOf(e.by)} picked ${e.count} cards for ${nameOf(e.to)}`)
    } else if (e.type === 'force') {
      out.push(`${nameOf(e.by)} made ${nameOf(e.next)} lead ${rankName(e.rank, 2)}`)
    } else if (e.type === 'duel') {
      out.push(`${nameOf(e.by)} called 4 aces, duel with ${nameOf(e.vs)} judged by ${nameOf(e.judge)}'s hand`)
    } else if (e.type === 'split') {
      out.push(`${nameOf(e.by)} and ${nameOf(e.vs)} took 2 of the aces each`)
    } else if (e.type === 'burn') {
      out.push(`one ace burned, ${nameOf(e.loser)} picked up ${e.taken + e.given}`)
    } else if (e.type === 'duelEnd') {
      out.push(e.winner ? `${nameOf(e.winner)} won the duel` : 'duel tied')
    }
  }
  return out
}

function actorOf(step: Shown, players: Replay['players']): string | null {
  const a = step.action
  if (!a) {
    return null
  }
  if (a.t === 'skip') {
    const e = step.events.find((x) => x.type === 'skip')
    return e && e.type === 'skip' ? e.by : null
  }
  if (a.t === 'auto') {
    return null
  }
  if (players.some((p) => p.id === a.id)) {
    return a.id
  }
  return null
}

export function ReplayViewer({ replay, you, onClose }: { replay: Replay; you: string; onClose: () => void }) {
  const steps = useMemo(() => replaySteps(replay).map((s) => ({ ...s, rules: replay.rules, you })), [replay, you])
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const end = steps.length - 1
  const step = steps[Math.min(i, end)]
  const nameOf = (id: string) => {
    if (id === you) {
      return 'you'
    }
    const p = replay.players.find((x) => x.id === id)
    return p ? p.name : 'someone'
  }
  const actor = actorOf(step, replay.players)
  const lines = describe(step, nameOf)

  useEffect(() => {
    if (!playing) {
      return
    }
    if (i >= end) {
      setPlaying(false)
      return
    }
    const t = setTimeout(() => setI((n) => Math.min(end, n + 1)), 1100)
    return () => clearTimeout(t)
  }, [playing, i, end])

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setPlaying(false)
        setI((n) => Math.min(end, n + 1))
      } else if (e.key === 'ArrowLeft') {
        setPlaying(false)
        setI((n) => Math.max(0, n - 1))
      } else if (e.key === ' ') {
        setPlaying((p) => !p)
      } else if (e.key === 'Escape') {
        onClose()
      } else {
        return
      }
      e.preventDefault()
      e.stopPropagation()
    }
    addEventListener('keydown', on, true)
    return () => removeEventListener('keydown', on, true)
  }, [end, onClose])

  const go = (n: number) => {
    setPlaying(false)
    setI(Math.max(0, Math.min(end, n)))
  }

  return (
    <motion.div className="modal-wrap replay-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="panel replay" role="dialog" aria-label="replay" initial={{ y: 40, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 32 }}>
        <div className="replay-head">
          <h2>replay</h2>
          <span className="muted">
            move {i} of {end}
          </span>
          <button className="toggle" onClick={onClose}>
            close
          </button>
        </div>
        <div className="replay-say">
          {lines.map((l, k) => (
            <div key={`${i}-${k}`} className={k === 0 ? '' : 'muted'}>
              {l}
            </div>
          ))}
        </div>
        <div className="replay-body">
          <div className="replay-hands">
            {replay.players.map((p, k) => {
              const hand = step.hands[k]
              if (!hand) {
                return null
              }
              const place = step.finished.indexOf(p.id) + 1
              const turn = replay.players[step.turn]?.id === p.id
              return (
                <div key={p.id} className={`replay-seat${actor === p.id ? ' acting' : ''}${turn ? ' turn' : ''}`}>
                  <div className="replay-seat-head">
                    <span className="dot" style={{ background: SEAT_COLORS[k % SEAT_COLORS.length] }} />
                    <span className="seat-name">{p.id === you ? 'you' : p.name}</span>
                    {place ? <span className="chip gold">{placeName(place)}</span> : null}
                    <span className="muted replay-count">{hand.length}</span>
                  </div>
                  <div className="mini-row">
                    {hand.map((c) => (
                      <MiniCard key={c} card={c} />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="replay-pile">
            <div className="label">
              pile{step.rank ? `, ${rankName(step.rank, 2)}` : ''}
              {step.discarded ? `, ${step.discarded} thrown away so far` : ''}
            </div>
            {step.pile.length === 0 ? <div className="muted">empty</div> : null}
            {step.pile.map((p, k) => (
              <div key={k} className={`replay-play${k === step.pile.length - 1 ? ' last' : ''}`}>
                <div className="replay-play-who">
                  {nameOf(p.by)} said {p.cards.length} {rankName(p.claim, p.cards.length)}
                </div>
                <div className="mini-row">
                  {p.cards.map((c) => (
                    <MiniCard key={c} card={c} bad={isLie(p, c, replay.rules)} />
                  ))}
                  {(p.shown ?? []).map((c) => (
                    <MiniCard key={c} card={c} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="replay-controls">
          <button className="toggle" onClick={() => go(0)}>
            start
          </button>
          <button className="toggle" onClick={() => go(i - 1)}>
            back
          </button>
          <button className="toggle on" onClick={() => setPlaying((p) => !p)}>
            {playing ? 'pause' : 'play'}
          </button>
          <button className="toggle" onClick={() => go(i + 1)}>
            next
          </button>
          <button className="toggle" onClick={() => go(end)}>
            end
          </button>
          <input
            className="replay-scrub"
            type="range"
            aria-label="move"
            min={0}
            max={end}
            value={i}
            onChange={(e) => go(Number(e.target.value))}
            style={{ '--fill': `${end ? (i / end) * 100 : 0}%` } as React.CSSProperties}
          />
        </div>
      </motion.div>
    </motion.div>
  )
}
