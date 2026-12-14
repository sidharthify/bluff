import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AnimatePresence, motion, MotionConfig, useMotionValue, useSpring, useTransform, useVelocity } from 'motion/react'
import '@fontsource/jersey-10/400.css'
import '@fontsource/special-elite/400.css'
import '@fontsource/yatra-one/400.css'
import './styles.css'
import { Background, kickBackground, setMood } from './Background'
import { Effects } from './Effects'
import { forgetTab, freshToken, SavedSeat, savedSeat, tabSeat, useRoom } from './net'
import { sfx, startMusic, useAudio } from './audio'
import { Admin } from './Admin'
import { Lobby } from './Lobby'
import { Table } from './Table'
import { About, Button, Help, SettingsButton, Toasts } from './ui'
import { DECK_TOP, Intro } from './Intro'
import { getSettings } from './settings'
import { CardBack, CardFace } from './Card'
import type { Card } from '../../shared/engine'

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

function newCode(): string {
  let c = ''
  for (let i = 0; i < 4; i++) {
    c += ALPHA[Math.floor(Math.random() * ALPHA.length)]
  }
  return c
}

function readHash(): string {
  const h = location.hash.replace('#', '').toUpperCase()
  if (/^[A-Z]{4}$/.test(h)) {
    return h
  }
  return ''
}

const FAN: { card: Card | null; x: number; r: number; y: number }[] = [
  { card: '7H', x: -150, r: -16, y: 22 },
  { card: null, x: -76, r: -8, y: 6 },
  { card: 'AS', x: 0, r: 0, y: 0 },
  { card: null, x: 76, r: 8, y: 6 },
  { card: 'KD', x: 150, r: 16, y: 22 },
]

type FanSpot = (typeof FAN)[number]

function FanCard({ f, i }: { f: FanSpot; i: number }) {
  const [picked, setPicked] = useState(false)
  const [held, setHeld] = useState(false)
  const moved = useRef(false)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const tilt = useSpring(useTransform(useVelocity(x), [-1600, 1600], [-30, 30], { clamp: true }), { stiffness: 320, damping: 20 })
  const depth = 5 - Math.abs(i - 2)
  return (
    <motion.div
      className={`fan-slot${picked ? ' selected' : ''}${held ? ' dragging' : ''}`}
      style={{ zIndex: held ? 30 : picked ? 10 + depth : depth }}
      initial={{ x: 0, y: 40, opacity: 0, scale: 0.6 }}
      animate={{ x: f.x, y: f.y, opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.2 + Math.abs(i - 2) * 0.07 }}
    >
      <motion.div className="fan-lift" animate={{ y: picked ? -22 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 22 }}>
        <motion.div
          className="fan-grab"
          drag
          dragSnapToOrigin
          dragElastic={1}
          dragMomentum={false}
          dragTransition={{ bounceStiffness: 520, bounceDamping: 24 }}
          style={{ x, y, rotate: tilt }}
          whileHover={{ scale: 1.06 }}
          whileDrag={{ scale: 1.12 }}
          onPointerDown={() => {
            moved.current = false
          }}
          onDragStart={() => {
            moved.current = true
            setHeld(true)
            sfx.card(0)
          }}
          onDragEnd={() => setHeld(false)}
          onTap={() => {
            if (moved.current) {
              return
            }
            if (picked) {
              sfx.deselect()
            } else {
              sfx.select()
            }
            setPicked(!picked)
          }}
        >
          <motion.div
            style={{ width: '100%', height: '100%' }}
            initial={{ rotate: 0 }}
            animate={{ rotate: f.r }}
            transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.2 + Math.abs(i - 2) * 0.07 }}
          >
            <div className="sway" style={{ animationDelay: `${i * -0.8}s` }}>
              {f.card ? <CardFace card={f.card} /> : <CardBack />}
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </motion.div>
  )
}

function Fan() {
  return (
    <div className="fan" aria-hidden="true">
      {FAN.map((f, i) => (
        <FanCard key={i} f={f} i={i} />
      ))}
    </div>
  )
}

function Title() {
  return (
    <div className="title-wrap">
      <h1 className="title">
        {'bluff'.split('').map((ch, i) => (
          <motion.span
            key={i}
            initial={{ y: -60, opacity: 0, rotate: -20, filter: 'blur(6px)' }}
            animate={{ y: 0, opacity: 1, rotate: 0, filter: 'blur(0px)' }}
            transition={{ type: 'spring', stiffness: 400, damping: 14, delay: 0.08 * i }}
            whileHover={{ y: -16, rotate: i % 2 ? 7 : -7, transition: { type: 'spring', stiffness: 600, damping: 10 } }}
            whileTap={{ scale: 0.86 }}
          >
            <span className="wobble" style={{ animationDelay: `${i * -0.35}s` }}>{ch}</span>
          </motion.span>
        ))}
      </h1>
      <motion.span className="hi title-hi" lang="hi" aria-label="झांसा" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}>
        {['झां', 'सा'].map((g, i) => (
          <span key={g} className="wobble-hi" aria-hidden="true" style={{ animationDelay: `${(i + 5) * -0.35}s` }}>
            {g}
          </span>
        ))}
      </motion.span>
    </div>
  )
}

