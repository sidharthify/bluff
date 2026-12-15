import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useAnimate, useMotionValue, useSpring, useTransform, useVelocity } from 'motion/react'
import { Card, Charm, countsAs, GameEvent, heatOf, MAX_PLAY, OPENER, PARCEL_MAX, TURN_MS, Rank, RANKS, rankLabel, rankName, rankOf, rankValue, Rules, Suit, suitOf } from '../../shared/engine'
import type { SeenView, View } from '../../shared/room'
import { verdictsOf } from '../../shared/awards'
import { noticeText, type RoomConn } from './net'
import { getSettings } from './settings'
import { CardBack, CardFace, CardVariant } from './Card'
import { AbilityLayer, SeenCards } from './Abilities'
import { sfx } from './audio'
import { kickBackground, setHeat } from './Background'
import { downloadGame } from './download'
import { TourneyResults, TourneyTable } from './Tourney'
import { ReplayViewer } from './Replay'
import { PixelFire, StreakBurst } from './Streak'
import { AudioControls, Button, Help, Pips, placeName, SEAT_COLORS, SettingsButton, useCompact } from './ui'
import { characterOf } from '../../shared/cast'
import { CLASS_INFO, ClassSlot, Mode, modeHint, RankRow, Sigil } from './Classes'
import { CHARM_INFO, CHARM_MODES, CharmDock, OMEN_INFO, OmenTag } from './twists'

type Room = RoomConn
type CallEvent = Extract<GameEvent, { type: 'call' }>
type EventHandlers = { [K in GameEvent['type']]?: (e: Extract<GameEvent, { type: K }>) => void }
type Point = { x: number; y: number }

interface Banner {
  key: number
  big: string
  small?: string
  tone?: 'gold' | 'red' | 'green' | 'plain'
}

type LogKind = 'streak' | 'play' | 'pass' | 'skip' | 'caught' | 'wrong' | 'extra' | 'out' | 'last' | 'clear' | 'start' | 'note'

interface LogLine {
  key: number
  kind: LogKind
  who?: string
  text: string
  badge?: string
}

