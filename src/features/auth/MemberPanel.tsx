import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import MenuHeader from '../../components/MenuHeader'
import NicknameField from './NicknameField'
import {
  accountErrors, confirmChange, currentMember, loadAccount, normalizedName, pendingChange,
  providers, renameMember, startVerification, validName, type Account, type PendingChange, type Provider,
} from './memberApi'
import { RequestError } from '../../api/client'
import type { Identity } from './authApi'
import { moveSelection } from '../../utils/menuKeys'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { useMenuSound } from '../../hooks/useMenuSound'
import './MemberPanel.css'

type Props = {
  ref: Ref<{back: () => void}>
  userId?: string
  confirm: boolean
  loginError: string | null
  onBack: () => void
  onLogin: () => void
  onUpdate: (identity: Identity) => void
  clearCallback: () => void
}

type Screen = {view:'overview'} | {view:'rename'} |
  {view:'verify', provider:Provider, unlink:boolean} | {view:'confirm', change:PendingChange}

const providerNames = {GOOGLE:['구글','Google'], NAVER:['네이버','Naver']}
const actions = {LINK:['연결','Link'], UNLINK:['연결 해제','Unlink'], MERGE:['계정 통합','Merge accounts']}
const notices: Record<string, [string,string]> = {
  ...accountErrors,
  NICKNAME_REQUIRED:['닉네임을 2~12자로 입력해 주세요.', 'Use 2 to 12 characters.'],
  SAME_NAME:['현재 닉네임과 같아요.', 'This is your current name.'],
  CHECK_RESULT:['처리 결과를 확인할 수 없어요. 내 계정을 다시 열어 주세요.', 'Reopen your account to check the result.'],
  RENAMED:['닉네임을 변경했어요.', 'Nickname changed.'],
  LINK:['로그인 수단을 연결했어요.', 'Sign-in method linked.'],
  UNLINK:['연결을 해제했어요.', 'Sign-in method unlinked.'],
  MERGE:['계정과 게임 기록을 통합했어요.', 'Accounts and records merged.'],
}

function errorCode(error: unknown) {
  return error instanceof RequestError ? error.message : 'REQUEST_FAILED'
}

function useNextChange(until: string | null | undefined, en: boolean) {
  const [now, setNow] = useState(Date.now)
  const time = until ? Date.parse(until) : 0
  useEffect(() => {
    if (time <= now || !Number.isFinite(time)) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(time - Date.now(), 86_400_000))
    return () => window.clearTimeout(timer)
  }, [now, time])
  if (!(time > now)) return null
  return new Date(time).toLocaleString(en ? 'en-US' : 'ko-KR', {
    month:'short', day:'numeric', hour:'2-digit', minute:'2-digit',
  })
}

