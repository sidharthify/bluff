import { describe, expect, it } from 'vitest'
import { emptyRoom, handle, join } from './room'
import { CAST } from './cast'

function lobby() {
  const room = emptyRoom('TEST')
  const host = join(room, 'tok-host', 'host').seat!
  return { room, host: host.id }
}

describe('bots in the lobby', () => {
  it('seats a character under its own name', () => {
    const { room, host } = lobby()
    const out = handle(room, host, { t: 'bot', who: 'ghost' }, 0)
    expect(out.error).toBeUndefined()
    expect(room.seats.map((s) => [s.name, s.bot])).toEqual([
      ['host', undefined],
      ['Ghost', 'ghost'],
    ])
  })
  it('keeps each character to one seat', () => {
    const { room, host } = lobby()
    handle(room, host, { t: 'bot', who: 'raven' }, 0)
    expect(handle(room, host, { t: 'bot', who: 'raven' }, 0).error).toBe('Raven is already here')
  })
  it('refuses characters that do not exist', () => {
    const { room, host } = lobby()
    expect(handle(room, host, { t: 'bot', who: 'nobody' }, 0).error).toBe('unknown bot')
  })
  it('fills the table with different characters', () => {
    const { room, host } = lobby()
    handle(room, host, { t: 'bot', who: 'random' }, 0)
    handle(room, host, { t: 'fill' }, 0)
    const bots = room.seats.filter((s) => s.bot).map((s) => s.bot)
    expect(room.seats.length).toBe(6)
    expect(new Set(bots).size).toBe(5)
    expect(bots.every((b) => CAST.some((c) => c.id === b))).toBe(true)
  })
  it('only lets the host add bots', () => {
    const { room } = lobby()
    const guest = join(room, 'tok-guest', 'guest').seat!
    expect(handle(room, guest.id, { t: 'fill' }, 0).error).toBe('only the host can add bots')
  })
})

