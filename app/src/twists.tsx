import { Charm, CHARMS, Omen, OMENS } from '../../shared/engine'
import { motion } from 'motion/react'
import { Art, pixelArt, Pixels } from './sprites'
import ART from '../../assets/art/twists.json'

const drawn = (k: keyof typeof ART) => pixelArt(ART[k].rows, ART[k].palette)
import { ArtCard, Grab, Mode, RuleList, Tipped } from './Classes'
import { sfx } from './audio'

export interface TwistInfo {
  name: string
  hi: string
  ink: string
  art: Art
  rule: string
  how: string[]
  tip: string
}

export const OMEN_INFO: Record<Omen, TwistInfo> = {
  drought: {
    name: 'drought',
    hi: 'सूखा',
    ink: '#c9661f',
    rule: 'nobody can pass this round',
    how: [
      'nobody can pass this round, so on your turn you have to play or call',
      'the round only ends when someone calls, so the pile keeps growing',
      'if your turn timer runs out, the game still passes for you',
    ],
    tip: 'don\'t lie big early. this pile is landing on somebody',
    art: drawn('drought'),
  },
  whisper: {
    name: 'whisper',
    hi: 'फुसफुस',
    ink: '#6f6cc9',
    rule: 'every play this round is exactly 1 card',
    how: [
      'every play this round has to be exactly 1 card',
      'an ace duel needs 4 cards, so it can\'t happen in a whisper round',
    ],
    tip: 'lots of tiny plays means lots of cheap chances to call',
    art: drawn('whisper'),
  },
  flood: {
    name: 'flood',
    hi: 'बाढ़',
    ink: '#2f74c9',
    rule: 'every play this round is 2 cards or more',
    how: [
      'every play this round has to be 2 cards or more',
      'if you only have 1 card left, you can still play it',
    ],
    tip: 'liars have to lie with more cards, so a call is more likely to land',
    art: drawn('flood'),
  },
  eclipse: {
    name: 'eclipse',
    hi: 'ग्रहण',
    ink: '#5a3d8a',
    rule: 'heat counts double this round',
    how: [
      'heat counts double this round, up to 8 extra cards',
      'it only does anything when heat is on',
    ],
    tip: 'a wrong call costs twice as much, so only call when you\'re sure',
    art: drawn('eclipse'),
  },
  mercy: {
    name: 'mercy',
    hi: 'दया',
    ink: '#c2507a',
    rule: 'whoever loses a call this round picks up only half the pile',
    how: [
      'whoever loses a call this round picks up only half the pile, picked at random',
      'the other half is thrown out of the game',
    ],
    tip: 'calling is cheap this round, so call anything that smells off',
    art: drawn('mercy'),
  },
  fog: {
    name: 'fog',
    hi: 'धुंध',
    ink: '#6d7f86',
    rule: "nobody can see how many cards anyone else has this round",
    how: [
      'everyone else\'s card count is hidden this round',
      'you can still see your own',
    ],
    tip: 'you can\'t tell who\'s about to go out, so remember who\'s been dumping cards',
    art: drawn('fog'),
  },
}

export const CHARM_INFO: Record<Charm, TwistInfo> = {
  lantern: {
    name: 'lantern',
    hi: 'लालटेन',
    ink: '#b07a1e',
    rule: 'see one card of the last play before you decide to call it',
    how: [
      'use it on your turn when there\'s a play you could call',
      'you see one random card from that play, and only you see it',
      'if it isn\'t the rank they claimed, the play is a lie for sure',
    ],
    tip: 'use it on big plays. one wrong card is all you need',
    art: drawn('lantern'),
  },
  swap: {
    name: 'swap',
    hi: 'अदला-बदली',
    ink: '#2e8a8a',
    rule: 'trade one random card of yours for one random card of another player',
    how: [
      'pick another player',
      'one random card from your hand trades places with one random card from theirs',
      'neither of you gets to choose which',
    ],
    tip: 'use it on whoever\'s about to go out. you might hand them your junk',
    art: drawn('swap'),
  },
  hush: {
    name: 'hush',
    hi: 'चुप',
    ink: '#7a3b6e',
    rule: 'nobody can call your next play, unless it would be your last cards',
    how: [
      'use it on your turn before you play',
      'nobody can call your next play, so it can be a total lie',
      'it doesn\'t protect your last cards',
    ],
    tip: 'save it for when you need to dump a big pile of junk',
    art: drawn('hush'),
  },
  toss: {
    name: 'toss',
    hi: 'फेंक',
    ink: '#b8392e',
    rule: 'throw one card from your hand out of the game',
    how: [
      'pick a card from your hand and throw it out of the game',
      'everyone sees you used toss, but not what you threw',
      'you can\'t throw out your last card',
    ],
    tip: 'toss the card you\'d otherwise have to lie about',
    art: drawn('toss'),
  },
}

