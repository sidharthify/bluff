import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CLASS_USES, CLASSES, ClassId, PARCEL_MAX, Rank, rankName, RANKS, rankLabel, Rules, SPY_EVERY, SPY_FIRST, SPY_SHOW } from '../../shared/engine'
import type { ClientMsg, KitView, PendingView } from '../../shared/room'
import { CardBack } from './Card'
import { sfx } from './audio'
import { Art, INK, pixelArt, Pixels } from './sprites'
import { Button } from './ui'

type Customs = Extract<PendingView, { kind: 'customs' }>

interface ClassInfo {
  name: string
  hi: string
  word: string
  ink: string
  dark: string
  sigil: string[]
  how: (rules: Rules) => string[]
}

export const CLASS_INFO: Record<ClassId, ClassInfo> = {
  alchemist: {
    name: 'alchemist',
    hi: 'कीमियागर',
    word: 'बदल!',
    ink: '#c46a12',
    dark: '#8a470a',
    sigil: [
      '....g......g....', '...ggg....g.....', '....g...........', '......kkkk......',
      '......kcwk......', '......kcck......', '......kcck......', '.....kkcckk.....',
      '....kcccccck....', '...kiiiiiiiik...', '..kiiiigiiiiik..', '..kiiiggggiiik..',
      '..kiiiiggiiiik..', '...kiiiiiiiik...', '....kkkkkkkk....', '................',
    ],
    how: () => [
      'on your turn, tap your class card, pick a card in your hand, then the rank it turns into. it doesn\'t use up your turn',
      'the suit stays the same. the old card is gone from the game and the new one stays that rank for good, wherever it ends up',
      'you can make a card that already exists, so two king of clubs is fine. a forged card has a brass seal, so if it gets flipped in a call everyone sees it was forged',
      'everyone sees that you used it, but not which card',
      'once a game. you can\'t change the ace of spades, but a forged ace counts toward a 4 ace duel',
    ],
  },
  jammer: {
    name: 'jammer',
    hi: 'जाम',
    word: 'जाम!',
    ink: '#b33a22',
    dark: '#6d1a1a',
    sigil: [
      '................', '.....kkkkkk.....', '....kggggggk....', '...kgkkkkkkgk...',
      '...kgk....kgk...', '...kgk....kgk...', '..kkkkkkkkkkkk..', '..kiiiiiiiiiik..',
      '..kiwiikkiiiik..', '..kiiiikkiiiik..', '..kiiiiikiiiik..', '..kiiiiikiiiik..',
      '..kiiiiiiiiiik..', '..kddddddddddk..', '...kkkkkkkkkk...', '................',
    ],
    how: (r) => [
      'every bluff you call right in a row charges it, and a wrong call resets it. it\'s the same streak that sets the screen on fire',
      `once you've caught ${r.jamCharge} in a row, tap your class card on your turn and pick a player. their next ${r.jamTurns} turns get skipped, so they can't play, pass or call bluff`,
      'if a jammed player would start a round, the next person starts it instead',
      'using it empties the charge, so you have to build the streak again. you can\'t jam someone who\'s already jammed',
      'only works while 3 or more players are still in',
    ],
  },
  smuggler: {
    name: 'smuggler',
    hi: 'तस्कर',
    word: 'माल',
    ink: '#2e6b3f',
    dark: '#1b4226',
    sigil: [
      '................', '.....g....g.....', '......g..g......', '.......gg.......',
      '......kggk......', '......kiik......', '.....kiiiik.....', '....kiiiiiik....',
      '...kiiiiiiiik...', '..kiiicccciiik..', '..kiiickkciiik..', '..kiiicccciiik..',
      '..kiiiiiiiiwik..', '..kddiiiiiiddk..', '...kkkkkkkkkk...', '................',
    ],
    how: () => [
      `when you play, tap your class card and pick up to ${PARCEL_MAX} more cards as a parcel, then the rank it claims. the claim can be anything, it doesn't have to match your main play. ${CLASS_USES.smuggler} parcels a game`,
      'the parcel goes to the next player, who has to judge it before their turn. they let it through if they think it\'s true, or inspect it if they think it\'s a lie',
      'if they judge it right, the parcel comes back to you. if they get it wrong, those cards are gone for good',
      'the parcel never touches the pile, and how it turns out has nothing to do with your main play',
      'if it gets let through nobody sees what was in it. if it gets inspected everyone does',
    ],
  },
  spy: {
    name: 'spy',
    hi: 'जासूस',
    word: 'नज़र',
    ink: '#2b2a6b',
    dark: '#17163f',
    sigil: [
      '................', '................', '................', '.....kkkkkk.....',
      '...kkciiiickk...', '..kcciikkiicck..', '.kccciikkiiccck.', 'kcccciwkkiicccck',
      '.kccciiiiiiccck.', '..kcciiiiiicck..', '...kkciiiickk...', '.....kkkkkk.....',
      '................', '.......gg.......', '......gggg......', '.......gg.......',
    ],
    how: () => [
      'on your turn, tap your class card and pick a card in your hand. it becomes your spy, and only you can see the mark',
      'get it into someone else\'s hand by playing it. whoever picks up that pile takes your spy with them',
      `once it's been in their hand for ${SPY_FIRST} of their turns you see ${SPY_SHOW} of their cards, then ${SPY_SHOW} more every ${SPY_EVERY} of their turns, never the same card twice`,
      'they never find out',
      `your spy stops working when someone who isn't a spy plays it, or when it leaves the game. ${CLASS_USES.spy} spies a game, one out at a time`,
    ],
  },
}