export default function MemberPanel({ref, userId, confirm, loginError, onBack, onLogin, onUpdate, clearCallback}: Props) {
  const en = useMenuSettings(s => s.english)
  const lang = en ? 1 : 0
  const sound = useMenuSound()
  const [profile, setProfile] = useState<{identity:Identity, account:Account}>()
  const [screen, setScreen] = useState<Screen>({view:'overview'})
  const [entry] = useState({userId, confirm, loginError})
  const [attempt, retry] = useState(0)
  const [nickname, setNickname] = useState('')
  const [taken, setTaken] = useState(false)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const success = ['RENAMED','LINK','UNLINK','MERGE'].includes(notice)
  const signIn = notice === 'UNAUTHENTICATED' || notice === 'LOGIN_REQUIRED'
  const overview = screen.view === 'overview'
  const inRoom = !!profile?.identity.roomId
  const nextChange = useNextChange(profile?.account.nicknameChangeAllowedAt, en)

  useEffect(() => {
    let active = true
    async function load() {
      const data = await loadAccount(entry.userId)
      if (!active) return
      setProfile(data)
      if (entry.confirm) {
        const change = await pendingChange()
        if (active) setScreen({view:'confirm', change})
      } else if (entry.loginError) {
        setNotice(Object.hasOwn(accountErrors, entry.loginError) ? entry.loginError : 'SOCIAL_LOGIN_UNAVAILABLE')
      }
    }
    queueMicrotask(() => {
      if (active) void load().catch(error => { if (active) setNotice(errorCode(error)) })
    })
    // 외부 인증에서 브라우저 뒤로 가기를 누르면 인증 전의 비활성 버튼도 복원된다.
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', restore)
    return () => { active = false; window.removeEventListener('pageshow', restore) }
  }, [entry, attempt])

  function show(next: Screen) {
    setNotice('')
    setTaken(false)
    setNickname('')
    setScreen(next)
  }

  function back() {
    if (busy) return
    if (overview) return onBack()
    sound('close')
    clearCallback()
    show({view:'overview'})
  }
  useImperativeHandle(ref, () => ({back}))

  async function submit() {
    if (!profile || overview || busy) return
    const name = normalizedName(nickname)
    if (screen.view === 'rename') {
      if (taken || nextChange) return
      if (name === normalizedName(profile.account.nickname)) return setNotice('SAME_NAME')
      if (!validName(name)) return setNotice('NICKNAME_REQUIRED')
    }
    setBusy(true)
    setNotice('')
    sound(true)
    try {
      // 다른 탭에서 로그아웃하거나 다른 회원으로 바뀐 경우 기존 화면의 요청을 중지한다.
      const identity = await currentMember(profile.identity.id)
      if (!panel.current) return
      if (identity.roomId) throw new RequestError('ACCOUNT_IN_ROOM')
      if (screen.view === 'verify') {
        const url = await startVerification(screen.provider, screen.unlink)
        if (panel.current) window.location.assign(url)
        return
      }
      const account = screen.view === 'rename' ? await renameMember(name) : await confirmChange(screen.change)
      if (!panel.current) return
      const updated = {...identity, nickname:account.nickname}
      setProfile({account, identity:updated})
      onUpdate(updated)
      setNotice(screen.view === 'rename' ? 'RENAMED' : screen.change.operation)
      setScreen({view:'overview'})
      clearCallback()
    } catch (error) {
      const code = errorCode(error)
      if (code === 'NICKNAME_TAKEN') setTaken(true)
      if (screen.view === 'confirm' && !['ACCOUNT_RESULT_PENDING','ACCOUNT_IN_ROOM'].includes(code)) {
        // 서버가 이미 일회용 확인값을 사용했을 수 있으므로 자동으로 재전송하지 않는다.
        clearCallback()
        setScreen({view:'overview'})
      }
      setNotice(code === 'REQUEST_FAILED' && screen.view !== 'verify' ? 'CHECK_RESULT' : code)
      setBusy(false)
      return
    }
    setBusy(false)
  }

  const pending = screen.view === 'confirm' ? screen.change : null
  const target = screen.view === 'verify' ? screen.provider : pending?.provider
  const targetName = target && providerNames[target][lang]
  const proofName = providerNames[target === 'GOOGLE' ? 'NAVER' : 'GOOGLE'][lang]
  const heading = screen.view === 'rename' ? en ? 'Change nickname' : '닉네임 변경'
    : screen.view === 'verify' ? en ? 'Verify accounts' : '계정 인증'
    : pending ? en ? 'Confirm changes' : '최종 확인' : en ? 'My account' : '내 계정'
  const account = profile?.account
  const message = notices[notice]?.[lang] ?? (en ? 'Please try again.' : '다시 시도해 주세요.')
  const blocked = signIn || notice === 'IDENTITY_CHANGED' || notice === 'CHECK_RESULT'
  const waiting = !notice && (!account || (entry.confirm && confirm && overview))

  useEffect(() => {
    if (overview && !waiting && !blocked && account && !busy) {
      panel.current?.querySelector<HTMLButtonElement>('.member-action:enabled, .access-foot button:enabled')
        ?.focus({preventScroll:true})
    }
  }, [overview, waiting, blocked, account, busy])

  return <div className="title-screen__display">
    <section ref={panel} className="main-menu access member" aria-labelledby="menu-heading"
      onKeyDown={event => moveSelection(event, !(event.target instanceof HTMLInputElement))}>
      <MenuHeader>{heading}</MenuHeader>
      <div className="access-body" key={screen.view} aria-busy={busy || waiting}>
        {waiting ? <p role="status">{en ? 'Loading account…' : '계정 정보를 확인하고 있어요…'}</p>
          : !account || blocked ? <>
            <p role="alert">{message}</p>
            <button autoFocus className="access-option" onClick={signIn ? onLogin : blocked ? onBack : () => {
              setNotice('')
              retry(value => value + 1)
            }}>{signIn ? (en ? 'Sign in' : '로그인') : blocked ? (en ? 'Main menu' : '메인 메뉴') : en ? 'Retry' : '다시 시도'}</button>
          </> : overview ? <>
            <div className="member-name">
              <div><small>{en ? 'Nickname' : '닉네임'}</small>
                {nextChange && <small className="member-cooldown">{en ? 'Next change ' : '변경 가능 '}{nextChange}</small>}
              </div>
              <bdi title={account.nickname}>{account.nickname}</bdi>
              <button className="member-action" disabled={inRoom || !!nextChange} onClick={() => {
                sound(true)
                show({view:'rename'})
              }}>{en ? 'Edit' : '변경'}</button>
            </div>
            <div className="member-methods">
              <small>{en ? 'Sign-in methods' : '로그인 수단'}</small>
              {providers.map(provider => {
                const linked = account.providers.includes(provider)
                const last = linked && account.providers.length === 1
                return <div key={provider} className="member-provider" data-linked={linked}>
                  <i className={'via-' + provider.toLowerCase()} aria-hidden="true">{provider[0]}</i>
                  {providerNames[provider][lang]}
                  <small>{linked ? en ? 'Linked' : '연결됨' : en ? 'Not linked' : '미연결'}</small>
                  {last ? <small>{en ? 'Required' : '유지 필수'}</small>
                    : <button className="member-action" disabled={inRoom}
                      aria-label={providerNames[provider][lang] + ' ' + actions[linked ? 'UNLINK' : 'LINK'][lang]}
                      onClick={() => {
                        sound(true)
                        show({view:'verify', provider, unlink:linked})
                      }}>{linked ? en ? 'Unlink' : '해제' : en ? 'Link' : '연결'}</button>}
                </div>
              })}
            </div>
            <p>{inRoom ? accountErrors.ACCOUNT_IN_ROOM[lang]
              : account.providers.length === 1 ? en ? 'Link another account to combine records.' : '다른 계정을 연결하면 기록을 합칠 수 있어요.'
              : en ? 'Keep at least one sign-in method.' : '로그인 수단은 하나 이상 남겨야 해요.'}</p>
          </> : screen.view === 'rename' ? <form onSubmit={e => { e.preventDefault(); void submit() }}>
            <p>{en ? 'Current name' : '현재 닉네임'} <bdi>{account.nickname}</bdi></p>
            <NicknameField value={nickname} current={account.nickname} busy={busy} onTaken={setTaken} onChange={value => {
              setNickname(value)
              setNotice('')
            }} />
            <p>{en ? 'You can change it again in 7 days.' : '변경 후 7일 동안 다시 바꿀 수 없어요.'}</p>
            <button className="access-option" disabled={busy || taken}>{en ? 'Save nickname' : '닉네임 변경'}</button>
          </form> : <>
            {screen.view === 'verify' ? <>
              <strong>{targetName} {actions[screen.unlink ? 'UNLINK' : 'LINK'][lang]}</strong>
              <p>{en ? 'Verify both accounts in this order.' : '다음 순서로 두 계정을 인증해 주세요.'}</p>
              <div className="member-sequence">{proofName} <span aria-hidden="true">▶</span> {targetName}</div>
              <p>{screen.unlink ? en ? 'Your game records will stay here.' : '연결을 해제해도 게임 기록은 남아요.'
                : en ? 'Review any merge before confirming.' : '가입 이력이 있으면 통합 여부를 직접 선택해요.'}</p>
            </> : pending && <>
              {pending.operation === 'MERGE' ? <>
                <strong>{en ? 'Merge both accounts?' : '두 계정을 통합할까요?'}</strong>
                <div className="member-merge">
                  <small>{targetName}</small><bdi>{pending.sourceNickname}</bdi>
                  <small>{en ? 'Keep' : '유지할 이름'}</small><bdi>{account.nickname}</bdi>
                </div>
                <p className="member-warning">{en ? 'Game records will be combined. Unlinking later will not split them.'
                  : '두 계정의 기록이 합쳐져요. 나중에 연결을 해제해도 기록은 분리되지 않아요.'}</p>
              </> : <>
                <strong>{targetName} {actions[pending.operation][lang]}</strong>
                <p><bdi>{account.nickname}</bdi></p>
                <p>{pending.operation === 'LINK' ? en ? 'Use either sign-in method for this account?' : '두 로그인 수단으로 이 계정을 사용할까요?'
                  : en ? 'Your records stay here. Sign in with ' + proofName + ' from now on.' : '기록은 그대로 남고 앞으로 ' + proofName + ' 계정으로 로그인해요.'}</p>
              </>}
            </>}
            <div className="member-options">
              <button className="access-option" disabled={busy} autoFocus onClick={back}>{en ? 'Cancel' : '취소'}</button>
              <button className="access-option" disabled={busy} onClick={() => void submit()}>
                {busy ? en ? 'Working…' : '처리 중…' : notice === 'ACCOUNT_RESULT_PENDING' ? en ? 'Retry' : '다시 시도'
                  : pending ? actions[pending.operation][lang] : en ? 'Verify' : '인증 시작'}
              </button>
            </div>
          </>}
      </div>
      <div className="access-foot">
        <button disabled={busy} onClick={back}><kbd>ESC</kbd>{en ? 'Back' : '돌아가기'}</button>
        {notice && account && !blocked && <span role={success ? 'status' : 'alert'}>{message}</span>}
      </div>
    </section>
  </div>
}
