import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CardBack, CardFace } from './Card'
import { kickBackground } from './Background'
import { duckMusic, sfx, startMusic } from './audio'

const N = 16
const HERO = 3
const PACE = 1.55
const BASE_TOTAL = 3.6
const BASE_FLIP = 2.95
const TOTAL = BASE_TOTAL * PACE
const FLIP_AT = BASE_FLIP * PACE
const CAUGHT_AT = FLIP_AT + 0.95
const LAND_AT = CAUGHT_AT + 1.15
const LAND_FOR = 0.85
const RISE_FOR = 0.42
const SKIP_FADE = 400
const MOVE_FOR = 0.46

export const INTRO_LENGTH = LAND_AT + LAND_FOR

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

interface Land {
  x: number
  y: number
  w: number
  h: number
}

const LAND_EASE = [0.65, 0, 0.25, 1] as const

function IntroCard({ i, w, h, gated, started, caught, land }: { i: number; w: number; h: number; gated: boolean; started: boolean; caught: boolean; land: Land | null }) {
  const keys = useMemo(() => track(i, w, h), [i, w, h])
  const hero = landing(i) === HERO
  const times = keys.map((k) => k.t / TOTAL)
  const startScale = gated ? 1 : 0.6
  const startOpacity = gated ? 1 : 0
  const rest = { x: keys[0].x, y: keys[0].y, rotate: 0, scale: startScale, opacity: startOpacity }
  return (
    <motion.div
      className={`card intro-card${hero ? ' hero' : ''}${hero && caught && !land ? ' caught' : ''}`}
      style={{ zIndex: landing(i) }}
      initial={rest}
      animate={
        land
          ? hero
            ? { x: land.x, y: land.y, width: land.w, height: land.h, scale: 1, rotate: 0, opacity: 1 }
            : { opacity: 0 }
          : !started
            ? rest
            : {
              x: keys.map((k) => k.x),
              y: keys.map((k) => k.y),
              rotate: keys.map((k) => k.r),
              scale: keys.map((k, n) => (n === 0 ? startScale : k.s ?? 1)),
              opacity: keys.map((_, n) => (n === 0 ? startOpacity : 1)),
            }
      }
      transition={land ? { duration: LAND_FOR, ease: LAND_EASE } : { duration: TOTAL, times, ease: 'easeInOut' }}
    >
      {hero && land ? (
        <>
          <CardFace card="AS" />
          <motion.div className="mark bad" initial={{ scale: 1, opacity: 1 }} animate={{ scale: 0.6, opacity: 0 }} transition={{ duration: 0.2 }} />
        </>
      ) : hero ? (
        <motion.div
          className="intro-flip"
          initial={{ rotateY: 0 }}
          animate={started ? { rotateY: [0, 0, 180] } : { rotateY: 0 }}
          transition={{ duration: TOTAL, times: [0, FLIP_AT / TOTAL, (FLIP_AT + 0.35 * PACE) / TOTAL], ease: 'easeOut' }}
        >
          <div className="intro-side">
            <CardBack />
          </div>
          <div className="intro-side front">
            <CardFace card="AS" />
            {caught ? (
              <motion.div
                className="mark bad"
                initial={{ scale: 0, opacity: 0 }}
                animate={land ? { scale: 0.6, opacity: 0 } : { scale: 1, opacity: 1 }}
                transition={land ? { duration: 0.2 } : { delay: 0.12, type: 'spring', stiffness: 700, damping: 14 }}
              />
            ) : null}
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

function Caught({ leaving }: { leaving: boolean }) {
  return (
    <motion.div className="intro-caught" animate={leaving ? { y: 50, opacity: 0, rotate: -10 } : { y: 0, opacity: 1, rotate: 0 }} transition={{ duration: 0.4, ease: [0.5, 0, 0.9, 0.5] }}>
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
    </motion.div>
  )
}

type Phase = 'gate' | 'moving' | 'run' | 'caught' | 'land' | 'skip'

function heroTarget(): Land | null {
  const slot = document.querySelector('.fan-slot.handoff')
  const hero = document.querySelector<HTMLElement>('.intro-card.hero')
  if (!slot || !hero || !hero.offsetWidth) {
    return null
  }
  const r = slot.getBoundingClientRect()
  if (!r.width) {
    return null
  }
  return {
    x: r.left - innerWidth / 2 + hero.offsetWidth / 2,
    y: r.top - innerHeight / 2 + hero.offsetHeight / 2,
    w: r.width,
    h: r.height,
  }
}

export function Intro({ onReveal, onDone, gated = false }: { onReveal: () => void; onDone: () => void; gated?: boolean }) {
  const [phase, setPhase] = useState<Phase>(gated ? 'gate' : 'run')
  const [land, setLand] = useState<Land | null>(null)
  const stage = useRef<Phase>(gated ? 'gate' : 'run')
  const begun = useRef(false)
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
  const fade = () => {
    go('skip')
    reveal()
    end(SKIP_FADE + 60)
  }
  const begin = () => {
    if (begun.current) {
      return
    }
    begun.current = true
    go('run')
    for (let k = 0; k < N; k++) {
      at((0.75 + k * 0.045) * PACE, () => sfx.card(0))
    }
    for (let d = 0; d < N - 1 - HERO; d++) {
      at((1.7 + d * 0.085 + 0.12) * PACE, () => sfx.card(0))
    }
    at(0.75 * PACE, () => kickBackground(0.6))
    at(FLIP_AT, () => sfx.flip())
    at(FLIP_AT + 0.2 * PACE, () => kickBackground(1.4))
    at(CAUGHT_AT - RISE_FOR, () => {
      if (stage.current === 'run') {
        sfx.riser(RISE_FOR)
      }
    })
    at(CAUGHT_AT, () => {
      if (stage.current !== 'run') {
        return
      }
      go('caught')
      sfx.slam()
      duckMusic(0.2, 1.05)
      kickBackground(2)
      navigator.vibrate?.([80, 30, 40])
    })
    at(LAND_AT, () => {
      if (stage.current !== 'caught') {
        return
      }
      reveal()
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (stage.current !== 'caught') {
            return
          }
          const target = heroTarget()
          if (!target) {
            fade()
            return
          }
          setLand(target)
          go('land')
          sfx.sweep()
          timers.current.push(window.setTimeout(() => sfx.card(0), LAND_FOR * 1000 - 60))
          end(LAND_FOR * 1000 + 40)
        }),
      )
    })
  }
  const play = () => {
    if (stage.current !== 'gate') {
      return
    }
    go('moving')
    startMusic()
    timers.current.push(window.setTimeout(begin, MOVE_FOR * 1000))
  }

  useEffect(() => {
    if (!gated) {
      begin()
    }
    const onInput = (e: Event) => {
      if (stage.current === 'gate') {
        if (e instanceof KeyboardEvent && !e.repeat && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          play()
        }
        return
      }
      if (e instanceof PointerEvent && e.button !== 0) {
        return
      }
      if (e instanceof KeyboardEvent && e.repeat) {
        return
      }
      if (stage.current !== 'run' && stage.current !== 'caught') {
        return
      }
      fade()
    }
    addEventListener('pointerdown', onInput)
    addEventListener('keydown', onInput)
    return () => {
      timers.current.forEach(clearTimeout)
      timers.current = []
      begun.current = false
      removeEventListener('pointerdown', onInput)
      removeEventListener('keydown', onInput)
    }
  }, [])

  const waiting = phase === 'gate' || phase === 'moving'
  const settling = phase === 'land'
  const caught = phase === 'caught' || settling
  return (
    <div
      className={`intro${waiting ? ' gating' : ''}${phase === 'skip' ? ' fading' : ''}${settling ? ' landing' : ''}`}
      style={{ '--fade': `${SKIP_FADE}ms` } as React.CSSProperties}
      aria-hidden={phase !== 'gate'}
    >
      <motion.div className="intro-dark" animate={{ opacity: settling ? 0 : 1 }} transition={{ duration: LAND_FOR * 0.9, ease: 'easeInOut' }} />
      <div className={`intro-table${phase === 'caught' ? ' shake' : ''}`}>
        <motion.div animate={{ opacity: settling ? 0 : 1 }} transition={{ duration: 0.35 }}>
          {waiting ? null : <div className="intro-glow" />}
        </motion.div>
        <motion.div
          className="intro-deck"
          initial={gated ? { y: -150, rotate: -8, opacity: 0 } : false}
          animate={phase === 'gate' ? { y: [-112, -120, -112], rotate: -4, opacity: 1 } : { y: 0, rotate: 0, opacity: 1 }}
          transition={
            phase === 'gate'
              ? { y: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }, rotate: { type: 'spring', stiffness: 220, damping: 18 }, opacity: { duration: 0.4 } }
              : { type: 'spring', stiffness: 260, damping: 24 }
          }
        >
          {Array.from({ length: N }, (_, i) => (
            <IntroCard key={i} i={i} w={size.w} h={size.h} gated={gated} started={!waiting} caught={caught} land={settling ? land : null} />
          ))}
        </motion.div>
        {caught ? <Caught leaving={settling} /> : null}
      </div>
      <AnimatePresence>
        {phase === 'gate' ? (
          <motion.div key="play" className="gate-ui" exit={{ opacity: 0, y: 24, scale: 0.9, transition: { duration: 0.22, ease: 'easeIn' } }}>
            <motion.button
              className="gate-play"
              onClick={play}
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.25, type: 'spring', stiffness: 420, damping: 16 }}
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.93 }}
            >
              <span>play</span>
              <span className="hi" lang="hi">
                खेलो
              </span>
            </motion.button>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {phase === 'caught' ? <motion.div className="verdict-flash red" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 1, ease: 'easeOut' }} /> : null}
    </div>
  )
}