const SIGILS = Object.fromEntries(CLASSES.map((c) => [c, pixelArt(CLASS_INFO[c].sigil, { ...INK, i: CLASS_INFO[c].ink, d: CLASS_INFO[c].dark })])) as Record<ClassId, Art>

export function Sigil({ cls }: { cls: ClassId }) {
  return <Pixels art={SIGILS[cls]} className="sigil" />
}

type CardState = 'ready' | 'spent' | 'armed'

interface ArtCardProps {
  badge?: string
  state?: CardState
  small?: boolean
  onClick?: () => void
}

export function ArtCard({ art, ink, name, hi, badge, state, small, onClick }: ArtCardProps & { art: Art; ink: string; name: string; hi: string }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={`role${small ? ' small' : ''}${state ? ` ${state}` : ''}`} style={{ '--ink': ink } as React.CSSProperties} onClick={onClick}>
      {badge ? <span className="role-badge">{badge}</span> : null}
      <span className="role-art">
        <Pixels art={art} className="sigil" />
      </span>
      <span className="role-name">{name}</span>
      {small ? null : (
        <span className="role-hi" lang="hi">
          {hi}
        </span>
      )}
    </Tag>
  )
}

export function RoleCard({ cls, ...rest }: ArtCardProps & { cls: ClassId }) {
  const info = CLASS_INFO[cls]
  return <ArtCard art={SIGILS[cls]} ink={info.ink} name={info.name} hi={info.hi} {...rest} />
}

export function ClassRules({ cls, rules }: { cls: ClassId; rules: Rules }) {
  return <RuleList lines={CLASS_INFO[cls].how(rules)} />
}

export function RuleList({ lines }: { lines: string[] }) {
  return (
    <ul className="class-rules">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  )
}

interface SheetAction {
  label: string
  primary: boolean
  run: () => void
}

