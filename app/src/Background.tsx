import { useEffect, useRef } from 'react'
import { useSettings } from './settings'

const VERT = `
attribute vec2 p;
void main() {
  gl_Position = vec4(p, 0.0, 1.0);
}
`

const HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 res;
uniform float time;
uniform float kick;
uniform float mood;
uniform float heat;
uniform vec3 c0;
uniform vec3 c1;
uniform vec3 c2;
uniform vec3 c3;
uniform vec3 c4;

float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

`

const TAIL = `
  float q = floor(v * 6.0) / 5.0;
  vec3 col = c0;
  col = mix(col, c1, step(0.35, q));
  col = mix(col, c2, step(0.55, q));
  col = mix(col, c3, step(0.75, q));
  col = mix(col, c4, step(0.95, q) * (0.35 + 0.65 * mood));
  col = mix(c0, col, 0.5 + 0.5 * mood);
  col *= 1.0 - (0.3 + 0.3 * (1.0 - mood)) * smoothstep(0.3, 1.25, r);
  col += kick * 0.05;
  gl_FragColor = vec4(col, 1.0);
}
`

const OPEN = `
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / res.y;
  float r = length(uv) + 0.001;
  float a = atan(uv.y, uv.x + 0.0001);
`

const SWIRL = `
  float spin = time * (0.05 + 0.13 * mood);
  float twist = (0.9 + 1.4 * mood + kick * 1.6) / (r + 0.35);
  float ang = a + spin + twist;
  vec2 p = vec2(cos(ang), sin(ang)) * r * 2.6;
  float w = fbm(p * 0.8 + time * 0.03);
  float n = fbm(p + w * 1.6 - time * 0.02);
  float arms = 0.5 + 0.5 * sin(a * 3.0 + log(r) * 5.0 - time * (0.25 + 0.4 * mood) + w * 3.0);
  float v = mix(n, arms, 0.3 + 0.25 * mood);
`

const RANGOLI = `
  float w = fbm(uv * 2.5 + time * 0.04);
  float k = (r + (w - 0.5) * 0.04) * 11.0 - time * (0.3 + heat * 0.5);
  float ring = fract(k);
  float id = floor(k);
  float dir = mod(id, 2.0) * 2.0 - 1.0;
  float n = 8.0 + 8.0 * mod(id, 2.0);
  float a2 = a + id * 0.37 + dir * time * 0.03;
  float petal = abs(cos(a2 * n * 0.5));
  float tone = mod(id, 3.0);
  float v = 0.2 + 0.25 * step(0.5, fract(a2 * n / 6.2831853 + 0.5));
  if (petal > ring * 1.15 + 0.08) {
    v = tone < 0.5 ? 0.8 : 0.62;
  } else if (ring > 0.9 && petal > 0.85) {
    v = 1.0;
  }
