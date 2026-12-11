import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { CardBack, CardFace } from './Card'
import { kickBackground } from './Background'

const N = 16
const HERO = 3
const TOTAL = 3.6
const FLIP_AT = 2.95
const REVEAL_AT = 3500
const FADE_FOR = 700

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
    keys.push({ t: FLIP_AT - 0.2, x: 0, y: stackY(k), r: 0 })
    keys.push({ t: FLIP_AT + 0.2, x: 0, y: stackY(k) + 30 * unit, r: (k - 1) * 4, s: 0.85 })
  } else {
    keys.push({ t: FLIP_AT - 0.25, x: 0, y: stackY(k), r: 0 })
    keys.push({ t: FLIP_AT + 0.25, x: 0, y: -18 * unit, r: -3, s: 1.75 })
    keys.push({ t: FLIP_AT + 0.45, x: 0, y: -14 * unit, r: 0, s: 1.65 })
  }
  keys.push({ ...keys[keys.length - 1], t: TOTAL })
  return keys
}

function landing(i: number) {
  const left = i < N / 2
  const j = left ? i : i - N / 2
  return left ? j * 2 : j * 2 + 1
}

function IntroCard({ i, w, h }: { i: number; w: number; h: number }) {
  const keys = useMemo(() => track(i, w, h), [i, w, h])
  const hero = landing(i) === HERO
  const times = keys.map((k) => k.t / TOTAL)
  return (
    <motion.div
      className={`card intro-card${hero ? ' hero' : ''}`}
      style={{ zIndex: landing(i) }}
      initial={{ x: keys[0].x, y: keys[0].y, rotate: 0, scale: 0.6, opacity: 0 }}
      animate={{
        x: keys.map((k) => k.x),
        y: keys.map((k) => k.y),
        rotate: keys.map((k) => k.r),
        scale: keys.map((k, n) => (n === 0 ? 0.6 : k.s ?? 1)),
        opacity: keys.map((_, n) => (n === 0 ? 0 : 1)),
      }}
      transition={{ duration: TOTAL, times, ease: 'easeInOut' }}
    >
      {hero ? (
        <motion.div
          className="intro-flip"
          initial={{ rotateY: 0 }}
          animate={{ rotateY: [0, 0, 180] }}
          transition={{ duration: TOTAL, times: [0, FLIP_AT / TOTAL, (FLIP_AT + 0.35) / TOTAL], ease: 'easeOut' }}
        >
          <div className="intro-side">
            <CardBack />
          </div>
          <div className="intro-side front">
            <CardFace card="AS" />
          </div>
        </motion.div>
      ) : (
        <CardBack />
      )}
    </motion.div>
  )
}

export function Intro({ onReveal, onDone }: { onReveal: () => void; onDone: () => void }) {
  const [fading, setFading] = useState(false)
  const [fadeFor, setFadeFor] = useState(FADE_FOR)
  const revealed = useRef(false)
  const done = useRef(false)
  const timers = useRef<number[]>([])
  const size = useMemo(() => ({ w: innerWidth, h: innerHeight }), [])

  const finish = (fade: number) => {
    if (done.current) {
      return
    }
    if (!revealed.current) {
      revealed.current = true
      onReveal()
    }
    setFadeFor(fade)
    setFading(true)
    timers.current.push(
      window.setTimeout(() => {
        done.current = true
        onDone()
      }, fade + 60),
    )
  }

  useEffect(() => {
    timers.current.push(window.setTimeout(() => kickBackground(0.6), 750))
    timers.current.push(window.setTimeout(() => kickBackground(1.6), (FLIP_AT + 0.2) * 1000))
    timers.current.push(window.setTimeout(() => finish(FADE_FOR), REVEAL_AT))
    const skip = (e: Event) => {
      if (e instanceof PointerEvent && e.button !== 0) {
        return
      }
      finish(revealed.current ? 250 : 400)
    }
    addEventListener('pointerdown', skip)
    addEventListener('keydown', skip)
    return () => {
      timers.current.forEach(clearTimeout)
      removeEventListener('pointerdown', skip)
      removeEventListener('keydown', skip)
    }
  }, [])

  return (
    <div className={`intro${fading ? ' fading' : ''}`} style={{ '--fade': `${fadeFor}ms` } as React.CSSProperties} aria-hidden="true">
      <div className="intro-dark" />
      <div className="intro-glow" />
      <div className="intro-table">
        {Array.from({ length: N }, (_, i) => (
          <IntroCard key={i} i={i} w={size.w} h={size.h} />
        ))}
      </div>
    </div>
  )
}
