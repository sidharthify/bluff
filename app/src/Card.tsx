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
  S: '#23243a',
  H: '#d8343c',
  D: '#2f6fd6',
  C: '#2b8a57',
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

export function CardFace({ card }: { card: CardT }) {
  const r = rankOf(card)
  const s = suitOf(card)
  const label = rankLabel(r)
  const face = r === 'J' || r === 'Q' || r === 'K'
  const special = card === 'AS'
  return (
    <div className={`face${special ? ' special' : ''}`} style={{ color: SUIT_COLOR[s] }}>
      <div className="corner tl">
        <span>{label}</span>
        <Pip suit={s} size={13} />
      </div>
      <div className="center">
        {face ? (
          <div className="royal" style={{ borderColor: SUIT_COLOR[s] }}>
            <span>{label}</span>
            <Pip suit={s} size={18} />
          </div>
        ) : r === 'A' ? (
          <Pip suit={s} size={special ? 54 : 44} />
        ) : (
          <Pip suit={s} size={34} />
        )}
      </div>
      <div className="corner br">
        <span>{label}</span>
        <Pip suit={s} size={13} />
      </div>
    </div>
  )
}

export function CardBack() {
  return (
    <div className="back">
      <div className="back-inner">
        <Pip suit="S" size={16} color="rgba(255,255,255,0.22)" />
      </div>
    </div>
  )
}