`

const FRAGS: Record<Pattern, string> = {
  swirl: HEAD + OPEN + SWIRL + TAIL,
  rangoli: HEAD + OPEN + RANGOLI + TAIL,
}

type Pattern = 'rangoli' | 'swirl'

const PALETTES: Record<Pattern, string[]> = {
  swirl: ['#0b1412', '#122720', '#19382b', '#51211c', '#b03f33'],
  rangoli: ['#0a1b15', '#0f3126', '#1b4b38', '#6d1a1a', '#c9a44c'],
}

function hex(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

let kickTarget = 0
export function kickBackground(amount = 1) {
  kickTarget = Math.max(kickTarget, amount)
}

let heatTarget = 0
export function setHeat(h: number) {
  heatTarget = Math.max(0, Math.min(1, h))
}

let moodTarget = 1
export function setMood(m: 'menu' | 'lobby' | 'table') {
  if (m === 'menu') {
    moodTarget = 1
  } else if (m === 'lobby') {
    moodTarget = 0.7
  } else {
    moodTarget = 0.25
  }
}

type Renderer = {
  resize: (w: number, h: number) => void
  draw: (time: number, kick: number, mood: number, heat: number) => void
}

function glRenderer(canvas: HTMLCanvasElement, pattern: Pattern): Renderer | null {
  const gl = (canvas.getContext('webgl', { antialias: false, alpha: false }) || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null
  if (!gl) {
    return null
  }
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)
    if (!s) {
      return null
    }
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('bluff background shader', gl.getShaderInfoLog(s))
      return null
    }
    return s
  }
  const vs = sh(gl.VERTEX_SHADER, VERT)
  const fs = sh(gl.FRAGMENT_SHADER, FRAGS[pattern])
  const prog = gl.createProgram()
  if (!vs || !fs || !prog) {
    return null
  }
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    return null
  }
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const uRes = gl.getUniformLocation(prog, 'res')
  const uTime = gl.getUniformLocation(prog, 'time')
  const uKick = gl.getUniformLocation(prog, 'kick')
  const uMood = gl.getUniformLocation(prog, 'mood')
  const uHeat = gl.getUniformLocation(prog, 'heat')
  PALETTES[pattern].forEach((c, i) => gl.uniform3fv(gl.getUniformLocation(prog, `c${i}`), hex(c)))
  return {
    resize(w, h) {
      canvas.width = w
      canvas.height = h
      gl.viewport(0, 0, w, h)
      gl.uniform2f(uRes, w, h)
    },
    draw(time, kick, mood, heat) {
      gl.uniform1f(uTime, time)
      gl.uniform1f(uHeat, heat)
      gl.uniform1f(uKick, kick)
      gl.uniform1f(uMood, mood)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
  }
}

function cpuRenderer(canvas: HTMLCanvasElement, pattern: Pattern): Renderer | null {
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return null
  }
  const perm = new Uint8Array(512)
  const base = Array.from({ length: 256 }, (_, i) => i)
  let seed = 1337
  for (let i = 255; i > 0; i--) {
    seed = (seed * 16807) % 2147483647
    const j = seed % (i + 1)
    const t = base[i]
    base[i] = base[j]
    base[j] = t
  }
  for (let i = 0; i < 512; i++) {
    perm[i] = base[i & 255]
  }
  const hash = (x: number, y: number) => perm[(perm[x & 255] + (y & 255)) & 511] / 255
  const noise = (x: number, y: number) => {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const fx = x - ix
    const fy = y - iy
    const ux = fx * fx * (3 - 2 * fx)
    const uy = fy * fy * (3 - 2 * fy)
    const a = hash(ix, iy)
    const b = hash(ix + 1, iy)
    const c = hash(ix, iy + 1)
    const d = hash(ix + 1, iy + 1)
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
  }
  const fbm = (x: number, y: number) => {
    let v = 0
    let a = 0.5
    for (let i = 0; i < 4; i++) {
      v += a * noise(x, y)
      x = x * 2.03 + 1.7
      y = y * 2.03 + 9.2
      a *= 0.5
    }
    return v
  }
  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)
  }
  const pal = PALETTES[pattern].map(hex)
  let img: ImageData | null = null
  return {
    resize(w, h) {
      canvas.width = w
      canvas.height = h
      img = ctx.createImageData(w, h)
    },
    draw(time, kick, mood, heat) {
      if (!img) {
        return
      }
      const w = canvas.width
      const h = canvas.height
      const d = img.data
      const spin = time * (0.05 + 0.13 * mood)
      const twistBase = 0.9 + 1.4 * mood + kick * 1.6
      const armSpeed = time * (0.25 + 0.4 * mood)
      const mixAmt = 0.3 + 0.25 * mood
      const topBand = 0.35 + 0.65 * mood
      const vigAmt = 0.3 + 0.3 * (1 - mood)
      const fade = 0.5 + 0.5 * mood
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const ux = (px - 0.5 * w) / h
          const uy = (h - py - 0.5 * h) / h
          const r = Math.hypot(ux, uy) + 0.001
          const a = Math.atan2(uy, ux + 0.0001)
          let v = 0
          if (pattern === 'swirl') {
            const ang = a + spin + twistBase / (r + 0.35)
            const qx = Math.cos(ang) * r * 2.6
            const qy = Math.sin(ang) * r * 2.6
            const wv = fbm(qx * 0.8 + time * 0.03, qy * 0.8 + time * 0.03)
            const n = fbm(qx + wv * 1.6 - time * 0.02, qy + wv * 1.6 - time * 0.02)
            const arms = 0.5 + 0.5 * Math.sin(a * 3 + Math.log(r) * 5 - armSpeed + wv * 3)
            v = n + (arms - n) * mixAmt
          } else {
            const wv = fbm(ux * 2.5 + time * 0.04, uy * 2.5 + time * 0.04)
            const k = (r + (wv - 0.5) * 0.04) * 11 - time * (0.3 + heat * 0.5)
            const id = Math.floor(k)
            const ring = k - id
            const odd = ((id % 2) + 2) % 2
            const dir = odd * 2 - 1
            const n = 8 + 8 * odd
            const a2 = a + id * 0.37 + dir * time * 0.03
            const petal = Math.abs(Math.cos(a2 * n * 0.5))
            const tone = ((id % 3) + 3) % 3
            const fr = a2 * n / (Math.PI * 2) + 0.5
            v = 0.2 + 0.25 * (fr - Math.floor(fr) >= 0.5 ? 1 : 0)
            if (petal > ring * 1.15 + 0.08) {
              v = tone < 0.5 ? 0.8 : 0.62
            } else if (ring > 0.9 && petal > 0.85) {
              v = 1
            }
          }
          const q = Math.floor(v * 6) / 5
          let band = 0
          if (q >= 0.35) {
            band = 1
          }
          if (q >= 0.55) {
            band = 2
          }
          if (q >= 0.75) {
            band = 3
          }
          const vig = 1 - vigAmt * smooth(0.3, 1.25, r)
          const i = (py * w + px) * 4
          for (let k = 0; k < 3; k++) {
            let col = pal[band][k]
            if (q >= 0.95) {
              col = col + (pal[4][k] - col) * topBand
            }
            col = pal[0][k] + (col - pal[0][k]) * fade
            d[i + k] = (col * vig + kick * 0.05) * 255
          }
          d[i + 3] = 255
        }
      }
      ctx.putImageData(img, 0, 0)
    },
  }
}

export function Background() {
  const ref = useRef<HTMLCanvasElement>(null)
  const settings = useSettings()
  const mode = settings.background
  const pattern = settings.pattern
  useEffect(() => {
    if (mode === 'off') {
      return
    }
    const canvas = ref.current!
    let r = glRenderer(canvas, pattern)
    let scale = 5
    let frameGap = 0
    if (!r) {
      r = cpuRenderer(canvas, pattern)
      scale = 10
      frameGap = 1000 / 24
      document.documentElement.dataset.bg = 'cpu'
    }
    if (!r) {
      return
    }
    const renderer = r
    let raf = 0
    let kick = 0
    let mood = moodTarget
    let heat = heatTarget
    let clock = 6
    let last = performance.now()
    let lastDraw = 0
    const resize = () => {
      renderer.resize(Math.ceil(innerWidth / scale), Math.ceil(innerHeight / scale))
      renderer.draw(clock, kick, mood, heat)
    }
    resize()
    addEventListener('resize', resize)
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      kick += (kickTarget - kick) * Math.min(1, dt * 10)
      kickTarget *= Math.pow(0.15, dt)
      const moodMoving = Math.abs(moodTarget - mood) > 0.002
      mood += (moodTarget - mood) * Math.min(1, dt * 1.5)
      const heatMoving = Math.abs(heatTarget - heat) > 0.002
      heat += (heatTarget - heat) * Math.min(1, dt * 1.2)
      if (mode === 'moving') {
        clock += dt * (1 + kick * 6 + mood * 0.6 + heat * 1.5)
      }
      if (now - lastDraw >= frameGap && (mode === 'moving' || kick > 0.01 || moodMoving || heatMoving)) {
        lastDraw = now
        renderer.draw(clock, kick, mood, heat)
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize)
    }
  }, [mode, pattern])
  if (mode === 'off') {
    return <div className="bg bg-off" />
  }
  return <canvas key={`${mode}-${pattern}`} ref={ref} className="bg" />
}
