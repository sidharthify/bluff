import type { BotLevel, Persona } from './bot'
import type { ClassId } from './engine'

export interface Character {
  id: string
  name: string
  level: BotLevel
  stars: 1 | 2 | 3
  line: string
  persona: Persona
  cls: ClassId | null
}

export const CAST: Character[] = [
  {
    id: 'pip',
    name: 'Pip',
    level: 'easy',
    stars: 1,
    line: 'new to this, lies a lot and badly, and takes ages when it does',
    persona: { nerve: 1.3, suspicion: 0, trick: 0, temper: 0.5, calls: 1, tell: 1.9, fake: 0 },
    cls: null,
  },
  {
    id: 'mochi',
    name: 'Mochi',
    level: 'easy',
    stars: 1,
    line: 'calls bluff on basically everything',
    persona: { nerve: 0.9, suspicion: 0, trick: 0, temper: 0.8, calls: 2.4, tell: 1.4, fake: 0 },
    cls: 'jammer',
  },
  {
    id: 'biscuit',
    name: 'Biscuit',
    level: 'easy',
    stars: 1,
    line: "too nice to lie, but sure everyone else is",
    persona: { nerve: 0.3, suspicion: 0, trick: 0, temper: 0.3, calls: 1.7, tell: 1.6, fake: 0 },
    cls: null,
  },
  {
    id: 'juno',
    name: 'Juno',
    level: 'normal',
    stars: 2,
    line: "plays it straight and calls when the numbers don't add up",
    persona: { nerve: 0.6, suspicion: 0.02, trick: 0.3, temper: 0.4, calls: 1, tell: 1.2, fake: 0 },
    cls: 'jammer',
  },
  {
    id: 'rook',
    name: 'Rook',
    level: 'normal',
    stars: 2,
    line: 'loves a bluff, especially on a small pile',
    persona: { nerve: 1.35, suspicion: 0.03, trick: 0.4, temper: 0.5, calls: 1, tell: 1.25, fake: 0 },
    cls: 'smuggler',
  },
  {
    id: 'sable',
    name: 'Sable',
    level: 'normal',
    stars: 2,
    line: 'sets traps and never forgets who caught her',
    persona: { nerve: 1.05, suspicion: -0.02, trick: 1.1, temper: 1, calls: 1, tell: 1.2, fake: 0.1 },
    cls: 'spy',
  },
  {
    id: 'ghost',
    name: 'Ghost',
    level: 'hard',
    stars: 3,
    line: "barely lies, rarely calls, and it's usually right when it does",
    persona: { nerve: 0.3, suspicion: 0.1, trick: 0.5, temper: 0.3, calls: 1, tell: 1, fake: 0.1 },
    cls: 'spy',
  },
  {
    id: 'raven',
    name: 'Raven',
    level: 'hard',
    stars: 3,
    line: 'lies about half the time and loves a trap',
    persona: { nerve: 1.5, suspicion: 0.02, trick: 1.2, temper: 0.5, calls: 1, tell: 1, fake: 0.15 },
    cls: 'smuggler',
  },
  {
    id: 'viper',
    name: 'Viper',
    level: 'hard',
    stars: 3,
    line: 'reads your timing and bluffs into whoever never calls',
    persona: { nerve: 1.1, suspicion: -0.02, trick: 0.8, temper: 0.4, calls: 1, tell: 1, fake: 0.3 },
    cls: 'alchemist',
  },
]

export function characterOf(bot: string | undefined): Character | null {
  if (!bot) {
    return null
  }
  return CAST.find((c) => c.id === bot) ?? null
}

export function levelOf(bot: string): BotLevel {
  const c = characterOf(bot)
  if (c) {
    return c.level
  }
  if (bot === 'easy' || bot === 'normal' || bot === 'hard') {
    return bot
  }
  return 'normal'
}
