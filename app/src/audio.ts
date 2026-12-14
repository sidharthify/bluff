import { useEffect, useState } from 'react'
import ostUrl from '../../assets/audio/ost.opus?url'

const INTRO = 7.5
const LOOP_FROM = 12.5
const LOOP_TO = 177.5
const FADE_IN = 7

const raw = fetch(ostUrl).then((r) => r.arrayBuffer())
let track: Promise<AudioBuffer | null> | null = null
let musicGain: GainNode | null = null
let playing: AudioBufferSourceNode[] = []
let introDone = false

const stored = localStorage.getItem('bluff.volume')
let volume = stored === null ? 0.25 : Number(stored)
let sfxOn = localStorage.getItem('bluff.sfx') !== 'off'

const listeners = new Set<() => void>()
function notify() {
  for (const l of listeners) {
    l()
  }
}

let blocked = false

function loadTrack(c: AudioContext): Promise<AudioBuffer | null> {
  if (!track) {
    track = raw.then((b) => c.decodeAudioData(b)).catch(() => null)
  }
  return track
}

function playTrack(buf: AudioBuffer) {
  const c = ac()
  if (playing.length || volume <= 0) {
    return
  }
  if (!musicGain) {
    musicGain = c.createGain()
    musicGain.connect(c.destination)
  }
  const t = c.currentTime + 0.05
  musicGain.gain.cancelScheduledValues(t)
  if (introDone) {
    musicGain.gain.value = volume
  } else {
    musicGain.gain.setValueAtTime(0, t)
    musicGain.gain.linearRampToValueAtTime(volume * 0.35, t + FADE_IN * 0.5)
    musicGain.gain.linearRampToValueAtTime(volume, t + FADE_IN)
  }
  let loopAt = t
  let rampIn = 0.4
  if (!introDone) {
    const intro = c.createBufferSource()
    intro.buffer = buf
    intro.connect(musicGain)
    intro.start(t, 0, LOOP_FROM)
    playing.push(intro)
    loopAt = t + INTRO
    rampIn = 0.02
    introDone = true
  }
  const fade = c.createGain()
  fade.gain.setValueAtTime(0, loopAt)
  fade.gain.linearRampToValueAtTime(1, loopAt + rampIn)
  fade.connect(musicGain)
  const loop = c.createBufferSource()
  loop.buffer = buf
  loop.loop = true
  loop.loopStart = LOOP_FROM
  loop.loopEnd = LOOP_TO
  loop.connect(fade)
  loop.start(loopAt, LOOP_FROM)
  playing.push(loop)
}

function stopTrack() {
  for (const src of playing) {
    try {
      src.stop()
    } catch {
    }
  }
  playing = []
}

export function startMusic() {
  if (volume <= 0 || playing.length) {
    return
  }
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) {
    blocked = true
    notify()
    return
  }
  const c = ac()
  c.resume()
    .then(() => loadTrack(c))
    .then((buf) => {
      if (c.state !== 'running') {
        blocked = true
        notify()
        return
      }
      blocked = false
      notify()
      if (buf) {
        playTrack(buf)
      }
    })
    .catch(() => {
      blocked = true
      notify()
    })
}

export function setVolume(v: number) {
  volume = Math.max(0, Math.min(1, v))
  if (musicGain) {
    musicGain.gain.value = volume
  }
  localStorage.setItem('bluff.volume', String(volume))
  if (volume === 0) {
    stopTrack()
  } else {
    startMusic()
  }
  notify()
}

export function setSfx(on: boolean) {
  sfxOn = on
  localStorage.setItem('bluff.sfx', on ? 'on' : 'off')
  notify()
}

export function useAudio() {
  const [, force] = useState(0)
  useEffect(() => {
    const l = () => force((n) => n + 1)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  return { volume, sfxOn, blocked: blocked && volume > 0 }
}

let ctx: AudioContext | null = null
function ac(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext()
  }
  return ctx
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number, slide = 0, delay = 0) {
  const c = ac()
  const t = c.currentTime + delay
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slide) {
    o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur)
  }
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(gain, t + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination)
  o.start(t)
  o.stop(t + dur + 0.02)
}

function noise(dur: number, gain: number, cutoff: number, delay = 0) {
  const c = ac()
  const t = c.currentTime + delay
  const len = Math.floor(c.sampleRate * dur)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) {
    d[i] = (Math.random() * 2 - 1) * (1 - i / len)
  }
  const src = c.createBufferSource()
  src.buffer = buf
  const f = c.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = cutoff
  const g = c.createGain()
  g.gain.value = gain
  src.connect(f).connect(g).connect(c.destination)
  src.start(t)
}

function whoosh(dur: number, gain: number, from: number, to: number, delay = 0, type: BiquadFilterType = 'bandpass') {
  const c = ac()
  const t = c.currentTime + delay
  const len = Math.floor(c.sampleRate * dur)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) {
    d[i] = Math.random() * 2 - 1
  }
  const src = c.createBufferSource()
  src.buffer = buf
  const f = c.createBiquadFilter()
  f.type = type
  f.Q.value = 0.8
  f.frequency.setValueAtTime(from, t)
  f.frequency.exponentialRampToValueAtTime(to, t + dur)
  const g = c.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(gain, t + dur * 0.3)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(g).connect(c.destination)
  src.start(t)
}