function Home({ code, onGo }: { code: string; onGo: (code: string, seat: SavedSeat) => void }) {
  const saved = code ? savedSeat(code) : null
  const { blocked } = useAudio()
  useEffect(() => {
    setMood('menu')
    kickBackground(1.8)
  }, [])
  const [fresh, setFresh] = useState(!saved)
  const [name, setName] = useState(localStorage.getItem('bluff.name') || '')
  const [join, setJoin] = useState(code)
  const ok = name.trim().length > 0
  const go = (c: string) => {
    if (!ok) {
      return
    }
    startMusic()
    localStorage.setItem('bluff.name', name.trim())
    onGo(c, { token: freshToken(), name: name.trim(), at: Date.now() })
  }
  const rejoin = () => {
    if (saved) {
      startMusic()
      onGo(code, saved)
    }
  }
  return (
    <div className="home">
      <Fan />
      <Title />
      <motion.p className="tag" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.5 }}>
        the bluffing card game, for 2 to 6 players
      </motion.p>
      <motion.div className="panel home-panel" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4, type: 'spring', stiffness: 260, damping: 22 }}>
        {saved && !fresh ? (
          <>
            <p className="muted center-text">you were in room {code} before</p>
            <Button color="blue" big onClick={rejoin}>
              rejoin as {saved.name}
            </Button>
            <button className="link" onClick={() => setFresh(true)}>
              join as someone new instead
            </button>
          </>
        ) : (
          <>
            <label className="field">
              <span>your name</span>
              <input
                autoFocus
                maxLength={16}
                value={name}
                placeholder="what do they call you"
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    go(code || (join.length === 4 ? join : newCode()))
                  }
                }}
              />
            </label>
            {code ? (
              <Button color="blue" big disabled={!ok} onClick={() => go(code)}>
                join {code}
              </Button>
            ) : (
              <>
                <Button color="blue" big disabled={!ok} onClick={() => go(newCode())}>
                  make a room
                </Button>
                <Button
                  color="green"
                  big
                  disabled={!ok}
                  onClick={() => {
                    const c = newCode()
                    sessionStorage.setItem(`bluff.bots.${c}`, '1')
                    go(c)
                  }}
                >
                  play with bots
                </Button>
                <div className="or">or join one</div>
                <div className="join-row">
                  <input
                    className="code-input"
                    maxLength={4}
                    value={join}
                    placeholder="CODE"
                    onChange={(e) => setJoin(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && join.length === 4) {
                        go(join)
                      }
                    }}
                  />
                  <Button color="orange" disabled={!ok || join.length !== 4} onClick={() => go(join)}>
                    join
                  </Button>
                </div>
              </>
            )}
            {saved ? (
              <button className="link" onClick={() => setFresh(false)}>
                actually, rejoin as {saved.name}
              </button>
            ) : null}
          </>
        )}
      </motion.div>
      <motion.div className="home-links" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
        <Help />
        <SettingsButton />
        <About />
      </motion.div>
      <AnimatePresence>
        {blocked ? (
          <motion.p className="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ delay: 1.2 }}>
            click anywhere for music
          </motion.p>
        ) : null}
      </AnimatePresence>
      <p className="credits">
        <span>
          made by <a href="https://sidharthify.tech" target="_blank" rel="noopener">sidharthify</a>
        </span>
        <span className="sep">/</span>
        <a href="https://github.com/sidharthify" target="_blank" rel="noopener">github</a>
        <span className="sep">/</span>
        <span>
          heavily inspired by <a href="https://www.playbalatro.com" target="_blank" rel="noopener">balatro</a>
        </span>
        <span className="sep">/</span>
        <span>
          music, <a href="https://soundcloud.com/siddhi-846244093/apes-n-japes" target="_blank" rel="noopener">"Apes n' Japes"</a> by Siddhi
        </span>
      </p>
    </div>
  )
}

function Room({ code, seat, onLeave }: { code: string; seat: SavedSeat; onLeave: () => void }) {
  const room = useRoom(code, seat)
  const latest = room.frames.current.length ? room.frames.current[room.frames.current.length - 1].view : null
  const inGame = latest !== null && latest.phase !== 'lobby'
  useEffect(() => {
    setMood(inGame ? 'table' : 'lobby')
    if (inGame) {
      kickBackground(1.2)
    }
  }, [inGame])
  let body
  if (room.denied) {
    body = (
      <div className="home" key="denied">
        <Title />
        <div className="panel home-panel">
          <p className="denied">{room.denied}</p>
          <Button color="blue" onClick={onLeave}>
            back
          </Button>
        </div>
      </div>
    )
  } else if (!latest) {
    body = (
      <div className="home" key="loading">
        <div className="loading">
          connecting<span className="dots" />
        </div>
      </div>
    )
  } else if (inGame) {
    body = (
      <motion.div key="table" className="screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <Table room={room} onLeave={onLeave} />
      </motion.div>
    )
  } else {
    body = (
      <motion.div key="lobby" className="screen" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
        <Lobby view={latest} send={room.send} status={room.status} onLeave={onLeave} />
      </motion.div>
    )
  }
  return (
    <>
      <AnimatePresence mode="wait">{body}</AnimatePresence>
      <Toasts items={room.toasts} />
    </>
  )
}

