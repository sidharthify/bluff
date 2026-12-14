import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { CardBack, CardFace } from './Card'
import { kickBackground } from './Background'
import { sfx } from './audio'

const N = 16
const HERO = 3
const PACE = 1.55
const BASE_TOTAL = 3.6
const BASE_FLIP = 2.95
const TOTAL = BASE_TOTAL * PACE
const FLIP_AT = BASE_FLIP * PACE
const CAUGHT_AT = FLIP_AT + 0.95
const BREAK_AT = CAUGHT_AT + 1.15
const BREAK_FOR = 0.95
const SKIP_FADE = 400

export const INTRO_LENGTH = BREAK_AT

interface Key {
  t: number
  x: number
  y: number
  r: number
  s?: number
}

function stackY(n: number) {
  return -n * 0.9
}

export const DECK_TOP = stackY(N - 1)

function seed(i: number) {
  const s = Math.sin(i * 91.7 + 13.1) * 43758.5
  return s - Math.floor(s)
}

function track(i: number, w: number, h: number): Key[] {
  const unit = Math.min(124, Math.max(76, w * 0.085)) / 92
  const side = 82 * unit
  const left = i < N / 2
  const j = left ? i : i - N / 2
  const k = left ? j * 2 : j * 2 + 1
  const half = { x: left ? -side : side, y: stackY(j), r: left ? -7 : 7 }
  const keys: Key[] = [
    { t: 0, x: 0, y: stackY(i), r: 0 },
    { t: 0.35, x: 0, y: stackY(i), r: 0 },
    { t: 0.62, ...half },
  ]
  const land = 0.75 + k * 0.045
  keys.push({ t: land - 0.13, ...half })
  keys.push({ t: land - 0.06, x: half.x * 0.45, y: stackY(k) - 22 * unit, r: half.r * 0.4 })
  keys.push({ t: land, x: 0, y: stackY(k), r: 0 })
  const d = N - 1 - k
  if (k > HERO) {
    const seat = d % 4
    const far = 92 * unit * 1.6
    const fx = Math.max(w * 0.62, w / 2 + far)
    const fy = Math.max(h * 0.62, h / 2 + far)
    const reach = [
      { x: 0, y: fy },
      { x: -fx, y: 0 },
      { x: 0, y: -fy },
      { x: fx, y: 0 },
    ][seat]
    const start = 1.7 + d * 0.085
    keys.push({ t: start, x: 0, y: stackY(k), r: 0 })
    keys.push({ t: start + 0.34, x: reach.x + (seed(i) - 0.5) * 60, y: reach.y + (seed(i + 7) - 0.5) * 40, r: seat * 90 + (seed(i + 3) - 0.5) * 50, s: 0.9 })
  } else if (k < HERO) {
    keys.push({ t: BASE_FLIP - 0.2, x: 0, y: stackY(k), r: 0 })
    keys.push({ t: BASE_FLIP + 0.2, x: 0, y: stackY(k) + 30 * unit, r: (k - 1) * 4, s: 0.85 })
  } else {
    keys.push({ t: BASE_FLIP - 0.25, x: 0, y: stackY(k), r: 0 })
    keys.push({ t: BASE_FLIP + 0.25, x: 0, y: -18 * unit, r: -3, s: 1.75 })
    keys.push({ t: BASE_FLIP + 0.45, x: 0, y: -14 * unit, r: 0, s: 1.65 })
  }
  keys.push({ ...keys[keys.length - 1], t: BASE_TOTAL })
  return keys.map((key) => ({ ...key, t: key.t * PACE }))
}

function landing(i: number) {
  const left = i < N / 2
  const j = left ? i : i - N / 2
  return left ? j * 2 : j * 2 + 1
}

