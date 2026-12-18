import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import './MainMenu.css'
import { useMenuSettings } from '../hooks/useMenuSettings'
import { useEscape } from '../hooks/useFullscreen'
import MenuHeader from '../components/MenuHeader'
import { HallMenu } from '../features/records/HallOfFame'
import RecordsPanel from '../features/records/RecordsPanel'
import HowToPlay from '../components/HowToPlay'
import SettingsPanel from '../features/settings/SettingsPanel'
import { useMenuSound } from '../hooks/useMenuSound'
import AccountPanel, { type Access } from '../features/auth/AccountPanel'
import MemberPanel from '../features/auth/MemberPanel'
import LobbyPanel from '../features/lobby/LobbyPanel'
import { RequestError } from '../api/client'
import { forMode, getIdentity, type Identity } from '../features/auth/authApi'

type Panel = Access | 'guide' | 'records' | 'hall' | 'settings' | 'multi' | 'account'

function MainMenu() {
  const english = useMenuSettings(state => state.english)
  const choices = english
    ? ['Solo', 'Multiplayer', 'How to play', 'My records', 'Hall of Fame', 'Settings']
    : ['혼자 하기', '함께 하기', '게임 방법', '내 기록', '명예의 전당', '환경 설정']
  const [query] = useSearchParams()
  const signup = query.get('signup')
  const provider = signup === 'google' || signup === 'naver' ? signup : null
  const {code} = useParams()
  const [invite, setInvite] = useState(code?.toUpperCase() ?? '')
  const confirmation = query.get('account') === 'confirm'
  const loginError = query.get('loginError')
  const [panel, setPanel] = useState<Panel | null>(confirmation ? 'account' : provider ? 'signup' : loginError ? 'login' : code || query.has('multi') ? 'multi' : null)
  const [user, identify] = useState<Identity | null>()
  const [offline, setOffline] = useState(false)
  const sound = useMenuSound()
  const navigate = useNavigate()
  const location = useLocation()
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const [leaving, setLeaving] = useState<Identity>()
  const [selected, setSelected] = useState(0)
  const waitingForNewKey = useRef(true)
  const multiplayer = useRef<{ back: (source: 'outside' | 'back') => void }>(null)
  const memberPanel = useRef<{ back: () => void }>(null)

  useEffect(() => {
    if (panel && panel !== 'multi' && !(panel === 'login' && loginError)) return
    let latest = 0
    async function refresh() {
      const request = ++latest
      try {
        const identity = await getIdentity()
        if (latest !== request) return
        identify(identity)
        if (panel === 'login' && loginError && identity.type === 'USER') setPanel('account')
        setOffline(false)
      } catch (err) {
        if (latest !== request) return
        const expired = err instanceof RequestError && err.message === 'UNAUTHENTICATED'
        // 대기실에서 잠시 연결이 끊겨도 퇴장에 필요한 참가자 정보는 유지한다.
        if (expired || panel !== 'multi') identify(null)
        else identify(previous => previous ?? null)
        setOffline(!expired)
      }
    }
    queueMicrotask(() => { if (!latest) void refresh() })
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      latest++
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [panel, loginError])

  useEffect(() => {
    if (!leaving) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(() => navigate('/solo', {
      state: {player:leaving.type + ':' + leaving.id},
    }), reduced ? 0 : 220)
    return () => window.clearTimeout(timer)
  }, [leaving, navigate])

  function highlight(index: number) {
    if (index !== selected) sound()
    setSelected(index)
  }

  function activate(index: number) {
    if (index === 0 && user === undefined) return
    sound(true)
    setSelected(index)
    if (index === 0 && user && (user.type === 'USER' || user.roomId)) setLeaving(user)
    else setPanel((['solo', 'multi', 'guide', 'records', 'hall', 'settings'] as const)[index])
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    const { key, nativeEvent } = event
    if (nativeEvent.isComposing || nativeEvent.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey) return
    if (waitingForNewKey.current && event.repeat) {
      event.preventDefault()
      return
    }
    waitingForNewKey.current = false
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault()
      const list = buttons.current.filter((b): b is HTMLButtonElement => !!b && !b.disabled)
      const current = list.indexOf(document.activeElement as HTMLButtonElement)
      list[(current + (key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus()
    }
  }

  function backToMenu() {
    sound('close')
    setPanel(null)
    setInvite('')
    if (location.search || code) navigate('/enter', {replace:true})
  }

  function dismissPanel(source: 'outside' | 'back' = 'back') {
    if (panel === 'multi') multiplayer.current?.back(source)
    else if (panel === 'account') memberPanel.current?.back()
    else backToMenu()
  }

  useEscape(() => {
    if (leaving) return
    if (panel) dismissPanel()
    else if (location.state?.fromTitle) navigate(-1)
    else navigate('/', { replace: true })
  })

  const outsidePanel = useEffectEvent((event: MouseEvent) => {
    if (event.target instanceof Element && !event.target.closest('.main-menu')) dismissPanel('outside')
  })

  useEffect(() => {
    if (!panel || panel === 'hall') return
    document.addEventListener('click', outsidePanel, true)
    return () => document.removeEventListener('click', outsidePanel, true)
  }, [panel])

  if (panel === 'guide') return <HowToPlay sound={sound} onBack={backToMenu} />
  if (panel === 'hall') return <HallMenu onBack={backToMenu} />
  if (panel === 'records') return <RecordsPanel onBack={backToMenu} onLogin={() => setPanel('login')} />
  if (panel === 'settings') return <SettingsPanel sound={sound} onBack={backToMenu} />
  if (panel === 'account') return <MemberPanel ref={memberPanel}
    userId={user?.id} confirm={confirmation} loginError={loginError}
    onBack={backToMenu} onUpdate={identify}
    clearCallback={() => { if (location.search) navigate('/enter', {replace:true}) }}
    onLogin={() => { identify(null); navigate('/enter', {replace:true}); setPanel('login') }} />
  if (panel === 'multi') return <LobbyPanel key={user && user.type + ':' + user.id}
    ref={multiplayer} user={user && forMode(user, 'MULTI')} invite={invite} onBack={backToMenu}
    onAccess={(next, value) => { setInvite(value); setPanel(next) }} />
  if (panel) return <AccountPanel key={panel} access={panel} user={user ?? null} code={invite}
    provider={provider} error={query.get('loginError')} onBack={backToMenu}
    onLogout={() => { identify(null); backToMenu() }}
    onGuest={player => {
      identify(player)
      if (panel === 'join') setPanel('multi')
      else { setPanel(null); setLeaving(player) }
    }} />

  return <div className="title-screen__display">
    <section className="main-menu" inert={!!leaving} aria-label={english ? 'Main menu' : '메인 메뉴'} onKeyDown={handleKeyDown}>
      <MenuHeader />
      <div className="main-menu__account">
        {user && <>
          {user.type === 'USER' ? (english ? 'Member' : '회원') : (english ? 'Guest' : '손님')}
          <bdi title={user.nickname}>{user.nickname}</bdi>
        </>}
        <button ref={b => { buttons.current[choices.length] = b }} onClick={() => {
          sound(true)
          setPanel(user?.type === 'USER' ? 'account' : 'login')
        }}>{user?.type === 'USER' ? english ? 'My account' : '내 계정' : english ? 'Sign in' : '로그인'}</button>
        {user && <button ref={b => { buttons.current[choices.length + 1] = b }}
          onClick={() => setPanel('logout')}>{english ? 'Sign out' : '로그아웃'}</button>}
      </div>
      <div className="main-menu__choices">
        {choices.map((label, index) => (
          <button type="button" autoFocus={selected === index} key={label}
            ref={button => { buttons.current[index] = button }}
            aria-disabled={index === 0 && user === undefined}
            data-active={selected === index}
            onFocus={() => highlight(index)}
            onPointerMove={event => {
              if (selected !== index) event.currentTarget.focus({preventScroll:true})
            }}
            onClick={() => activate(index)}>
            <span aria-hidden="true">0{index + 1}</span>{label}
          </button>
        ))}
      </div>
      <div id="menu-notice" role="status">
        {offline ? (english ? 'Server unavailable' : '전산망 연결을 확인해 주세요.')
          : user?.gameId && (english ? 'You have a game in progress.' : '이어서 할 수 있는 게임이 있습니다.')}
      </div>
    </section>
  </div>
}

export default MainMenu
