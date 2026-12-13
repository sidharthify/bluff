import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Card, RANKS, rankLabel, rankName, rankOf, sortHand } from '../../shared/engine'
import type { ClientMsg, PendingView, SeenView, View } from '../../shared/room'
import { CardBack, CardFace } from './Card'
import { sfx } from './audio'
import { Button } from './ui'

type NameOf = (id: string | null | undefined, cap?: boolean) => string
type DuelView = Extract<PendingView, { kind: 'duel' }>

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
  if (p.kind === 'give') {
    return `${nameOf(p.by, true)} is picking ${p.count} cards to hand ${nameOf(p.to)}`
  }
  return `${nameOf(p.by, true)} and ${nameOf(p.vs)} are in an ace duel`
}

export function AbilityLayer({ p, view, send, nameOf, at }: { p: PendingView; view: View; send: (m: ClientMsg) => void; nameOf: NameOf; at: number }) {
  const [end] = useState(() => at + p.left)
  if (p.kind === 'duel') {
    return <Duel p={p} view={view} send={send} nameOf={nameOf} at={at} />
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
        {p.kind === 'give' ? <GivePick hand={view.hand} count={p.count} to={p.to === view.you ? 'you' : nameOf(p.to)} send={send} /> : null}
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

function GivePick({ hand, count, to, send }: { hand: Card[]; count: number; to: string; send: (m: ClientMsg) => void }) {
  const [picked, setPicked] = useState<Card[]>([])
  const [sent, setSent] = useState(false)
  const toggle = (c: Card) => {
    if (picked.includes(c)) {
      sfx.deselect()
      setPicked(picked.filter((x) => x !== c))
      return
    }
    if (picked.length >= count) {
      return
    }
    sfx.select()
    setPicked([...picked, c])
  }
  return (
    <>
      <div className="ab-title">odd +{count}</div>
      <p className="ab-text">your play was real, so {to} {to === 'you' ? 'take' : 'takes'} {count} more. you pick which {count} of your cards they get.</p>
      <div className="ab-cards">
        {sortHand(hand).map((c) => (
          <button key={c} className={`ab-card${picked.includes(c) ? ' on' : ''}`} disabled={sent} onClick={() => toggle(c)}>
            <div className="card">
              <CardFace card={c} />
            </div>
          </button>
        ))}
      </div>
      <Button
        color="blue"
        disabled={sent || picked.length !== count}
        onClick={() => {
          setSent(true)
          sfx.card(0)
          send({ t: 'give', cards: picked })
        }}
      >
        hand over
      </Button>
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

function Duel({ p, view, send, nameOf, at }: { p: DuelView; view: View; send: (m: ClientMsg) => void; nameOf: NameOf; at: number }) {
  const [end] = useState(() => at + p.left)
  const you = view.you
  const mine = p.by === you || p.vs === you
  const [picked, setPicked] = useState<Card[]>([])
  const [sent, setSent] = useState(p.done.includes(you))
  const other = p.by === you ? p.vs : p.by
  const judge = p.judge === you ? 'your' : `${nameOf(p.judge)}'s`
  let stakes = ''
  if (p.by === you) {
    stakes = `win and ${nameOf(p.vs)} can't call your aces. lose and one of them burns and you take the rest back`
  } else if (p.vs === you) {
    stakes = `win and one of ${nameOf(p.by)}'s aces burns and they take the rest back. lose and you can't call them`
  } else {
    stakes = `if ${nameOf(p.by)} wins, ${nameOf(p.vs)} can't call. if ${nameOf(p.vs)} wins, one ace burns`
  }
  const toggle = (c: Card) => {
    if (picked.includes(c)) {
      sfx.deselect()
      setPicked(picked.filter((x) => x !== c))
      return
    }
    if (picked.length >= 2) {
      return
    }
    sfx.select()
    setPicked([...picked, c])
  }

  return (
    <motion.div className="duel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
      <motion.div className="duel-title" initial={{ y: -30, scale: 1.6, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 16 }}>
        ace duel
        <span className="hi" lang="hi">मुकाबला</span>
      </motion.div>
      <div className="duel-vs">
        {nameOf(p.by, true)} vs {nameOf(p.vs)}
      </div>
      <div className="duel-stakes muted">{stakes}</div>
      {mine && !sent ? (
        <>
          <div className="ab-cards duel-hand">
            {sortHand(view.hand).map((c) => (
              <button key={c} className={`ab-card${picked.includes(c) ? ' on' : ''}`} onClick={() => toggle(c)}>
                <div className="card">
                  <CardFace card={c} />
                </div>
              </button>
            ))}
          </div>
          <Button
            color="red"
            big
            disabled={picked.length !== 2}
            onClick={() => {
              setSent(true)
              sfx.card(0)
              send({ t: 'wager', cards: picked })
            }}
          >
            put down
          </Button>
          <div className="duel-how muted">put down 2 cards. whoever's ranks {judge} hand has more of wins. nobody sees what you picked.</div>
        </>
      ) : (
        <div className="duel-wait">
          {mine ? `waiting for ${nameOf(other)}` : `checking ${judge} hand`}
          <span className="dots" />
        </div>
      )}
      <div className="duel-timer">
        <Timer end={end} />
      </div>
      {mine ? null : <div className="duel-how muted">watching</div>}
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
          {`${of} ${of === 'you' ? 'have' : 'has'} ${/^[aeiou]/.test(rankName(rankOf(seen.cards[0]), 1)) ? 'an' : 'a'} ${rankName(rankOf(seen.cards[0]), 1)}`}
        </p>
      </motion.div>
    </motion.div>
  )
}
