import { ReactNode, useCallback, useEffect, useId, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { setSfx, setVolume, useAudio, startMusic } from './audio'
import { setSetting, Settings, useSettings } from './settings'
import type { Toast } from './net'

export function useEscape(on: boolean, close: () => void) {
  useEffect(() => {
    if (!on) {
      return
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
      }
    }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [on, close])
}

export const MODAL_IN = { y: 0, opacity: 1 }
export const MODAL_OUT = { y: 40, opacity: 0 }
export const MODAL_SPRING = { type: 'spring', stiffness: 520, damping: 32 } as const

export const SEAT_COLORS = ['#55a7e6', '#e8707c', '#6cc48a', '#b79ae6', '#e88f5c', '#4cc3c9']

export function placeName(n: number) {
  if (n === 1) {
    return '1st'
  }
  if (n === 2) {
    return '2nd'
  }
  if (n === 3) {
    return '3rd'
  }
  return `${n}th`
}

export function Button({
  children,
  color = 'blue',
  big,
  disabled,
  onClick,
  hint,
  className,
}: {
  children: ReactNode
  color?: 'blue' | 'red' | 'orange' | 'gray' | 'green'
  big?: boolean
  disabled?: boolean
  onClick?: () => void
  hint?: string
  className?: string
}) {
  return (
    <button className={`btn ${color}${big ? ' big' : ''}${className ? ' ' + className : ''}`} disabled={disabled} onClick={onClick}>
      <span>{children}</span>
      {hint ? <kbd>{hint}</kbd> : null}
    </button>
  )
}

export function AudioControls() {
  const { volume } = useAudio()
  return (
    <div className="audio">
      <div className="audio-row">
        <span className="label">music volume</span>
        <input
          type="range"
          aria-label="music volume"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => {
            setVolume(Number(e.target.value))
            startMusic()
          }}
          style={{ '--fill': `${volume * 100}%` } as React.CSSProperties}
        />
      </div>
    </div>
  )
}

