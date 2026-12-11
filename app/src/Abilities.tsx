import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Card, DUEL_MS, RANKS, rankLabel, rankName, rankOf, snapDeck, snapMatch, sortHand } from '../../shared/engine'
import type { ClientMsg, PendingView, SeenView, View } from '../../shared/room'
import { CardBack, CardFace } from './Card'
import { sfx } from './audio'
import { Button } from './ui'

type NameOf = (id: string | null | undefined, cap?: boolean) => string
type DuelView = Extract<PendingView, { kind: 'duel' }>

function useClock(running: boolean) {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    if (!running) {
      return
    }
    let raf = 0
    const loop = () => {
      setNow(performance.now())
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [running])
  return now
}

function Timer({ end }: { end: number }) {
  const [left] = useState(() => Math.max(0, end - performance.now()))
  return (
    <div className="ab-timer">
      <div className="ab-timer-fill" style={{ animationDuration: `${left}ms` }} />
    </div>
  )
}

function waitLine(p: PendingView, nameOf: NameOf): string {
  if (p.kind === 'dump') {
    return `${nameOf(p.by, true)} got away with jacks and is dumping a card`
  }
  if (p.kind === 'peek') {
    return `${nameOf(p.by, true)} is peeking at one of ${nameOf(p.of)}'s cards`
  }
  if (p.kind === 'force') {
    return `${nameOf(p.by, true)} is picking what ${nameOf(p.next)} has to lead`
  }
  return `${nameOf(p.by, true)} and ${nameOf(p.vs)} are in a snap duel`
}

export function AbilityLayer({ p, view, send, nameOf, at }: { p: PendingView; view: View; send: (m: ClientMsg) => void; nameOf: NameOf; at: number }) {
  const [end] = useState(() => at + p.left)
  if (p.kind === 'duel') {
    return <Duel p={p} you={view.you} send={send} nameOf={nameOf} at={at} />
  }
  if (p.by !== view.you) {
    return (
      <motion.div className="ab-wait panel" initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }}>
        <span>{waitLine(p, nameOf)}</span>
        <Timer end={end} />
      </motion.div>
    )
  }
  return (
    <motion.div className="modal-wrap ab-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="panel ab" initial={{ y: 40, scale: 0.92, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 26 }}>
        {p.kind === 'dump' ? <DumpPick hand={view.hand} send={send} /> : null}
        {p.kind === 'peek' ? <PeekPick slots={p.slots} of={nameOf(p.of)} send={send} /> : null}
        {p.kind === 'force' ? <ForcePick next={p.next === view.you ? 'you' : nameOf(p.next)} send={send} /> : null}
        <Timer end={end} />
        <div className="ab-foot muted">if the timer runs out it picks for you</div>
      </motion.div>
    </motion.div>
  )
}

function DumpPick({ hand, send }: { hand: Card[]; send: (m: ClientMsg) => void }) {
  const [sent, setSent] = useState(false)
  return (
    <>
      <div className="ab-title">jack bonus</div>
      <p className="ab-text">nobody called your jacks, so you get to dump one more card. it goes on the pile face up and nobody can call it.</p>
      <div className="ab-cards">
        {sortHand(hand).map((c) => (
          <button
            key={c}
            className="ab-card"
            disabled={sent}
            onClick={() => {
              setSent(true)
              sfx.card(0)
              send({ t: 'dump', card: c })
            }}
          >
            <div className="card">
              <CardFace card={c} />
            </div>
          </button>
        ))}
      </div>
    </>
  )
}

function PeekPick({ slots, of, send }: { slots: number; of: string; send: (m: ClientMsg) => void }) {
  const [sent, setSent] = useState(false)
  return (
    <>
      <div className="ab-title">king peek</div>
      <p className="ab-text">your kings were real. pick one of {of}'s cards to look at, only you will see it.</p>
      <div className="ab-cards">
        {Array.from({ length: slots }, (_, i) => (
          <button
            key={i}
            className="ab-card"
            disabled={sent}
            onClick={() => {
              setSent(true)
              sfx.flip()
              send({ t: 'peek', slot: i })
            }}
          >
            <div className="card">
              <CardBack />
            </div>
          </button>
        ))}
      </div>
    </>
  )
}

