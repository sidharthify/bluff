import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { View } from '../../../shared/room'
import ART from '../../../assets/art/guide.json'
import type { LocalTable } from '../local'
import type { RoomConn } from '../net'
import { pixelArt, Pixels } from '../sprites'
import { Button, placeName } from '../ui'
import { sfx } from '../audio'
import type { Step } from './lesson'
import { TIPS, TipCtx } from './tips'

const IDLE = pixelArt(ART.idle.rows, ART.idle.palette)
const TALK = pixelArt(ART.talk.rows, ART.talk.palette)
const SPEED = 55

interface Line {
  key: number
  text: string
  point?: string
  button?: string
}

function Spotlight({ selector }: { selector?: string }) {
  const [box, setBox] = useState<DOMRect | null>(null)
  useEffect(() => {
    if (!selector) {
      setBox(null)
      return
    }
    const measure = () => {
      const el = document.querySelector(selector)
      setBox(el ? el.getBoundingClientRect() : null)
    }
    measure()
    const id = window.setInterval(measure, 250)
    return () => window.clearInterval(id)
  }, [selector])
  if (!box || box.width === 0) {
    return null
  }
  const pad = 8
  return <div className="coach-ring" style={{ left: box.left - pad, top: box.top - pad, width: box.width + pad * 2, height: box.height + pad * 2 }} />
}

function useBelow(selector: string) {
  const [top, setTop] = useState<number | undefined>(undefined)
  useEffect(() => {
    const measure = () => {
      const bottoms = [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect()).filter((r) => r.height).map((r) => r.bottom)
      setTop(bottoms.length ? Math.max(...bottoms) + 14 : undefined)
    }
    measure()
    const id = window.setInterval(measure, 300)
    return () => window.clearInterval(id)
  }, [selector])
  return top
}

function useTyped(text: string) {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(0)
    const id = window.setInterval(() => {
      setN((k) => {
        if (k >= text.length) {
          window.clearInterval(id)
          return k
        }
        return k + 2
      })
    }, 1000 / SPEED)
    return () => window.clearInterval(id)
  }, [text])
  return { shown: text.slice(0, n), done: n >= text.length, finish: () => setN(text.length) }
}

const FRIENDS = 'to play with real people, make a room from the home screen and send them the link. whoever makes the room is the host and picks the house rules.'

function outro(view: View): string {
  const place = view.finished.indexOf(view.you) + 1
  if (view.winner === view.you) {
    return `you won. I taught you too well. deal again, or head back and try the house rules. ${FRIENDS}`
  }
  if (place) {
    return `you came ${placeName(place)}. not bad at all. deal again, or head back and try the house rules. ${FRIENDS}`
  }
  return `you came last this time. everyone does at first. deal again and try lying a little earlier, or head back and try the house rules. ${FRIENDS}`
}

export function Coach({ table, room, steps, onExit }: { table: LocalTable; room: RoomConn; steps: Step[]; onExit: () => void }) {
  const [index, setIndex] = useState(0)
  const [tip, setTip] = useState<Line | null>(null)
  const counts = useRef(new Map<string, number>())
  const seen = useRef(0)
  const quiet = useRef(0)
  const keyN = useRef(0)
  const step = index < steps.length ? steps[index] : null

  useEffect(() => {
    if (step) {
      table.gate = (msg) => {
        if (step.gate?.(msg)) {
          return null
        }
        return step.nudge ?? (step.bots ? 'watch for a second' : 'read what chacha says first')
      }
      if (step.bots) {
        table.resume()
      } else {
        table.pause()
      }
      return
    }
    table.gate = null
    if (tip) {
      table.pause()
    } else {
      table.resume()
    }
  }, [step, tip, table])

  useEffect(() => {
    const frames = room.frames.current
    let i = index
    let found: Line | null = null
    while (seen.current < frames.length) {
      const f = frames[seen.current]
      const prev = seen.current > 0 ? frames[seen.current - 1].view : null
      seen.current += 1
      if (f.view.turn === table.me && prev?.turn !== table.me) {
        quiet.current += 1
      }
      const ctx: TipCtx = { view: f.view, events: f.events, me: table.me, prev, quiet: quiet.current, seen: (id) => counts.current.get(id) ?? 0 }
      if (i < steps.length) {
        if (steps[i].done?.(ctx)) {
          i += 1
        }
        continue
      }
      if (f.events.some((e) => 'by' in e && e.by === table.me)) {
        setTip(null)
      }
      if (f.view.phase === 'over' && ctx.prev?.phase === 'playing') {
        keyN.current += 1
        found = { key: keyN.current, text: outro(f.view), button: 'back to lessons' }
        continue
      }
      if (found || tip) {
        continue
      }
      for (const t of TIPS) {
        const id = t.id(ctx)
        const used = counts.current.get(id) ?? 0
        if (used >= (t.times ?? 1)) {
          continue
        }
        const text = t.say(ctx)
        if (text) {
          counts.current.set(id, used + 1)
          quiet.current = 0
          keyN.current += 1
          found = { key: keyN.current, text, point: t.point }
          break
        }
      }
    }
    if (i !== index) {
      setIndex(i)
    }
    if (found) {
      sfx.select()
      setTip(found)
    }
  }, [room.tick, room.frames, index, steps, table, tip])

  let line: Line | null = null
  if (step) {
    line = { key: -index - 1, text: step.say, point: step.point, button: step.done ? undefined : index === steps.length - 1 ? "let's play" : 'next' }
  } else if (tip) {
    line = { ...tip, button: tip.button ?? 'got it' }
  }

  const advance = () => {
    sfx.card(0)
    if (step) {
      setIndex(index + 1)
      return
    }
    if (tip?.button === 'back to lessons') {
      onExit()
      return
    }
    setTip(null)
  }

  return (
    <>
      <Spotlight selector={line?.point} />
      <AnimatePresence>{line ? <Bubble key={line.key} line={line} onNext={advance} /> : null}</AnimatePresence>
    </>
  )
}

function Bubble({ line, onNext }: { line: Line; onNext: () => void }) {
  const { shown, done, finish } = useTyped(line.text)
  const top = useBelow('.seats .seat')
  const [mouth, setMouth] = useState(false)
  useEffect(() => {
    if (done) {
      setMouth(false)
      return
    }
    const id = window.setInterval(() => setMouth((m) => !m), 130)
    return () => window.clearInterval(id)
  }, [done])
  return (
    <motion.div className="coach" style={{ top }} initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -30, opacity: 0, transition: { duration: 0.15 } }} transition={{ type: 'spring', stiffness: 420, damping: 26 }}>
      <motion.div className="coach-face" animate={{ y: done ? 0 : [0, -3, 0] }} transition={{ duration: 0.4, repeat: done ? 0 : Infinity }}>
        <Pixels art={mouth ? TALK : IDLE} />
      </motion.div>
      <div className="coach-bubble panel" onClick={finish}>
        <div className="coach-name">
          chacha
          <span className="hi" lang="hi">
            चाचा
          </span>
        </div>
        <p className="coach-text" aria-hidden="true">
          {shown}
        </p>
        <span className="sr-only" aria-live="polite">
          {line.text}
        </span>
        {line.button ? (
          <Button color="blue" disabled={!done} onClick={onNext}>
            {line.button}
          </Button>
        ) : null}
      </div>
    </motion.div>
  )
}
