import { describe, expect, it } from 'vitest'
import type { BotMove } from '../../../shared/bot'
import { emptyRoom, handle, join, viewFor } from '../../../shared/room'
import { BASICS, lessonScript, lessonSteps } from './lesson'

function lessonRoom() {
  const room = emptyRoom('LERN')
  const me = join(room, 'local', 'you').seat!.id
  handle(room, me, { t: 'rules', rules: BASICS.rules }, 0)
  for (const who of BASICS.bots) {
    handle(room, me, { t: 'bot', who }, 0)
  }
  handle(room, me, { t: 'start' }, 0)
  BASICS.rig!(room.game!, room.game!.players.map((p) => p.id))
  const id = (bot: string) => room.seats.find((s) => s.bot === bot)!.id
  return { room, me, juno: id('juno'), rook: id('rook') }
}

describe('basics lesson', () => {
  it('plays through with every scripted move legal', () => {
    const { room, me, juno, rook } = lessonRoom()
    const script = lessonScript(juno, rook)
    const steps = lessonSteps(juno, rook)
    let now = 10000
    const mine: BotMove[] = [
      { t: 'play', cards: ['AS'], claim: 'A' },
      { t: 'call' },
      { t: 'play', cards: ['7S', '7H'], claim: '7' },
      { t: 'pass' },
      { t: 'play', cards: ['9C'], claim: '3' },
    ]
    for (const m of mine) {
      expect(steps.some((s) => s.gate?.(m))).toBe(true)
    }
    while (mine.length || script.length) {
      now += 5000
      const g = room.game!
      const turn = g.players[g.turn].id
      const head = turn === me ? null : script.shift()
      if (head) {
        expect(head.id).toBe(turn)
      }
      const move = head ? head.move : mine.shift()
      expect(move, `nothing scripted for ${turn}`).toBeDefined()
      const out = handle(room, turn, move!, now)
      expect(out.error, JSON.stringify(move)).toBeUndefined()
    }
    const view = viewFor(room, me, now)
    expect(view.phase).toBe('playing')
    expect(view.turn).toBe(juno)
    expect(view.hand).toHaveLength(10)
  })
})