function IntroCard({ i, w, h, fromGate, caught }: { i: number; w: number; h: number; fromGate: boolean; caught: boolean }) {
  const keys = useMemo(() => track(i, w, h), [i, w, h])
  const hero = landing(i) === HERO
  const times = keys.map((k) => k.t / TOTAL)
  const startScale = fromGate ? 1 : 0.6
  const startOpacity = fromGate ? 1 : 0
  return (
    <motion.div
      className={`card intro-card${hero ? ' hero' : ''}${hero && caught ? ' caught' : ''}`}
      style={{ zIndex: landing(i) }}
      initial={{ x: keys[0].x, y: keys[0].y, rotate: 0, scale: startScale, opacity: startOpacity }}
      animate={{
        x: keys.map((k) => k.x),
        y: keys.map((k) => k.y),
        rotate: keys.map((k) => k.r),
        scale: keys.map((k, n) => (n === 0 ? startScale : k.s ?? 1)),
        opacity: keys.map((_, n) => (n === 0 ? startOpacity : 1)),
      }}
      transition={{ duration: TOTAL, times, ease: 'easeInOut' }}
    >
      {hero ? (
        <motion.div
          className="intro-flip"
          initial={{ rotateY: 0 }}
          animate={{ rotateY: [0, 0, 180] }}
          transition={{ duration: TOTAL, times: [0, FLIP_AT / TOTAL, (FLIP_AT + 0.35 * PACE) / TOTAL], ease: 'easeOut' }}
        >
          <div className="intro-side">
            <CardBack />
          </div>
          <div className="intro-side front">
            <CardFace card="AS" />
            {caught ? <motion.div className="mark bad" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.12, type: 'spring', stiffness: 700, damping: 14 }} /> : null}
          </div>
        </motion.div>
      ) : (
        <CardBack />
      )}
    </motion.div>
  )
}

const INK = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2 + (i % 2 ? 0.2 : -0.12)
  const d = 140 + (i % 3) * 40
  return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.6, s: 9 + (i % 4) * 3 }
})

function Caught() {
  return (
    <div className="intro-caught">
      <div className="ink red" aria-hidden="true">
        {INK.map((p, i) => (
          <motion.span
            key={i}
            style={{ width: p.s, height: p.s }}
            initial={{ x: 0, y: 0, scale: 1.2, opacity: 1 }}
            animate={{ x: p.x, y: p.y, scale: 0.3, opacity: 0 }}
            transition={{ duration: 0.7, ease: [0.15, 0.85, 0.3, 1] }}
          />
        ))}
      </div>
      <motion.div className="stamp red" initial={{ scale: 3.4, opacity: 0, rotate: -20 }} animate={{ scale: 1, opacity: 1, rotate: -8 }} transition={{ type: 'spring', stiffness: 700, damping: 14 }}>
        caught
        <span className="hi" lang="hi">
          झूठ!
        </span>
      </motion.div>
    </div>
  )
}

function edge(a: number): [number, number] {
  const c = Math.cos(a)
  const s = Math.sin(a)
  const t = 50 / Math.max(Math.abs(c), Math.abs(s))
  return [50 + c * t, 50 + s * t]
}

const CORNERS: [number, number, number][] = [
  [Math.PI / 4, 100, 100],
  [(3 * Math.PI) / 4, 0, 100],
  [(5 * Math.PI) / 4, 0, 0],
  [(7 * Math.PI) / 4, 100, 0],
]

const SHARD_COUNT = 9

function angleOf(n: number) {
  return (n / SHARD_COUNT) * Math.PI * 2 + (n % 2 ? 0.17 : -0.09)
}

const SHARDS = Array.from({ length: SHARD_COUNT }, (_, i) => {
  const a = angleOf(i)
  const b = i === SHARD_COUNT - 1 ? angleOf(0) + Math.PI * 2 : angleOf(i + 1)
  const pts: [number, number][] = [[52, 47], edge(a)]
  const between: [number, number, number][] = []
  for (const [ca, cx, cy] of CORNERS) {
    for (const turn of [-Math.PI * 2, 0, Math.PI * 2]) {
      if (ca + turn > a && ca + turn < b) {
        between.push([ca + turn, cx, cy])
      }
    }
  }
  between.sort((p, q) => p[0] - q[0])
  for (const [, cx, cy] of between) {
    pts.push([cx, cy])
  }
  pts.push(edge(b))
  const mid = (a + b) / 2
  return {
    clip: `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(', ')})`,
    dx: Math.cos(mid),
    dy: Math.sin(mid),
    spin: (i % 2 ? 1 : -1) * (10 + (i % 3) * 7),
  }
})