export function Switch({ on, onClick, label, hint, disabled }: { on: boolean; onClick: () => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <button className={`switch${on ? ' on' : ''}`} onClick={onClick} disabled={disabled}>
      <span className="switch-text">
        <span>{label}</span>
        {hint ? <span className="muted switch-hint">{hint}</span> : null}
      </span>
      <span className="knob">
        <span />
      </span>
    </button>
  )
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  const id = useId()
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o.v} className={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>
          {value === o.v ? <motion.span layoutId={id} className="seg-bg" transition={{ type: 'spring', stiffness: 600, damping: 35 }} /> : null}
          <span className="seg-label">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

export function SettingsButton() {
  const [open, setOpen] = useState(false)
  const s = useSettings()
  const { sfxOn } = useAudio()
  const flip = (k: keyof Omit<Settings, 'background' | 'pattern' | 'cards' | 'font'>) => setSetting(k, !s[k])
  useEscape(open, () => setOpen(false))
  return (
    <>
      <button className="toggle" onClick={() => setOpen(true)}>
        settings
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div className="modal-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div
              className="panel modal settings"
              role="dialog"
              aria-label="settings"
              initial={MODAL_OUT}
              animate={MODAL_IN}
              exit={MODAL_OUT}
              transition={MODAL_SPRING}
              onClick={(e) => e.stopPropagation()}
            >
              <h2>settings</h2>
              <h3>sound</h3>
              <AudioControls />
              <Switch on={sfxOn} onClick={() => setSfx(!sfxOn)} label="sound effects" />
              <h3>graphics</h3>
              <div className="setting-row">
                <span>background</span>
                <Segmented
                  value={s.background}
                  onChange={(v) => setSetting('background', v)}
                  options={[
                    { v: 'moving', label: 'moving' },
                    { v: 'still', label: 'still' },
                    { v: 'off', label: 'off' },
                  ]}
                />
              </div>
              <div className="setting-row">
                <span>pattern</span>
                <Segmented
                  value={s.pattern}
                  onChange={(v) => setSetting('pattern', v)}
                  options={[
                    { v: 'rangoli', label: 'rangoli' },
                    { v: 'swirl', label: 'swirl' },
                  ]}
                />
              </div>
              <div className="setting-row">
                <span>cards</span>
                <Segmented
                  value={s.cards}
                  onChange={(v) => setSetting('cards', v)}
                  options={[
                    { v: 'block', label: 'block print' },
                    { v: 'riso', label: 'riso' },
                    { v: 'pixel', label: 'pixel' },
                  ]}
                />
              </div>
              <div className="setting-row">
                <span>lettering</span>
                <Segmented
                  value={s.font}
                  onChange={(v) => setSetting('font', v)}
                  options={[
                    { v: 'jersey', label: 'pixel' },
                    { v: 'elite', label: 'typewriter' },
                  ]}
                />
              </div>
              <Switch on={s.crt} onClick={() => flip('crt')} label="crt" hint="scanlines and dark corners" />
              <Switch on={s.vhs} onClick={() => flip('vhs')} label="vhs" hint="color bleed, static, tracking lines" />
              <Switch on={s.shake} onClick={() => flip('shake')} label="screen shake" hint="when a bluff gets caught" />
              <Switch on={s.wobble} onClick={() => flip('wobble')} label="card wobble" hint="cards bob and tilt in your hand" />
              <Switch on={s.intro} onClick={() => flip('intro')} label="intro" hint="the shuffle and deal when you open the site" />
              <div className="modal-foot">
                <Button color="blue" onClick={() => setOpen(false)}>
                  done
                </Button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  )
}

function Sheet({ label, title, className, wide, children }: { label: string; title: string; className?: string; wide?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  useEscape(open, close)
  return (
    <>
      <button className={className ?? 'toggle'} onClick={() => setOpen(true)}>
        {label}
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div className="modal-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
            <motion.div
              className={`panel modal${wide ? ' about' : ''}`}
              role="dialog"
              aria-label={title}
              initial={MODAL_OUT}
              animate={MODAL_IN}
              exit={MODAL_OUT}
              transition={MODAL_SPRING}
              onClick={(e) => e.stopPropagation()}
            >
              <h2>{title}</h2>
              {children}
              <div className="modal-foot">
                <Button color="blue" onClick={close}>
                  got it
                </Button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  )
}

export function Help({ className }: { className?: string }) {
  return (
    <Sheet label="how to play" title="how we play it" className={className}>
      <p>
        Whoever has the ace of spades has to show it, and the game always starts with them putting it down. That first ace is never a bluff,
        but they can slip more cards in with it and call those aces too.
      </p>
      <p>
        Then it goes around. You either put down 1 to 4 cards and say they're whatever rank the round is on (they don't have to be, that's
        the whole game), or you pass.
      </p>
      <p>
        If you think the last play was a lie, hit bluff on your turn before you move. Only whoever's turn it is can call, and if they pass, the call goes to the next person. Their cards get flipped. If they lied they take the whole pile, if
        they didn't then you take it. Whoever was right starts the next round with any rank they want.
      </p>
      <p>
        If everyone passes, it comes back to whoever played last. They can put down more of the same rank, or pass too, and then the pile's gone for good and they start a new round with any rank.
      </p>
      <p>First one out of cards wins. Your last play still has to survive a bluff call though, so don't get cocky. Everyone else keeps going until only two are left. Then it ends, and whoever's holding more cards is last.</p>
      <h3>house rules</h3>
      <p>
        The host picks these in the lobby. With heat on, whoever wins a bluff call also hands the loser some of their own cards. That's half
        the plays in the pile rounded down, so 2 or 3 plays is 1 card, 4 or 5 is 2, 6 or 7 is 3, and 8 or more is 4. Brvtal mode has two more. Odd +2 means calling an honest A, 3, 5, 7, 9, J or K costs
        you 2 extra cards. Halves means a card worth half an even rank counts as it, so a 2 passes as a 4 and a 6 passes as a queen.
      </p>
      <h3>keys</h3>
      <p className="keys">
        <kbd>space</kbd> play <kbd>p</kbd> pass <kbd>b</kbd> bluff <kbd>esc</kbd> unselect
      </p>
    </Sheet>
  )
}

export function About({ className }: { className?: string }) {
  return (
    <Sheet label="what is this" title="what this game even is" className={className} wide>
      <p>
        Bluff is one of those card games nobody really knows the origin of, because it got passed around by people teaching it to each other
        instead of being written down, so it ended up with a different name in every place it landed. It's Cheat in Britain, Bullshit in the
        US, I Doubt It in most of the old rule books (Hoyle calls it that), Mogeln in Germany, Veryu Ne Veryu in Russia, Dubito in Italy
        and Bluff here, which is what we've always called it in Jammu.
      </p>
      <p>
        The books file it under shedding games (the whole point is getting rid of your cards first) and party games, and pagat calls it a
        children's game whose strategy still gets "quite convoluted", which is about right. There are two main families too. In Cheat every
        play has to go one rank up from the last, so nobody gets to choose what they claim. In the version we play the round sticks to one
        rank until someone calls or everyone passes, and the person who wins a call picks the next rank, which gives you way more room to lie.
      </p>
      <p>
        I made this because I couldn't find a version online that plays it the way we do. What I found was either the next-rank Cheat
        rules, a different bluffing game using the name, or something that wanted everyone to install an app or make an account before
        dealing a single card (and none of them had heat or brvtal mode, obviously). So this one is just a link you send to your friends.
      </p>
      <h3>credits</h3>
      <p>
        Heavily inspired by{' '}
        <a href="https://www.playbalatro.com" target="_blank" rel="noopener">
          Balatro
        </a>{' '}
        by LocalThunk, from the swirl in the background to the way the cards move. The music is LouisF's Balatro soundtrack, in{' '}
        <a href="https://www.youtube.com/watch?v=eBZ-jlx3oeI" target="_blank" rel="noopener">
          Maxim Tsai's mix where every track plays at once
        </a>
        . None of that is mine, it's here because it fits.
      </p>
      <p>
        History from{' '}
        <a href="https://www.pagat.com/beating/cheat.html" target="_blank" rel="noopener">
          pagat
        </a>{' '}
        and{' '}
        <a href="https://en.wikipedia.org/wiki/Cheat_(game)" target="_blank" rel="noopener">
          Wikipedia
        </a>
        .
      </p>
    </Sheet>
  )
}

export function Toasts({ items }: { items: Toast[] }) {
  return (
    <div className="toasts">
      <AnimatePresence>
        {items.map((t) => (
          <motion.div
            key={t.id}
            className={`toast ${t.tone}`}
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -8, opacity: 0, transition: { duration: 0.15 } }}
            transition={{ type: 'spring', stiffness: 600, damping: 30 }}
          >
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

const COMPACT_QUERY = '(max-width: 760px), (max-height: 520px)'

export function useCompact(): boolean {
  const [on, setOn] = useState(() => matchMedia(COMPACT_QUERY).matches)
  useEffect(() => {
    const mq = matchMedia(COMPACT_QUERY)
    const l = () => setOn(mq.matches)
    mq.addEventListener('change', l)
    return () => mq.removeEventListener('change', l)
  }, [])
  return on
}
