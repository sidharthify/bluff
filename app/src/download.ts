import type { View } from '../../shared/room'
import { recordOf, recordText } from '../../shared/record'

function stamp(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

export function downloadGame(view: View) {
  if (!view.replay) {
    return
  }
  const bots: Record<string, string | undefined> = {}
  for (const s of view.seats) {
    bots[s.id] = s.bot
  }
  const rec = recordOf(view.replay, { code: view.code, round: view.round, bots, startedAt: view.startedAt, winner: view.winner, loser: view.loser })
  const blob = new Blob([recordText(rec)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `bluff-${view.code}-game${view.round}-${stamp(view.startedAt ?? Date.now())}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
