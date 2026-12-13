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

export function Switch({
  on,
  onClick,
  label,
  hint,
  disabled,
  className,
  title,
}: {
  on: boolean
  onClick: () => void
  label: string
  hint?: string
  disabled?: boolean
  className?: string
  title?: string
}) {
  return (
    <button className={`switch${on ? ' on' : ''}${className ? ` ${className}` : ''}`} onClick={onClick} disabled={disabled} title={title} aria-pressed={on}>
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
    <Sheet label="how to play" title="how to play" className={className} wide>
      <p>
        2 to 6 players and one normal deck. Every card gets dealt out, so some people can end up with one more card than others. The goal is
        to get rid of all your cards first, and you do that by putting cards face down and saying what they are, which doesn't have to be
        true.
      </p>
      <h3>the first play</h3>
      <ul className="rules">
        <li>Whoever has the ace of spades goes first and has to play it. The first round is always aces.</li>
        <li>
          The ace of spades goes down face up, so everyone knows it's real. You can put up to 3 more cards down with it and call them aces too,
          and those ones can be lies.
        </li>
      </ul>
      <h3>a turn</h3>
      <ul className="rules">
        <li>Play goes around the table, skipping anyone who's already out.</li>
        <li>
          On your turn you either play or pass. A play is 1 to 4 cards from your hand, face down, and you claim they're all the round's rank.
          Lying is allowed, that's the game.
        </li>
        <li>Once a round has a rank, every play in it has to claim that same rank until the round ends.</li>
        <li>
          If you're starting a round (there's nothing on the pile), you can't pass. You play 1 to 4 cards and pick any rank you want, and that's
          the rank for the round.
        </li>
      </ul>
      <h3>calling bluff</h3>
      <ul className="rules">
        <li>You can only call the most recent play, and only when it's your turn, before you play or pass.</li>
        <li>
          After someone plays, the next player has to wait a second and a half before they can play or pass, so they always get a fair
          chance to call.
        </li>
        <li>
          If you pass instead of calling, the chance to call that same play moves on to the next player, and so on around the table until
          someone plays over it.
        </li>
        <li>
          A call flips over every card in that play. If even one of them isn't the claimed rank, it was a bluff and the player who made it
          picks up the whole pile. If they were all real, the caller picks up the whole pile instead. The face up ace of spades from the
          first play is never checked.
        </li>
        <li>
          The call ends the round. Whoever was right starts the next round with any rank. If being right also emptied their hand, the next
          player starts it instead.
        </li>
      </ul>
      <h3>when everyone passes</h3>
      <ul className="rules">
        <li>
          If everyone passes, it comes back around to whoever made the last play. They can play more cards of the same rank, or pass as well.
        </li>
        <li>
          If they pass too, the pile is thrown out of the game for good (nobody picks it up) and they start a new round with any rank. If
          they're already out by then, the pile still gets thrown out and the next player starts.
        </li>
      </ul>
      <h3>going out and winning</h3>
      <ul className="rules">
        <li>
          Playing your last cards doesn't make you out straight away. Your last play has to survive first, which means someone plays over it,
          everyone passes on it, or someone calls it and you were telling the truth. If you get caught lying on it, you pick up the pile and
          keep playing.
        </li>
        <li>The first player out wins. Everyone else keeps playing for the other places.</li>
        <li>
          The game ends when only two players are left (with 2 players, when the first one goes out). Of those two, whoever is holding more
          cards comes last.
        </li>
        <li>If someone drops off mid game, the host can skip their turn so the game doesn't stall.</li>
      </ul>
      <h3>house rules</h3>
      <p>The host turns these on or off in the lobby before dealing.</p>
      <ul className="rules">
        <li>
          Heat (on by default). Every call also costs the loser extra cards. Whoever was right picks random cards from their own hand and
          hands them to whoever was wrong, one for every two plays in the pile, up to 4. So a pile with 2 or 3 plays is 1 extra card, 4 or 5
          is 2, 6 or 7 is 3, and 8 or more is 4.
        </li>
        <li>
          Brvtal mode, odd +2. If you call an honest play on an odd rank (A, 3, 5, 7, 9, J or K), you get 2 extra cards on top of the pile, also
          handed over from the player you wrongly called.
        </li>
        <li>
          Brvtal mode, halves. On an even rank, a card worth exactly half of it counts as real. Aces are worth 1, so an ace passes as a 2, a 2
          as a 4, a 3 as a 6, a 4 as an 8, a 5 as a 10 and a 6 as a queen. Odd ranks work normally.
        </li>
      </ul>
      <h3>face cards</h3>
      <p>
        These are house rules too, and each one has its own switch in the lobby (they're all off unless the host turns them on). Every
        face card gets an ability, and every ability needs a play of at least 2 cards, so a single jack, queen, king or ace never does
        anything special.
      </p>
      <p>Jacks, get away with it and you get rid of one more card.</p>
      <ul className="rules">
        <li>
          Play 2 or more cards as jacks. If that play survives, which means someone plays over it, or everyone passes and it comes back to
          you, you get to pick one more card from your hand and put it on the pile.
        </li>
        <li>
          That extra card goes down face up, on top of your jacks, so everyone can see what it is. Nobody can call it, and it isn't checked
          against anything, it's just a free card out of your hand. It stays in the pile like any other card, so whoever picks up the pile
          later picks it up too.
        </li>
        <li>
          It works whether your jacks were real or not. If it only worked on lies, everyone would know you lied the second you got to dump
          a card, so it fires on both and gives nothing away.
        </li>
        <li>
          If the extra card was your last one, you're out right there (your jacks already survived, so there's nothing left to check). If
          that happened because everyone passed, the pile gets thrown out and the next player starts the new round.
        </li>
        <li>
          There are only 4 jacks in the deck, so if someone claims 2 jacks and then someone else claims 2 more in the same round, one of
          them is probably lying.
        </li>
      </ul>
      <p>Queens, get caught and you still get the last word.</p>
      <ul className="rules">
        <li>
          Play 2 or more cards as queens, get called, and have at least one of them not be a queen (with halves on, a 6 counts as a queen,
          so a 6 doesn't make it a lie).
        </li>
        <li>
          You pick up the pile like normal (heat and everything), but then you pick the rank for the next round instead of the person who
          caught you. Whoever leads next (that's the caller, or the player after them if they just went out) has to start the round on that
          rank.
        </li>
        <li>
          They can't pass, because they're starting the round, and they can't pick a different rank. So if they don't have any of the rank
          you picked, they have to lie on their very first play, and you're usually the one sitting there ready to call it.
        </li>
        <li>
          You just picked up the whole pile, so you know a lot of cards right now. If you're holding all 4 of something, picking that rank
          means their first play is a guaranteed lie.
        </li>
      </ul>
      <p>Kings, tell the truth, get called, and you get to look at their hand.</p>
      <ul className="rules">
        <li>
          Play 2 or more cards as kings, have every one of them actually be a king, and have someone call it. They're wrong, so they pick
          up the pile like normal.
        </li>
        <li>
          Then you get shown their hand face down and pick one card to flip. Only you see what it is. Nobody else is told which card, just
          that you peeked.
        </li>
        <li>
          You pick from the hand they had before they picked up the pile, so you can't waste it on a card you put down yourself. The cards
          are shuffled before you see them, so where a card sits tells you nothing.
        </li>
        <li>K is odd, so with odd +2 on they take 2 more cards as well. If your kings were your last cards you're out, and there's no peek.</li>
      </ul>
      <p>Aces, claim 4 and you have to win a duel for it.</p>
      <ul className="rules">
        <li>
          Play exactly 4 cards as aces (real or not) and a snap duel starts between you and the player after you, who's the one who'd call
          you. It never happens in the first round of the game (the ace of spades round).
        </li>
        <li>
          There's a 3 second countdown, then 15 seconds of cards flipping one at a time, about one a second at the start and close to two a
          second by the end. The card before is shown smaller next to it. Hit snap (or space) when a card is the same rank as the one before
          it. A right snap is +1 and a wrong one is -1, so mashing the button loses you points.
        </li>
        <li>
          Both of you get the exact same cards in the exact same order, and each of you plays it on your own screen, so a slow connection
          doesn't cost you anything. You don't see the other person's score until it's over.
        </li>
        <li>
          If the ace player wins, the next player isn't allowed to call those aces. They can play or pass, and if they pass, the player after
          them can still call it.
        </li>
        <li>
          If the next player wins, one of the 4 cards (picked at random) is thrown out for good, and the ace player takes the other 3 back
          plus 1 random card from the winner. There's nothing left to call, so the winner just plays on.
        </li>
        <li>A tie changes nothing, and the next player decides like normal.</li>
        <li>
          Starting a duel doesn't say whether the aces were real, the fake ones get the duel too. To stop anyone from spamming it, there's
          only one duel per round, and nobody can start two duels in a row (someone else has to start one in between).
        </li>
      </ul>
      <p>
        While someone's using an ability the game waits for them. If they take longer than 20 seconds (or don't finish the duel), it
        picks for them at random, so someone who drops off can't hold up the table. Bots use all of these too.
      </p>
      <h3>bluff streaks</h3>
      <p>
        Catch two bluffs in a row and the screen catches fire. It gets bigger with every correct call after that, until you call wrong or a new
        game starts.
      </p>
      <h3>controls</h3>
      <ul className="rules">
        <li>Click or tap cards to pick them, then pick a rank if you're starting a round, then hit play.</li>
        <li>
          When you have cards that match the claim, a dashed button next to your turn picks all of them for you in one go, for when you're
          playing it straight.
        </li>
        <li>Sort your hand by rank or suit, or drag cards around to put them in your own order.</li>
        <li>On a phone, sliding a finger across your hand only peeks at cards, it never picks them. Hold a card for a moment to drag it.</li>
      </ul>
      <p className="keys">
        <kbd>space</kbd> play <kbd>p</kbd> pass <kbd>b</kbd> bluff <kbd>a</kbd> pick all matching <kbd>esc</kbd> unselect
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
        and Bluff across a lot of north India, which is what we've always called it.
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
        The look started out heavily inspired by{' '}
        <a href="https://www.playbalatro.com" target="_blank" rel="noopener">
          Balatro
        </a>{' '}
        by LocalThunk, and the pixel art and the way the cards move still owe a lot to it. The rangoli, the block print cards and the Hindi
        are ours. The music is ours too, it's{' '}
        <a href="https://soundcloud.com/siddhi-846244093/apes-n-japes" target="_blank" rel="noopener">
          "Apes n' Japes"
        </a>{' '}
        by Siddhi (that's me), a lofi loop in 7/4 on raga Kafi with a vibraphone, a tanpura and finger snaps.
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

const COMPACT_QUERY = '(max-width: 760px), (max-height: 520px), (orientation: portrait) and (max-width: 1100px)'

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

export function Pips({ n, of = 3 }: { n: number; of?: number }) {
  return (
    <span className={`skill-pips tier-${n}`} aria-label={`${n} of ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={i < n ? 'on' : ''} />
      ))}
    </span>
  )
}
