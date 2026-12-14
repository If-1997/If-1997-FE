import { useCallback, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import titleImage from '../assets/images/title/title-screen-computer.png'
import './TitleScreen.css'

const tagline = '만약, 당신이 1997년으로 돌아간다면.'

const ignoredKeys = new Set([
  'Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta', 'AltGraph',
  'CapsLock', 'NumLock', 'ScrollLock', 'Fn', 'FnLock', 'Symbol', 'SymbolLock',
  'Hyper', 'Super',
])

function TitleScreen() {
  const navigate = useNavigate()
  const started = useRef(false)
  const startButton = useRef<HTMLButtonElement>(null)
  const blockedActivation = useRef(false)

  const start = useCallback(() => {
    if (started.current) return
    started.current = true
    navigate('/enter')
  }, [navigate])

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
    <main className="title-screen stage">
      <div className="title-screen__artwork">
        <img
          src={titleImage}
          alt={`IF:1997 — ${tagline} 아무 키나 눌러 시작하세요.`}
        />
        <span className="title-screen__caption" aria-hidden="true">
          — {tagline} —
        </span>
      </div>
      <button
        ref={startButton}
        className="title-screen__start"
        type="button"
        aria-label="게임 시작"
        onClick={({ detail, ctrlKey, metaKey, altKey }) => {
          if (detail === 0 && (blockedActivation.current || ctrlKey || metaKey || altKey)) return
          start()
        }}
      />
    </main>
  )
}

export default TitleScreen
