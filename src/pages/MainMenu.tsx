import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import './MainMenu.css'
import { useMenuSettings } from './menuSettings'
import { useEscape } from './useFullscreen'
import MenuHeader from './MenuHeader'
import { demo } from './market/demo'
import RecordsPanel from './RecordsPanel'
import HowToPlay from './HowToPlay'
import SettingsPanel from './SettingsPanel'
import { useMenuSound } from './useMenuSound'

type Props = {
  initialName: string
  onSolo: (nickname: string) => void
}

function MainMenu({ initialName, onSolo }: Props) {
  const english = useMenuSettings(state => state.english)
  const choices = english
    ? ['Solo', 'Multiplayer', 'How to play', 'My records', 'Settings']
    : ['혼자 하기', '함께 하기', '게임 방법', '내 기록', '환경 설정']
  const [panel, setPanel] = useState<'guide' | 'records' | 'settings' | null>(null)
  const sound = useMenuSound()
  const navigate = useNavigate()
  const location = useLocation()
  const field = useRef<HTMLInputElement>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const [nickname, setNickname] = useState(initialName)
  const [leaving, setLeaving] = useState(false)
  const [selected, setSelected] = useState(0)
  const [notice, setNotice] = useState('')
  const [atEnd, setAtEnd] = useState(true)
  const length = Array.from(nickname).length
  const waitingForNewKey = useRef(true)

  useEffect(() => {
    if (!leaving) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(() => navigate('/solo'), reduced ? 0 : 220)
    return () => window.clearTimeout(timer)
  }, [leaving, navigate])

  function highlight(index: number) {
    if (index !== selected) sound()
    setSelected(index)
    setNotice('')
  }

  function activate(index: number) {
    sound(true)
    setSelected(index)
    if (index >= 2) {
      setPanel(index === 2 ? 'guide' : index === 3 ? 'records' : 'settings')
      return
    }
    const trimmedLength = Array.from(nickname.trim()).length
    if (trimmedLength < 2 || trimmedLength > 12 || /\p{Cc}/u.test(nickname.trim())) {
      setNotice(english ? 'Enter a nickname of 2–12 characters.' : '닉네임을 2~12자로 입력해 주세요.')
      field.current?.focus()
      return
    }

    if (index === 0) {
      onSolo(nickname.trim())
      setLeaving(true)
      return
    }

    setNotice(`${choices[index]} · ${english ? 'Coming soon' : '준비 중'}`)
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    const { key, nativeEvent } = event
    if (nativeEvent.isComposing || nativeEvent.keyCode === 229) return
    if (event.altKey || event.ctrlKey || event.metaKey) return

    // 시작할 때 누르고 있던 키의 반복 입력이 닉네임으로 넘어오지 않게 한다.
    if (waitingForNewKey.current && event.repeat) {
      event.preventDefault()
      return
    }
    waitingForNewKey.current = false

    const editing = event.target === field.current
    if (editing && key === 'Enter') {
      event.preventDefault()
      if (!event.repeat) buttons.current[selected]?.focus()
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault()
      const step = key === 'ArrowDown' ? 1 : -1
      const next = editing ? (step === 1 ? 0 : choices.length - 1) : selected + step
      if (next < 0 || next >= choices.length) field.current?.focus()
      else buttons.current[next]?.focus()
    }
  }

  function backToMenu() {
    sound()
    setNotice('')
    setPanel(null)
  }

  // 배경을 클릭해 버튼에서 포커스가 빠져도 현재 화면에서 한 단계만 돌아간다.
  useEscape(() => {
    if (leaving) return
    if (panel) backToMenu()
    else if (location.state?.fromTitle) navigate(-1)
    else navigate('/', { replace: true })
  })

  const outsidePanel = useEffectEvent((event: MouseEvent) => {
    if (event.target instanceof Element && !event.target.closest('.main-menu')) backToMenu()
  })

  useEffect(() => {
    if (!panel) return
    document.addEventListener('click', outsidePanel, true)
    return () => document.removeEventListener('click', outsidePanel, true)
  }, [panel])

  if (panel === 'guide') return <HowToPlay sound={sound} onBack={backToMenu} />
  if (panel === 'records') return <RecordsPanel onBack={backToMenu} />
  if (panel === 'settings') return <SettingsPanel sound={sound} onBack={backToMenu} />

  return (
    <div className="title-screen__display">
      <section className="main-menu" inert={leaving} aria-label={english ? 'Main menu' : '메인 메뉴'} onKeyDown={handleKeyDown}>
        <MenuHeader />
        <label className="main-menu__name">
          {english ? 'Nickname' : '닉네임'}
          <span className="main-menu__field" data-end={atEnd && length <= 12} data-long={length > 10}>
            <input
              ref={field}
              autoFocus={selected < 2}
              autoComplete="off"
              spellCheck={false}
              value={nickname}
              aria-describedby="menu-notice"
              onChange={({ currentTarget }) => {
                setNickname(currentTarget.value)
                setNotice('')
              }}
              onSelect={({ currentTarget: input }) => {
                setAtEnd(input.selectionStart === input.value.length)
              }}
            />
            <span aria-hidden="true">{nickname}</span>
          </span>
        </label>
        <div className="main-menu__choices">
          {choices.map((label, index) => (
            <button
              type="button"
              autoFocus={index >= 2 && selected === index}
              key={label}
              ref={button => { buttons.current[index] = button }}
              data-active={selected === index}
              onFocus={() => highlight(index)}
              onPointerMove={event => {
                if (selected === index) return
                // 이름을 입력하는 중에는 마우스를 움직여도 포커스를 뺏지 않는다.
                if (document.activeElement === field.current) highlight(index)
                else event.currentTarget.focus({ preventScroll: true })
              }}
              onClick={() => activate(index)}
            >
              <span aria-hidden="true">0{index + 1}</span>{label}
            </button>
          ))}
        </div>
        <div id="menu-notice" role="status">
          {notice || (!demo && initialName && nickname.trim() && nickname.trim() !== initialName &&
            (english ? 'A new guest name starts a separate record.' : '새 닉네임으로 시작하면 이전 손님 기록을 볼 수 없어요.'))}
        </div>
      </section>
    </div>
  )
}

export default MainMenu