function rise(dur: number, gain: number, from: number, to: number) {
  const c = ac()
  const t = c.currentTime
  const len = Math.floor(c.sampleRate * dur)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) {
    d[i] = Math.random() * 2 - 1
  }
  const src = c.createBufferSource()
  src.buffer = buf
  const f = c.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = 0.9
  f.frequency.setValueAtTime(from, t)
  f.frequency.exponentialRampToValueAtTime(to, t + dur)
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.97)
  g.gain.linearRampToValueAtTime(0, t + dur)
  src.connect(f).connect(g).connect(c.destination)
  src.start(t)
}

export function duckMusic(depth = 0.25, back = 1.1) {
  if (!musicGain) {
    return
  }
  const c = ac()
  const now = c.currentTime
  const cur = musicGain.gain.value
  musicGain.gain.cancelScheduledValues(now)
  musicGain.gain.setValueAtTime(cur, now)
  musicGain.gain.linearRampToValueAtTime(cur * depth, now + 0.03)
  musicGain.gain.linearRampToValueAtTime(volume, now + 0.03 + back)
}

export const sfx = {
  card(i = 0) {
    if (!sfxOn) {
      return
    }
    noise(0.07, 0.5, 2200, i * 0.06)
    tone(180, 0.06, 'triangle', 0.08, -60, i * 0.06)
  },
  select() {
    if (!sfxOn) {
      return
    }
    tone(660, 0.05, 'square', 0.03, 120)
  },
  deselect() {
    if (!sfxOn) {
      return
    }
    tone(520, 0.05, 'square', 0.03, -120)
  },
  pass() {
    if (!sfxOn) {
      return
    }
    tone(300, 0.12, 'triangle', 0.07, -120)
  },
  tick(urgent = false) {
    if (!sfxOn) {
      return
    }
    tone(urgent ? 1320 : 990, 0.035, 'square', urgent ? 0.04 : 0.025)
  },
  turn() {
    if (!sfxOn) {
      return
    }
    tone(784, 0.09, 'square', 0.035)
    tone(1046, 0.14, 'square', 0.035, 0, 0.08)
  },
  flip(i = 0) {
    if (!sfxOn) {
      return
    }
    noise(0.05, 0.35, 3500, i)
    tone(900, 0.05, 'triangle', 0.05, 300, i)
  },
  call() {
    if (!sfxOn) {
      return
    }
    tone(140, 0.35, 'sawtooth', 0.09, -60)
    tone(220, 0.25, 'square', 0.05, -80)
  },
  caught() {
    if (!sfxOn) {
      return
    }
    tone(392, 0.12, 'square', 0.06)
    tone(523, 0.12, 'square', 0.06, 0, 0.1)
    tone(784, 0.3, 'square', 0.06, 0, 0.2)
  },
  legit() {
    if (!sfxOn) {
      return
    }
    tone(330, 0.18, 'square', 0.06)
    tone(247, 0.4, 'square', 0.06, -40, 0.16)
  },
  sweep() {
    if (!sfxOn) {
      return
    }
    noise(0.35, 0.35, 900)
  },
  riser(dur = 0.4) {
    if (!sfxOn) {
      return
    }
    rise(dur, 0.3, 500, 5200)
  },
  slam() {
    if (!sfxOn) {
      return
    }
    tone(120, 0.9, 'sine', 0.5, -88)
    tone(72, 0.4, 'triangle', 0.32, -36)
    tone(155, 0.55, 'sawtooth', 0.045, -70)
    noise(0.05, 0.9, 5200)
    noise(0.2, 0.7, 1500)
    noise(0.7, 0.4, 160)
  },
  shatter() {
    if (!sfxOn) {
      return
    }
    noise(0.04, 0.8, 7000)
    noise(0.12, 0.45, 3800, 0.02)
    noise(0.3, 0.2, 5200, 0.06)
    whoosh(0.5, 0.12, 3000, 400, 0.05)
  },
  streak(level: number) {
    if (!sfxOn) {
      return
    }
    const up = Math.pow(2, (Math.min(level, 6) - 2) / 6)
    whoosh(0.9, 0.5, 300, 4200)
    ;[392, 523, 659, 784, 1046].forEach((f, i) => tone(f * up, 0.16, 'square', 0.045, 0, 0.05 + i * 0.055))
    tone(130 * up, 0.9, 'sawtooth', 0.05, 30, 0.32)
    tone(196 * up, 0.9, 'sawtooth', 0.035, 40, 0.32)
    tone(1568 * up, 0.5, 'triangle', 0.03, 0, 0.36)
    for (let i = 0; i < 8 + level * 2; i++) {
      noise(0.025, 0.35, 2500 + Math.random() * 3000, 0.3 + Math.random() * 1.2)
    }
  },
  fizzle() {
    if (!sfxOn) {
      return
    }
    whoosh(0.8, 0.35, 2400, 200, 0, 'lowpass')
    tone(260, 0.5, 'triangle', 0.05, -150, 0.05)
  },
  win() {
    if (!sfxOn) {
      return
    }
    ;[523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.25, 'square', 0.05, 0, i * 0.09))
  },
}

startMusic()
