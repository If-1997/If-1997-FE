import { useCallback, useEffect, useRef } from 'react'
import { useMenuSettings } from './useMenuSettings'

const notes = {
  move: [494],
  confirm: [659, 988],
  close: [587, 392],
  chart: [523, 784],
  pager: [880, 880],
  order: [523, 659, 988],
  warning: [330, 247],
  news: [659, 784, 880],
  trading: [523, 784, 1047],
  playback: [784, 659, 523],
  finish: [523, 659, 784, 1047],
}
type Cue = keyof typeof notes

export function useMenuSound() {
  const context = useRef<AudioContext | null>(null)
  const lastMove = useRef(-Infinity)
  useEffect(() => () => {
    void context.current?.close()
    context.current = null
  }, [])

  return useCallback((cue: Cue | boolean = false) => {
    const volume = useMenuSettings.getState().effects
    if (!volume || !window.AudioContext || document.hidden) return
    const name = typeof cue === 'boolean' ? (cue ? 'confirm' : 'move') : cue
    if (name === 'move') {
      const now = performance.now()
      if (now - lastMove.current < 65) return
      lastMove.current = now
    }
    const audio = context.current ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume().catch(() => {})
    const frequencies = notes[name]
    const spacing = frequencies.length > 2 || name === 'pager' ? 0.077 : 0.05
    const start = audio.currentTime
    frequencies.forEach((hz, i) => {
      const at = start + i * spacing
      const duration = name === 'move' ? 0.055 : i === frequencies.length - 1 ? 0.105 : spacing * 0.92
      const tone = audio.createOscillator()
      const gain = audio.createGain()
      tone.type = 'triangle'
      tone.frequency.value = hz
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(volume * (name === 'move' ? 0.001 : 0.0014), at + 0.004)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
      tone.connect(gain).connect(audio.destination)
      tone.start(at)
      tone.stop(at + duration)
    })
  }, [])
}
