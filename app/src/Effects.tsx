import { useEffect, useRef } from 'react'
import { useSettings } from './settings'

function Noise() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const ctx = c.getContext('2d')!
    c.width = 192
    c.height = 108
    const img = ctx.createImageData(c.width, c.height)
    const timer = setInterval(() => {
      const d = img.data
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.random() * 255
        d[i] = v
        d[i + 1] = v
        d[i + 2] = v
        d[i + 3] = 255
      }
      ctx.putImageData(img, 0, 0)
    }, 70)
    return () => clearInterval(timer)
  }, [])
  return <canvas ref={ref} className="vhs-noise" />
}

export function Effects() {
  const s = useSettings()
  return (
    <>
      {s.crt ? <div className="crt" /> : null}
      {s.vhs ? (
        <div className="vhs">
          <Noise />
          <div className="vhs-band" />
          <div className="vhs-band slow" />
        </div>
      ) : null}
    </>
  )
}
