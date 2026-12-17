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
type Cue = keyof typeof notes | 'paper'

// 짧은 두 번의 마찰음으로 종이가 휘었다가 펴지는 소리를 낸다.
function turnPaper(audio: AudioContext, volume: number) {
  const source = audio.createBufferSource()
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * .26), audio.sampleRate)
  const samples = buffer.getChannelData(0)
  let seed = 97
  for (let i = 0; i < samples.length; i++) {
    seed = (seed * 16807) % 2147483647
    samples[i] = seed / 1073741824 - 1
  }
  source.buffer = buffer
  const filter = audio.createBiquadFilter()
  filter.type = 'bandpass'
  const now = audio.currentTime
  filter.frequency.setValueAtTime(3600, now)
  filter.frequency.exponentialRampToValueAtTime(900, now + .25)
  const gain = audio.createGain()
  gain.gain.setValueCurveAtTime([0, .5, .1, 1, .4, .2, 0].map(v => v * volume * .003), now, .255)
  source.connect(filter).connect(gain).connect(audio.destination)
  source.start()
}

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
    if (name === 'paper') return turnPaper(audio, volume)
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