function isAdmin(): boolean {
  return location.hash.toLowerCase() === '#admin'
}

function wantIntro(): boolean {
  if (isAdmin() || !getSettings().intro || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false
  }
  const c = readHash()
  return !(c && tabSeat(c))
}

function Gate({ seamless, onGo }: { seamless: boolean; onGo: () => void }) {
  const [going, setGoing] = useState(false)
  const gone = useRef(false)
  const go = () => {
    if (gone.current) {
      return
    }
    gone.current = true
    setGoing(true)
    startMusic()
    window.setTimeout(onGo, seamless ? 460 : 0)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) {
        return
      }
      e.preventDefault()
      go()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  return (
    <motion.div className="gate" exit={seamless ? { opacity: 1, transition: { duration: 0 } } : { opacity: 0, transition: { duration: 0.45 } }}>
      <div className="gate-deck">
        <motion.div
          className="card gate-card"
          initial={{ y: -150, opacity: 0, rotate: -8 }}
          animate={going ? { y: DECK_TOP, rotate: 0, opacity: 1 } : { y: [-112, -120, -112], rotate: -4, opacity: 1 }}
          transition={
            going
              ? { type: 'spring', stiffness: 260, damping: 24 }
              : { y: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }, rotate: { type: 'spring', stiffness: 220, damping: 18 }, opacity: { duration: 0.4 } }
          }
        >
          <CardBack />
        </motion.div>
      </div>
      <div className="gate-ui">
        <motion.button
          className="gate-play"
          onClick={go}
          disabled={going}
          initial={{ scale: 0.7, opacity: 0 }}
          animate={going ? { scale: 0.85, opacity: 0, y: 24 } : { scale: 1, opacity: 1, y: 0 }}
          transition={going ? { duration: 0.22, ease: 'easeIn' } : { delay: 0.25, type: 'spring', stiffness: 420, damping: 16 }}
          whileHover={going ? undefined : { scale: 1.07 }}
          whileTap={going ? undefined : { scale: 0.93 }}
        >
          <span>play</span>
          <span className="hi" lang="hi">
            खेलो
          </span>
        </motion.button>
      </div>
    </motion.div>
  )
}

function App() {
  const [gate, setGate] = useState(() => !isAdmin() && !(navigator.userActivation?.hasBeenActive ?? false))
  const [fromGate] = useState(gate)
  const [intro, setIntro] = useState(wantIntro)
  const [revealed, setRevealed] = useState(!intro)
  const [admin, setAdmin] = useState(isAdmin())
  const [code, setCode] = useState(readHash())
  const [seat, setSeat] = useState<SavedSeat | null>(() => (readHash() ? tabSeat(readHash()) : null))
  useEffect(() => {
    const on = () => {
      const c = readHash()
      setAdmin(isAdmin())
      setCode(c)
      setSeat(c ? tabSeat(c) : null)
    }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  useEffect(() => {
    const kick = () => {
      startMusic()
      removeEventListener('pointerdown', kick)
      removeEventListener('keydown', kick)
    }
    addEventListener('pointerdown', kick)
    addEventListener('keydown', kick)
    return () => {
      removeEventListener('pointerdown', kick)
      removeEventListener('keydown', kick)
    }
  }, [])
  const leave = () => {
    if (code) {
      forgetTab(code)
    }
    history.replaceState(null, '', location.pathname)
    setAdmin(false)
    setCode('')
    setSeat(null)
  }
  return (
    <>
      <Background />
      <Effects />
      <AnimatePresence>{gate ? <Gate key="gate" seamless={intro} onGo={() => setGate(false)} /> : null}</AnimatePresence>
      {intro && !gate ? <Intro fromGate={fromGate} onReveal={() => setRevealed(true)} onDone={() => setIntro(false)} /> : null}
      {!revealed ? null : admin ? (
        <Admin onLeave={leave} />
      ) : code && seat ? (
        <Room key={`${code}-${seat.token}`} code={code} seat={seat} onLeave={leave} />
      ) : (
        <Home
          key={code}
          code={code}
          onGo={(c, s) => {
            history.replaceState(null, '', `#${c}`)
            setCode(c)
            setSeat(s)
          }}
        />
      )}
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
)
