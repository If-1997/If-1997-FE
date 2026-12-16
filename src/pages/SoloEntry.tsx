import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useMenuSettings } from '../hooks/useMenuSettings'
import SoloChoice from '../features/game/SoloChoice'
import SoloLoading from '../features/game/SoloLoading'
import GameLogo from '../components/GameLogo'
import SeoulNight from '../components/SeoulNight'
import { useEscape } from '../hooks/useFullscreen'
import { moveSelection } from '../utils/menuKeys'
import GameScreen, { GameStatus } from './GameScreen'
import { RequestError } from '../api/client'
import { getIdentity, type Identity } from '../features/auth/authApi'
import { abandonRoom, leaveLobby } from '../features/lobby/roomApi'
import { gameError, gameState } from '../features/game/gameApi'

type Summary = { turn: number, totalAsset: number }
type Entry =
  | { screen: 'status', message: string }
  | { screen: 'multi', user: Identity }
  | { screen: 'choice', user: Identity, summary: Summary }
  | { screen: 'play', user: Identity, resume?: Summary, direct?: boolean }

const checking: Entry = { screen: 'status', message: '게임 정보를 확인하고 있습니다...' }

export default function SoloEntry() {
  const location = useLocation()
  const navigate = useNavigate()
  const scale = useMenuSettings(state => state.scale)
  const [attempt, setAttempt] = useState({ conflict: false, replay: false })
  const [player] = useState<string | undefined>(location.state?.player)
  const fromMenu = !!player
  // 메뉴에서 입장할 때만 이어 하기 선택을 띄우고 새로고침하면 바로 판을 복구한다.
  useEffect(() => {
    if (location.state?.player) void navigate('/solo', {replace:true, state:null})
  }, [location.state, navigate])
  const [entry, setEntry] = useState<Entry>(checking)
  const restarting = useRef(false)
  const back = () => fromMenu ? navigate(-1) : navigate('/enter', { replace: true })

  useEffect(() => {
    let active = true
    async function check() {
      const { conflict, replay } = attempt
      // 회원 세션이 만료됐을 때 손님 계정을 자동 생성하지 않는다.
      const user = await getIdentity('SINGLE')
      if (!active) return
      if (fromMenu && player !== user.type + ':' + user.id) throw new RequestError('IDENTITY_CHANGED')
      if (user.mode === 'MULTI') {
        setEntry({ screen: 'multi', user })
      } else if (user.mode === 'SINGLE' && user.roomId && user.gameId) {
        if (!fromMenu && !replay) return setEntry({ screen: 'play', user, direct: true })
        const { loop, ledger } = await gameState(user.gameId)
        if (active) setEntry({ screen: 'choice', user, summary: { turn: loop.turn, totalAsset: ledger.totalAsset } })
      } else if (!fromMenu && !replay && user.type === 'GUEST' && !user.roomId) {
        navigate('/enter', { replace: true })
      } else if (conflict || (user.roomId && user.mode !== 'SINGLE')) {
        throw new RequestError('ALREADY_IN_ROOM')
      } else {
        setEntry({ screen: 'play', user })
      }
    }
    // StrictMode가 즉시 정리한 첫 마운트에서는 인증 요청을 보내지 않는다.
    queueMicrotask(() => {
      if (active) void check().catch(error => {
        if (active) setEntry({ screen: 'status', message: gameError(error) })
      })
    })
    return () => { active = false }
  }, [attempt, navigate, fromMenu, player])

  async function restart(user: Identity) {
    if (restarting.current || user.mode !== 'SINGLE' || !user.roomId || !user.gameId) return
    restarting.current = true
    setEntry({ screen: 'status', message: '새 게임을 준비하고 있습니다...' })
    try {
      // 확인창에서 선택한 방만 포기한다. 실패하면 새 방을 만들지 않는다.
      await abandonRoom(user.roomId)
      setAttempt({ replay: true, conflict: false })
    } catch (error) {
      setEntry({ screen: 'status', message: gameError(error) })
    } finally {
      restarting.current = false
    }
  }

  if (entry.screen === 'status') return <main className="solo-loading" style={{ width: scale+'vw', height: scale+'dvh' }}>
    <GameStatus message={entry.message} onBack={back} />
  </main>
  const { user } = entry
  if (entry.screen === 'multi') return <MultiplayerChoice user={user} onBack={back} onChecked={current => {
    if (current.mode === 'MULTI') setEntry({ screen:'multi', user:current })
    else if (current.roomId) setAttempt({ replay:true, conflict:false })
    else setEntry({ screen:'play', user:current })
  }} />
  if (entry.screen === 'choice') return <SoloChoice game={{ nickname: user.nickname, ...entry.summary }}
    onBack={back} onChoose={choice => {
      if (choice === 'new') void restart(user)
      else setEntry({ screen: 'play', user, resume: entry.summary })
    }} />

  const market = <GameScreen user={user} restoringSolo={entry.direct} scale={scale} onBack={back} onReplay={() => {
    setEntry(checking)
    setAttempt({ replay: true, conflict: false })
  }} onConflict={() => {
    setEntry(checking)
    setAttempt({ replay: false, conflict: true })
  }} />
  if (entry.direct) return market
  return <SoloLoading nickname={user.nickname} resume={entry.resume} onBack={back}>{market}</SoloLoading>
}