function Shards({ w, h }: { w: number; h: number }) {
  const far = Math.max(w, h) * 0.45
  return (
    <>
      {SHARDS.map((s, i) => (
        <motion.div
          key={i}
          className="intro-shard"
          style={{ clipPath: s.clip }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
          animate={{ x: s.dx * far, y: s.dy * far + h * 0.25, rotate: s.spin, opacity: 0 }}
          transition={{ duration: BREAK_FOR, delay: i * 0.015, ease: [0.55, 0, 0.85, 0.35] }}
        />
      ))}
    </>
  )
}

type Phase = 'run' | 'caught' | 'break' | 'skip'

export function Intro({ onReveal, onDone, fromGate = false }: { onReveal: () => void; onDone: () => void; fromGate?: boolean }) {
  const [phase, setPhase] = useState<Phase>('run')
  const stage = useRef<Phase>('run')
  const revealed = useRef(false)
  const done = useRef(false)
  const timers = useRef<number[]>([])
  const size = useMemo(() => ({ w: innerWidth, h: innerHeight }), [])

  const go = (p: Phase) => {
    stage.current = p
    setPhase(p)
  }
  const reveal = () => {
    if (!revealed.current) {
      revealed.current = true
      onReveal()
    }
  }
  const end = (after: number) => {
    timers.current.push(
      window.setTimeout(() => {
        if (!done.current) {
          done.current = true
          onDone()
        }
      }, after),
    )
  }
  const at = (seconds: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, seconds * 1000))
  }

  useEffect(() => {
    for (let k = 0; k < N; k++) {
      at((0.75 + k * 0.045) * PACE, () => sfx.card(0))
    }
    for (let d = 0; d < N - 1 - HERO; d++) {
      at((1.7 + d * 0.085 + 0.12) * PACE, () => sfx.card(0))
    }
    at(0.75 * PACE, () => kickBackground(0.6))
    at(FLIP_AT, () => sfx.flip())
    at(FLIP_AT + 0.2 * PACE, () => kickBackground(1.4))
    at(CAUGHT_AT, () => {
      if (stage.current !== 'run') {
        return
      }
      go('caught')
      sfx.caught()
      kickBackground(1.8)
      navigator.vibrate?.([60, 40, 60])
    })
    at(BREAK_AT, () => {
      if (stage.current !== 'caught') {
        return
      }
      go('break')
      reveal()
      sfx.sweep()
      kickBackground(2)
      end(BREAK_FOR * 1000 + 120)
    })
    const skip = (e: Event) => {
      if (e instanceof PointerEvent && e.button !== 0) {
        return
      }
      if (e instanceof KeyboardEvent && e.repeat) {
        return
      }
      if (stage.current === 'break' || stage.current === 'skip') {
        return
      }
      go('skip')
      reveal()
      end(SKIP_FADE + 60)
    }
    addEventListener('pointerdown', skip)
    addEventListener('keydown', skip)
    return () => {
      timers.current.forEach(clearTimeout)
      timers.current = []
      removeEventListener('pointerdown', skip)
      removeEventListener('keydown', skip)
    }
  }, [])

  const caught = phase === 'caught' || phase === 'break'
  return (
    <div className={`intro${phase === 'skip' ? ' fading' : ''}${phase === 'break' ? ' breaking' : ''}`} style={{ '--fade': `${SKIP_FADE}ms` } as React.CSSProperties} aria-hidden="true">
      {phase === 'break' ? <Shards w={size.w} h={size.h} /> : <div className="intro-dark" />}
      <motion.div
        className={`intro-table${phase === 'caught' ? ' shake' : ''}`}
        animate={phase === 'break' ? { scale: 1.3, opacity: 0, filter: 'blur(6px)' } : { scale: 1, opacity: 1, filter: 'blur(0px)' }}
        transition={{ duration: 0.45, ease: [0.4, 0, 1, 1] }}
      >
        <div className="intro-glow" />
        {Array.from({ length: N }, (_, i) => (
          <IntroCard key={i} i={i} w={size.w} h={size.h} fromGate={fromGate} caught={caught} />
        ))}
        {caught ? <Caught /> : null}
      </motion.div>
      {phase === 'caught' ? <motion.div className="verdict-flash red" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 1, ease: 'easeOut' }} /> : null}
    </div>
  )
}
