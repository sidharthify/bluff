import { Fragment, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { ClientMsg, View } from '../../shared/room'
import { CHARM_HOLD, JAM_CHARGE, JAM_TURNS, MAX_PLAYERS, Rules } from '../../shared/engine'
import { CAST, characterOf } from '../../shared/cast'
import type { Status } from './net'
import { AudioControls, Button, Help, Pips, SEAT_COLORS, SettingsButton, Switch } from './ui'
import { ReplayViewer } from './Replay'
import { downloadGame } from './download'
import { TourneyResults, TourneySetup } from './Tourney'
import { MIN_TOURNEY_PLAYERS } from '../../shared/tourney'
import { CLASS_INFO, ClassPicker } from './Classes'
import { CharmPool, OmenPool } from './twists'

type RuleKey = { [K in keyof Rules]: Rules[K] extends boolean ? K : never }[keyof Rules]
type CountKey = 'jamCharge' | 'jamTurns' | 'charmMax'

const COUNTS: { key: CountKey; when: RuleKey; label: string; range: readonly [number, number] }[] = [
  { key: 'charmMax', when: 'charms', label: 'charms you can hold', range: CHARM_HOLD },
  { key: 'jamCharge', when: 'classes', label: 'jammer, calls to charge', range: JAM_CHARGE },
  { key: 'jamTurns', when: 'classes', label: 'jammer, turns locked out', range: JAM_TURNS },
]

function Stepper({ label, value, range, disabled, onChange }: { label: string; value: number; range: readonly [number, number]; disabled: boolean; onChange: (n: number) => void }) {
  return (
    <div className="stepper">
      <span className="stepper-label">{label}</span>
      <button className="toggle" disabled={disabled || value <= range[0]} onClick={() => onChange(value - 1)} aria-label={`fewer, ${label}`}>
        -
      </button>
      <span className="stepper-n">{value}</span>
      <button className="toggle" disabled={disabled || value >= range[1]} onClick={() => onChange(value + 1)} aria-label={`more, ${label}`}>
        +
      </button>
    </div>
  )
}

interface RuleSpec {
  key: RuleKey
  label: string
  hint: string
  full: string
  wide?: boolean
}

interface RuleGroup {
  id: string
  name: string
  hi: string
  wild: number
  line: string
  rules: RuleSpec[]
}

const GROUPS: RuleGroup[] = [
  {
    id: 'basics',
    name: 'basics',
    hi: 'बुनियाद',
    wild: 0,
    line: 'how most tables play',
    rules: [{ key: 'heat', label: 'heat', hint: "the bigger the pile, the more extra cards whoever's wrong takes", full: "the longer the pile, the more cards whoever's right dumps on whoever's wrong", wide: true }],
  },
  {
    id: 'tweaks',
    name: 'tweaks',
    hi: 'छेड़छाड़',
    wild: 1,
    line: 'small changes to how calls land',
    rules: [
      { key: 'odd', label: 'odd +2', hint: 'call an honest odd rank and you take 2 more', full: 'call an honest A, 3, 5, 7, 9, J or K and you take 2 more, picked by the player you called' },
      { key: 'halves', label: 'halves', hint: 'a 2 passes as a 4, a 4 as an 8, and so on', full: 'half of an even rank counts as it, so a 2 passes as a 4 and a 4 as an 8' },
    ],
  },
  {
    id: 'faces',
    name: 'face cards',
    hi: 'तस्वीरें',
    wild: 2,
    line: 'jacks, queens, kings and aces get powers',
    rules: [
      { key: 'jacks', label: 'jacks', hint: 'get away with lying on 2+ jacks and throw a card out when the round ends', full: 'get away with lying on 2 or more jacks and you throw one card out of the game once the round is over' },
      { key: 'queens', label: 'queens', hint: "caught lying on 2+ queens with a real one in, you pick the next lead's rank", full: 'get caught lying on 2 or more queens with at least one real queen in there and you pick the rank whoever leads next has to play' },
      { key: 'kings', label: 'kings', hint: "called on 2+ real kings, you peek at a caller's card", full: "get called on 2 or more real kings and you peek at one of the caller's cards" },
      { key: 'aces', label: 'aces', hint: 'play all 4 real aces any round and duel the next player', full: 'play all 4 real aces in any round after the first and you duel the next player instead of being called, judged by the hand after theirs. the loser takes the pile and one ace burns for good' },
    ],
  },
  {
    id: 'classes',
    name: 'classes',
    hi: 'किरदार',
    wild: 3,
    line: 'everyone gets a secret role',
    rules: [{ key: 'classes', label: 'play with classes', hint: 'everyone picks a class before the deal, hidden until they use it', full: 'everyone picks one of four classes before the deal. nobody sees which until it gets used', wide: true }],
  },
  {
    id: 'twists',
    name: 'twists',
    hi: 'पेंच',
    wild: 4,
    line: 'the table itself changes as you play',
    rules: [
      { key: 'omens', label: 'omens', hint: 'every round after the first opens with a random rule twist', full: 'every round after the first opens with a random omen, like no passing, 1 card plays only or half pickups' },
      { key: 'charms', label: 'charms', hint: 'catch a bluff, earn a one shot power', full: 'every bluff you catch earns a random charm you can use on your turn' },
    ],
  },
]

const WILD_MAX = 4

function Wildness({ n }: { n: number }) {
  return (
    <span className="wildness" aria-label={`${n} of ${WILD_MAX} wild`}>
      {Array.from({ length: WILD_MAX }, (_, i) => (
        <span key={i} className={i < n ? 'on' : ''} />
      ))}
    </span>
  )
}

export function Lobby({ view, send, status, onLeave }: { view: View; send: (m: ClientMsg) => void; status: Status; onLeave: () => void }) {
  const [copied, setCopied] = useState(false)
  const [watching, setWatching] = useState(false)
  const [bench, setBench] = useState(false)
  const [results, setResults] = useState(false)
  const tourney = view.tourneyRounds > 0
  const need = tourney ? MIN_TOURNEY_PLAYERS : 2
  const isHost = view.host === view.you
  const here = view.seats.filter((s) => s.connected).length
  const host = view.seats.find((s) => s.id === view.host)
  const me = view.seats.find((s) => s.id === view.you)
  const link = `${location.origin}${location.pathname}#${view.code}`
  const full = here >= MAX_PLAYERS
  const seeded = useRef(false)
  useEffect(() => {
    const key = `bluff.bots.${view.code}`
    if (seeded.current || !isHost || view.phase !== 'lobby' || !sessionStorage.getItem(key)) {
      return
    }
    seeded.current = true
    sessionStorage.removeItem(key)
    if (view.seats.length === 1) {
      for (const stars of [2, 3]) {
        const pool = CAST.filter((c) => c.stars === stars)
        send({ t: 'bot', who: pool[Math.floor(Math.random() * pool.length)].id })
      }
    }
  }, [isHost, view.phase, view.code, view.seats.length, send])
  const pools: Partial<Record<RuleKey, React.ReactNode>> = {
    omens: (
      <>
        <div className="rule-set-sub">
          <span>omens in play</span>
          <span>{view.rules.omenPool.length} of 6</span>
        </div>
        <OmenPool value={view.rules.omenPool} disabled={!isHost} onChange={(omenPool) => send({ t: 'rules', rules: { omenPool } })} />
      </>
    ),
    charms: (
      <>
        <div className="rule-set-sub">
          <span>charms you can earn</span>
          <span>{view.rules.charmPool.length} of 4</span>
        </div>
        <CharmPool value={view.rules.charmPool} disabled={!isHost} onChange={(charmPool) => send({ t: 'rules', rules: { charmPool } })} />
      </>
    ),
  }
  const copy = () => {
    navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }
  return (
    <div className="lobby">
      <div className="lobby-grid">
      <div className="panel lobby-main">
        <div className="lobby-head">
          <div>
            <div className="room-code" aria-label={`room ${view.code}`}>
              {view.code.split('').map((c, i) => (
                <motion.span key={i} initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.06, type: 'spring', stiffness: 500, damping: 15 }}>
                  {c}
                </motion.span>
              ))}
            </div>
          </div>
          <Button color={copied ? 'green' : 'orange'} onClick={copy}>
            {copied ? 'copied' : 'copy link'}
          </Button>
        </div>
        <p className="lobby-note">send the link to whoever's playing, they'll show up here</p>
        <div className="section-head">
          <span>players</span>
          <span>
            {here} of {MAX_PLAYERS}
          </span>
        </div>
        <ul className="seat-list">
          <AnimatePresence initial={false} mode="popLayout">
            {view.seats.map((s, i) => (
              <motion.li
                key={s.id}
                className={s.connected ? '' : 'gone'}
                layout="position"
                initial={{ x: -40, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 40, opacity: 0, transition: { duration: 0.16, ease: 'easeIn' } }}
                transition={{ type: 'spring', stiffness: 520, damping: 34, restDelta: 0.5, restSpeed: 10 }}
              >
                <span className="dot" style={{ background: SEAT_COLORS[i % SEAT_COLORS.length] }} />
                <span className="seat-name">{s.name}</span>
                {s.bot ? (
                  <span className="chip bot-chip" title={characterOf(s.bot)?.line ?? 'bot'}>
                    <Pips n={characterOf(s.bot)?.stars ?? 2} />
                    bot
                  </span>
                ) : null}
                {s.id === view.you ? <span className="chip">you</span> : null}
                {s.cls ? (
                  <span className="chip class-chip" style={{ background: CLASS_INFO[s.cls].ink }}>
                    {CLASS_INFO[s.cls].name}
                  </span>
                ) : s.picked ? (
                  <span className="chip">class picked</span>
                ) : null}
                {s.id === view.host ? <span className="chip gold">host</span> : null}
                {!s.connected && !s.bot ? <span className="chip red">left</span> : null}
                {s.wins > 0 ? <span className="chip">{s.wins} {s.wins === 1 ? 'win' : 'wins'}</span> : null}
                {isHost && s.id !== view.you ? (
                  <button className="kick" onClick={() => send({ t: 'kick', id: s.id })}>
                    {s.bot ? 'remove' : 'kick'}
                  </button>
                ) : null}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {view.rules.classes && me ? (
          <>
            <div className="section-head">
              <span>your class</span>
              <span>{me.cls ? CLASS_INFO[me.cls].name : 'none yet'}</span>
            </div>
            <ClassPicker value={me.cls} rules={view.rules} onPick={(cls) => send({ t: 'pick', cls })} />
          </>
        ) : null}
        {isHost ? (
          <>
            <div className="add-bots">
              <span className="muted">bots</span>
              <button className={`toggle${bench ? ' on' : ''}`} aria-expanded={bench} onClick={() => setBench((b) => !b)}>
                pick
              </button>
              <button className="toggle" disabled={full} onClick={() => send({ t: 'bot', who: 'random' })}>
                random
              </button>
              <button className="toggle" disabled={full} onClick={() => send({ t: 'fill' })}>
                fill up
              </button>
            </div>
            <AnimatePresence initial={false}>
              {bench ? (
                <motion.div
                  className="bench"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 40, restDelta: 0.5 }}
                >
                  <div className="bench-grid">
                    {CAST.map((c) => {
                      const seated = view.seats.some((x) => x.bot === c.id)
                      return (
                        <button key={c.id} className={`bench-card tier-${c.stars}`} disabled={seated || full} onClick={() => send({ t: 'bot', who: c.id })}>
                          <span className="bench-head">
                            <span className="bench-name">{c.name}</span>
                            <Pips n={c.stars} />
                          </span>
                          <span className="bench-line">{seated ? 'already at the table' : c.line}</span>
                        </button>
                      )
                    })}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </>
        ) : null}
        <div className="lobby-actions">
          {isHost ? (
            <Button color="blue" big disabled={here < need} onClick={() => send({ t: 'start' })} className={here >= need ? 'ready' : undefined}>
              {here < need ? (need - here === 1 ? 'need one more person' : `need ${need - here} more people`) : tourney ? `start the tournament, ${view.tourneyRounds} games` : 'deal'}
            </Button>
          ) : (
            <div className="waiting">waiting for {host ? host.name : 'the host'} to deal<span className="dots" /></div>
          )}
        </div>
        {status !== 'open' ? <div className="muted">reconnecting<span className="dots" /></div> : null}
      </div>
      <div className="panel lobby-setup">
        <div className="section-head">
          <span>how you're playing</span>
          {!isHost ? <span>{host ? host.name : 'the host'} picks</span> : null}
        </div>
        <TourneySetup view={view} send={send} isHost={isHost} />
        <div className="section-head">
          <span>house rules</span>
        </div>
        {GROUPS.map((g) => (
          <section key={g.id} className={`rule-set ${g.id}`}>
            <header className="rule-set-head">
              <span className="rule-set-name">
                {g.name}
                <span className="hi" lang="hi">
                  {g.hi}
                </span>
              </span>
              <Wildness n={g.wild} />
            </header>
            <p className="rule-set-line">{g.line}</p>
            <div className="rule-grid">
              {g.rules.map((r) => (
                <Switch
                  key={r.key}
                  className={`tile${r.wide ? ' wide' : ''}`}
                  on={view.rules[r.key]}
                  disabled={!isHost}
                  onClick={() => send({ t: 'rules', rules: { [r.key]: !view.rules[r.key] } })}
                  label={r.label}
                  hint={r.hint}
                  title={r.full}
                />
              ))}
            </div>
            {g.rules.map((r) => (view.rules[r.key] ? <Fragment key={r.key}>{pools[r.key]}</Fragment> : null))}
            {COUNTS.filter((c) => view.rules[c.when] && g.rules.some((r) => r.key === c.when)).map((c) => (
              <Stepper key={c.key} label={c.label} value={view.rules[c.key]} range={c.range} disabled={!isHost} onChange={(n) => send({ t: 'rules', rules: { [c.key]: n } })} />
            ))}
          </section>
        ))}
        <div className="rule-grid">
          <Switch
            className="tile wide"
            on={view.record}
            disabled={!isHost}
            onClick={() => send({ t: 'record', on: !view.record })}
            label="record games"
            hint="anyone can download each game when it ends"
            title="keeps every move so anyone can download the whole game when it ends"
          />
        </div>
      </div>
      <div className="panel lobby-bar">
        <AudioControls />
        <SettingsButton />
        <Help />
        {view.replay ? (
          <button className="toggle" onClick={() => setWatching(true)}>
            last game
          </button>
        ) : null}
        {view.replay && view.recorded ? (
          <button className="toggle" onClick={() => downloadGame(view)}>
            download it
          </button>
        ) : null}
        {view.tourney && view.tourney.done ? (
          <button className="toggle" onClick={() => setResults(true)}>
            tournament results
          </button>
        ) : null}
        <button className="toggle danger" onClick={onLeave}>
          leave
        </button>
      </div>
      </div>
      <AnimatePresence>{results && view.tourney ? <TourneyResults view={view} onClose={() => setResults(false)} /> : null}</AnimatePresence>
      <AnimatePresence>{watching && view.replay ? <ReplayViewer replay={view.replay} you={view.you} onClose={() => setWatching(false)} /> : null}</AnimatePresence>
    </div>
  )
}
