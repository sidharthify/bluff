import { characterOf } from '../../../shared/cast'
import { Card, ClassId, countsAs, heatOf, Rank, rankName, rankOf, rankValue } from '../../../shared/engine'
import type { View } from '../../../shared/room'
import { CLASS_INFO } from '../Classes'
import { CHARM_INFO, OMEN_INFO } from '../twists'
import type { Ctx } from './lesson'

export interface TipCtx extends Ctx {
  prev: View | null
  quiet: number
  seen: (id: string) => number
}

export interface Tip {
  id: (c: TipCtx) => string
  say: (c: TipCtx) => string | null
  point?: string
  times?: number
}

const CLASS_TIPS: Record<ClassId, string> = {
  alchemist: "save it for when one card would turn a lie into the truth, like making the fourth card of a rank you're about to claim.",
  jammer: "jam whoever's closest to going out, or whoever sits right before you and keeps calling you.",
  smuggler: 'send true parcels to people who call everything, and fake ones to people who believe everything.',
  spy: "mark a card you'll play early in a big round. whoever eats that pile carries your spy home.",
}

const plural = (r: Rank) => rankName(r, 2)
const top = (c: Ctx) => c.view.pile[c.view.pile.length - 1] ?? null
const nameOf = (c: Ctx, id: string) => c.view.seats.find((s) => s.id === id)?.name ?? 'someone'
const myTurn = (c: Ctx) => c.view.turn === c.me && c.view.phase === 'playing' && !c.view.pending
const canCall = (c: Ctx) => myTurn(c) && c.view.callOpen && top(c) !== null && top(c)!.by !== c.me
const held = (c: Ctx, r: Rank) => c.view.hand.filter((card: Card) => countsAs(card, r, c.view.rules)).length
const most = (c: Ctx, r: Rank) => (c.view.rules.halves && rankValue(r) % 2 === 0 && rankValue(r) <= 12 ? 8 : 4)
const pileSize = (c: Ctx) => c.view.pile.reduce((n, p) => n + p.count + p.shown.length, 0)
const fresh = (c: Ctx) => c.view.rank === null && !c.view.openerPending
const once = (id: string) => () => id
const turnStart = (c: TipCtx) => myTurn(c) && c.prev?.turn !== c.me
const call = (c: Ctx) => {
  const e = c.events.find((x) => x.type === 'call')
  return e && e.type === 'call' ? e : null
}
const others = (c: Ctx) => c.view.seats.filter((s) => s.id !== c.me && !s.watching && !s.quit && !c.view.finished.includes(s.id))
const claimed = (c: Ctx) => c.view.pile.filter((p) => p.by !== c.me && !p.opener).reduce((n, p) => n + p.count, 0)

const ADVICE = [
  'watch how long people take. a long pause before a play is often a lie being cooked up.',
  "mix up your lies. if you always lie with 1 card, people learn it fast.",
  'only the player right after you can call your play. lie less when that seat calls a lot.',
  "an honest play that looks suspicious is a trap. let them call it and eat the pile.",
  "if you hold all 4 of a rank, nobody else can play it honestly. lead it and wait for the lies.",
  'passing tells everyone you probably don\'t have the rank. now and then, play a fake card instead so they can\'t read you.',
  'when you lead a rank, keep one real card of it back, so you can play honestly later in the round.',
  'late in the game everyone calls more, because fewer cards means more pressure. do your lying early.',
  "watch who picks up piles. they're holding whatever was in there, so their claims of those ranks are probably true.",
]