function MultiplayerChoice({ user, onBack, onChecked }: {
  user: Identity, onBack: () => void, onChecked: (current: Identity) => void
}) {
  const navigate = useNavigate()
  const scale = useMenuSettings(s => s.scale)
  const en = useMenuSettings(s => s.english)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const playing = !!user.gameId
  useEscape(onBack, !busy)

  async function switchToSolo() {
    if (busy || playing || !user.roomId) return
    setBusy(true)
    setFailed(false)
    try {
      onChecked(await leaveLobby(user, user.roomId))
    } catch (err) {
      if (err instanceof RequestError && ['IDENTITY_CHANGED','UNAUTHENTICATED'].includes(err.message)) return onBack()
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return <main className="solo-loading solo-choice" lang={en ? 'en' : 'ko'}
    style={{ width:scale+'vw', height:scale+'dvh' }}>
    <SeoulNight />
    <section className="solo-terminal multiplayer-choice" onKeyDown={event => moveSelection(event, true)}
      onPointerMove={event => {
        const button = event.target instanceof Element && event.target.closest('button')
        if (button && document.activeElement !== button) button.focus({preventScroll:true})
      }}>
      <h1><GameLogo short /> {en ? 'Securities Network' : '증권 전산망'}</h1>
      <h2>{playing ? en ? 'Multiplayer game in progress' : '함께 하기 게임이 진행 중이에요'
        : en ? 'Multiplayer lobby' : '함께 하기 대기실에 있어요'}</h2>
      <p role="status">{failed ? en ? 'Could not confirm exit. Try again.' : '퇴장을 확인하지 못했어요. 다시 시도해 주세요.'
        : playing ? en ? 'You can play solo once this game ends.' : '이 게임이 끝나면 혼자 하기를 시작할 수 있어요.'
          : en ? 'Leave this lobby to play solo?' : '대기실을 나가고 혼자 하기를 시작할까요?'}</p>
      <div className="solo-actions">
        <button autoFocus disabled={busy} onClick={() => navigate(playing ? '/multi' : '/enter?multi=1',{replace:true})}>
          {playing ? en ? 'Resume game' : '게임으로 돌아가기' : en ? 'Back to lobby' : '대기실로 돌아가기'}
        </button>
        {!playing && <button disabled={busy} onClick={switchToSolo}>
          {busy ? en ? 'Leaving...' : '나가는 중...' : en ? 'Leave & play solo' : '나가고 혼자 하기'}
        </button>}
      </div>
      <button className="solo-back" disabled={busy} onClick={onBack}><kbd>ESC</kbd>{en ? 'Main menu' : '메인 메뉴'}</button>
    </section>
  </main>
}
