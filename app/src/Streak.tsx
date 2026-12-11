import { useEffect, useMemo, useRef } from 'react'
import { motion } from 'motion/react'

function seed(i: number) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

const STOPS = ['#3a0c08', '#5c1410', '#7a1c12', '#a4161a', '#c2361c', '#e2501f', '#ef7a2a', '#f79a33', '#ffb347', '#ffcc5c', '#ffe08a', '#fff4cc'].map((h) => {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
})
const LEVELS = 36
const FIRE = Array.from({ length: LEVELS }, (_, i) => {
  const f = (i / (LEVELS - 1)) * (STOPS.length - 1)
  const a = STOPS[Math.floor(f)]
  const b = STOPS[Math.min(STOPS.length - 1, Math.floor(f) + 1)]
  const k = f - Math.floor(f)
  return [0, 1, 2].map((c) => Math.round(a[c] + (b[c] - a[c]) * k))
})

export function PixelFire({ className, cell = 8, fuel = LEVELS, cool = 0.8, burnFor = Infinity }: { className?: string; cell?: number; fuel?: number; cool?: number; burnFor?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) {
      return
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return
    }
    const cols = Math.max(4, Math.ceil(canvas.clientWidth / cell))
    const rows = Math.max(4, Math.ceil(canvas.clientHeight / cell))
    canvas.width = cols
    canvas.height = rows
    const img = ctx.createImageData(cols, rows)
    const buf = new Uint8Array(cols * rows)
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    let raf = 0
    let last = 0
    const step = (now: number) => {
      raf = requestAnimationFrame(step)
      if (now - last < 33) {
        return
      }
      last = now
      for (let sub = 0; sub < 2; sub++) {
        spread(now)
      }
      paint()
      if (still) {
        cancelAnimationFrame(raf)
      }
    }
    const spread = (now: number) => {
      const lit = now - start < burnFor * 1000
      const base = (rows - 1) * cols
      for (let x = 0; x < cols; x++) {
        const v = buf[base + x]
        if (lit) {
          const t = (now - start) / 1000
          const swell = 0.78 + 0.22 * Math.sin(x * 0.45 + t * 5) * Math.sin(x * 0.17 - t * 2.3)
          buf[base + x] = Math.round(fuel * swell)
        } else if (v > 0 && Math.random() < 0.5) {
          buf[base + x] = v - 1
        }
      }
      for (let y = 1; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const v = buf[y * cols + x]
          const r = Math.floor(Math.random() * 3)
          const tx = Math.min(cols - 1, Math.max(0, x - r + 1))
          buf[(y - 1) * cols + tx] = v === 0 ? 0 : Math.max(0, v - Math.floor(cool + Math.random()))
        }
      }
    }
    const paint = () => {
      const d = img.data
      for (let i = 0; i < buf.length; i++) {
        const v = buf[i]
        const o = i * 4
        if (v < 4) {
          d[o + 3] = 0
        } else {
          const c = FIRE[v - 1]
          d[o] = c[0]
          d[o + 1] = c[1]
          d[o + 2] = c[2]
          d[o + 3] = v < 7 ? 170 : 255
        }
      }
      ctx.putImageData(img, 0, 0)
    }
    if (still) {
      for (let k = 0; k < rows * 2; k++) {
        last = 0
        step(start + k)
      }
    } else {
      raf = requestAnimationFrame(step)
    }
    return () => cancelAnimationFrame(raf)
  }, [cell, fuel, cool, burnFor])
  return <canvas ref={ref} className={`pixel-fire${className ? ' ' + className : ''}`} aria-hidden="true" />
}

export function StreakBurst({ level, lost, onDone }: { level: number; lost: boolean; onDone: () => void }) {
  const heat = Math.min(1, (level - 1) / 3)
  useEffect(() => {
    const t = setTimeout(onDone, lost ? 1600 : 2400)
    return () => clearTimeout(t)
  }, [])
  const embers = useMemo(
    () =>
      Array.from({ length: lost ? 0 : 36 + Math.min(level, 6) * 12 }, (_, i) => ({
        x: seed(i) * 100,
        drift: (seed(i + 50) - 0.5) * 160,
        rise: 35 + seed(i + 90) * 60,
        size: 3 + Math.floor(seed(i + 130) * 3) * 2,
        delay: seed(i + 170) * 0.7,
        dur: 1.1 + seed(i + 210) * 0.9,
        hot: seed(i + 250) > 0.6,
      })),
    [level, lost],
  )
  if (lost) {
    return (
      <motion.div className="streak-burst lost" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
        <motion.div
          className="streak-text"
          initial={{ y: 0, scale: 1.1, opacity: 0 }}
          animate={{ y: -40, scale: 1, opacity: [0, 1, 1, 0] }}
          transition={{ duration: 1.5, times: [0, 0.15, 0.6, 1] }}
        >
          bluff catching streak over
          <span className="hi" lang="hi">सिलसिला टूटा</span>
        </motion.div>
      </motion.div>
    )
  }
  const word = level >= 4 ? 'on fire' : `${level} in a row`
  return (
    <motion.div
      className={`streak-burst lv${Math.min(level, 4)}`}
      style={{ '--heat': heat } as React.CSSProperties}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4 } }}
    >
      <div className="streak-glow" />
      <div className="flames bottom">
        <PixelFire cool={1.05 - heat * 0.35} burnFor={1.5} />
      </div>
      {level >= 3 ? (
        <div className="flames left">
          <PixelFire cool={2.2 - heat * 0.4} burnFor={1.3} />
        </div>
      ) : null}
      {level >= 3 ? (
        <div className="flames right">
          <PixelFire cool={2.2 - heat * 0.4} burnFor={1.3} />
        </div>
      ) : null}
      <div className="embers">
        {embers.map((e, i) => (
          <span
            key={i}
            className={`ember${e.hot ? ' hot' : ''}`}
            style={
              {
                left: `${e.x}%`,
                width: e.size,
                height: e.size,
                '--drift': `${e.drift}px`,
                '--rise': `${e.rise}vh`,
                '--delay': `${e.delay}s`,
                '--dur': `${e.dur}s`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      <motion.div
        className="streak-text"
        initial={{ scale: 2.6, rotate: -8, opacity: 0 }}
        animate={{ scale: [2.6, 0.92, 1.04, 1], rotate: [-8, 2, -1, -2], opacity: 1 }}
        transition={{ duration: 0.55, times: [0, 0.55, 0.8, 1], ease: 'easeOut' }}
      >
        <span className="streak-sub">{level >= 4 ? `${level} bluffs caught in a row` : 'bluffs caught'}</span>
        <span className="streak-word">{word}</span>
        <span className="hi" lang="hi">
          {level >= 4 ? `लगातार ${level}, आग लगा दी` : `लगातार ${level}`}
        </span>
      </motion.div>
    </motion.div>
  )
}