interface Bubble {
  key: number
  id: string
  text: string
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function rand3(a: number, b: number, c: number): number {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453
  return s - Math.floor(s)
}

function centerOf(el: Element | null | undefined): Point | null {
  if (!el) {
    return null
  }
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

function plural(r: Rank) {
  return rankName(r, 2)
}

function countWords(n: number, r: Rank) {
  return `${n} ${rankName(r, n)}`
}

export function Table({ room, onLeave }: { room: Room; onLeave: () => void }) {
  const { frames, tick, send, status } = room
  const cursor = useRef(frames.current.length)
  const busy = useRef(false)
  const [view, setView] = useState<View>(() => frames.current[frames.current.length - 1].view)
  const [reveal, setReveal] = useState<{ key: number; ev: CallEvent } | null>(null)
  const [watching, setWatching] = useState(false)
  const [results, setResults] = useState(false)
  const shownFor = useRef('')
  const [banner, setBanner] = useState<Banner | null>(null)
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  const [log, setLog] = useState<LogLine[]>([])
  const [epoch, setEpoch] = useState(0)
  const streaks = useRef(new Map<string, number>())
  const stampStreak = useRef<{ level: number; lost: number } | null>(null)
  const [myStreak, setMyStreak] = useState(0)
  const [burst, setBurst] = useState<{ key: number; level: number; lost: boolean } | null>(null)
  const [scope, animateEl] = useAnimate()
  const shakeIt = useCallback(() => {
    if (scope.current && getSettings().shake) {
      animateEl(scope.current, { x: [0, -14, 12, -8, 6, -3, 0], rotate: [0, -0.6, 0.5, -0.3, 0] }, { duration: 0.5 })
    }
  }, [animateEl, scope])
  const [windowEnd, setWindowEnd] = useState(0)
  const [turnEnd, setTurnEnd] = useState(0)
  const [, rerender] = useState(0)
  const [selected, setSelected] = useState<Card[]>([])
  const [menuOpen, setMenuOpen] = useState(false)
  const [claim, setClaim] = useState<Rank | null>(null)
  const exitTarget = useRef<Point>({ x: 0, y: -400 })
  const pileRef = useRef<HTMLDivElement>(null)
  const handRef = useRef<HTMLDivElement>(null)
  const goneRef = useRef<HTMLDivElement>(null)
  const seatRefs = useRef(new Map<string, HTMLDivElement>())
  const keyN = useRef(0)
  const viewRef = useRef(view)
  viewRef.current = view
  const frameAt = useRef(performance.now())
  const seenCount = useRef(view.seen?.length ?? 0)
  const [seenShow, setSeenShow] = useState<SeenView | null>(null)

  const nameOf = useCallback(
    (id: string | null | undefined, cap = false) => {
      const v = viewRef.current
      if (id === v.you) {
        return cap ? 'You' : 'you'
      }
      const s = v.seats.find((x) => x.id === id)
      return s ? s.name : 'someone'
    },
    [],
  )

  const originOf = useCallback((id: string): Point => {
    const pile = centerOf(pileRef.current)
    let el: Element | null | undefined = seatRefs.current.get(id)
    if (id === viewRef.current.you) {
      el = handRef.current
    }
    const c = centerOf(el)
    if (!pile || !c) {
      return { x: 0, y: -300 }
    }
    return { x: c.x - pile.x, y: c.y - pile.y }
  }, [])

  const pushLog = (line: Omit<LogLine, 'key'>) => {
    keyN.current += 1
    const key = keyN.current
    setLog((l) => [{ ...line, key }, ...l].slice(0, 8))
  }

  const showBanner = (b: Omit<Banner, 'key'>) => {
    keyN.current += 1
    setBanner({ ...b, key: keyN.current })
  }

  const [fired, setFired] = useState<Record<string, number>>({})
  const fire = (id: string, word: string) => {
    keyN.current += 1
    const key = keyN.current
    setFired((m) => ({ ...m, [id]: key }))
    bubble(id, word)
  }

  const bubble = (id: string, text: string) => {
    keyN.current += 1
    const key = keyN.current
    setBubbles((b) => [...b.filter((x) => x.id !== id), { key, id, text }])
    setTimeout(() => setBubbles((b) => b.filter((x) => x.key !== key)), 1500)
  }

  useEffect(() => {
    if (!banner) {
      return
    }
    const t = setTimeout(() => setBanner((b) => (b && b.key === banner.key ? null : b)), 1700)
    return () => clearTimeout(t)
  }, [banner])

  const apply = useCallback(async (f: (typeof frames.current)[number]) => {
    const prev = viewRef.current
    for (const n of f.notices) {
      if ((n.type === 'joined' || n.type === 'back') && n.id === f.view.you) {
        continue
      }
      pushLog({ kind: 'note', text: noticeText(n, f.view.you) })
    }
    const call = f.events.find((e): e is CallEvent => e.type === 'call')
    const run = (table: EventHandlers) => {
      for (const e of f.events) {
        const h = table[e.type] as ((e: GameEvent) => void) | undefined
        h?.(e)
      }
    }
    const you = f.view.you
    const who = (id: string) => (id === you ? 'you' : nameOf(id))
    const classOn: EventHandlers = {
      transmute: (e) => {
        sfx.flip()
        fire(e.by, CLASS_INFO.alchemist.word)
        pushLog({ kind: 'note', who: e.by, text: 'turned a card into something else', badge: 'alchemist' })
      },
      jam: (e) => {
        sfx.caught()
        kickBackground(1.2)
        fire(e.by, CLASS_INFO.jammer.word)
        streaks.current.set(e.by, 0)
        if (e.by === you) {
          setMyStreak(0)
        }
        showBanner({ big: e.target === you ? "you're jammed" : `${nameOf(e.target)} is jammed`, small: `${e.turns} turns, by ${who(e.by)}`, tone: 'red' })
        pushLog({ kind: 'note', who: e.by, text: `jammed ${who(e.target)}`, badge: `${e.turns} turns` })
      },
      jammed: (e) => {
        sfx.pass()
        bubble(e.by, 'jammed')
        pushLog({ kind: 'skip', who: e.by, text: e.by === you ? 'are jammed' : 'is jammed', badge: e.left ? `${e.left} more` : 'last one' })
      },
      parcel: (e) => {
        sfx.card(0)
        fire(e.by, CLASS_INFO.smuggler.word)
        pushLog({ kind: 'play', who: e.by, text: `slipped ${who(e.to)} a parcel`, badge: countWords(e.count, e.claim) })
      },
      customs: (e) => {
        if (e.right) {
          sfx.legit()
        } else {
          sfx.caught()
        }
        const verdict = e.right ? `back to ${who(e.from)}` : 'gone for good'
        showBanner({ big: e.right ? 'पास' : 'ज़ब्त', small: `it was ${e.truth ? 'true' : 'a lie'}, ${verdict}`, tone: e.right ? 'green' : 'red' })
        pushLog({ kind: e.right ? 'caught' : 'wrong', who: e.by, text: `${e.inspect ? 'inspected' : 'let through'} ${e.from === you ? 'your' : `${nameOf(e.from)}'s`} parcel`, badge: verdict })
      },
      spy: (e) => {
        sfx.select()
        fire(e.by, CLASS_INFO.spy.word)
        pushLog({ kind: 'note', who: e.by, text: 'marked a spy', badge: 'spy' })
      },
      charm: (e) => {
        sfx.card(0)
        fire(e.by, CHARM_INFO[e.charm].hi)
        pushLog({ kind: 'note', who: e.by, text: e.target ? `used ${e.charm} on ${who(e.target)}` : `used ${e.charm}`, badge: 'charm' })
      },
    }
    if (call) {
      sfx.call()
      const before = streaks.current.get(call.caller) ?? 0
      const after = call.bluff ? before + 1 : 0
      streaks.current.set(call.caller, after)
      stampStreak.current = call.caller === f.view.you ? { level: after, lost: call.bluff ? 0 : before } : null
      kickBackground(1)
      keyN.current += 1
      setReveal({ key: keyN.current, ev: call })
      await sleep(900 + call.cards.length * 420 + 1300)
      exitTarget.current = originOf(call.loser)
      setReveal(null)
      frameAt.current = f.at
      setView(f.view)
      setEpoch((e) => e + 1)
      sfx.sweep()
      const loser = nameOf(call.loser, true)
      showBanner({
        big: call.loser === prev.you ? `you +${call.taken + call.given}` : `${loser} +${call.taken + call.given}`,
        small: call.next === prev.you ? 'you lead' : `${nameOf(call.next)} leads`,
        tone: 'plain',
      })
      if (call.bluff) {
        pushLog({ kind: 'caught', who: call.caller, text: `caught ${nameOf(call.target)} bluffing`, badge: `${nameOf(call.target)} +${call.taken}` })
      } else {
        pushLog({ kind: 'wrong', who: call.caller, text: 'called bluff wrong', badge: `+${call.taken}` })
      }
      if (call.charmed) {
        pushLog({ kind: 'note', who: call.caller, text: call.caller === you ? 'earn a charm' : 'earns a charm', badge: 'charm' })
      }
      if (call.caller === f.view.you) {
        setMyStreak(after)
      }
      if (after >= 2) {
        pushLog({ kind: 'streak', who: call.caller, text: call.caller === f.view.you ? 'are on fire' : 'is on fire', badge: `${after} caught in a row` })
      } else if (!call.bluff && before >= 2) {
        pushLog({ kind: 'note', text: `${call.caller === f.view.you ? 'your' : `${nameOf(call.caller)}'s`} streak of ${before} burned out` })
      }
      if (call.given > 0) {
        const parts = []
        if (call.heat > 0) {
          parts.push(`heat ${call.heat}`)
        }
        if (call.odd > 0) {
          parts.push(`odd +${call.odd}`)
        }
        pushLog({ kind: 'extra', who: call.loser, text: `${call.loser === prev.you ? 'get' : 'gets'} ${call.given} more from ${nameOf(call.loser === call.caller ? call.target : call.caller)}`, badge: parts.join(', ') })
      }
      run(classOn)
      for (const e of f.events) {
        if (e.type === 'out') {
          sfx.win()
          kickBackground(1.4)
          pushLog({ kind: 'out', who: e.by, text: e.by === prev.you ? 'are out' : 'is out', badge: placeName(e.place) })
        }
      }
      await sleep(450)
    } else {
      const on: EventHandlers = {
        ...classOn,
        start: (e) => {
          streaks.current.clear()
          setMyStreak(0)
          setEpoch((x) => x + 1)
          sfx.card(0)
          sfx.card(1)
          sfx.card(2)
          showBanner({ big: 'ace of spades', small: e.starter === f.view.you ? 'you start' : `${nameOf(e.starter)} starts`, tone: 'gold' })
          pushLog({ kind: 'start', who: e.starter, text: e.starter === f.view.you ? 'start the new game' : 'starts the new game' })
        },
        play: (e) => {
          for (let i = 0; i < e.count; i++) {
            sfx.card(i)
          }
          if (e.fresh && !e.opener) {
            showBanner({ big: plural(e.claim), small: e.by === f.view.you ? 'you picked' : `${nameOf(e.by)} picked`, tone: 'gold' })
          }
          pushLog({ kind: 'play', who: e.by, text: 'played', badge: countWords(e.count, e.claim) })
        },
        timeout: (e) => {
          bubble(e.by, 'too slow')
          pushLog({ kind: 'skip', who: e.by, text: 'ran out of time' })
          if (e.by === f.view.you) {
            showBanner({ big: 'too slow', small: f.events.some((x) => x.type === 'pass') ? 'you passed' : 'played a card for you', tone: 'plain' })
            navigator.vibrate?.([60, 40, 60])
          }
        },
        skip: (e) => {
          sfx.pass()
          bubble(e.by, 'skipped')
          pushLog({ kind: 'skip', who: e.by, text: 'got skipped' })
        },
        pass: (e) => {
          if (!f.events.some((x) => x.type === 'skip')) {
            sfx.pass()
            bubble(e.by, 'pass')
            pushLog({ kind: 'pass', who: e.by, text: 'passed' })
          }
        },
        clear: (e) => {
          const gone = centerOf(goneRef.current)
          const pile = centerOf(pileRef.current)
          exitTarget.current = gone && pile ? { x: gone.x - pile.x, y: gone.y - pile.y } : { x: -600, y: 0 }
          setEpoch((x) => x + 1)
          sfx.sweep()
          if (!f.events.some((x) => x.type === 'out')) {
            showBanner({ big: 'pile cleared', small: e.next === f.view.you ? 'you lead' : `${nameOf(e.next)} leads`, tone: 'plain' })
          }
          pushLog({ kind: 'clear', text: `everyone passed, ${e.count} ${e.count === 1 ? 'card' : 'cards'} thrown out` })
        },
        out: (e) => {
          sfx.win()
          kickBackground(1.4)
          showBanner({ big: e.by === f.view.you ? "you're out" : `${nameOf(e.by)} is out`, small: placeName(e.place), tone: 'gold' })
          pushLog({ kind: 'out', who: e.by, text: e.by === f.view.you ? 'are out' : 'is out', badge: placeName(e.place) })
        },
        over: (e) => {
          pushLog({ kind: 'last', who: e.loser, text: e.loser === f.view.you ? 'are last' : 'is last' })
        },
        dump: (e) => {
          sfx.card(0)
          pushLog({ kind: 'extra', who: e.by, text: 'threw a card out', badge: `jacks, ${rankName(rankOf(e.card), 1)}` })
        },
        peek: (e) => {
          const of = e.of === f.view.you ? 'your' : `${nameOf(e.of)}'s`
          pushLog({ kind: 'note', who: e.by, text: `peeked at one of ${of} cards`, badge: 'kings' })
        },
        give: (e) => {
          sfx.card(0)
          pushLog({ kind: 'extra', who: e.to, text: `${e.to === f.view.you ? 'get' : 'gets'} ${e.count} more, picked by ${e.by === f.view.you ? 'you' : nameOf(e.by)}`, badge: `odd +${e.count}` })
        },
        force: (e) => {
          sfx.select()
          showBanner({ big: plural(e.rank), small: e.next === f.view.you ? `${nameOf(e.by)} says you lead with these` : `${nameOf(e.by, true)} picked for ${nameOf(e.next)}`, tone: 'gold' })
          pushLog({ kind: 'note', who: e.by, text: `made ${e.next === f.view.you ? 'you' : nameOf(e.next)} lead ${plural(e.rank)}`, badge: 'queens' })
        },
        quit: (e) => {
          sfx.pass()
          bubble(e.by, 'left')
          pushLog({ kind: 'skip', who: e.by, text: 'left the game', badge: e.count ? `${e.count} thrown out` : undefined })
        },
        deal: (e) => {
          sfx.card(0)
          sfx.card(1)
          showBanner({ big: e.by === f.view.you ? "you're in" : `${nameOf(e.by)} is in`, small: `dealt ${e.count} cards`, tone: 'gold' })
          pushLog({ kind: 'start', who: e.by, text: 'got dealt in', badge: `${e.count} cards` })
        },
        duel: (e) => {
          sfx.call()
          kickBackground(1.2)
          pushLog({ kind: 'note', who: e.by, text: `called 4 aces and started a duel with ${e.vs === f.view.you ? 'you' : nameOf(e.vs)}, judged by ${e.judge === f.view.you ? 'your' : `${nameOf(e.judge)}'s`} hand`, badge: 'aces' })
        },
        duelEnd: (e) => {
          let big = 'duel tied'
          if (e.winner) {
            big = e.winner === f.view.you ? 'you won the duel' : `${nameOf(e.winner)} won the duel`
          }
          if (e.winner === f.view.you) {
            sfx.legit()
          } else {
            sfx.caught()
          }
          showBanner({ big, small: e.winner ? 'aces' : '2 aces each', tone: e.winner ? 'gold' : 'plain' })
          pushLog({ kind: 'note', text: big, badge: 'aces' })
        },
        split: (e) => {
          const both = e.by === f.view.you || e.vs === f.view.you ? `you and ${nameOf(e.by === f.view.you ? e.vs : e.by)}` : `${nameOf(e.by)} and ${nameOf(e.vs)}`
          pushLog({ kind: 'note', text: `${both} took 2 of the aces each`, badge: 'duel' })
        },
        burn: (e) => {
          pushLog({ kind: 'caught', who: e.loser, text: `${e.loser === f.view.you ? 'pick' : 'picks'} up ${e.taken + e.given}, one ace burned`, badge: 'duel' })
        },
      }
      run(on)
      frameAt.current = f.at
      setView(f.view)
    }
    if (f.view.callOpen && f.view.windowLeft > 0) {
      setWindowEnd(f.at + f.view.windowLeft)
    }
    setTurnEnd(f.view.turnLeft === null || f.view.turnLeft === undefined ? 0 : f.at + f.view.turnLeft)
    const seen = f.view.seen ?? []
    if (seen.length > seenCount.current) {
      setSeenShow(seen[seen.length - 1])
    }
    seenCount.current = seen.length
    if (f.view.omen && f.view.omen !== prev.omen) {
      pushLog({ kind: 'note', text: `omen, ${OMEN_INFO[f.view.omen].name}. ${OMEN_INFO[f.view.omen].rule}`, badge: 'omen' })
    }
    if (f.view.turn === f.view.you && prev.turn !== f.view.you && f.view.phase === 'playing') {
      setTimeout(() => sfx.turn(), 250)
      navigator.vibrate?.(35)
    }
  }, [nameOf, originOf])

  useEffect(() => {
    const pump = async () => {
      if (busy.current) {
        return
      }
      busy.current = true
      while (cursor.current < frames.current.length) {
        const f = frames.current[cursor.current]
        cursor.current += 1
        await apply(f)
      }
      busy.current = false
    }
    pump()
  }, [tick, frames, apply])

  useEffect(() => {
    const left = windowEnd - performance.now()
    if (left <= 0) {
      return
    }
    const t = setTimeout(() => rerender((n) => n + 1), left + 20)
    return () => clearTimeout(t)
  }, [windowEnd])

  useEffect(() => {
    const t = view.tourney
    if (!t || !t.done || !view.tourneyGame || view.phase !== 'over' || reveal) {
      return
    }
    const key = `${t.rounds}-${t.played}-${view.round}`
    if (shownFor.current === key) {
      return
    }
    const id = window.setTimeout(() => {
      shownFor.current = key
      setResults(true)
    }, 3200)
    return () => window.clearTimeout(id)
  }, [view.tourney, view.tourneyGame, view.phase, view.round, reveal])
  useEffect(() => {
    if (view.phase === 'playing') {
      setResults(false)
    }
  }, [view.phase])

  const pending = view.pending ?? null
  const myTurn = view.turn === view.you && view.phase === 'playing' && !reveal && !pending
  const clockLeft = useClock(turnEnd)
  const hurry = myTurn && clockLeft > 0 && clockLeft <= 15
  const lastTick = useRef(0)
  useEffect(() => {
    if (!hurry || clockLeft === lastTick.current) {
      return
    }
    lastTick.current = clockLeft
    if (clockLeft <= 10) {
      sfx.tick(clockLeft <= 5)
    }
  }, [hurry, clockLeft])
  const hand = view.hand
  const fresh = view.rank === null && !view.openerPending
  const lastPlay = view.pile.length ? view.pile[view.pile.length - 1] : null
  const locked = performance.now() < windowEnd
  const canCall = view.callOpen && lastPlay !== null && lastPlay.by !== view.you && view.turn === view.you && view.phase === 'playing' && !reveal && !pending
  const forcedLead = view.rank !== null && lastPlay === null && !view.openerPending
  const effectiveClaim: Rank | null = view.openerPending ? 'A' : view.rank ?? claim
  const mustAS = myTurn && view.openerPending && hand.includes(OPENER)

  useEffect(() => {
    setSelected((s) => {
      const kept = s.filter((c) => hand.includes(c))
      if (mustAS && !kept.includes(OPENER)) {
        return [OPENER, ...kept].slice(0, MAX_PLAY)
      }
      return kept
    })
  }, [hand, mustAS])

  useEffect(() => {
    setClaim(null)
  }, [view.rank, view.turn])

  const [mode, setMode] = useState<Mode>(null)
  const [target, setTarget] = useState<Card | null>(null)
  const [parcel, setParcel] = useState<Card[]>([])
  const [parcelClaim, setParcelClaim] = useState<Rank | null>(null)
  useEffect(() => {
    if (!myTurn) {
      setMode(null)
      setTarget(null)
      setParcel([])
      setParcelClaim(null)
    }
  }, [myTurn])
  useEffect(() => {
    setParcel((p) => p.filter((c) => hand.includes(c)))
    setTarget((t) => (t && hand.includes(t) ? t : null))
  }, [hand])
  const pickMode = (m: Mode) => {
    setMode(m)
    setTarget(null)
  }
  const kit = view.kit

  const toggle = (c: Card) => {
    if ((mustAS && c === OPENER) || parcel.includes(c)) {
      return
    }
    setSelected((s) => {
      if (s.includes(c)) {
        sfx.deselect()
        return s.filter((x) => x !== c)
      }
      if (s.length >= MAX_PLAY) {
        return s
      }
      sfx.select()
      return [...s, c]
    })
  }

  const toggleParcel = (c: Card) => {
    if (selected.includes(c) || c === OPENER) {
      return
    }
    if (parcel.includes(c)) {
      sfx.deselect()
      setParcel(parcel.filter((x) => x !== c))
      return
    }
    if (parcel.length < PARCEL_MAX) {
      sfx.select()
      setParcel([...parcel, c])
    }
  }
  const picks: Partial<Record<Exclude<Mode, null>, (c: Card) => void>> = {
    spy: (c) => {
      sfx.card(0)
      send({ t: 'spy', card: c })
      pickMode(null)
    },
    transmute: (c) => {
      sfx.select()
      setTarget(c === target || c === OPENER ? null : c)
    },
    parcel: toggleParcel,
    toss: (c) => {
      sfx.card(0)
      send({ t: 'charm', charm: 'toss', card: c })
      pickMode(null)
    },
  }
  const onCard = (c: Card) => {
    const pick = mode ? picks[mode] : toggle
    pick?.(c)
  }
  const seatPicks: Partial<Record<Exclude<Mode, null>, (id: string) => void>> = {
    jam: (id) => send({ t: 'jam', target: id }),
    swap: (id) => send({ t: 'charm', charm: 'swap', target: id }),
  }
  const onSeat = mode ? seatPicks[mode] : undefined
  const dropAt = (m: Exclude<Mode, null>, x: number, y: number) => {
    const spot = document.elementsFromPoint(x, y).map((el) => el.closest('[data-card], [data-seat]')).find((el) => el !== null)
    const card = spot?.getAttribute('data-card') as Card | null | undefined
    const seat = spot?.getAttribute('data-seat')
    pickMode(m)
    if (card && picks[m]) {
      picks[m]!(card)
    } else if (seat && seatPicks[m]) {
      seatPicks[m]!(seat)
      pickMode(null)
    }
  }
  const useCharm = (c: Charm) => {
    const m = CHARM_MODES[c]
    if (m) {
      pickMode(mode === m ? null : m)
      return
    }
    send({ t: 'charm', charm: c })
  }
  const marks: Record<string, CardVariant> = {}
  for (const c of parcel) {
    marks[c] = 'parcel'
  }
  if (target) {
    marks[target] = 'target'
  }
  if (kit?.spy && hand.includes(kit.spy.card)) {
    marks[kit.spy.card] = 'spied'
  }
  const sending = parcel.length > 0 && parcelClaim ? { parcel, parcelClaim } : null

  const canPlay = myTurn && !locked && selected.length > 0 && effectiveClaim !== null && (parcel.length === 0 || parcelClaim !== null)
  const canPass = myTurn && !locked && lastPlay !== null
  const doPlay = () => {
    if (!canPlay || !effectiveClaim) {
      return
    }
    send({ t: 'play', cards: selected, claim: effectiveClaim, ...sending })
    setSelected([])
    setParcel([])
    setParcelClaim(null)
    pickMode(null)
  }
  const duelPick = view.duelReady && selected.length === MAX_PLAY && selected.every((c) => rankOf(c) === 'A')
  const doDuel = () => {
    if (!myTurn || locked || !duelPick) {
      return
    }
    send({ t: 'play', cards: selected, claim: 'A' })
    setSelected([])
  }
  const doPass = () => {
    if (canPass) {
      send({ t: 'pass' })
    }
  }
  const doCall = () => {
    if (canCall) {
      send({ t: 'call' })
    }
  }

  const compact = useCompact()
  const [sort, setSort] = useState<SortMode>(() => {
    const v = localStorage.getItem('bluff.sort')
    return v === 'suit' || v === 'custom' ? v : 'rank'
  })
  const pickSort = (m: SortMode) => {
    if (m !== 'custom') {
      sfx.card(0)
    }
    setSort(m)
    localStorage.setItem('bluff.sort', m)
  }
  const clearable = selected.some((c) => !(mustAS && c === OPENER))
  const doClear = () => {
    sfx.deselect()
    setSelected((s) => s.filter((c) => mustAS && c === OPENER))
  }

  let honestRank: Rank | null = null
  if (myTurn && effectiveClaim) {
    honestRank = effectiveClaim
  } else if (myTurn && fresh && selected.length > 0 && selected.every((c) => rankOf(c) === rankOf(selected[0]))) {
    honestRank = rankOf(selected[0])
  }
  let honest: Card[] = []
  if (honestRank && view.rules) {
    const rank = honestRank
    const rules = view.rules
    honest = hand.filter((c) => countsAs(c, rank, rules))
    honest.sort((a, b) => (a === OPENER ? -1 : b === OPENER ? 1 : 0))
    honest = honest.slice(0, MAX_PLAY)
  }
  const allPicked = honest.length === selected.length && honest.every((c) => selected.includes(c))
  const canPickAll = !mode && honestRank !== null && honest.length > 0 && !allPicked
  const pickAll = () => {
    if (!canPickAll || !honestRank) {
      return
    }
    setSelected(honest)
    if (fresh && !claim && !view.openerPending) {
      setClaim(honestRank)
    }
    sfx.select()
    navigator.vibrate?.(10)
  }
  let pickLabel = ''
  if (canPickAll && honestRank) {
    const mixed = honest.some((c) => rankOf(c) !== honestRank)
    if (mixed) {
      pickLabel = `select the ${honest.length} that pass as ${plural(honestRank)}`
    } else if (honest.length === 1) {
      pickLabel = `select your ${rankName(honestRank, 1)}`
    } else {
      pickLabel = `select all ${honest.length} ${plural(honestRank)}`
    }
  }

  const keys = useRef({ doPlay, doPass, doCall, pickAll })
  keys.current = { doPlay, doPass, doCall, pickAll }
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) {
        return
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        keys.current.doPlay()
      } else if (e.key === 'p' || e.key === 'P') {
        keys.current.doPass()
      } else if (e.key === 'b' || e.key === 'B') {
        keys.current.doCall()
      } else if (e.key === 'a' || e.key === 'A') {
        keys.current.pickAll()
      } else if (e.key === 'Escape') {
        setSelected((s) => s.filter((c) => c === OPENER && viewRef.current.openerPending))
      }
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [])

  const meIdx = view.seats.findIndex((s) => s.id === view.you)
  const me = view.seats[meIdx]
  const spectating = me !== undefined && me.watching
  const walked = me !== undefined && me.quit
  const others = [...view.seats.slice(meIdx + 1), ...view.seats.slice(0, Math.max(0, meIdx))].filter((s) => !s.watching)
  const watchers = view.seats.filter((s) => s.watching && s.connected)
  const leave = () => {
    if (view.phase === 'playing' && !spectating && !walked) {
      send({ t: 'quit' })
    }
    onLeave()
  }
  const colorOf = (id: string) => SEAT_COLORS[Math.max(0, view.seats.findIndex((s) => s.id === id)) % SEAT_COLORS.length]
  const turnName = nameOf(view.turn)
  const pileCount = view.pile.reduce((n, p) => n + p.count + (p.shown?.length ?? 0), 0)
  const playing = view.phase === 'playing'
  useEffect(() => {
    setHeat(playing ? Math.min(1, pileCount / 16) : 0)
  }, [playing, pileCount])
  useEffect(() => () => setHeat(0), [])
  const fib = myTurn && effectiveClaim !== null && view.rules !== undefined && selected.some((c) => !countsAs(c, effectiveClaim, view.rules))
  const pileHeat = view.rules ? heatOf(view.pile.length, view.rules) : 0
  const oddLive = view.rules !== undefined && view.rules.odd && view.rank !== null && view.pile.length > 0 && rankValue(view.rank) % 2 === 1

  const turnSeat = view.seats.find((x) => x.id === view.turn)
  const stuck = view.phase === 'playing' && turnSeat !== undefined && !turnSeat.connected && turnSeat.id !== view.you
  let turnWho = ''
  let turnHint = ''
  if (view.phase === 'playing' && myTurn) {
    turnWho = 'your turn'
    if (mode) {
      turnHint = modeHint(mode)
    } else if (view.openerPending) {
      turnHint = 'play the ace of spades'
    } else if (forcedLead && view.rank) {
      turnHint = `you have to lead ${plural(view.rank)}`
    } else if (fresh && selected.length === 0) {
      turnHint = 'pick cards'
    } else if (fresh && !claim) {
      turnHint = 'now pick a rank'
    } else if (fresh) {
      turnHint = 'hit play'
    } else if (view.rank) {
      turnHint = `play ${plural(view.rank)} or pass`
    }
  } else if (view.phase === 'playing' && view.turn && view.turn !== view.you) {
    turnWho = stuck ? `${turnName} dropped off` : `${turnName}'s turn`
    if (spectating) {
      turnHint = "you're watching, you'll be in the next game"
    } else if (walked) {
      turnHint = 'you left this game'
    } else if (view.finished.includes(view.you)) {
      turnHint = `you're out, ${placeName(view.finished.indexOf(view.you) + 1)}`
    }
  }
  const order = view.seats.filter((x) => !x.watching && !x.quit).map((x) => x.id).filter((x) => !view.finished.includes(x))
  const upNext = view.turn ? order[(order.indexOf(view.turn) + 1) % order.length] : null

  const claimWord = view.openerPending ? 'aces' : view.rank ? plural(view.rank) : 'anything'

  return (
    <div className="table" ref={scope}>
      <div className="mbar panel">
        <button className="mbar-menu" aria-label="menu" onClick={() => setMenuOpen(true)}>
          <span />
          <span />
          <span />
        </button>
        <div className="mbar-claim">
          <span className="label">claim</span>
          <span className={`claim-mini${view.rank || view.openerPending ? '' : ' muted'}`}>{claimWord}</span>
        </div>
        <div className="mbar-stat">
          <span className="label">pile</span>
          <Num n={pileCount} />
        </div>
        <div className={`mbar-stat${myStreak >= 2 ? ' hot' : ''}`}>
          <span className="label">{myStreak >= 2 ? `${myStreak} caught` : 'you'}</span>
          <Num n={hand.length} />
        </div>
        <button className="mbar-sort" onClick={() => pickSort(sort === 'rank' ? 'suit' : 'rank')}>
          <span className="label">sort</span>
          <span className="mbar-sort-by">{sort === 'custom' ? 'mine' : sort}</span>
        </button>
      </div>
      <AnimatePresence>
        {menuOpen ? <motion.div className="drawer-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenuOpen(false)} /> : null}
      </AnimatePresence>
      <aside className={`side panel${menuOpen ? ' open' : ''}`}>
        <div className="side-room">
          <span>room</span>
          <span className="room-code small">{view.code}</span>
        </div>
        <div className="claim-block inset">
          <div className="label">claim</div>
          <AnimatePresence mode="popLayout">
            <motion.div
              key={claimWord}
              className={`claim${view.rank || view.openerPending ? '' : ' muted'}`}
              initial={{ scale: 1.5, opacity: 0, rotate: -4 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              exit={{ scale: 0.7, opacity: 0, transition: { duration: 0.1 } }}
              transition={{ type: 'spring', stiffness: 600, damping: 16 }}
            >
              {claimWord}
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="side-stats">
          <div className="stat inset">
            <div className="label">pile</div>
            <Num n={pileCount} />
          </div>
          <div className="stat inset" ref={goneRef}>
            <div className="label">thrown out</div>
            <Num n={view.discarded} />
          </div>
        </div>
        <div className="log" aria-live="polite">
          <ul>
            <AnimatePresence initial={false}>
              {log.map((l, i) => (
                <motion.li
                  key={l.key}
                  className={`log-line ${l.kind}${i === 0 ? ' latest' : ''}`}
                  style={l.who ? ({ '--seat': colorOf(l.who) } as React.CSSProperties) : undefined}
                  layout="position"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: i === 0 ? 1 : 0.86, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 600, damping: 34 }}
                >
                  <span className="log-main">
                    {l.who ? <span className="log-who">{l.who === view.you ? 'you' : nameOf(l.who)}</span> : null}
                    {l.who ? ' ' : null}
                    <span className="log-text">{l.text}</span>
                  </span>
                  {' '}
                  {l.badge ? <span className="log-badge">{l.badge}</span> : null}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
        <div className="side-foot">
          <AudioControls />
          <SettingsButton />
          <Help />
          <button className="toggle danger" onClick={leave}>
            leave
          </button>
          {status !== 'open' ? <div className="muted">reconnecting<span className="dots" /></div> : null}
        </div>
      </aside>

      <main className="felt">
        <div className="seats">
          {others.map((s, i) => {
            const n = others.length
            const off = n === 1 ? 0 : (i / (n - 1)) * 2 - 1
            const isTurn = view.turn === s.id
            const passed = view.passes.includes(s.id)
            const place = view.finished.indexOf(s.id) + 1
            const next = upNext === s.id && !isTurn && view.phase === 'playing'
            const pickable = onSeat !== undefined && !s.quit && !(mode === 'jam' && s.jammed) && !view.finished.includes(s.id)
            return (
              <motion.div
                key={s.id}
                data-seat={s.id}
                className={`seat${isTurn ? ' turn' : ''}${!s.connected || s.quit ? ' offline' : ''}${pickable ? ' pickable' : ''}${s.jammed ? ' jammed' : ''}`}
                onClick={
                  pickable
                    ? () => {
                        onSeat(s.id)
                        pickMode(null)
                      }
                    : undefined
                }
                style={{ '--seat': colorOf(s.id) } as React.CSSProperties}
                ref={(el) => {
                  if (el) {
                    seatRefs.current.set(s.id, el)
                  }
                }}
                initial={false}
                animate={{ y: Math.abs(off) * 26 - (isTurn ? 8 : 0) }}
                transition={{ type: 'spring', stiffness: 500, damping: 24 }}
              >
                <div className="seat-top">
                  <span className="seat-name">{s.name}</span>
                  {s.wins ? <span className="chip">{s.wins} {s.wins === 1 ? 'win' : 'wins'}</span> : null}
                  {s.bot ? (
                    <span className="chip bot-chip" title={characterOf(s.bot)?.line ?? 'bot'}>
                      <Pips n={characterOf(s.bot)?.stars ?? 2} />
                    </span>
                  ) : null}
                </div>
                <div className="seat-cards">
                  <motion.div key={s.count} className="mini-stack" initial={{ scale: 1.2, rotate: -6 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 14 }}>
                    {Array.from({ length: s.fogged ? 3 : Math.min(5, s.count) }).map((_, k) => (
                      <div key={k} className="mini" style={{ '--k': k } as React.CSSProperties} />
                    ))}
                  </motion.div>
                  {s.fogged ? <span className="fog-n">?</span> : <Num n={s.count} />}
                </div>
                {s.picked ? (
                  <span key={fired[s.id] ?? 0} className={`tuck${s.cls ? ' face' : ''}${fired[s.id] ? ' fired' : ''}`}>
                    {s.cls ? <Sigil cls={s.cls} /> : null}
                  </span>
                ) : null}
                {s.jammed ? (
                  <span className="lockstamp">
                    <Sigil cls="jammer" />×{s.jammed}
                  </span>
                ) : null}
                {kit?.spy?.holder === s.id ? (
                  <span className="spy-eye">
                    {kit.spy.next}
                  </span>
                ) : null}
                {isTurn ? <div className="turn-arrow" /> : null}
                {isTurn && turnEnd ? <TurnBar key={turnEnd} end={turnEnd} /> : null}
                <div className="seat-tags">
                  {s.quit ? <span className="chip red">left</span> : !s.connected && !s.bot ? <span className="chip red">offline</span> : null}
                  {place ? <span className="chip gold">{placeName(place)}</span> : null}
                  {next ? <span className="chip">up next</span> : null}
                  {passed && !isTurn ? <span className="chip">passed</span> : null}
                  {s.charms ? <span className="chip charm-chip">{s.charms} {s.charms === 1 ? 'charm' : 'charms'}</span> : null}
                </div>
                <AnimatePresence>
                  {bubbles
                    .filter((b) => b.id === s.id)
                    .map((b) => (
                      <motion.div
                        key={b.key}
                        className="bubble"
                        initial={{ y: 0, scale: 0.5, opacity: 0 }}
                        animate={{ y: 36, scale: 1, opacity: 1 }}
                        exit={{ y: 48, opacity: 0, transition: { duration: 0.15 } }}
                        transition={{ type: 'spring', stiffness: 700, damping: 18 }}
                      >
                        {b.text}
                      </motion.div>
                    ))}
                </AnimatePresence>
              </motion.div>
            )
          })}
        </div>

        {watchers.length && view.phase === 'playing' ? (
          <div className="watchers panel">
            <span className="label">watching</span>
            {watchers.map((w) => (
              <span key={w.id} className="watcher">
                <span className="watcher-name">{w.id === view.you ? 'you' : w.name}</span>
                {view.host === view.you && w.id !== view.you ? (
                  <button className="toggle" onClick={() => send({ t: 'deal', id: w.id })}>
                    deal in
                  </button>
                ) : null}
              </span>
            ))}
          </div>
        ) : null}

        <div className="center">
          <div className="pile" ref={pileRef}>
            <AnimatePresence custom={exitTarget.current}>
              {view.pile.flatMap((p, gi) =>
                Array.from({ length: p.count + (p.shown?.length ?? 0) }, (_, ci) => {
                  const total = p.count + (p.shown?.length ?? 0)
                  const r1 = rand3(epoch, gi, ci)
                  const r2 = rand3(gi, ci, epoch + 3)
                  const r3 = rand3(ci, epoch + 7, gi)
                  const x = (r1 - 0.5) * 70 + ci * 16 - (total - 1) * 8
                  const y = (r2 - 0.5) * 40
                  const rot = (r3 - 0.5) * 50 + ci * 5
                  const from = originOf(p.by)
                  const dumped = ci >= p.count ? p.shown[ci - p.count] : null
                  const faceUp = p.opener && ci === 0
                  const last = gi === view.pile.length - 1 && view.callOpen && !dumped
                  return (
                    <motion.div
                      key={`${epoch}-${gi}-${ci}`}
                      className={`card pile-card${last ? ' fresh' : ''}`}
                      custom={exitTarget.current}
                      initial={{ x: from.x, y: from.y, rotate: rot + 160, scale: 0.85, opacity: 0 }}
                      animate={{ x, y, rotate: rot, scale: 1, opacity: 1 }}
                      exit={{ x: exitTarget.current.x, y: exitTarget.current.y, rotate: rot - 90, scale: 0.35, opacity: 0, transition: { duration: 0.45, delay: (gi * 3 + ci) * 0.012, ease: [0.5, 0, 0.75, 0] } }}
                      transition={{ type: 'spring', stiffness: 260, damping: 22, delay: ci * 0.07 }}
                      style={{ zIndex: gi * 4 + ci }}
                    >
                      {dumped ? <CardFace card={dumped} /> : faceUp ? <CardFace card={OPENER} /> : <CardBack />}
                    </motion.div>
                  )
                }),
              )}
            </AnimatePresence>
            <AnimatePresence>
              {banner ? (
                <motion.div
                  key={banner.key}
                  className={`banner ${banner.tone ?? 'plain'}`}
                  initial={{ scale: 1.8, opacity: 0, rotate: -6 }}
                  animate={{ scale: 1, opacity: 1, rotate: -2 }}
                  exit={{ scale: 0.9, opacity: 0, y: -16, transition: { duration: 0.16 } }}
                  transition={{ type: 'spring', stiffness: 640, damping: 17 }}
                >
                  <div className="banner-big">{banner.big}</div>
                  {banner.small ? <div className="banner-small">{banner.small}</div> : null}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
          <div className={`claim-box${canCall ? ' callable' : ''}${lastPlay ? '' : ' empty'}`}>
            {view.omen ? <OmenTag key={view.omen} omen={view.omen} /> : null}
            {lastPlay ? (
              <>
                <div className="claim-who">
                  <span style={{ color: lastPlay.by === view.you ? undefined : colorOf(lastPlay.by) }}>{nameOf(lastPlay.by, true)}</span>
                  {' played'}
                </div>
                <motion.div
                  key={`${epoch}-${view.pile.length}`}
                  className="claim-what"
                  initial={{ scale: 1.7, rotate: -5, opacity: 0 }}
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 15 }}
                >
                  {countWords(lastPlay.count, lastPlay.claim)}
                </motion.div>
                <AnimatePresence>
                  {pileHeat > 0 || oddLive ? (
                    <motion.div
                      key={`${pileHeat}-${oddLive}`}
                      className="heat"
                      initial={{ scale: 1.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.6, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 600, damping: 14 }}
                    >
                      {pileHeat > 0 ? <span className="heat-n">heat {pileHeat}</span> : null}
                      {oddLive ? <span className="heat-odd">odd +2</span> : null}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </>
            ) : view.phase === 'playing' ? (
              <div className="claim-who">nothing down yet</div>
            ) : null}
            <AnimatePresence>
              {canCall && lastPlay ? (
                <motion.div
                  key="call"
                  className="call-wrap"
                  initial={{ height: 0, opacity: 0, scale: 0.6 }}
                  animate={{ height: 'auto', opacity: 1, scale: 1 }}
                  exit={{ height: 0, opacity: 0, scale: 0.6 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 26 }}
                >
                  <Button color="red" big onClick={doCall} hint="B" className={`call-btn${myStreak >= 2 ? ' hot' : ''}`}>
                    {myStreak >= 2 ? <PixelFire className="btn-fire" cell={3} cool={2.3} /> : null}
                    <span className="btn-label">call bluff</span>
                    <span className="hi" lang="hi">झूठ पकड़ो</span>
                  </Button>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>

        <div className="dock">
          <div className="turn-bar">
            <AnimatePresence mode="popLayout">
              {hurry ? (
                <motion.div
                  key="hurry"
                  className={`hurry${clockLeft <= 5 ? ' urgent' : ''}`}
                  initial={{ scale: 1.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0, transition: { duration: 0.12 } }}
                  transition={{ type: 'spring', stiffness: 600, damping: 16 }}
                  role="timer"
                  aria-live="polite"
                >
                  <span className="hurry-n">{clockLeft}</span>
                  <span className="hurry-text">{view.pile.length && lastPlay !== null ? 'then you pass' : 'then a card goes down for you'}</span>
                </motion.div>
              ) : null}
              {turnWho ? (
                <motion.div
                  key={turnWho}
                  className={`turn-pill${myTurn ? ' mine' : ''}`}
                  style={{ '--seat': view.turn ? colorOf(view.turn) : undefined } as React.CSSProperties}
                  initial={{ y: 12, scale: 0.8, rotate: -3, opacity: 0 }}
                  animate={{ y: 0, scale: 1, rotate: 0, opacity: 1 }}
                  exit={{ y: -8, opacity: 0, transition: { duration: 0.12 } }}
                  transition={{ type: 'spring', stiffness: 640, damping: 16 }}
                >
                  {turnWho}
                  <span className="hi" lang="hi">{myTurn ? 'तेरी बारी' : stuck ? 'गायब' : `${turnName} की बारी`}</span>
                  {myTurn && turnEnd ? <TurnBar key={turnEnd} end={turnEnd} /> : null}
                </motion.div>
              ) : null}
            </AnimatePresence>
            <AnimatePresence mode="wait">
              {canPickAll ? (
                <motion.button
                  key={`pick-${pickLabel}`}
                  type="button"
                  className="pick-all"
                  onClick={pickAll}
                  aria-label={`${pickLabel}, shortcut A`}
                  initial={{ y: 6, opacity: 0, scale: 0.9 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  exit={{ y: -6, opacity: 0, transition: { duration: 0.12 } }}
                  transition={{ type: 'spring', stiffness: 600, damping: 22 }}
                >
                  <span className="pick-all-icon" aria-hidden="true" />
                  <span>{pickLabel}</span>
                  <kbd aria-hidden="true">A</kbd>
                </motion.button>
              ) : turnHint ? (
                <motion.span key={turnHint} className="turn-hint" initial={{ x: -8, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 8, opacity: 0 }} transition={{ duration: 0.16 }}>
                  {turnHint}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>
          {myTurn && mode === 'transmute' && target ? (
            <RankRow
              value={null}
              skip={rankOf(target)}
              onPick={(r) => {
                send({ t: 'transmute', card: target, rank: r })
                pickMode(null)
              }}
            />
          ) : null}
          {myTurn && mode === 'parcel' ? <RankRow value={parcelClaim} onPick={setParcelClaim} /> : null}
          <AnimatePresence>
            {myTurn && fresh && !mode ? (
              <motion.div className="ranks" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }}>
                {RANKS.map((r, i) => (
                  <motion.button
                    key={r}
                    className={`rank${claim === r ? ' on' : ''}`}
                    onClick={() => {
                      setClaim(r)
                      sfx.select()
                    }}
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: claim === r ? -6 : 0, opacity: 1 }}
                    transition={{ delay: claim ? 0 : i * 0.02, type: 'spring', stiffness: 600, damping: 20 }}
                    whileHover={{ y: claim === r ? -8 : -4 }}
                    whileTap={{ scale: 0.88 }}
                  >
                    {rankLabel(r)}
                  </motion.button>
                ))}
              </motion.div>
            ) : null}
          </AnimatePresence>
          <div className="actions">
            {myTurn ? (
              <>
                {duelPick && effectiveClaim === 'A' ? null : (
                  <Button color="blue" big disabled={!canPlay} onClick={doPlay} hint="space" className={locked ? 'locked' : ''}>
                    {selected.length === 0
                      ? 'play'
                      : !effectiveClaim
                        ? `play ${selected.length}`
                        : `play ${countWords(selected.length, effectiveClaim)}`}
                    {sending ? ` + parcel` : ''}
                  </Button>
                )}
                {duelPick ? (
                  <Button color="red" big disabled={locked} onClick={doDuel} className={locked ? 'locked' : ''}>
                    4 aces, duel
                  </Button>
                ) : null}
                {lastPlay !== null ? (
                  <Button color="gray" big disabled={!canPass} onClick={doPass} hint="P" className={locked ? 'locked' : ''}>
                    pass
                  </Button>
                ) : null}
              </>
            ) : null}
            {compact && clearable ? (
              <Button color="gray" onClick={doClear} className="clear-btn">
                clear
              </Button>
            ) : null}
            {stuck && view.host === view.you && !reveal ? (
              <>
                <Button color="orange" big onClick={() => send({ t: 'skip' })}>
                  skip {turnName}
                </Button>
                <Button color="red" onClick={() => view.turn && send({ t: 'kick', id: view.turn })}>
                  drop them
                </Button>
              </>
            ) : null}
          </div>

          {spectating || walked ? (
            <div className="spectate-note">
              <strong>{spectating ? "you're watching" : 'you left this game'}</strong>
              <span>{spectating ? "you'll get dealt in when the next game starts" : 'you can jump back in next game'}</span>
            </div>
          ) : (
            <Hand cards={hand} fib={fib} sort={sort} onCustom={() => pickSort('custom')} selected={selected} toggle={onCard} marks={marks} handRef={handRef} active={myTurn} lockedCard={mustAS ? OPENER : null} match={myTurn ? effectiveClaim : null} />
          )}
          <div className="sorter">
            <div className="label">sort hand</div>
            <div className="sorter-row">
              <button className={`toggle${sort === 'rank' ? ' on' : ''}`} onClick={() => pickSort('rank')}>
                rank
              </button>
              <button className={`toggle${sort === 'suit' ? ' on' : ''}`} onClick={() => pickSort('suit')}>
                suit
              </button>
            </div>
          </div>
          {kit || view.charms.length ? (
            <div key={fired[view.you] ?? 0} className={`side-dock${fired[view.you] ? ' fired' : ''}`}>
              {kit ? <ClassSlot kit={kit} rules={view.rules} mode={mode} myTurn={myTurn} onMode={pickMode} onDrop={dropAt} /> : null}
              <CharmDock charms={view.charms} myTurn={myTurn} mode={mode} onUse={useCharm} onDrop={dropAt} />
            </div>
          ) : null}
          <div className={`me-plate${myStreak >= 2 ? ' hot' : ''}${myTurn ? ' turn' : ''}`} style={{ '--seat': colorOf(view.you) } as React.CSSProperties}>
            {myStreak >= 2 ? <PixelFire className="plate-fire" cell={3} cool={2.6} /> : null}
            <div className="seat-top">
              <span className="seat-name">{view.seats[meIdx]?.name ?? 'you'}</span>
            </div>
            {spectating ? (
              <div className="me-count">
                <span className="muted">watching</span>
              </div>
            ) : (
              <div className="me-count">
                <Num n={hand.length} />
                <span className="muted">{hand.length === 1 ? 'card' : 'cards'}</span>
              </div>
            )}
            {myStreak >= 2 ? <div className="me-streak">{myStreak} bluffs caught in a row</div> : null}
          </div>
        </div>
      </main>

      <AnimatePresence>{reveal ? <Reveal key={reveal.key} ev={reveal.ev} rules={view.rules} nameOf={nameOf} colorOf={colorOf} onStamp={(bluff) => {
        if (bluff) {
          shakeIt()
          navigator.vibrate?.([60, 40, 60])
        }
        const s = stampStreak.current
        stampStreak.current = null
        if (s && bluff && s.level >= 2) {
          keyN.current += 1
          setBurst({ key: keyN.current, level: s.level, lost: false })
          sfx.streak(s.level)
          kickBackground(1.6 + Math.min(4, s.level) * 0.4)
          navigator.vibrate?.([40, 30, 40, 30, 120])
        } else if (s && !bluff && s.lost >= 2) {
          keyN.current += 1
          setBurst({ key: keyN.current, level: s.lost, lost: true })
          sfx.fizzle()
        }
      }} /> : null}</AnimatePresence>

      <AnimatePresence>{pending && !reveal && view.phase === 'playing' ? <AbilityLayer key={`${pending.kind}-${pending.by}`} p={pending} view={view} send={send} nameOf={nameOf} at={frameAt.current} /> : null}</AnimatePresence>

      <AnimatePresence>{seenShow && !reveal ? <SeenCards key={`seen-${seenCount.current}`} seen={seenShow} nameOf={nameOf} onDone={() => setSeenShow(null)} /> : null}</AnimatePresence>

      <AnimatePresence>{burst ? <StreakBurst key={burst.key} level={burst.level} lost={burst.lost} onDone={() => setBurst(null)} /> : null}</AnimatePresence>

      <AnimatePresence>
        {view.phase === 'over' && !reveal && !watching && !results ? <GameOver view={view} send={send} nameOf={nameOf} colorOf={colorOf} onReplay={() => setWatching(true)} onResults={() => setResults(true)} /> : null}
        {results && view.tourney ? <TourneyResults key="results" view={view} onClose={() => setResults(false)} /> : null}
        {watching && view.replay ? <ReplayViewer key="replay" replay={view.replay} you={view.you} onClose={() => setWatching(false)} /> : null}
      </AnimatePresence>

    </div>
  )
}

function Num({ n }: { n: number }) {
  return (
    <span className="num">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={n} initial={{ y: -14, opacity: 0, scale: 1.4 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 14, opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 22 }}>
          {n}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

interface HandProps {
  cards: Card[]
  fib: boolean
  sort: SortMode
  onCustom: () => void
  selected: Card[]
  toggle: (c: Card) => void
  handRef: React.RefObject<HTMLDivElement | null>
  active: boolean
  lockedCard: Card | null
  match: Rank | null
  marks: Record<string, CardVariant>
}

function useHandBox(handRef: React.RefObject<HTMLDivElement | null>) {
  const [box, setBox] = useState({ width: 900, cw: 92, ch: 128 })
  useEffect(() => {
    const el = handRef.current
    if (!el) {
      return
    }
    const measure = () => {
      const css = getComputedStyle(el)
      setBox({ width: el.clientWidth, cw: parseFloat(css.getPropertyValue('--cw')) || 92, ch: parseFloat(css.getPropertyValue('--ch')) || 128 })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [handRef])
  return box
}

type SortMode = 'rank' | 'suit' | 'custom'

const SUIT_ORDER: Record<Suit, number> = { S: 0, H: 1, C: 2, D: 3 }

function sortCards(cards: Card[], by: 'rank' | 'suit') {
  const r = (c: Card) => RANKS.indexOf(rankOf(c))
  const s = (c: Card) => SUIT_ORDER[suitOf(c)]
  return [...cards].sort((a, b) => {
    if (by === 'rank') {
      return r(a) - r(b) || s(a) - s(b)
    }
    return s(a) - s(b) || r(a) - r(b)
  })
}

function useOrder(cards: Card[], sort: SortMode) {
  const [order, setOrder] = useState<Card[]>(cards)
  if (sort !== 'custom') {
    return [sortCards(cards, sort), setOrder] as const
  }
  const kept = order.filter((c) => cards.includes(c))
  const settled = [...kept, ...cards.filter((c) => !kept.includes(c))]
  return [settled, setOrder] as const
}

function Hand(props: HandProps) {
  const compact = useCompact()
  if (compact) {
    return <TouchHand {...props} />
  }
  return <DeskHand {...props} />
}

function DeskHand({ cards, fib, sort, onCustom, selected, toggle, handRef, active, lockedCard, match, marks }: HandProps) {
  const { width, cw, ch } = useHandBox(handRef)
  const n = cards.length
  const maxRot = Math.min(9, n * 1.1)
  const overhang = ch * 1.2 * Math.sin((maxRot * Math.PI) / 180)
  const spacing = n > 1 ? Math.max(8, Math.min(cw * 0.8, (width - cw - overhang * 2 - 10) / (n - 1))) : 0
  const tight = spacing < cw * 0.5
  const [settled, setOrder] = useOrder(cards, sort)
  const [drag, setDrag] = useState<{ card: Card; from: number; to: number } | null>(null)
  const live = drag !== null && settled.includes(drag.card)
  let shown = settled
  if (live) {
    shown = settled.filter((c) => c !== drag.card)
    shown.splice(drag.to, 0, drag.card)
  }
  const slot = (i: number, sel: boolean) => {
    const off = i - (n - 1) / 2
    const norm = n > 1 ? off / ((n - 1) / 2) : 0
    return {
      x: off * spacing,
      y: norm * norm * 18 - (sel ? 30 : 0),
      rot: norm * maxRot,
    }
  }
  return (
    <div className={`hand${active ? ' active' : ''}${tight ? ' tight' : ''}`} ref={handRef}>
      <div className="hand-inner" style={{ width }}>
        <AnimatePresence>
          {shown.map((c, i) => {
            const sel = selected.includes(c)
            const held = live && drag.card === c
            return (
              <HandCard
                key={c}
                card={c}
                at={slot(held ? drag.from : i, sel)}
                z={held ? 400 : i}
                bob={i}
                sel={sel}
                held={held}
                fib={fib && sel}
                pinned={lockedCard === c}
                match={match !== null && rankOf(c) === match}
                mark={marks[c] ?? null}
                draggable={n > 1}
                onPick={() => toggle(c)}
                onGrab={() => {
                  const from = settled.indexOf(c)
                  setDrag({ card: c, from, to: from })
                  sfx.card(0)
                }}
                onMove={(dx) => {
                  setDrag((d) => {
                    if (!d || d.card !== c || spacing <= 0) {
                      return d
                    }
                    const to = Math.max(0, Math.min(n - 1, d.from + Math.round(dx / spacing)))
                    return to === d.to ? d : { ...d, to }
                  })
                }}
                onDrop={() => {
                  setOrder(shown)
                  if (drag && drag.to !== drag.from) {
                    onCustom()
                  }
                  setDrag(null)
                }}
              />
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}

const TAP_SLOP = 9
const HOLD_MS = 330
const HAND_PAD = 8
const HAND_BASE = 8

type Gesture = {
  id: number
  sx: number
  sy: number
  card: Card | null
  mode: 'press' | 'scrub' | 'move'
  timer: number
}

function buzz(ms: number) {
  navigator.vibrate?.(ms)
}

function TouchHand({ cards, fib, sort, onCustom, selected, toggle, handRef, active, lockedCard, match, marks }: HandProps) {
  const { width, cw, ch } = useHandBox(handRef)
  const n = cards.length
  const usable = Math.max(0, width - cw - HAND_PAD * 2)
  const minGap = Math.max(22, cw * 0.42)
  const cap = Math.max(1, Math.floor(usable / minGap) + 1)
  const rows = Math.min(3, Math.max(1, Math.ceil(n / cap)))
  const per = Math.max(1, Math.ceil(n / rows))
  const gap = per > 1 ? Math.min(cw * 0.86, usable / (per - 1)) : 0
  const step = Math.round(ch * 0.47)
  const tight = gap < cw * 0.5
  const height = ch + (rows - 1) * step + HAND_BASE + 26

  const [settled, setOrder] = useOrder(cards, sort)
  const [peek, setPeek] = useState<Card | null>(null)
  const [held, setHeld] = useState<{ card: Card; to: number; x: number; y: number } | null>(null)
  const gesture = useRef<Gesture | null>(null)

  const live = held !== null && settled.includes(held.card)
  let shown = settled
  if (live) {
    shown = settled.filter((c) => c !== held.card)
    shown.splice(held.to, 0, held.card)
  }

  const base = (i: number) => {
    const row = Math.floor(i / per)
    const col = i - row * per
    const inRow = Math.min(per, n - row * per)
    return { x: (col - (inRow - 1) / 2) * gap, y: -(rows - 1 - row) * step }
  }

  const local = (cx: number, cy: number) => {
    const r = handRef.current!.getBoundingClientRect()
    return { x: cx - (r.left + r.width / 2), y: cy - (r.bottom - HAND_BASE) }
  }

  const cardAt = (cx: number, cy: number, list: Card[]) => {
    const p = local(cx, cy)
    for (let i = list.length - 1; i >= 0; i--) {
      const b = base(i)
      const inX = p.x >= b.x - cw / 2 && p.x <= b.x + cw / 2
      const inY = p.y <= b.y && p.y >= b.y - ch
      if (inX && inY) {
        return list[i]
      }
    }
    return null
  }

  const nearestSlot = (cx: number, cy: number) => {
    const p = local(cx, cy)
    let best = 0
    let bestD = Infinity
    for (let i = 0; i < n; i++) {
      const b = base(i)
      const d = (p.x - b.x) ** 2 + ((p.y - (b.y - ch / 2)) * 1.6) ** 2
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    return best
  }

  const end = () => {
    const g = gesture.current
    if (g) {
      clearTimeout(g.timer)
    }
    gesture.current = null
    setPeek(null)
  }

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (gesture.current || e.button > 0) {
      return
    }
    const card = cardAt(e.clientX, e.clientY, settled)
    e.currentTarget.setPointerCapture(e.pointerId)
    const g: Gesture = { id: e.pointerId, sx: e.clientX, sy: e.clientY, card, mode: 'press', timer: 0 }
    if (card && n > 1) {
      g.timer = window.setTimeout(() => {
        if (gesture.current !== g || g.mode !== 'press') {
          return
        }
        g.mode = 'move'
        setPeek(null)
        setHeld({ card, to: settled.indexOf(card), x: 0, y: 0 })
        sfx.card(0)
        buzz(18)
      }, HOLD_MS)
    }
    gesture.current = g
    setPeek(card)
  }

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) {
      return
    }
    const dx = e.clientX - g.sx
    const dy = e.clientY - g.sy
    if (g.mode === 'press' && Math.hypot(dx, dy) > TAP_SLOP) {
      g.mode = 'scrub'
      clearTimeout(g.timer)
    }
    if (g.mode === 'scrub') {
      const c = cardAt(e.clientX, e.clientY, settled)
      if (c !== peek) {
        setPeek(c)
        if (c) {
          buzz(4)
        }
      }
    } else if (g.mode === 'move' && held) {
      const to = nearestSlot(e.clientX, e.clientY)
      setHeld({ ...held, to, x: dx, y: dy })
    }
  }

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) {
      return
    }
    if (g.mode === 'press' && g.card) {
      toggle(g.card)
      buzz(8)
    } else if (g.mode === 'move') {
      setOrder(shown)
      if (held && held.to !== settled.indexOf(held.card)) {
        onCustom()
      }
      setHeld(null)
    }
    end()
  }

  const onCancel = () => {
    if (held) {
      setHeld(null)
    }
    end()
  }

  return (
    <div
      className={`hand touch${active ? ' active' : ''}${tight ? ' tight' : ''}${held ? ' moving' : ''}`}
      ref={handRef}
      style={{ height }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="hand-inner" style={{ width }}>
        <AnimatePresence>
          {shown.map((c, i) => {
            const sel = selected.includes(c)
            const isHeld = live && held.card === c
            const isPeek = !held && peek === c
            const from = isHeld ? base(settled.indexOf(c)) : null
            const b = base(i)
            let x = b.x
            let y = b.y - (sel ? 16 : 0)
            let scale = 1
            let z = i
            if (isPeek) {
              y = b.y - ch * 0.62
              scale = 1.32
              z = 500
            } else if (isHeld && from) {
              x = from.x + held.x
              y = from.y + held.y - ch * 0.35
              scale = 1.12
              z = 600
            }
            return (
              <motion.div
                key={c}
                data-card={c}
                className={`card hand-card${sel ? ' selected' : ''}${fib && sel ? ' fib' : ''}${isHeld ? ' held' : ''}${isPeek ? ' peek' : ''}${lockedCard === c ? ' pinned' : ''}${match !== null && rankOf(c) === match ? ' match' : ''}`}
                initial={{ x, y: 220, opacity: 0 }}
                animate={{ x, y, scale, opacity: 1 }}
                exit={{ y: -320, opacity: 0, scale: 0.7, transition: { duration: 0.32, ease: [0.4, 0, 1, 1] } }}
                transition={isHeld ? { type: 'spring', stiffness: 1400, damping: 60 } : { type: 'spring', stiffness: 520, damping: 32 }}
                style={{ zIndex: z }}
              >
                <div className="tilt" style={{ animationDelay: `${(i * -0.37).toFixed(2)}s` }}>
                  <CardFace card={c} variant={marks[c]} />
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}

function HandCard({
  card,
  at,
  z,
  bob,
  sel,
  held,
  fib,
  pinned,
  match,
  mark,
  draggable,
  onPick,
  onGrab,
  onMove,
  onDrop,
}: {
  card: Card
  at: { x: number; y: number; rot: number }
  z: number
  bob: number
  sel: boolean
  held: boolean
  fib: boolean
  pinned: boolean
  match: boolean
  mark: CardVariant | null
  draggable: boolean
  onPick: () => void
  onGrab: () => void
  onMove: (dx: number) => void
  onDrop: () => void
}) {
  const moved = useRef(false)
  const dx = useMotionValue(0)
  const dy = useMotionValue(0)
  const tilt = useSpring(useTransform(useVelocity(dx), [-1600, 1600], [-28, 28], { clamp: true }), { stiffness: 320, damping: 20 })
  return (
    <motion.div
      data-card={card}
      className={`card hand-card${sel ? ' selected' : ''}${fib ? ' fib' : ''}${held ? ' held' : ''}${pinned ? ' pinned' : ''}${match ? ' match' : ''}`}
      initial={{ x: at.x, y: 220, rotate: at.rot + 30, opacity: 0 }}
      animate={{ x: at.x, y: at.y, rotate: at.rot, opacity: 1 }}
      exit={{ y: -320, opacity: 0, scale: 0.7, rotate: at.rot * 3, transition: { duration: 0.32, ease: [0.4, 0, 1, 1] } }}
      transition={{ type: 'spring', stiffness: 380, damping: 26 }}
      style={{ zIndex: z }}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        const px = (e.clientX - r.left) / r.width - 0.5
        const py = (e.clientY - r.top) / r.height - 0.5
        e.currentTarget.style.setProperty('--tx', `${(-py * 18).toFixed(2)}deg`)
        e.currentTarget.style.setProperty('--ty', `${(px * 22).toFixed(2)}deg`)
        e.currentTarget.style.setProperty('--gx', `${((px + 0.5) * 100).toFixed(1)}%`)
        e.currentTarget.style.setProperty('--gy', `${((py + 0.5) * 100).toFixed(1)}%`)
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.setProperty('--tx', '0deg')
        e.currentTarget.style.setProperty('--ty', '0deg')
      }}
    >
      <motion.div
        className={`hand-drag${draggable ? ' grabbable' : ''}`}
        drag={draggable}
        dragSnapToOrigin
        dragElastic={1}
        dragMomentum={false}
        dragTransition={{ bounceStiffness: 520, bounceDamping: 26 }}
        style={{ x: dx, y: dy, rotate: tilt }}
        whileDrag={{ scale: 1.08 }}
        onPointerDown={() => {
          moved.current = false
        }}
        onDragStart={() => {
          moved.current = true
          onGrab()
        }}
        onDrag={(_, info) => onMove(info.offset.x)}
        onDragEnd={onDrop}
        onTap={() => {
          if (!moved.current) {
            onPick()
          }
        }}
      >
        <div className="tilt" style={{ animationDelay: `${(bob * -0.37).toFixed(2)}s` }}>
          <CardFace card={card} variant={mark} />
          <div className="shine" />
        </div>
      </motion.div>
    </motion.div>
  )
}

function CountUp({ to, delay }: { to: number; delay: number }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    let raf = 0
    const start = performance.now() + delay
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 600))
      setN(Math.round(to * (1 - Math.pow(1 - t, 3))))
      if (t < 1) {
        raf = requestAnimationFrame(tick)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to, delay])
  return <>{n}</>
}

const INK = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2 + (i % 2 ? 0.18 : -0.1)
  const d = 120 + (i % 3) * 34
  return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.55, s: 8 + (i % 4) * 3 }
})

function Reveal({
  ev,
  rules,
  nameOf,
  colorOf,
  onStamp,
}: {
  ev: CallEvent
  rules: Rules
  nameOf: (id: string, cap?: boolean) => string
  colorOf: (id: string) => string
  onStamp: (bluff: boolean) => void
}) {
  const first = 900
  const step = 420
  const stampAt = first + ev.cards.length * step + 250
  const [stamped, setStamped] = useState(false)
  const [flipped, setFlipped] = useState(0)
  useEffect(() => {
    const ts = ev.cards.map((_, i) =>
      setTimeout(() => {
        sfx.flip()
        setFlipped(i + 1)
      }, first + i * step),
    )
    ts.push(
      setTimeout(() => {
        setStamped(true)
        if (ev.bluff) {
          sfx.caught()
        } else {
          sfx.legit()
        }
        kickBackground(ev.bluff ? 1.6 : 0.8)
        onStamp(ev.bluff)
      }, stampAt),
    )
    return () => ts.forEach(clearTimeout)
  }, [])
  const caller = nameOf(ev.caller, true)
  const plate = (id: string) => `face-plate${stamped ? (ev.loser === id ? ' lose' : ' win') : ''}`
  const take = (id: string) =>
    stamped && ev.loser === id ? (
      <motion.span className="face-take" initial={{ y: 6, scale: 0.4, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ delay: 0.15, type: 'spring', stiffness: 600, damping: 14 }}>
        +{ev.taken}
      </motion.span>
    ) : null
  return (
    <motion.div className="reveal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
      <AnimatePresence>
        {stamped ? <motion.div className={`verdict-flash ${ev.bluff ? 'red' : 'green'}`} initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.9, ease: 'easeOut' }} /> : null}
      </AnimatePresence>
      <div className="reveal-face">
        <motion.div
          className={plate(ev.caller)}
          style={{ '--seat': colorOf(ev.caller) } as React.CSSProperties}
          initial={{ x: -180, opacity: 0, rotate: -8 }}
          animate={{ x: 0, opacity: 1, rotate: -2 }}
          transition={{ type: 'spring', stiffness: 420, damping: 18 }}
        >
          <span className="face-name">{caller}</span>
          <span className="face-role">{nameOf(ev.caller) === 'you' ? 'call bluff' : 'calls bluff'}</span>
          {take(ev.caller)}
        </motion.div>
        <motion.div className="face-vs" initial={{ scale: 0, rotate: -25 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.28, type: 'spring', stiffness: 600, damping: 11 }}>
          vs
          <span className="hi" lang="hi">
            झूठ?
          </span>
        </motion.div>
        <motion.div
          className={plate(ev.target)}
          style={{ '--seat': colorOf(ev.target) } as React.CSSProperties}
          initial={{ x: 180, opacity: 0, rotate: 8 }}
          animate={{ x: 0, opacity: 1, rotate: 2 }}
          transition={{ type: 'spring', stiffness: 420, damping: 18, delay: 0.08 }}
        >
          <span className="face-name">{nameOf(ev.target, true)}</span>
          <span className="face-role">said {countWords(ev.cards.length, ev.claim)}</span>
          {take(ev.target)}
        </motion.div>
      </div>
      <div className="reveal-cards">
        {ev.cards.map((c, i) => {
          const ok = countsAs(c, ev.claim, rules)
          const half = ok && rankOf(c) !== ev.claim
          return (
            <motion.div
              key={c}
              className={`flip${i >= flipped ? ' flip-wait' : ok ? ' shown ok' : ' shown bad'}`}
              style={{ '--i': i } as React.CSSProperties}
              initial={{ y: 80, opacity: 0, rotate: (i - (ev.cards.length - 1) / 2) * 7 }}
              animate={{ y: 0, opacity: 1, rotate: (i - (ev.cards.length - 1) / 2) * 2.5 }}
              transition={{ delay: 0.1 + i * 0.06, type: 'spring', stiffness: 400, damping: 22 }}
            >
              <motion.div
                className="flip-inner"
                initial={{ rotateY: 180 }}
                animate={{ rotateY: 0, scale: [1, 1.15, 1] }}
                transition={{ delay: (first + i * step) / 1000, duration: 0.42, ease: 'easeOut' }}
              >
                <div className="card flip-front">
                  <CardFace card={half ? (`${ev.claim}${suitOf(c)}` as Card) : c} />
                  {half ? <span className="half-tag">was a {rankLabel(rankOf(c))}</span> : null}
                  <motion.div
                    className={`mark ${ok ? 'ok' : 'bad'}`}
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: (first + i * step + 260) / 1000, type: 'spring', stiffness: 700, damping: 14 }}
                  />
                </div>
                <div className="card flip-back">
                  <CardBack />
                </div>
              </motion.div>
            </motion.div>
          )
        })}
      </div>
      <div className="stamp-slot">
        {stamped ? (
          <div className={`ink ${ev.bluff ? 'red' : 'green'}`} aria-hidden="true">
            {INK.map((p, i) => (
              <motion.span
                key={i}
                style={{ width: p.s, height: p.s }}
                initial={{ x: 0, y: 0, scale: 1.2, opacity: 1 }}
                animate={{ x: p.x, y: p.y, scale: 0.3, opacity: 0 }}
                transition={{ duration: 0.65, ease: [0.15, 0.85, 0.3, 1] }}
              />
            ))}
          </div>
        ) : null}
        <AnimatePresence>
          {stamped ? (
            <motion.div
              className={`stamp ${ev.bluff ? 'red' : 'green'}`}
              initial={{ scale: 3.2, opacity: 0, rotate: -18 }}
              animate={{ scale: 1, opacity: 1, rotate: -6 }}
              transition={{ type: 'spring', stiffness: 700, damping: 14 }}
            >
              {ev.bluff ? 'caught' : 'legit'}
              <span className="hi" lang="hi">{ev.bluff ? 'झूठ!' : 'सच'}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>
        <AnimatePresence>
          {stamped ? (
            <motion.div className="reveal-sub" initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }}>
              {nameOf(ev.loser, true)} {nameOf(ev.loser) === 'you' ? 'take' : 'takes'} <CountUp to={ev.taken} delay={150} />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

function GameOver({
  view,
  send,
  nameOf,
  colorOf,
  onReplay,
  onResults,
}: {
  view: View
  send: Room['send']
  nameOf: (id: string | null, cap?: boolean) => string
  colorOf: (id: string) => string
  onReplay: () => void
  onResults: () => void
}) {
  const isHost = view.host === view.you
  const t = view.tourneyGame ? view.tourney : null
  const won = view.winner === view.you
  const ranked = useMemo(() => {
    const placeOf = (id: string) => {
      const i = view.finished.indexOf(id)
      if (i >= 0) {
        return i
      }
      return view.finished.length
    }
    return view.seats.filter((s) => !s.watching).sort((a, b) => Number(a.quit) - Number(b.quit) || placeOf(a.id) - placeOf(b.id) || a.count - b.count)
  }, [view.seats, view.finished])
  const verdicts = useMemo(() => (view.replay ? verdictsOf(view.replay, view.loser) : null), [view.replay, view.loser])
  const last = view.loser === view.you
  const joining = view.seats.filter((s) => s.watching && s.connected)
  return (
    <motion.div className="modal-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="panel over" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 28, delay: 0.25 }}>
        <motion.div className="over-title" initial={{ scale: 1.8, rotate: -4, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.45 }}>
          {won ? 'you win' : `${nameOf(view.winner, true)} wins`}
          <span className="hi" lang="hi">विजेता</span>
        </motion.div>
        <p className="muted">{won ? 'nobody could catch you, nice' : last ? 'most cards left, unlucky' : 'how everyone finished'}</p>
        {joining.length ? <p className="over-joining">{joining.map((s) => (s.id === view.you ? 'you' : s.name)).join(', ')} {joining.length === 1 && joining[0].id !== view.you ? 'joins' : 'join'} next game</p> : null}
        <ul className="standings">
          {ranked.map((s, i) => (
            <motion.li key={s.id} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 30, delay: 0.6 + i * 0.06 }}>
              <span className="dot" style={{ background: colorOf(s.id) }} />
              <span className="seat-name">{s.id === view.you ? 'you' : s.name}</span>
              <span className="muted">{s.quit ? 'left mid game' : view.finished.includes(s.id) ? placeName(view.finished.indexOf(s.id) + 1) : s.id === view.loser ? `last, ${s.count} left` : `${s.count} left`}</span>
              {s.wins > 0 ? <span className="chip gold">{s.wins} {s.wins === 1 ? 'win' : 'wins'}</span> : null}
              {verdicts?.get(s.id) ? (
                <motion.div
                  className="verdict"
                  initial={{ scale: 1.4, opacity: 0, rotate: -3 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 600, damping: 16, delay: 1 + i * 0.18 }}
                >
                  <span className="verdict-title">{verdicts.get(s.id)!.title}</span>
                  <span className="verdict-line">{verdicts.get(s.id)!.line}</span>
                </motion.div>
              ) : null}
            </motion.li>
          ))}
        </ul>
        {t ? <TourneyTable view={view} /> : null}
        {view.replay ? (
          <div className="over-links">
            <button className="link replay-link" onClick={onReplay}>
              watch the replay
            </button>
            {view.recorded ? (
              <button className="link replay-link" onClick={() => downloadGame(view)}>
                download game
              </button>
            ) : null}
          </div>
        ) : null}
        {t && t.done ? (
          <div className="over-actions">
            <Button color="orange" big onClick={onResults}>
              final results
            </Button>
            {isHost ? (
              <Button color="gray" onClick={() => send({ t: 'lobby' })}>
                back to lobby
              </Button>
            ) : null}
          </div>
        ) : t && isHost ? (
          <div className="over-actions">
            <Button color="blue" big onClick={() => send({ t: 'start' })}>
              next game, {t.played + 1} of {t.rounds}
            </Button>
            <Button color="gray" onClick={() => send({ t: 'lobby' })}>
              end tournament
            </Button>
          </div>
        ) : t ? (
          <div className="waiting">waiting for the host to deal game {t.played + 1}<span className="dots" /></div>
        ) : isHost ? (
          <div className="over-actions">
            <Button color="blue" big onClick={() => send({ t: 'start' })}>
              deal again
            </Button>
            <Button color="gray" onClick={() => send({ t: 'lobby' })}>
              back to lobby
            </Button>
          </div>
        ) : (
          <div className="waiting">waiting for the host<span className="dots" /></div>
        )}
      </motion.div>
    </motion.div>
  )
}

function useClock(end: number): number {
  const [, bump] = useState(0)
  useEffect(() => {
    if (!end) {
      return
    }
    const id = window.setInterval(() => bump((n) => n + 1), 250)
    return () => window.clearInterval(id)
  }, [end])
  if (!end) {
    return 0
  }
  return Math.max(0, Math.ceil((end - performance.now()) / 1000))
}

function TurnBar({ end }: { end: number }) {
  const left = Math.max(0, end - performance.now())
  return (
    <span className="turn-bar-clock" aria-hidden="true">
      <span style={{ animationDuration: `${TURN_MS}ms`, animationDelay: `-${TURN_MS - left}ms` }} />
    </span>
  )
}
