import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useMenuSettings } from './menuSettings'
import SoloChoice from './SoloChoice'
import SoloLoading from './SoloLoading'
import SoloMarket, { SoloStatus } from './market/SoloMarket'
import { api, guestForNewGame, RequestError, soloError, soloState, type Identity } from './market/soloApi'

type Summary = { turn: number, totalAsset: number }
type Entry =
  | { screen: 'status', message: string }
  | { screen: 'choice', user: Identity, summary: Summary }
  | { screen: 'play', user: Identity, resume?: Summary, direct?: boolean }

const demo = import.meta.env.DEV && import.meta.env.MODE === 'market-preview'
const checking: Entry = { screen: 'status', message: '게임 정보를 확인하고 있습니다...' }

export default function SoloEntry({ nickname, onIdentify }: {
  nickname: string, onIdentify: (name: string) => void
}) {
  const navigate = useNavigate()
  const scale = useMenuSettings(state => state.scale)
  const [attempt, setAttempt] = useState({ enteredAs: nickname, conflict: false })
  const { enteredAs } = attempt
  const [fromMenu] = useState(Boolean(nickname))
  const [entry, setEntry] = useState<Entry>(checking)
  const [demoRound, setDemoRound] = useState(0)
  const restarting = useRef(false)
  const back = () => fromMenu ? navigate(-1) : navigate('/enter', { replace: true })

  useEffect(() => {
    let active = true
    async function check() {
      const { enteredAs, conflict } = attempt
      // 메뉴에서만 손님을 등록한다. 새로고침은 기존 쿠키의 게임만 복구한다.
      let user: Identity
      try {
        user = await api<Identity>('me')
      } catch (error) {
        if (!active || !(error instanceof RequestError) || error.message !== 'UNAUTHENTICATED') throw error
        if (!enteredAs || conflict) return navigate('/enter', { replace: true })
        user = await api<Identity>('auth/guest', { nickname: enteredAs })
      }
      if (!active) return
      if (enteredAs && !conflict) user = await guestForNewGame(user, enteredAs)
      if (!active) return
      onIdentify(user.nickname)
      if (user.mode === 'MULTI') {
        setEntry({ screen: 'status', message: '함께 하기 방에 참여 중입니다.' })
      } else if (user.mode === 'SINGLE' && user.roomId && user.gameId) {
        if (!enteredAs) return setEntry({ screen: 'play', user, direct: true })
        const { loop, ledger } = await soloState(user.gameId)
        if (active) setEntry({ screen: 'choice', user, summary: { turn: loop.turn, totalAsset: ledger.totalAsset } })
      } else if (!enteredAs) {
        navigate('/enter', { replace: true })
      } else if (conflict || (user.roomId && user.mode !== 'SINGLE')) {
        throw new RequestError('ALREADY_IN_ROOM')
      } else {
        setEntry({ screen: 'play', user })
      }
    }
    if (demo) return
    // StrictMode가 즉시 정리한 첫 마운트에서는 인증 요청을 보내지 않는다.
    queueMicrotask(() => {
      if (active) void check().catch(error => {
        if (active) setEntry({ screen: 'status', message: soloError(error) })
      })
    })
    return () => { active = false }
  }, [attempt, navigate, onIdentify])

  async function restart(user: Identity) {
    if (restarting.current || user.mode !== 'SINGLE' || !user.roomId || !user.gameId) return
    restarting.current = true
    setEntry({ screen: 'status', message: '새 게임을 준비하고 있습니다...' })
    try {
      // 확인창에서 선택한 방만 포기한다. 실패하면 새 방을 만들지 않는다.
      await api('rooms/'+user.roomId+'/abandon', {})
      setAttempt({ enteredAs, conflict: false })
    } catch (error) {
      setEntry({ screen: 'status', message: soloError(error) })
    } finally {
      restarting.current = false
    }
  }

  if (demo && !enteredAs) return <Navigate to="/enter" replace />
  if (demo) return <SoloLoading key={demoRound} nickname={enteredAs} onBack={back}>
    <SoloMarket scale={scale} onBack={back} onReplay={() => setDemoRound(n => n + 1)} />
  </SoloLoading>
  if (entry.screen === 'status') return <main className="solo-loading" style={{ width: scale+'vw', height: scale+'dvh' }}>
    <SoloStatus message={entry.message} onBack={back} />
  </main>
  const { user } = entry
  if (entry.screen === 'choice') return <SoloChoice game={{ nickname: user.nickname, ...entry.summary }}
    onBack={back} onChoose={choice => {
      if (choice === 'new') void restart(user)
      else setEntry({ screen: 'play', user, resume: entry.summary })
    }} />

  const market = <SoloMarket user={user} scale={scale} onBack={back} onReplay={() => {
    setEntry(checking)
    setAttempt({ enteredAs: user.nickname, conflict: false })
  }} onConflict={() => {
    setEntry(checking)
    setAttempt({ enteredAs, conflict: true })
  }} />
  if (entry.direct) return market
  return <SoloLoading nickname={user.nickname} resume={entry.resume} onBack={back}>{market}</SoloLoading>
}
