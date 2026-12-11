import { Card as CardT, rankLabel, rankOf, Suit, suitOf } from '../../shared/engine'

const BITMAPS: Record<Suit, string[]> = {
  H: [
    '.XX...XX.',
    'XXXX.XXXX',
    'XXXXXXXXX',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '..XXXXX..',
    '...XXX...',
    '....X....',
  ],
  D: [
    '....X....',
    '...XXX...',
    '..XXXXX..',
    '.XXXXXXX.',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '..XXXXX..',
    '...XXX...',
    '....X....',
  ],
  S: [
    '....X....',
    '...XXX...',
    '..XXXXX..',
    '.XXXXXXX.',
    'XXXXXXXXX',
    'XXXXXXXXX',
    '.XX.X.XX.',
    '....X....',
    '...XXX...',
  ],
  C: [
    '...XXX...',
    '..XXXXX..',
    '..XXXXX..',
    'XXX.X.XXX',
    'XXXXXXXXX',
    'XXX.X.XXX',
    '....X....',
    '...XXX...',
  ],
}

export const SUIT_COLOR: Record<Suit, string> = {
  S: '#1d2427',
  H: '#cf3b30',
  D: '#2f74c9',
  C: '#2b8452',
}

function paths(rows: string[]): string {
  let d = ''
  rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      if (row[x] === 'X') {
        let w = 1
        while (row[x + w] === 'X') {
          w += 1
        }
        d += `M${x} ${y}h${w}v1h${-w}z`
        x += w
      } else {
        x += 1
      }
    }
  })
  return d
}

const PATHS: Record<Suit, string> = {
  H: paths(BITMAPS.H),
  D: paths(BITMAPS.D),
  S: paths(BITMAPS.S),
  C: paths(BITMAPS.C),
}

export function Pip({ suit, size, color }: { suit: Suit; size: number; color?: string }) {
  const h = BITMAPS[suit].length
  return (
    <svg width={size} height={(size * h) / 9} viewBox={`0 0 9 ${h}`} shapeRendering="crispEdges" className="pip">
      <path d={PATHS[suit]} fill={color ?? SUIT_COLOR[suit]} />
    </svg>
  )
}

const CROWNS: Record<'J' | 'Q' | 'K', string[]> = {
  K: [
    'o....o....o',
    'oo..oXo..oo',
    'ooo.ooo.ooo',
    'ooooooooooo',
    'oXooXoXooXo',
    'ooooooooooo',
  ],
  Q: [
    '.....X.....',
    '....oXo....',
    '.o..ooo..o.',
    'oo.ooooo.oo',
    'ooooXoXoooo',
    '.ooooooooo.',
  ],
  J: [
    '.......XXX.',
    '.....XXXX..',
    '..ooooXX...',
    '.ooooooooo.',
    'ooXoooooXoo',
    'ooooooooooo',
  ],
}

function cells(rows: string[], ch: string): string {
  return paths(rows.map((r) => r.replace(/./g, (c) => (c === ch ? 'X' : '.'))))
}

function Crown({ rank, color }: { rank: 'J' | 'Q' | 'K'; color: string }) {
  const rows = CROWNS[rank]
  return (
    <svg viewBox={`0 0 11 ${rows.length}`} shapeRendering="crispEdges" className="crown">
      <path d={cells(rows, 'o')} fill="#f3a93b" />
      <path d={cells(rows, 'X')} fill={color} />
    </svg>
  )
}

const L = 0
const M = 0.5
const R = 1

const LAYOUTS: Record<string, [number, number][]> = {
  '2': [[M, 0], [M, 1]],
  '3': [[M, 0], [M, 0.5], [M, 1]],
  '4': [[L, 0], [R, 0], [L, 1], [R, 1]],
  '5': [[L, 0], [R, 0], [M, 0.5], [L, 1], [R, 1]],
  '6': [[L, 0], [R, 0], [L, 0.5], [R, 0.5], [L, 1], [R, 1]],
  '7': [[L, 0], [R, 0], [M, 0.25], [L, 0.5], [R, 0.5], [L, 1], [R, 1]],
  '8': [[L, 0], [R, 0], [M, 0.25], [L, 0.5], [R, 0.5], [M, 0.75], [L, 1], [R, 1]],
  '9': [[L, 0], [R, 0], [L, 1 / 3], [R, 1 / 3], [M, 0.5], [L, 2 / 3], [R, 2 / 3], [L, 1], [R, 1]],
  T: [[L, 0], [R, 0], [M, 1 / 6], [L, 1 / 3], [R, 1 / 3], [L, 2 / 3], [R, 2 / 3], [M, 5 / 6], [L, 1], [R, 1]],
}

function SuitArt({ suit }: { suit: Suit }) {
  const h = BITMAPS[suit].length
  return (
    <svg viewBox={`0 0 9 ${h}`} shapeRendering="crispEdges" className="pip">
      <path d={PATHS[suit]} fill="currentColor" />
    </svg>
  )
}

export function CardFace({ card }: { card: CardT }) {
  const r = rankOf(card)
  const s = suitOf(card)
  const label = rankLabel(r)
  const special = card === 'AS'
  const color = SUIT_COLOR[s]
  let body
  if (r === 'J' || r === 'Q' || r === 'K') {
    const half = (
      <div className="court-half">
        <Crown rank={r} color={color} />
        <span className="court-letter">{label}</span>
      </div>
    )
    body = (
      <div className="center court">
        {half}
        <div className="court-mid">
          <SuitArt suit={s} />
        </div>
        <div className="court-flip">{half}</div>
      </div>
    )
  } else if (r === 'A') {
    body = (
      <div className={`center ace${special ? ' gold' : ''}`}>
        <SuitArt suit={s} />
      </div>
    )
  } else {
    const spots = LAYOUTS[r]
    body = (
      <div className={`center pips n${spots.length}`}>
        {spots.map(([x, y], i) => (
          <span key={i} className={y > 0.5 ? 'spot down' : 'spot'} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>
            <SuitArt suit={s} />
          </span>
        ))}
      </div>
    )
  }
  return (
    <div className={`face${special ? ' special' : ''}`} style={{ color }}>
      <div className="frame" />
      <div className="corner tl">
        <span>{label}</span>
        <SuitArt suit={s} />
      </div>
      {body}
      <div className="corner br">
        <span>{label}</span>
        <SuitArt suit={s} />
      </div>
    </div>
  )
}

export function CardBack() {
  return (
    <div className="back">
      <div className="back-inner">
        <Pip suit="S" size={14} color="#f4eddc" />
      </div>
    </div>
  )
}
