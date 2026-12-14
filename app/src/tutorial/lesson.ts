import type { BotMove } from '../../../shared/bot'
import { Card, DEFAULT_RULES, GameEvent, OPENER, sortHand } from '../../../shared/engine'
import type { ClientMsg, View } from '../../../shared/room'
import type { LocalSetup, Scripted } from '../local'

export interface Ctx {
  view: View
  events: GameEvent[]
  me: string
}

export interface Step {
  say: string
  point?: string
  gate?: (msg: ClientMsg) => boolean
  nudge?: string
  done?: (c: Ctx) => boolean
  bots?: boolean
}

const HANDS: Card[][] = [
  ['AS', 'AH', 'AD', '7S', '7H', '9C', '2D', 'KD', '5S', '8H'],
  ['7D', '7C', '3S', '3H', '6C', 'TD', '8S', '2C', 'QH', '5H'],
  ['AC', '4S', '4H', '9S', '5D', 'QC', 'JH', '6S', 'TS', '8C'],
]

export const BASICS: LocalSetup = {
  name: 'you',
  bots: ['juno', 'rook'],
  rules: { ...DEFAULT_RULES, heat: false },
  rig: (game) => {
    game.players.forEach((p, i) => {
      p.hand = sortHand(HANDS[i])
    })
    game.turn = 0
    game.opening = { ...game.opening, hands: game.players.map((p) => [...p.hand]), turn: 0 }
  },
}

export function lessonScript(juno: string, rook: string): Scripted[] {
  const move = (id: string, m: BotMove): Scripted => ({ id, move: m })
  return [
    move(juno, { t: 'pass' }),
    move(rook, { t: 'play', cards: ['4S', '4H'], claim: 'A' }),
    move(juno, { t: 'play', cards: ['7D', '7C'], claim: '7' }),
    move(rook, { t: 'pass' }),
    move(juno, { t: 'pass' }),
    move(juno, { t: 'play', cards: ['3S', '3H'], claim: '3' }),
    move(rook, { t: 'play', cards: ['9S'], claim: '3' }),
    move(juno, { t: 'call' }),
  ]
}

const lastBy = (c: Ctx) => c.view.pile[c.view.pile.length - 1]?.by
const mine = (c: Ctx, type: GameEvent['type']) => c.events.some((e) => e.type === type && 'by' in e && e.by === c.me)
const happened = (c: Ctx, type: GameEvent['type']) => c.events.some((e) => e.type === type)
const plays = (cards: Card[], claim: string) => (m: ClientMsg) => m.t === 'play' && m.claim === claim && m.cards.length === cards.length && cards.every((c) => m.cards.includes(c))

export function lessonSteps(juno: string, rook: string): Step[] {
  return [
    {
      say: "hey, I'm chacha. I've been lying at card tables since before you were born. sit, I'll teach you everything.",
    },
    {
      say: "the goal is simple. get rid of all your cards before anyone else. you put cards down face down and say what they are, and you're allowed to lie.",
      point: '.hand',
    },
    {
      say: 'whoever holds the ace of spades starts, and that\'s you. it goes down face up so everyone knows it\'s real. tap it, then hit play.',
      point: '.hand',
      gate: plays([OPENER], 'A'),
      nudge: 'just the ace of spades for now, then play',
      done: (c) => mine(c, 'play'),
    },
    {
      say: "now watch. Juno goes next, then Rook. on your turn you can play more of the same rank, pass, or call the last play a bluff.",
      bots: true,
      done: (c) => c.view.turn === c.me && lastBy(c) === rook,
    },
    {
      say: "Rook says he put down 2 aces. count them. you're holding 2 aces, and the ace of spades is on the table. that's 3 of the 4. only 1 ace is left anywhere. Rook is lying, so call it.",
      point: '.call-btn',
      gate: (m) => m.t === 'call',
      nudge: 'hit call bluff, the numbers say Rook is lying',
      done: (c) => happened(c, 'call'),
    },
    {
      say: "caught him. a call flips the last play over. if it's a lie, the liar picks up the whole pile. if it's true, the caller picks it up instead. that's the whole game, really.",
    },
    {
      say: "you were right, so you start the next round and you pick the rank. lead with cards you really have. pick your two 7s, choose 7 and play.",
      point: '.hand',
      gate: plays(['7S', '7H'], '7'),
      nudge: 'pick your two 7s and the 7 rank',
      done: (c) => mine(c, 'play'),
    },
    {
      say: "now everyone has to play 7s or pass until somebody calls or everyone passes.",
      bots: true,
      done: (c) => c.view.turn === c.me && lastBy(c) === juno,
    },
    {
      say: "Juno says 2 sevens. you put down 2 sevens yourself, so that would make all 4. it's possible. if you call and it's true, you eat the pile. when it could easily be real, pass.",
      point: '.actions',
      gate: (m) => m.t === 'pass',
      nudge: "pass this one, it's probably real",
      done: (c) => mine(c, 'pass'),
    },
    {
      say: 'watch what happens when it comes back round.',
      bots: true,
      done: (c) => happened(c, 'clear'),
    },
    {
      say: "everyone passed, so the pile got thrown out for good. nobody picks it up. Juno played last, so Juno starts the next round.",
    },
    {
      say: "Juno leads, then Rook. watch.",
      bots: true,
      done: (c) => c.view.turn === c.me && lastBy(c) === rook,
    },
    {
      say: "Rook says 1 three. you don't have any threes, so you can't play one honestly. you could call, or pass, or lie. lie. pick one card, say it's a three and play it. keep a straight face.",
      point: '.hand',
      gate: (m) => m.t === 'play' && m.cards.length === 1,
      nudge: 'pick one card and play it as a three',
      done: (c) => mine(c, 'play'),
    },
    {
      say: 'now Juno decides whether to believe you.',
      bots: true,
      done: (c) => happened(c, 'call'),
    },
    {
      say: "Juno caught you, so you picked up the whole pile, Rook's fake three included. he lied and got away with it because nobody called him. that's bluff. lying is how you win, but every lie is a risk, and big piles hurt more.",
    },
    {
      say: "that's the basics. now finish the game for real, against Juno and Rook. play however you like, I'll jump in with tips. first one out wins.",
    },
  ]
}
