import { useEffect, useState } from 'react'

export interface Settings {
  background: 'moving' | 'still' | 'off'
  pattern: 'rangoli' | 'swirl'
  cards: 'block' | 'riso' | 'pixel'
  font: 'jersey' | 'elite'
  crt: boolean
  vhs: boolean
  shake: boolean
  wobble: boolean
  intro: boolean
}

const DEFAULTS: Settings = {
  background: 'moving',
  pattern: 'rangoli',
  cards: 'block',
  font: 'jersey',
  crt: true,
  vhs: false,
  shake: true,
  wobble: true,
  intro: true,
}

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('bluff.settings') || '{}') }
  } catch {
    return { ...DEFAULTS }
  }
}

let current = load()
const listeners = new Set<() => void>()

function apply() {
  const root = document.documentElement
  root.dataset.crt = current.crt ? 'on' : 'off'
  root.dataset.vhs = current.vhs ? 'on' : 'off'
  root.dataset.wobble = current.wobble ? 'on' : 'off'
  root.dataset.cards = current.cards
  root.dataset.font = current.font
}
apply()

export function getSettings(): Settings {
  return current
}

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  current = { ...current, [key]: value }
  localStorage.setItem('bluff.settings', JSON.stringify(current))
  apply()
  for (const l of listeners) {
    l()
  }
}

export function useSettings(): Settings {
  const [, force] = useState(0)
  useEffect(() => {
    const l = () => force((n) => n + 1)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  return current
}