export const TIPS: Tip[] = [
  {
    id: once('table'),
    say: (c) => {
      if (!c.events.some((e) => e.type === 'start')) {
        return null
      }
      const bots = c.view.seats.filter((s) => s.bot).map((s) => `${s.name} ${characterOf(s.bot)?.line ?? ''}`)
      return `meet the table. ${bots.join('. ')}. every bot keeps its habits, so learn them.`
    },
  },
  {
    id: once('class'),
    say: (c) => (c.view.kit ? `you're the ${CLASS_INFO[c.view.kit.cls].name} this game. hover your class card to read it. ${CLASS_TIPS[c.view.kit.cls]}` : null),
    point: '.side-dock',
  },
  {
    id: once('crowd'),
    times: 2,
    say: (c) => {
      const p = top(c)
      if (!canCall(c) || !p || p.count + held(c, p.claim) > most(c, p.claim)) {
        return null
      }
      const total = claimed(c)
      return total + held(c, p.claim) > most(c, p.claim) ? `${total} ${plural(p.claim)} have been claimed this round by other people, and you hold ${held(c, p.claim)}. there are only ${most(c, p.claim)}. somebody in this pile is lying, maybe not the last play though.` : null
    },
    point: '.claim-box',
  },
  {
    id: once('bot-caught'),
    times: 2,
    say: (c) => {
      const e = call(c)
      return e && e.bluff && e.target !== c.me && e.caller !== c.me ? `${nameOf(c, e.caller)} caught ${nameOf(c, e.target)} lying with ${e.cards.length} ${e.cards.length === 1 ? 'card' : 'cards'}. that's ${e.taken} cards they just picked up. bigger lies are easier to catch.` : null
    },
  },
  {
    id: once('bot-wrong'),
    times: 2,
    say: (c) => {
      const e = call(c)
      return e && !e.bluff && e.caller !== c.me ? `${nameOf(c, e.caller)} called an honest play and ate ${e.taken} cards. calling has a price too.` : null
    },
  },
  {
    id: (c) => `habit-${call(c)?.caller}`,
    say: (c) => {
      const e = call(c)
      const seat = e ? c.view.seats.find((s) => s.id === e.caller && s.bot) : null
      const line = seat ? characterOf(seat.bot)?.line : null
      return line ? `remember, ${seat!.name} ${line}.` : null
    },
  },
  {
    id: once('right'),
    say: (c) => {
      const e = call(c)
      return e && e.bluff && e.caller === c.me ? 'nice catch. whoever wins a call starts the next round, so you pick the rank now.' : null
    },
  },
  {
    id: once('clear'),
    say: (c) => (c.events.some((e) => e.type === 'clear') ? 'everyone passed, so that pile is gone for good. whoever played last starts the next round.' : null),
  },
  {
    id: once('out'),
    say: (c) => {
      const out = c.events.find((e) => e.type === 'out' && e.by !== c.me)
      return out && out.type === 'out' ? `${nameOf(c, out.by)} is out. everyone else keeps playing for the other places, and whoever's holding the most at the end comes last.` : null
    },
  },
  {
    id: once('keep-one'),
    times: 2,
    say: (c) => {
      const r = c.view.rank
      return turnStart(c) && r && !fresh(c) && held(c, r) >= 2 ? `you've got ${held(c, r)} ${plural(r)}. playing real cards is safe, but think about keeping one back so you aren't forced to lie later this round.` : null
    },
  },
  {
    id: once('pass-instead'),
    times: 2,
    say: (c) => {
      const r = c.view.rank
      return turnStart(c) && r && held(c, r) === 0 && pileSize(c) >= 6 && top(c)?.by !== c.me ? `no ${plural(r)} and the pile has ${pileSize(c)} cards. you don't have to lie into it. passing costs you nothing.` : null
    },
    point: '.actions',
  },
  {
    id: once('watch-close'),
    times: 2,
    say: (c) => {
      const near = others(c).find((s) => !s.fogged && s.count > 0 && s.count <= 3)
      return turnStart(c) && near ? `${near.name} is down to ${near.count} ${near.count === 1 ? 'card' : 'cards'}. their next play could be their last, and if it's a lie that's your chance to stop them.` : null
    },
  },
  {
    id: once('heavy'),
    say: (c) => (turnStart(c) && c.view.hand.length >= 15 ? "you're holding a lot. play big in rounds where you really have the rank, and don't be scared to lie early while piles are small." : null),
    point: '.hand',
  },
  {
    id: once('jammed'),
    say: (c) => {
      const e = c.events.find((x) => x.type === 'jam')
      if (!e || e.type !== 'jam') {
        return null
      }
      return e.target === c.me ? `${nameOf(c, e.by)} is a jammer and just locked you out for ${e.turns} turns. you can't play, pass or call until it wears off. jammers charge up by catching bluffs in a row.` : `${nameOf(c, e.by)} is a jammer and locked ${nameOf(c, e.target)} out for ${e.turns} turns. jammers charge up by catching bluffs in a row, so watch anyone on a streak.`
    },
  },
  {
    id: once('forged'),
    say: (c) => {
      const e = c.events.find((x) => x.type === 'transmute' && x.by !== c.me)
      return e && e.type === 'transmute' ? `${nameOf(c, e.by)} is an alchemist and just turned one of their cards into another rank. there could be a fifth of something out there now, so counting gets less certain. forged cards show a brass seal when flipped.` : null
    },
  },
  {
    id: once('spied'),
    say: (c) => {
      const e = c.events.find((x) => x.type === 'spy' && x.by !== c.me)
      return e && e.type === 'spy' ? `${nameOf(c, e.by)} is a spy and marked one of their cards. whoever ends up holding it gets their hand peeked at every few turns, and they never get told.` : null
    },
  },
  {
    id: once('parcel'),
    say: (c) => {
      const e = c.events.find((x) => x.type === 'parcel' && x.by !== c.me && x.to !== c.me)
      return e && e.type === 'parcel' ? `${nameOf(c, e.by)} is a smuggler and slipped ${nameOf(c, e.to)} a parcel on the side. they have to guess if it's true. guess right and it goes back, guess wrong and those cards are gone.` : null
    },
  },
  {
    id: once('charm-used'),
    say: (c) => {
      const e = c.events.find((x) => x.type === 'charm' && x.by !== c.me)
      return e && e.type === 'charm' ? `${nameOf(c, e.by)} spent a charm, ${CHARM_INFO[e.charm].name}. it lets you ${CHARM_INFO[e.charm].rule}. you earn charms by catching bluffs.` : null
    },
  },
  {
    id: once('pick-all'),
    say: (c) => {
      const r = c.view.rank
      return turnStart(c) && r && held(c, r) >= 2 ? `shortcut, the select all button picks every ${rankName(r, 1)} you hold in one tap. on a keyboard, A does the same.` : null
    },
    point: '.pick-all',
  },
  {
    id: once('keys'),
    say: (c) => (turnStart(c) && c.seen('pick-all') > 0 && c.quiet >= 1 ? 'on a keyboard, space plays, P passes, B calls bluff, A picks your matching cards and esc clears your pick. you can sort your hand by rank or suit, or drag cards around.' : null),
  },
  {
    id: once('impossible'),
    times: 3,
    say: (c) => {
      const p = top(c)
      if (!canCall(c) || !p || p.count + held(c, p.claim) <= most(c, p.claim)) {
        return null
      }
      return `count it. there are only ${most(c, p.claim)} ${plural(p.claim)}. you hold ${held(c, p.claim)} and ${nameOf(c, p.by)} claims ${p.count}. that can't be true, so call it.`
    },
    point: '.call-btn',
  },
  {
    id: once('close'),
    times: 2,
    say: (c) => {
      const p = top(c)
      const seat = p ? c.view.seats.find((s) => s.id === p.by) : null
      if (!canCall(c) || !seat || seat.fogged || seat.count > 2) {
        return null
      }
      return `${seat.name} has only ${seat.count} ${seat.count === 1 ? 'card' : 'cards'} left. if that was a lie and nobody calls it, they're nearly out. call more when someone's close.`
    },
    point: '.call-btn',
  },
  {
    id: once('big'),
    say: (c) => (canCall(c) && pileSize(c) >= 8 ? `that pile has ${pileSize(c)} cards. call it wrong and you take all of them. only call big piles when the numbers don't add up.` : null),
    point: '.claim-box',
  },
  {
    id: once('heat'),
    say: (c) => {
      const heat = heatOf(c.view.pile.length, c.view.rules)
      return canCall(c) && heat > 0 ? `see the heat? whoever's wrong on a call here also takes ${heat} extra ${heat === 1 ? 'card' : 'cards'} from the winner. the longer the pile, the more it stings.` : null
    },
    point: '.heat',
  },
  {
    id: once('lead'),
    say: (c) => (myTurn(c) && fresh(c) ? "you're starting a round, so you pick the rank. pick one you've got a few of, so you can keep playing honestly while everyone else has to lie." : null),
    point: '.ranks',
  },
  {
    id: once('cheap'),
    say: (c) => {
      const r = c.view.rank
      if (!myTurn(c) || !r || held(c, r) > 0 || c.view.pile.length > 2) {
        return null
      }
      return `you don't have any ${plural(r)}. that's fine, lie. the pile is still small, so getting caught now is cheap.`
    },
  },
  {
    id: once('last'),
    say: (c) => (myTurn(c) && c.view.hand.length > 0 && c.view.hand.length <= 4 ? "you're close. your last play has to survive, and people love calling last cards. try to go out with real cards, and do your lying while you still have plenty." : null),
    point: '.hand',
  },
  {
    id: once('passed'),
    say: (c) => {
      const pass = c.events.find((e) => e.type === 'pass' && e.by !== c.me)
      const r = c.view.rank
      if (!pass || pass.type !== 'pass' || !r || c.view.pile.length === 0) {
        return null
      }
      return `${nameOf(c, pass.by)} passed on ${plural(r)}. people usually pass when they don't have any. remember that when someone else claims a bunch.`
    },
  },
  {
    id: once('caught'),
    say: (c) => (c.events.some((e) => e.type === 'call' && e.bluff && e.target === c.me) ? "caught. that's the price of lying. lie with fewer cards, or while the pile is small." : null),
  },
  {
    id: once('wrong'),
    say: (c) => (c.events.some((e) => e.type === 'call' && !e.bluff && e.caller === c.me) ? 'that one was real, so you ate the pile. before you call, count what you hold and what has already been claimed.' : null),
  },
  {
    id: once('odd'),
    say: (c) => {
      const p = top(c)
      return c.view.rules.odd && canCall(c) && p && rankValue(p.claim) % 2 === 1 ? `odd +2 is on and ${plural(p.claim)} are odd. call this wrong and you take 2 more cards, picked by ${nameOf(c, p.by)}.` : null
    },
  },
  {
    id: once('halves'),
    say: (c) => {
      const r = c.view.rank
      const half = r ? c.view.hand.find((card) => rankOf(card) !== r && countsAs(card, r, c.view.rules)) : undefined
      return myTurn(c) && r && half ? `halves is on, so your ${rankName(rankOf(half), 1)} counts as a ${rankName(r, 1)}. playing it is honest.` : null
    },
  },
  {
    id: once('jacks'),
    say: (c) => (c.view.rules.jacks && myTurn(c) && c.view.rank === 'J' ? 'jacks round. lie on 2 or more jacks and get away with it, and you throw a card out of the game when the round ends. great way to dump junk.' : null),
  },
  {
    id: once('queens'),
    say: (c) => (c.view.rules.queens && myTurn(c) && c.view.rank === 'Q' ? "queens round. if you get caught lying on 2 or more queens with a real one in there, you pick the rank the next leader is stuck with. pick one you know they don't have." : null),
  },
  {
    id: once('kings'),
    say: (c) => (c.view.rules.kings && myTurn(c) && c.view.rank === 'K' ? 'kings round. play 2 or more real kings and if someone calls you, you get to peek at one of their cards.' : null),
  },
  {
    id: once('aces'),
    say: (c) => (c.view.duelReady ? "you've got all 4 real aces. play them any round and nobody can call them. you duel the next player instead, and the loser picks up the pile." : null),
    point: '.actions',
  },
  {
    id: once('duel'),
    say: (c) => {
      const p = c.view.pending
      return p && p.kind === 'duel' && (p.by === c.me || p.vs === c.me) ? `secretly pick a rank. whoever picked the rank ${nameOf(c, p.judge)} holds more of wins. think about what they've been playing.` : null
    },
  },
  {
    id: once('customs'),
    say: (c) => {
      const p = c.view.pending
      return p && p.kind === 'customs' && p.by === c.me ? `${nameOf(c, p.from)} is a smuggler and slipped you a parcel. if you think it's true, let it through. if you think it's a lie, inspect it. get it right and it goes back to them.` : null
    },
  },
  {
    id: once('class-ready'),
    say: (c) => (c.view.kit && c.view.kit.ready && myTurn(c) ? `your ${CLASS_INFO[c.view.kit.cls].name} is ready. tap it next to your name to use it.` : null),
    point: '.side-dock',
  },
  {
    id: (c) => `omen-${c.view.omen}`,
    say: (c) => {
      const o = c.view.omen
      return o && o !== c.prev?.omen ? `new omen, ${OMEN_INFO[o].name}. ${OMEN_INFO[o].rule}. ${OMEN_INFO[o].tip}.` : null
    },
    point: '.omen-tag',
  },
  {
    id: (c) => `charm-${c.view.charms[c.view.charms.length - 1]}`,
    say: (c) => {
      const got = c.view.charms[c.view.charms.length - 1]
      if (!got || c.view.charms.length <= (c.prev?.charms.length ?? 0)) {
        return null
      }
      return `catching that bluff earned you a charm, ${CHARM_INFO[got].name}. it lets you ${CHARM_INFO[got].rule}. ${CHARM_INFO[got].tip}.`
    },
    point: '.side-dock',
  },
  {
    id: once('advice'),
    times: ADVICE.length,
    say: (c) => (turnStart(c) && c.quiet >= 2 ? ADVICE[c.seen('advice')] : null),
  },
]