export function InfoSheet({ art, ink, name, hi, lines, on, action, onClose }: { art: Art; ink: string; name: string; hi: string; lines: string[]; on: boolean; action?: SheetAction; onClose: () => void }) {
  return (
    <motion.div className="modal-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        className="panel class-sheet"
        initial={{ y: 40, scale: 0.94, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: 20, opacity: 0, transition: { duration: 0.15 } }}
        transition={{ type: 'spring', stiffness: 520, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="class-sheet-card">
          <ArtCard art={art} ink={ink} name={name} hi={hi} state={on ? 'ready' : undefined} />
        </div>
        <div className="class-sheet-body">
          <h2>
            {name}
            <span className="hi" lang="hi">
              {hi}
            </span>
          </h2>
          <RuleList lines={lines} />
          <div className="class-sheet-actions">
            {action ? (
              <Button
                color={action.primary ? 'blue' : 'gray'}
                onClick={() => {
                  action.run()
                  onClose()
                }}
              >
                {action.label}
              </Button>
            ) : null}
            <Button color="gray" onClick={onClose}>
              close
            </Button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}

function ClassSheet({ cls, rules, picked, onPick, onClose }: { cls: ClassId; rules: Rules; picked: boolean; onPick: (c: ClassId | null) => void; onClose: () => void }) {
  const info = CLASS_INFO[cls]
  return (
    <InfoSheet
      art={SIGILS[cls]}
      ink={info.ink}
      name={info.name}
      hi={info.hi}
      lines={info.how(rules)}
      on={picked}
      action={{
        label: picked ? 'drop it' : `play as ${info.name}`,
        primary: !picked,
        run: () => {
          sfx.select()
          onPick(picked ? null : cls)
        },
      }}
      onClose={onClose}
    />
  )
}

export function ClassPicker({ value, rules, onPick }: { value: ClassId | null; rules: Rules; onPick: (c: ClassId | null) => void }) {
  const [open, setOpen] = useState<ClassId | null>(null)
  return (
    <>
      <div className="class-pick">
        {CLASSES.map((c) => (
          <div key={c} className={`class-opt${value === c ? ' on' : ''}`}>
            <RoleCard
              cls={c}
              state={value === c ? 'ready' : undefined}
              onClick={() => {
                sfx.card(0)
                setOpen(c)
              }}
            />
          </div>
        ))}
      </div>
      <AnimatePresence>{open ? <ClassSheet key={open} cls={open} rules={rules} picked={value === open} onPick={onPick} onClose={() => setOpen(null)} /> : null}</AnimatePresence>
    </>
  )
}

export type Mode = 'transmute' | 'spy' | 'jam' | 'parcel' | 'swap' | 'toss' | null

const BADGES: Record<ClassId, (k: KitView) => string> = {
  alchemist: (k) => (k.left ? '1 use' : 'used'),
  jammer: (k) => (k.off ? 'off' : `${k.charge}/${k.need}`),
  smuggler: (k) => `${k.left} left`,
  spy: (k) => (k.spy ? `${k.spy.next} to go` : `${k.left} left`),
}

const MODES: Record<ClassId, Exclude<Mode, null>> = {
  alchemist: 'transmute',
  jammer: 'jam',
  smuggler: 'parcel',
  spy: 'spy',
}

const HINTS: Record<Exclude<Mode, null>, string> = {
  transmute: 'pick a card, then the rank it becomes',
  spy: 'pick the card to make your spy',
  jam: 'pick a player to jam',
  parcel: 'pick up to 2 cards for the parcel, then what it claims',
  swap: 'pick a player to swap a card with',
  toss: 'pick the card to throw out',
}

export function modeHint(mode: Mode): string {
  return mode ? HINTS[mode] : ''
}

export function Tipped({ name, ink, status, body, children }: { name: string; ink: string; status: string; body: React.ReactNode; children: (toggle: () => void) => React.ReactNode }) {
  const [tip, setTip] = useState(false)
  return (
    <div className="class-slot" onMouseEnter={() => setTip(true)} onMouseLeave={() => setTip(false)}>
      {children(() => setTip((t) => !t))}
      {tip ? (
        <motion.div className="class-tip panel" initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
          <span className="class-tip-chip" style={{ background: ink }}>
            {name}
          </span>
          {body}
          <span className="muted">{status}</span>
        </motion.div>
      ) : null}
    </div>
  )
}

export function ClassSlot({ kit, rules, mode, myTurn, onMode }: { kit: KitView; rules: Rules; mode: Mode; myTurn: boolean; onMode: (m: Mode) => void }) {
  const info = CLASS_INFO[kit.cls]
  const own = MODES[kit.cls]
  const usable = myTurn && kit.ready
  const spent = (kit.left === 0 && !kit.spy) || kit.off
  let state: 'ready' | 'spent' | 'armed' | undefined
  if (mode === own) {
    state = 'armed'
  } else if (spent) {
    state = 'spent'
  } else if (usable) {
    state = 'ready'
  }
  return (
    <Tipped name={info.name} ink={info.ink} status={usable ? 'tap to use' : kit.ready ? 'ready on your turn' : 'not ready'} body={<ClassRules cls={kit.cls} rules={rules} />}>
      {(toggle) => (
        <RoleCard
          cls={kit.cls}
          small
          badge={BADGES[kit.cls](kit)}
          state={state}
          onClick={() => {
            if (!usable) {
              toggle()
              return
            }
            sfx.select()
            onMode(mode === own ? null : own)
          }}
        />
      )}
    </Tipped>
  )
}

export function CustomsPick({ p, from, send }: { p: Customs; from: string; send: (m: ClientMsg) => void }) {
  const [sent, setSent] = useState(false)
  const judge = (inspect: boolean) => {
    setSent(true)
    sfx.card(0)
    send({ t: 'customs', inspect })
  }
  return (
    <>
      <div className="ab-title">
        customs <span className="hi" lang="hi">माल</span>
      </div>
      <div className="parcel-cards">
        {Array.from({ length: p.count }, (_, i) => (
          <div key={i} className="card">
            <CardBack />
          </div>
        ))}
      </div>
      <p className="ab-text">
        {from} slipped you a parcel, {p.count} {rankName(p.claim, p.count)}. let it through if you think it's true, inspect it if you think it's a lie. get it right and it goes back to them, get it wrong and it's gone for good.
      </p>
      <div className="customs-buttons">
        <Button color="green" disabled={sent} onClick={() => judge(false)}>
          let it through
        </Button>
        <Button color="red" disabled={sent} onClick={() => judge(true)}>
          inspect
        </Button>
      </div>
    </>
  )
}

export function RankRow({ value, onPick, skip }: { value: Rank | null; onPick: (r: Rank) => void; skip?: Rank }) {
  return (
    <div className="ranks">
      {RANKS.filter((r) => r !== skip).map((r) => (
        <motion.button
          key={r}
          className={`rank${value === r ? ' on' : ''}`}
          onClick={() => {
            sfx.select()
            onPick(r)
          }}
          animate={{ y: value === r ? -6 : 0 }}
          whileHover={{ y: value === r ? -8 : -4 }}
          whileTap={{ scale: 0.88 }}
        >
          {rankLabel(r)}
        </motion.button>
      ))}
    </div>
  )
}
