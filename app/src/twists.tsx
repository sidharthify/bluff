import { Charm, CHARMS, Omen, OMENS } from '../../shared/engine'
import { motion } from 'motion/react'
import { Art, pixelArt, Pixels } from './sprites'
import ART from '../../assets/art/twists.json'

const drawn = (k: keyof typeof ART) => pixelArt(ART[k].rows, ART[k].palette)
import { ArtCard, Mode, Tipped } from './Classes'
import { sfx } from './audio'

export interface TwistInfo {
  name: string
  hi: string
  ink: string
  art: Art
  rule: string
}

export const OMEN_INFO: Record<Omen, TwistInfo> = {
  drought: {
    name: 'drought',
    hi: 'सूखा',
    ink: '#c9661f',
    rule: 'nobody can pass this round',
    art: drawn('drought'),
  },
  whisper: {
    name: 'whisper',
    hi: 'फुसफुस',
    ink: '#6f6cc9',
    rule: 'every play this round is exactly 1 card',
    art: drawn('whisper'),
  },
  flood: {
    name: 'flood',
    hi: 'बाढ़',
    ink: '#2f74c9',
    rule: 'every play this round is 2 cards or more',
    art: drawn('flood'),
  },
  eclipse: {
    name: 'eclipse',
    hi: 'ग्रहण',
    ink: '#5a3d8a',
    rule: 'heat counts double this round',
    art: drawn('eclipse'),
  },
  mercy: {
    name: 'mercy',
    hi: 'दया',
    ink: '#c2507a',
    rule: 'whoever loses a call this round picks up only half the pile',
    art: drawn('mercy'),
  },
  fog: {
    name: 'fog',
    hi: 'धुंध',
    ink: '#6d7f86',
    rule: "nobody can see how many cards anyone else has this round",
    art: drawn('fog'),
  },
}

export const CHARM_INFO: Record<Charm, TwistInfo> = {
  lantern: {
    name: 'lantern',
    hi: 'लालटेन',
    ink: '#b07a1e',
    rule: 'see one card of the last play before you decide to call it',
    art: drawn('lantern'),
  },
  swap: {
    name: 'swap',
    hi: 'अदला-बदली',
    ink: '#2e8a8a',
    rule: 'trade one random card of yours for one random card of another player',
    art: drawn('swap'),
  },
  hush: {
    name: 'hush',
    hi: 'चुप',
    ink: '#7a3b6e',
    rule: 'nobody can call your next play, unless it would be your last cards',
    art: drawn('hush'),
  },
  toss: {
    name: 'toss',
    hi: 'फेंक',
    ink: '#b8392e',
    rule: 'throw one card from your hand out of the game',
    art: drawn('toss'),
  },
}

export const CHARM_MODES: Partial<Record<Charm, Mode>> = { swap: 'swap', toss: 'toss' }

export function OmenTag({ omen }: { omen: Omen }) {
  const info = OMEN_INFO[omen]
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

export function CharmDock({ charms, myTurn, mode, onUse }: { charms: Charm[]; myTurn: boolean; mode: Mode; onUse: (c: Charm) => void }) {
  return (
    <>
      {charms.map((c, i) => {
        const info = CHARM_INFO[c]
        return (
          <Tipped key={`${c}-${i}`} name={info.name} ink={info.ink} status={myTurn ? 'tap to use' : 'use it on your turn'} body={<span>{info.rule}</span>}>
            {(toggle) => (
              <ArtCard
                art={info.art}
                ink={info.ink}
                name={info.name}
                hi={info.hi}
                small
                state={myTurn ? (mode === c ? 'armed' : 'ready') : undefined}
                onClick={() => {
                  if (!myTurn) {
                    toggle()
                    return
                  }
                  sfx.select()
                  onUse(c)
                }}
              />
            )}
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
          </div>
        )
      })}
    </div>
  )
}

export function OmenPool(props: { value: Omen[]; disabled: boolean; onChange: (v: Omen[]) => void }) {
  return <PoolPicker all={OMENS} info={OMEN_INFO} {...props} />
}

export function CharmPool(props: { value: Charm[]; disabled: boolean; onChange: (v: Charm[]) => void }) {
  return <PoolPicker all={CHARMS} info={CHARM_INFO} {...props} />
}