export const CHARM_MODES: Partial<Record<Charm, Mode>> = { swap: 'swap', toss: 'toss' }

export function OmenTag({ omen }: { omen: Omen }) {
  const info = OMEN_INFO[omen]
  return (
    <Tipped name={info.name} ink={info.ink} status={info.tip} body={<RuleList lines={info.how} />}>
      <OmenCard info={info} />
    </Tipped>
  )
}

function OmenCard({ info }: { info: TwistInfo }) {
  return (
    <motion.div className="omen-tag" style={{ '--ink': info.ink } as React.CSSProperties} initial={{ scale: 1.6, rotate: -6, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 15 }}>
      <Pixels art={info.art} className="omen-sigil" />
      <span className="omen-text">
        <span className="omen-name">
          {info.name}
          <span className="hi" lang="hi">
            {info.hi}
          </span>
        </span>
        <span className="omen-rule">{info.rule}</span>
      </span>
    </motion.div>
  )
}

export function CharmDock({ charms, myTurn, mode, onUse, onDrop }: { charms: Charm[]; myTurn: boolean; mode: Mode; onUse: (c: Charm) => void; onDrop: (m: Exclude<Mode, null>, x: number, y: number) => void }) {
  return (
    <>
      {charms.map((c, i) => {
        const info = CHARM_INFO[c]
        const aim = CHARM_MODES[c]
        return (
          <Tipped key={`${c}-${i}`} name={info.name} ink={info.ink} status={myTurn ? (aim ? 'tap it, then tap where it goes, or drag it there' : 'tap to use it') : 'use it on your turn'} body={<RuleList lines={info.how} />}>
            <Grab enabled={myTurn && aim !== undefined} onDrop={(x, y) => aim && onDrop(aim, x, y)}>
              <ArtCard
                art={info.art}
                ink={info.ink}
                name={info.name}
                hi={info.hi}
                small
                state={myTurn ? (mode !== null && mode === aim ? 'armed' : 'ready') : undefined}
                onClick={() => {
                  if (!myTurn) {
                    sfx.deselect()
                    return
                  }
                  sfx.select()
                  onUse(c)
                }}
              />
            </Grab>
          </Tipped>
        )
      })}
    </>
  )
}

function PoolPicker<K extends string>({ all, info, value, disabled, onChange }: { all: readonly K[]; info: Record<K, TwistInfo>; value: K[]; disabled: boolean; onChange: (v: K[]) => void }) {
  return (
    <div className="pool" style={{ '--cols': all.length > 4 ? 3 : all.length } as React.CSSProperties}>
      {all.map((k) => {
        const on = value.includes(k)
        const i = info[k]
        return (
          <div key={k} className={`pool-opt${on ? ' on' : ''}`}>
            <Tipped name={i.name} ink={i.ink} status={disabled ? i.tip : on ? 'tap to take it out' : 'tap to put it back'} body={<RuleList lines={i.how} />} place="above">
              <ArtCard
                art={i.art}
                ink={i.ink}
                name={i.name}
                hi={i.hi}
                small
                state={on ? 'ready' : 'spent'}
                onClick={
                  disabled
                    ? undefined
                    : () => {
                        sfx.select()
                        onChange(on ? value.filter((x) => x !== k) : all.filter((x) => x === k || value.includes(x)))
                      }
                }
              />
            </Tipped>
          </div>
        )
      })}
    </div>
  )
}

const FREQ = ['off', 'rare', 'normal', 'often'] as const

export function OmenWeights({ value, disabled, onChange }: { value: Record<Omen, number>; disabled: boolean; onChange: (v: Record<Omen, number>) => void }) {
  return (
    <div className="pool" style={{ '--cols': 3 } as React.CSSProperties}>
      {OMENS.map((o) => {
        const w = value[o] ?? 0
        const next = (w + 1) % FREQ.length
        const i = OMEN_INFO[o]
        return (
          <div key={o} className={`pool-opt${w ? ' on' : ''}`}>
            <Tipped name={i.name} ink={i.ink} status={disabled ? i.tip : `tap to make it ${FREQ[next]}`} body={<RuleList lines={i.how} />} place="above">
              <ArtCard
                art={i.art}
                ink={i.ink}
                name={i.name}
                hi={i.hi}
                small
                badge={FREQ[w]}
                state={w ? 'ready' : 'spent'}
                onClick={
                  disabled
                    ? undefined
                    : () => {
                        sfx.select()
                        onChange({ ...value, [o]: next })
                      }
                }
              />
            </Tipped>
          </div>
        )
      })}
    </div>
  )
}

export function CharmPool(props: { value: Charm[]; disabled: boolean; onChange: (v: Charm[]) => void }) {
  return <PoolPicker all={CHARMS} info={CHARM_INFO} {...props} />
}
