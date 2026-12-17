import { useRef, useState } from 'react'
import { moveSelection } from '../../utils/menuKeys'
import MenuHeader from '../../components/MenuHeader'
import NicknameField from './NicknameField'
import { accountErrors, normalizedName, validName } from './memberApi'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { useMenuSound } from '../../hooks/useMenuSound'
import { RequestError } from '../../api/client'
import { getIdentity, guestForNewGame, loginGuest, loginUrl, logoutUser, signupUrl, type Identity } from './authApi'
import './AccountPanel.css'

export type Access = 'login' | 'solo' | 'join' | 'host' | 'logout' | 'signup'
type Props = {
  access: Access
  user: Identity | null
  code: string
  provider: 'google' | 'naver' | null
  error: string | null
  onBack: () => void
  onGuest: (user: Identity) => void
  onLogout: () => void
}

const errors: Record<string, [string, string]> = {
  ...accountErrors,
  LOGIN_UNAVAILABLE: ['로그인을 처리하지 못했어요. 다시 시도해 주세요.', 'Login unavailable. Please retry.'],
  LOGIN_CANCELLED: ['로그인을 취소했어요.', 'Login cancelled.'],
  INVALID_STATE: ['인증이 만료됐어요. 다시 로그인해 주세요.', 'Session expired. Sign in again.'],
  NICKNAME_REQUIRED: ['닉네임을 2~12자로 입력해 주세요.', 'Use 2 to 12 characters.'],
  INVALID_REQUEST: ['닉네임을 확인해 주세요.', 'Check your nickname.'],
  LOGIN_RATE_LIMITED: ['잠시 후 다시 시도해 주세요.', 'Please try again later.'],
  LOGIN_CAPACITY: ['접속자가 많아요. 잠시 후 다시 시도해 주세요.', 'Server busy. Try again later.'],
  SOCIAL_LOGIN_UNAVAILABLE: ['로그인 서비스에 연결할 수 없어요.', 'Login service unavailable.'],
  UNAUTHENTICATED: ['인증에 실패했어요. 다시 로그인해 주세요.', 'Authentication failed. Sign in again.'],
  IDENTITY_CHANGED: ['접속 정보가 바뀌었어요. 다시 입장해 주세요.', 'Session changed. Please re-enter.'],
}

