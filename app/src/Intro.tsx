import { useEffect, useRef, useState } from 'react'
import { CardBack, CardFace } from './Card'
import { kickBackground } from './Background'
import { RANKS, SUITS, type Card } from '../../shared/engine'

const SPAWN_FROM = 900
const RAMP_END = 4600
const FLASH_AT = 5000
const REVEAL_AT = 5500
const FADE_FOR = 1100

interface Flyer {
  id: number
  card: Card | null
  angle: number
  dist: number
  orbit: number
  spin: number
  scale: number
  dur: number
}

function randomCard(): Card | null {
  if (Math.random() < 0.3) {
    return null
  }
  const r = RANKS[Math.floor(Math.random() * RANKS.length)]
  const s = SUITS[Math.floor(Math.random() * SUITS.length)]
  return `${r}${s}` as Card
}

export function Intro({ onReveal, onDone }: { onReveal: () => void; onDone: () => void }) {
  const [flyers, setFlyers] = useState<Flyer[]>([])
  const [stage, setStage] = useState<'deal' | 'flip' | 'flash' | 'fade'>('deal')
  const [fadeFor, setFadeFor] = useState(FADE_FOR)
  const next = useRef(0)
  const revealed = useRef(false)
  const done = useRef(false)
  const timers = useRef<number[]>([])

  const finish = (fade: number) => {
    if (done.current) {
      return
    }
    if (!revealed.current) {
      revealed.current = true
      onReveal()
    }
    setFadeFor(fade)
    setStage('fade')
    timers.current.push(window.setTimeout(() => {
      done.current = true
      onDone()
    }, fade + 60))
  }

  useEffect(() => {
    const start = performance.now()
    let raf = 0
    let last = start
    const spawn = (now: number) => {
      const t = now - start
      if (t > SPAWN_FROM && t < FLASH_AT) {
        const k = Math.min(1, (t - SPAWN_FROM) / (RAMP_END - SPAWN_FROM))
        const gap = 180 - 174 * Math.pow(k, 0.75)
        if (now - last >= gap) {
          last = now
          const far = Math.hypot(innerWidth, innerHeight) * 0.62
          const batch: Flyer[] = []
          const count = Math.max(1, Math.round(16 / gap))
          for (let n = 0; n < count; n++) {
            next.current += 1
            batch.push({
              id: next.current,
              card: randomCard(),
              angle: Math.random() * 360,
              dist: far * (0.9 + Math.random() * 0.5),
              orbit: 50 + Math.random() * 80,
              spin: (Math.random() - 0.5) * 600,
              scale: 2.2 + Math.random() * 2,
              dur: 1600 - 650 * k + Math.random() * 400,
            })
          }
          setFlyers((l) => [...l, ...batch])
          kickBackground(0.25 + 1.8 * k)
        }
      }
      raf = requestAnimationFrame(spawn)
    }
    raf = requestAnimationFrame(spawn)
    timers.current.push(window.setTimeout(() => setStage('flip'), RAMP_END - 300))
    timers.current.push(window.setTimeout(() => setStage('flash'), FLASH_AT))
    timers.current.push(window.setTimeout(() => finish(FADE_FOR), REVEAL_AT))
    const skip = (e: Event) => {
      if (e instanceof PointerEvent && e.button !== 0) {
        return
      }
      finish(revealed.current ? 250 : 450)
    }
    addEventListener('pointerdown', skip)
    addEventListener('keydown', skip)
    return () => {
      cancelAnimationFrame(raf)
      timers.current.forEach(clearTimeout)
      removeEventListener('pointerdown', skip)
      removeEventListener('keydown', skip)
    }
  }, [])

  const drop = (id: number) => setFlyers((l) => l.filter((f) => f.id !== id))

  return (
    <div className={`intro stage-${stage}`} style={{ '--fade': `${fadeFor}ms` } as React.CSSProperties} aria-hidden="true">
      <div className="intro-dark" />
      <div className="intro-flyers">
        {flyers.map((f) => (
          <div
            key={f.id}
            className="intro-orbit"
            style={{ '--a0': `${f.angle}deg`, '--a1': `${f.angle + f.orbit}deg`, '--dur': `${f.dur}ms` } as React.CSSProperties}
            onAnimationEnd={() => drop(f.id)}
          >
            <div
              className="card intro-fly"
              style={{ '--dist': `${f.dist}px`, '--spin': `${f.spin}deg`, '--s1': f.scale, '--dur': `${f.dur}ms` } as React.CSSProperties}
            >
              {f.card ? <CardFace card={f.card} /> : <CardBack />}
            </div>
          </div>
        ))}
      </div>
      <div className="intro-center">
        <div className="card intro-hero">
          <div className="intro-hero-inner">
            <div className="intro-hero-back">
              <CardBack />
            </div>
            <div className="intro-hero-front">
              <CardFace card="AS" />
            </div>
          </div>
        </div>
      </div>
      <div className="intro-glow" />
      <div className="intro-flash" />
    </div>
  )
}
