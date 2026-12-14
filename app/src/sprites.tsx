export interface Art {
  w: number
  h: number
  runs: { fill: string; d: string }[]
}

export const INK: Record<string, string> = {
  k: '#141b1d',
  c: '#efe3c8',
  w: '#fffaf0',
  g: '#d4ae55',
  G: '#8f6f28',
}

export function pixelArt(rows: string[], colors: Record<string, string>): Art {
  const runs: Record<string, string> = {}
  rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]
      let w = 1
      while (row[x + w] === ch) {
        w += 1
      }
      if (colors[ch]) {
        runs[ch] = (runs[ch] ?? '') + `M${x} ${y}h${w}v1h${-w}z`
      }
      x += w
    }
  })
  return { w: rows[0].length, h: rows.length, runs: Object.entries(runs).map(([ch, d]) => ({ fill: colors[ch], d })) }
}

export function Pixels({ art, className }: { art: Art; className?: string }) {
  return (
    <svg viewBox={`0 0 ${art.w} ${art.h}`} shapeRendering="crispEdges" className={`pixels${className ? ` ${className}` : ''}`} aria-hidden="true">
      {art.runs.map((r) => (
        <path key={r.fill} d={r.d} fill={r.fill} />
      ))}
    </svg>
  )
}

export const SPRITES = {
  seal: pixelArt(
    [
      '....kkkk....',
      '..kkggggkk..',
      '.kggooooggk.',
      '.kgooccoogk.',
      'kgoooccooogk',
      'kgooccccoogk',
      'kgoccccccogk',
      'kgoccccccogk',
      '.kgoccccogk.',
      '.kggooooggk.',
      '..kkggggkk..',
      '....kkkk....',
    ],
    { ...INK, o: '#c46a12' },
  ),
}

export function Sprite({ name, className }: { name: keyof typeof SPRITES; className?: string }) {
  return <Pixels art={SPRITES[name]} className={className} />
}
