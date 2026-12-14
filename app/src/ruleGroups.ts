import type { Rules } from '../../shared/engine'

export type RuleKey = { [K in keyof Rules]: Rules[K] extends boolean ? K : never }[keyof Rules]

export interface RuleSpec {
  key: RuleKey
  label: string
  hint: string
  full: string
  wide?: boolean
}

export interface RuleGroup {
  id: string
  name: string
  hi: string
  wild: number
  line: string
  rules: RuleSpec[]
}

export const GROUPS: RuleGroup[] = [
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