export default function AccountPanel({ access, user, code, provider, error, onBack, onGuest, onLogout }: Props) {
  const en = useMenuSettings(s => s.english)
  const sound = useMenuSound()
  const [remember, setRemember] = useState(false)
  const [nickname, setNickname] = useState(user?.type === 'GUEST' ? user.nickname : '')
  const [taken, setTaken] = useState(false)
  const [guest, setGuest] = useState(access === 'solo' && user?.type === 'GUEST')
  const [problem, setProblem] = useState(error)
  const [busy, setBusy] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const signupForm = useRef<HTMLFormElement>(null)
  const [confirm, setConfirm] = useState<{games: string, action: () => void} | null>(null)
  const signup = access === 'signup' && provider
  const logout = access === 'logout'
  const guestAllowed = access === 'solo' || access === 'join'
  const name = normalizedName(nickname)
  const heading = signup ? (en ? 'New account' : '회원 가입') : logout ? (en ? 'Sign out' : '로그아웃')
    : guest ? (en ? 'Guest' : '손님 입장') : access === 'solo' ? (en ? 'Solo' : '혼자 하기')
    : access === 'join' ? (en ? 'Join room' : '방 참가') : (en ? 'Sign in' : '로그인')

  // 로그인 화면을 연 뒤 다른 탭에서 게임을 시작했을 수도 있어 전환 직전에 다시 확인한다.
  async function checkGuest(action: () => void) {
    if (busy) return
    setBusy(true)
    setProblem(null)
    try {
      const current = await getIdentity().catch(err => {
        if (err instanceof RequestError && err.message === 'UNAUTHENTICATED') return null
        throw err
      })
      if (!panel.current) return
      const games = [current?.single?.gameId, current?.multi?.gameId].filter(Boolean).join(',') || current?.gameId
      if (current?.type === 'GUEST' && games && games !== confirm?.games) {
        setConfirm({games, action})
        setBusy(false)
        return
      }
      action()
    } catch {
      setBusy(false)
      setProblem('LOGIN_UNAVAILABLE')
    }
  }
  function login(via: 'google' | 'naver') {
    sound(true)
    const returnTo = access === 'solo' ? '/solo' : access === 'join' ? '/join/' + code : '/enter'
    void checkGuest(() => window.location.assign(loginUrl(via, remember, returnTo)))
  }
  async function enter() {
    if (busy) return
    setBusy(true)
    try {
      if (logout) {
        await logoutUser()
        onLogout()
      } else {
        const player = user ? await guestForNewGame(user, name) : await loginGuest(name)
        if (player.type !== 'GUEST' || normalizedName(player.nickname) !== name) throw new Error('IDENTITY_CHANGED')
        onGuest(player)
      }
    } catch (err) {
      if (logout && err instanceof Error && err.message === 'UNAUTHENTICATED') return onLogout()
      setProblem(err instanceof Error ? err.message : 'FAILED')
      setBusy(false)
    }
  }

  return <div className="title-screen__display">
    <section ref={panel} className="main-menu access" aria-labelledby="menu-heading" onKeyDown={moveSelection}>
      <MenuHeader>{heading}</MenuHeader>
      {signup && <form hidden ref={signupForm} method="post" action={signupUrl(provider)}>
        <input type="hidden" name="nickname" value={name} />
      </form>}
      <div className="access-body">
        {confirm ? <div className="guest-switch" role="alertdialog" aria-labelledby="switch-title" aria-describedby="switch-info">
          <strong id="switch-title">{en ? 'Leave your guest game?' : '진행 중인 손님 게임이 있어요.'}</strong>
          <p id="switch-info">{en ? 'If you continue, you lose access to all active guest games. Guest records will not transfer.'
            : '계속하면 진행 중인 모든 손님 게임에 다시 들어갈 수 없어요. 손님 기록도 이전되지 않아요.'}</p>
          <button className="access-option" autoFocus disabled={busy} onClick={() => setConfirm(null)}>{en ? 'Cancel' : '취소'}</button>
          <button className="access-option" disabled={busy} onClick={() => void checkGuest(confirm.action)}>
            {signup ? (en ? 'Continue signup' : '가입 계속하기') : (en ? 'Continue sign-in' : '로그인 계속하기')}
          </button>
        </div> : logout ? <>
          <strong><bdi>{user?.nickname}</bdi>{en ? ', sign out?' : '님, 로그아웃할까요?'}</strong>
          <p>{user?.type === 'GUEST'
            ? en ? 'You will lose access to this guest game and history.' : '이 손님의 진행 중인 게임과 기록에 다시 접근할 수 없어요.'
            : en ? 'On a shared PC, also sign out of Google or Naver.' : '공용 PC라면 구글·네이버 계정에서도 로그아웃해 주세요.'}</p>
          <button className="access-option" autoFocus onClick={onBack}>{en ? 'Cancel' : '취소'}</button>
          <button className="access-option" disabled={busy} onClick={enter}>{en ? 'Sign out' : '로그아웃'}</button>
        </> : signup || guest ? <form
          onSubmit={event => {
            event.preventDefault()
            if (busy || taken) return
            if (!validName(name)) {
              setProblem('NICKNAME_REQUIRED')
              return
            }
            sound(true)
            if (signup) void checkGuest(() => signupForm.current?.submit())
            else void enter()
          }}>
          {signup ? <NicknameField value={nickname} busy={busy} onTaken={setTaken} onChange={value => {
            setNickname(value)
            setProblem(null)
          }} /> : <label>{en ? 'Nickname' : '닉네임'} <small>{en ? '2–12 characters' : '2~12자'}</small>
            <input autoFocus readOnly={busy} autoComplete="off" spellCheck={false} name="nickname" value={nickname}
              onChange={e => { setNickname(e.target.value); setProblem(null) }} />
          </label>}
          <p>{signup ? en ? 'Choose your in-game name for this account.' : '처음 한 번만 게임에서 쓸 이름을 정해 주세요.'
            : user?.type === 'GUEST' && name !== normalizedName(user.nickname)
              ? en ? 'A different name creates a new guest. Previous records will be inaccessible.'
                : '이름을 바꾸면 새 손님으로 시작해 이전 기록을 볼 수 없어요.'
            : en ? 'Your guest cookie lasts 24 hours after play. Losing it prevents resuming.'
              : '마지막 게임 활동 후 24시간 동안 이어 할 수 있어요. 쿠키를 지우면 복구할 수 없어요.'}</p>
          <button className="access-option" disabled={busy || taken}>{signup ? (en ? 'Create account' : '가입 완료')
            : en ? 'Play as guest' : '손님으로 입장'}</button>
        </form> : <>
          {access === 'host' && <p>{en ? 'Only members can create rooms.' : '방을 만들려면 회원 로그인이 필요해요.'}</p>}
          {user?.type === 'GUEST' && <p>{en ? 'Signing in ends guest access. Records do not transfer.' : '로그인하면 손님 접속이 종료되고 기록은 이전되지 않아요.'}</p>}
          <button autoFocus className="access-option" disabled={busy} onClick={() => login('google')}>
            <i className="via-google" aria-hidden="true">G</i>{en ? 'Sign in with Google' : '구글로 로그인'}
          </button>
          <button className="access-option" disabled={busy} onClick={() => login('naver')}>
            <i className="via-naver" aria-hidden="true">N</i>{en ? 'Sign in with Naver' : '네이버로 로그인'}
          </button>
          <label className="access-remember">
            <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />
            {en ? 'Stay signed in' : '로그인 유지'} <small>{remember
              ? en ? '24h · Private PC only' : '24시간 · 개인 PC에서만'
              : en ? 'Off · 30 min idle timeout' : '미선택 시 30분 미활동 후 로그아웃'}</small>
          </label>
          {guestAllowed && <button className="access-option" disabled={busy} onClick={() => {
            sound(true)
            setGuest(true)
            setProblem(null)
          }}>{en ? 'Play as guest' : '손님으로 시작'}</button>}
        </>}
      </div>
      <div className="access-foot">
        <button disabled={busy} onClick={onBack}><kbd>ESC</kbd>{en ? 'Back' : '돌아가기'}</button>
        {problem && <span role="alert">{errors[problem]?.[en ? 1 : 0] ?? (en ? 'Please try again.' : '다시 시도해 주세요.')}</span>}
      </div>
    </section>
  </div>
}
