import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useEscape } from '../../hooks/useFullscreen'
import GameLogo from '../../components/GameLogo'
import SeoulNight from '../../components/SeoulNight'
import SoloLoading from './SoloLoading'
import { money } from '../../utils/format'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { useMenuSound } from '../../hooks/useMenuSound'
import './SoloChoice.css'

type GameSummary = { nickname: string, turn: number, totalAsset: number }
type Choice = 'continue' | 'new'

export default function SoloChoice({ game, onChoose, onBack }: {
  game: GameSummary
  onChoose: (choice: Choice) => void
  onBack: () => void
}) {
  const english = useMenuSettings(state => state.english)
  const scale = useMenuSettings(state => state.scale)
  const sound = useMenuSound()
  const menu = useRef<HTMLElement>(null)
  const confirm = useRef<HTMLDialogElement>(null)
  const start = english ? 'New game' : '새 게임 시작'

  useEscape(onBack)
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
      const dialog = confirm.current
      if (event.key === 'Enter' && event.repeat) event.preventDefault()
      if (!event.key.startsWith('Arrow')) return
      event.preventDefault()
      const buttons = Array.from((dialog?.open ? dialog : menu.current)!.querySelectorAll('button'))
      const index = buttons.findIndex(button => button === document.activeElement)
      const step = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1
      buttons[(index + step + buttons.length) % buttons.length].focus()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  return (
    <main className="solo-loading solo-choice" lang={english ? 'en' : 'ko'}
      style={{ width: scale + 'vw', height: scale + 'dvh' }}
      onFocus={event => { if (event.relatedTarget) sound('move') }}
      onPointerMove={event => {
        const button = event.target instanceof Element && event.target.closest('button')
        if (button && document.activeElement !== button) button.focus({ preventScroll: true })
      }}>
      <SeoulNight />
      <section className="solo-terminal">
        <h1>
          <i className="main-menu__trend" aria-hidden="true" />
          <GameLogo short /> {english ? 'Securities Network' : '증권 전산망'}
        </h1>
        <h2>
          <svg viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
            <path fillRule="evenodd" d="M1 1h12v1h1v1h1v12H1z M4 1v5h8V1z M3 9v6h10V9z" />
            <path d="M9 1h2v4H9z M5 10h6v1H5z M5 12h6v1H5z" />
          </svg>
          {english ? 'Game in progress' : '진행 중인 게임이 있습니다.'}
        </h2>
        <dl>
          <dt>{english ? 'Investor' : '투자자'}</dt>
          <dd dir="auto">{game.nickname}</dd>
          <dt>{english ? 'Year' : '진행 연도'}</dt>
          <dd>{1996 + game.turn}{!english && '년'}<span>{game.turn} / 10{!english && '턴'}</span></dd>
          <dt>{english ? 'Assets' : '총자산'}</dt>
          <dd>{money(game.totalAsset)}{english ? ' KRW' : '원'}</dd>
        </dl>
        <nav ref={menu} aria-label={english ? 'Solo' : '혼자 하기'}>
          <div className="solo-actions">
            <button autoFocus onClick={() => onChoose('continue')}>{english ? 'Continue' : '이어서 하기'}</button>
            <button aria-haspopup="dialog" onClick={() => {
              sound('warning')
              confirm.current?.showModal()
            }}>{start}</button>
          </div>
          <button className="solo-back" onClick={onBack}><kbd>ESC</kbd>{english ? 'Main menu' : '메인 메뉴'}</button>
        </nav>
      </section>
      <dialog ref={confirm} closedby="any" aria-labelledby="restart-title" aria-describedby="restart-warning"
        onClose={() => sound('close')}>
        <h2 id="restart-title">{english ? 'Start a new game?' : '새 게임을 시작할까요?'}</h2>
        <p id="restart-warning">
          {english ? `Your current game will end on turn ${game.turn}.` : `지금 ${game.turn}턴에서 게임을 종료하면`}<br />
          {english ? 'You cannot resume it later.' : '이 판은 다시 이어서 할 수 없습니다.'}
        </p>
        <div className="solo-actions">
          <button onClick={() => confirm.current?.close()}>{english ? 'Cancel' : '취소'}</button>
          <button onClick={() => onChoose('new')}>{start}</button>
        </div>
      </dialog>
    </main>
  )
}

// 개발용 경로에서만 사용하는 예시. 실제 계좌나 방을 만들지 않는다.
export function SoloChoicePreview() {
  const navigate = useNavigate()
  const [choice, setChoice] = useState<Choice>()
  const game = { nickname: '별빛투자자', turn: 4, totalAsset: 13_450_000 }
  if (choice) return <SoloLoading nickname={game.nickname} preview={{
    resume: choice === 'continue' ? game : undefined,
    back: () => setChoice(undefined),
  }} />
  return <SoloChoice game={game} onChoose={setChoice} onBack={() => navigate('/enter', { replace: true })} />
}
