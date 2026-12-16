import { useCallback, useEffect, useRef, useState, type AnimationEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import powerOnSound from '../assets/audio/crt-power-on.wav?inline'
import { useMusicControls } from '../hooks/useMenuMusic'
import { useMenuSettings } from '../hooks/useMenuSettings'

const powerOffMs = 240

// 타이틀 전용 장식. 원화 안에서의 가로 위치, 세로 중심, 봉 높이와 방향.
const candles = [
  [31, 27, 4], [32.3, 25, 3], [33.6, 26, -5], [34.9, 28, -2],
  [36.2, 26, 5], [37.5, 23, 3], [38.8, 24, -4], [40.1, 27, -3],
  [41.4, 27, 2], [42.7, 24, 4], [44, 23, -2], [45.3, 25, -3],
  [46.6, 24, 4], [47.9, 21, 3], [49.2, 22, -3], [50.5, 25, -4],
  [51.8, 24, 2], [53.1, 22, 3], [54.4, 20, 2], [55.7, 21, -3],
]

const ignoredKeys = new Set([
  'Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta', 'AltGraph',
  'CapsLock', 'NumLock', 'ScrollLock', 'Fn', 'FnLock', 'Symbol', 'SymbolLock',
  'Hyper', 'Super',
])

function TitleScreen() {
  const { start: startMusic } = useMusicControls()
  const english = useMenuSettings(state => state.english)
  const tagline = english ? 'What if you went back to 1997?' : '만약, 당신이 1997년으로 돌아간다면.'
  const navigate = useNavigate()
  const started = useRef(false)
  const [leaving, setLeaving] = useState(false)
  const startButton = useRef<HTMLButtonElement>(null)
  const blockedActivation = useRef(false)
  const powerAudio = useRef<HTMLAudioElement>(null)

  function playPowerOn(event: AnimationEvent<HTMLDivElement>) {
    // 위아래 두 막이 함께 열리므로 위쪽에서만 재생한다.
    if (event.animationName !== 'title-power-on' || event.nativeEvent.pseudoElement !== '::before') return
    const audio = powerAudio.current
    const volume = useMenuSettings.getState().effects
    if (!audio || !volume || leaving) return
    audio.volume = volume / 100
    // 자동 재생이 차단돼도 다음 입력에 전원음을 뒤늦게 재생하지 않는다.
    void audio.play().catch(error => {
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
        console.warn('모니터 전원음 재생 실패', error.name)
      }
    })
  }

  const start = useCallback(() => {
    if (started.current) return
    started.current = true
    powerAudio.current?.pause()
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      navigate('/enter', { state: { fromTitle: true } })
      return
    }
    setLeaving(true)
  }, [navigate])

  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(() => navigate('/enter', { state: { fromTitle: true } }), powerOffMs)
    return () => window.clearTimeout(timer)
  }, [leaving, navigate])

  useEffect(() => {
    let resetTimer: number | undefined
    let blockedSpace = false

    // 브라우저 단축키는 취소하지 않고, 이 키 이벤트에 따라오는 기본 click만 거른다.
    function blockDefaultClick() {
      blockedActivation.current = true
      window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(() => {
        blockedActivation.current = false
      }, 0)
    }

    function handleKeyDown(event: KeyboardEvent) {
      const { key, ctrlKey, metaKey, altKey, repeat } = event
      if (event.isComposing) return
      if (ctrlKey || metaKey || altKey || repeat) {
        if (event.target === startButton.current) {
          if (key === 'Enter' || key === ' ') blockDefaultClick()
          if (key === ' ') blockedSpace = true
        }
        return
      }
      if (ignoredKeys.has(key) || /^F([1-9]|1[0-2])$/.test(key)) return

      start()
    }

    function handleKeyUp(event: KeyboardEvent) {
      // Space는 수정키를 먼저 떼도 keyup 직후 기본 click이 발생할 수 있다.
      if (event.key === ' ' && blockedSpace) {
        blockedSpace = false
        blockDefaultClick()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.clearTimeout(resetTimer)
    }
  }, [start])

  return (
    <div className="title-screen__intro" data-leaving={leaving}>
      <button
        ref={startButton}
        className="title-screen__start"
        type="button"
        aria-label={english ? 'Start game' : '게임 시작'}
        onPointerDown={startMusic}
        aria-description={`IF:1997 — ${tagline} ${english ? 'Press any key.' : '아무 키나 눌러 시작하세요.'}`}
        onClick={({ detail, ctrlKey, metaKey, altKey }) => {
          if (detail === 0 && (blockedActivation.current || ctrlKey || metaKey || altKey)) return
          start()
        }}
      />
      <div className="title-screen__display" aria-hidden="true">
        <div className="title-screen__chart">
          {candles.map(([left, top, size], index) => (
            <i
              key={left}
              className={size < 0 ? 'down' : undefined}
              style={{
                left: `${left}%`, top: `${top}%`, height: `${Math.abs(size)}%`,
                animationDelay: `${320 + index * 45}ms`,
              }}
            />
          ))}
        </div>
        <span className="title-screen__caption">— {tagline} —</span>
        <div className="title-screen__arrow" />
        <div className="title-screen__prompt" />
        <div
          className="title-screen__power"
          style={{ animationDuration: `${powerOffMs}ms` }}
          onAnimationStart={playPowerOn}
          onAnimationEnd={() => powerAudio.current?.pause()}
        />
        <audio ref={powerAudio} src={powerOnSound} preload="auto" />
      </div>
    </div>
  )
}

export default TitleScreen