function ForcePick({ next, send }: { next: string; send: (m: ClientMsg) => void }) {
  const [sent, setSent] = useState(false)
  return (
    <>
      <div className="ab-title">queen pick</div>
      <p className="ab-text">you got caught, but you pick the rank {next} {next === 'you' ? 'have' : 'has'} to lead. they can't pass, so if they don't have it they have to lie.</p>
      <div className="ranks ab-ranks">
        {RANKS.map((r) => (
          <button
            key={r}
            className="rank"
            disabled={sent}
            onClick={() => {
              setSent(true)
              sfx.select()
              send({ t: 'force', rank: r })
            }}
          >
            {rankLabel(r)}
          </button>
        ))}
      </div>
    </>
  )
}

const GRACE_MS = 160

function Duel({ p, you, send, nameOf, at }: { p: DuelView; you: string; send: (m: ClientMsg) => void; nameOf: NameOf; at: number }) {
  const deck = useMemo(() => snapDeck(p.seed), [p.seed])
  const [start] = useState(() => at + p.startIn)
  const mine = p.by === you || p.vs === you
  const taps = useRef<number[]>([])
  const [score, setScore] = useState(0)
  const [flash, setFlash] = useState<{ key: number; good: boolean } | null>(null)
  const [sent, setSent] = useState(p.done.includes(you))
  const now = useClock(true)
  const t = now - start
  const running = t >= 0 && t < DUEL_MS
  let idx = -1
  if (running) {
    for (let i = 0; i < deck.length && deck[i].at <= t; i++) {
      idx = i
    }
  }
  const shownIdx = useRef(-1)
  if (idx !== shownIdx.current) {
    shownIdx.current = idx
    if (idx >= 0) {
      sfx.flip()
    }
  }

  const hit = () => {
    if (!mine || sent || !running || idx < 0) {
      return
    }
    let i = idx
    if (!snapMatch(deck, i) && i > 0 && snapMatch(deck, i - 1) && t - deck[i].at < GRACE_MS) {
      i -= 1
    }
    if (taps.current.includes(i)) {
      return
    }
    taps.current.push(i)
    const good = snapMatch(deck, i)
    setScore((s) => s + (good ? 1 : -1))
    setFlash({ key: performance.now(), good })
    if (good) {
      sfx.select()
    } else {
      sfx.deselect()
    }
    navigator.vibrate?.(good ? 15 : [30, 20, 30])
  }
  const hitRef = useRef(hit)
  hitRef.current = hit

  useEffect(() => {
    if (!mine) {
      return
    }
    const on = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 's' || e.key === 'S') {
        e.preventDefault()
        e.stopImmediatePropagation()
        hitRef.current()
      }
    }
    addEventListener('keydown', on, true)
    return () => removeEventListener('keydown', on, true)
  }, [mine])

  useEffect(() => {
    if (mine && !sent && t >= DUEL_MS) {
      setSent(true)
      send({ t: 'snap', taps: taps.current })
    }
  }, [mine, sent, t, send])

  const other = p.by === you ? p.vs : p.by
  let stakes = ''
  if (p.by === you) {
    stakes = `win and ${nameOf(p.vs)} can't call your aces`
  } else if (p.vs === you) {
    stakes = `win and you see 2 of ${nameOf(p.by)}'s 4 cards`
  } else {
    stakes = `if ${nameOf(p.by)} wins, ${nameOf(p.vs)} can't call. if ${nameOf(p.vs)} wins, they see 2 of the cards`
  }
  const cur = idx >= 0 ? deck[idx].card : null
  const prev = idx > 0 ? deck[idx - 1].card : null
  const count = Math.ceil(-t / 1000)

  return (
    <motion.div className="duel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      <motion.div className="duel-title" initial={{ y: -30, scale: 1.6, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 16 }}>
        snap duel
        <span className="hi" lang="hi">मुकाबला</span>
      </motion.div>
      <div className="duel-vs">
        {nameOf(p.by, true)} vs {nameOf(p.vs)}
      </div>
      <div className="duel-stakes muted">{stakes}</div>
      <div className="duel-stage">
        {t < 0 ? (
          <AnimatePresence mode="popLayout">
            <motion.div key={count} className="duel-count" initial={{ scale: 2.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}>
              {count}
            </motion.div>
          </AnimatePresence>
        ) : running ? (
          <>
            <div className="duel-prev">{prev ? <div className="card"><CardFace card={prev} /></div> : null}</div>
            <AnimatePresence mode="popLayout">
              {cur ? (
                <motion.div key={idx} className="duel-cur" initial={{ x: 60, rotate: 10, opacity: 0 }} animate={{ x: 0, rotate: 0, opacity: 1 }} exit={{ x: -60, opacity: 0, transition: { duration: 0.08 } }} transition={{ type: 'spring', stiffness: 900, damping: 30 }}>
                  <div className="card">
                    <CardFace card={cur} />
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </>
        ) : (
          <div className="duel-wait">
            {mine ? `waiting for ${nameOf(other)}` : 'adding up the scores'}
            <span className="dots" />
          </div>
        )}
        <AnimatePresence>
          {flash ? (
            <motion.div key={flash.key} className={`duel-flash ${flash.good ? 'good' : 'bad'}`} initial={{ scale: 0.6, opacity: 1, y: 0 }} animate={{ scale: 1.4, opacity: 0, y: -40 }} transition={{ duration: 0.5 }} onAnimationComplete={() => setFlash(null)}>
              {flash.good ? '+1' : '-1'}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
      <div className="ab-timer duel-timer">
        <div className="ab-timer-fill static" style={{ width: `${running ? (1 - t / DUEL_MS) * 100 : t < 0 ? 100 : 0}%` }} />
      </div>
      {mine ? (
        <>
          <div className="duel-score">you {score >= 0 ? `+${score}` : score}</div>
          <div onPointerDown={(e) => {
            e.preventDefault()
            hit()
          }}>
            <Button color="red" big disabled={!running || sent} hint="space" className="snap-btn">
              snap
            </Button>
          </div>
          <div className="duel-how muted">hit snap when a card has the same rank as the one before it. a wrong snap costs you a point.</div>
        </>
      ) : (
        <div className="duel-how muted">watching</div>
      )}
    </motion.div>
  )
}

export function SeenCards({ seen, nameOf, onDone }: { seen: SeenView; nameOf: NameOf; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 4500)
    return () => clearTimeout(t)
  }, [onDone])
  const of = nameOf(seen.of)
  return (
    <motion.div className="modal-wrap ab-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onDone}>
      <motion.div className="panel ab seen" initial={{ y: 40, scale: 0.92, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 26 }}>
        <div className="ab-title">only you can see this</div>
        <div className="ab-cards seen-cards">
          {seen.cards.map((c, i) => (
            <motion.div key={c} className="flip" initial={{ rotateY: 180, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: 0.15 + i * 0.2, duration: 0.4 }}>
              <div className="card">
                <CardFace card={c} />
              </div>
            </motion.div>
          ))}
        </div>
        <p className="ab-text">
          {seen.from === 'hand' ? `${of} ${of === 'you' ? 'have' : 'has'} ${/^[aeiou]/.test(rankName(rankOf(seen.cards[0]), 1)) ? 'an' : 'a'} ${rankName(rankOf(seen.cards[0]), 1)}` : `2 of the 4 cards ${of} called aces`}
        </p>
      </motion.div>
    </motion.div>
  )
}
