import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { CAST } from '../../../shared/cast'
import { CLASSES, ClassId, DEFAULT_RULES, Rules, shuffle } from '../../../shared/engine'
import ART from '../../../assets/art/guide.json'
import { Table } from '../Table'
import { ClassPicker } from '../Classes'
import { GROUPS } from '../ruleGroups'
import { LocalSetup, LocalTable, useLocalTable } from '../local'
import { pixelArt, Pixels } from '../sprites'
import { Button, Toasts } from '../ui'
import { kickBackground, setMood } from '../Background'
import { sfx } from '../audio'
import { Coach } from './Coach'
import { BASICS, lessonScript, lessonSteps, Step } from './lesson'

const FACE = pixelArt(ART.idle.rows, ART.idle.palette)
const BOTS = [2, 5] as const

type Game = { setup: LocalSetup; lesson: boolean; key: number }

function practice(groups: string[], bots: number, cls: ClassId | null): LocalSetup {
  const rules: Partial<Rules> = { ...DEFAULT_RULES }
  for (const g of GROUPS) {
    for (const r of g.rules) {
      rules[r.key] = groups.includes(g.id)
    }
  }
  const classes = groups.includes('classes')
  return {
    name: 'you',
    bots: shuffle(CAST, Math.random).slice(0, bots).map((c) => c.id),
    rules,
    cls: classes ? cls ?? CLASSES[Math.floor(Math.random() * CLASSES.length)] : null,
  }
}

function LocalGame({ game, onExit }: { game: Game; onExit: () => void }) {
  const { table, room } = useLocalTable(() => {
    const t = new LocalTable(game.setup)
    if (game.lesson) {
      t.script = lessonScript(t.idOf('juno'), t.idOf('rook'))
    }
    return t
  })
  const steps = useMemo<Step[]>(() => (game.lesson ? lessonSteps(table.idOf('juno'), table.idOf('rook')) : []), [game.lesson, table])
  useEffect(() => {
    setMood('table')
    kickBackground(1.2)
    return () => setMood('lobby')
  }, [])
  const latest = room.frames.current[room.frames.current.length - 1]?.view
  useEffect(() => {
    if (latest?.phase === 'lobby') {
      onExit()
    }
  }, [latest?.phase, onExit])
  if (latest?.phase === 'lobby') {
    return null
  }
  return (
    <>
      <Table room={room} onLeave={onExit} />
      <Coach table={table} room={room} steps={steps} onExit={onExit} />
      <Toasts items={room.toasts} />
    </>
  )
}

export function Tutorial({ onLeave }: { onLeave: () => void }) {
  const [game, setGame] = useState<Game | null>(null)
  const [groups, setGroups] = useState<string[]>(['basics'])
  const [bots, setBots] = useState(3)
  const [cls, setCls] = useState<ClassId | null>(null)
  const start = (setup: LocalSetup, lesson: boolean) => {
    sfx.card(0)
    setGame({ setup, lesson, key: Date.now() })
  }
  if (game) {
    return (
      <motion.div key={game.key} className="screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <LocalGame game={game} onExit={() => setGame(null)} />
      </motion.div>
    )
  }
  const flip = (id: string) => {
    sfx.select()
    setGroups((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]))
  }
  return (
    <motion.div className="learn" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
      <div className="panel learn-panel">
        <header className="learn-head">
          <div className="learn-face">
            <Pixels art={FACE} />
          </div>
          <div>
            <h1>
              learn to play
              <span className="hi" lang="hi">
                सीखो
              </span>
            </h1>
            <p className="muted">chacha has been lying at card tables for forty years. he'll teach you, against bots, at your own pace. nothing runs out of time.</p>
          </div>
        </header>
        <section className="learn-card">
          <div className="learn-card-head">
            <h2>the basics</h2>
            <span className="chip gold">start here</span>
          </div>
          <p>a guided first game against Juno and Rook. you'll open with the ace of spades, catch a lie by counting, pass when it's smart, tell a lie and get caught. then you finish the whole game yourself with chacha coaching you.</p>
          <Button color="green" big onClick={() => start(BASICS, true)}>
            teach me
          </Button>
        </section>
        <section className="learn-card">
          <div className="learn-card-head">
            <h2>practice</h2>
          </div>
          <p>a full game with whatever rules you want to learn. chacha explains each one the first time it comes up, with how to play it well.</p>
          <div className="learn-groups">
            {GROUPS.map((g) => (
              <button key={g.id} className={`learn-group rule-set ${g.id}${groups.includes(g.id) ? ' on' : ''}`} aria-pressed={groups.includes(g.id)} onClick={() => flip(g.id)}>
                <span className="rule-set-name">{g.name}</span>
                <span className="rule-set-line">{g.line}</span>
              </button>
            ))}
          </div>
          {groups.includes('classes') ? <ClassPicker value={cls} rules={{ ...DEFAULT_RULES, classes: true }} onPick={setCls} /> : null}
          <div className="learn-row">
            <span className="muted">bots</span>
            <button className="toggle" disabled={bots <= BOTS[0]} onClick={() => setBots(bots - 1)} aria-label="fewer bots">
              -
            </button>
            <span className="stepper-n">{bots}</span>
            <button className="toggle" disabled={bots >= BOTS[1]} onClick={() => setBots(bots + 1)} aria-label="more bots">
              +
            </button>
            <Button color="blue" big onClick={() => start(practice(groups, bots, cls), false)}>
              deal me in
            </Button>
          </div>
          <p className="muted learn-note">tournaments are just a few of these games in a row, with points for where you finish. once a single game clicks, so do tournaments.</p>
        </section>
        <button className="toggle" onClick={onLeave}>
          back
        </button>
      </div>
    </motion.div>
  )
}
