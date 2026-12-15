import { useEffect, useRef, useState } from 'react'
import { useMenuSettings } from '../menuSettings'
import { useMenuSound } from '../useMenuSound'
import { assetReturn, direction, money, startingCash, type Board } from './model'
import { outcomeLabel, saveGuestGame, signedProfit, soloResult, type FinalRanking } from './results'
import { demo, demoGuest } from './demo'
import type { Identity } from './soloApi'
import './ClosingBell.css'

type Props = { board: Board, user?: Identity, demoName?: string, onExit: () => void, onReplay: () => void }

export default function ClosingBell({ board, user, demoName, onExit, onReplay }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const english = useMenuSettings(s => s.english)
  const sound = useMenuSound()
  const [player, setPlayer] = useState<FinalRanking>()
  const [failed, setFailed] = useState(false)
  const [unsaved, setUnsaved] = useState(false)
  const [attempt, retry] = useState(0)
  const game = board.finishedGame
  const outcome = player?.outcome ?? game?.outcome
  const total = player?.asset ?? game?.asset ?? (!user ? board.total : undefined)
  const rate = total === undefined ? '' : assetReturn(total)
  const won = english ? ' KRW' : '원'

  useEffect(() => {
    const panel = dialog.current!
    panel.showModal()
    return () => panel.close()
  }, [])

  useEffect(() => {
    if (!game) return
    if (demo) {
      queueMicrotask(() => {
        const saved = saveGuestGame(demoGuest, 'SINGLE', { gameId: game.gameId, asset: board.total, rank: 1, outcome: game.outcome })
        setUnsaved(saved === false)
      })
      return
    }
    if (!user) return
    let active = true
    const { gameId, asset, rank } = game
    async function finish(owner: Identity) {
      if (!active) return
      // 결과 조회 전에 나가더라도 10턴의 확정 자산은 남긴다.
      if (asset !== undefined && rank !== undefined) {
        setUnsaved(saveGuestGame(owner, 'SINGLE', { gameId, asset, rank }) === false)
      }
      try {
        const result = await soloResult(gameId)
        const saved = saveGuestGame(owner, 'SINGLE', {
          gameId, asset: result.asset, rank: result.rank, outcome: result.outcome,
        })
        if (!active) return
        setUnsaved(saved === false)
        setPlayer(result)
      } catch {
        if (active) setFailed(true)
      }
    }
    queueMicrotask(() => void finish(user))
    return () => { active = false }
  }, [game, user, attempt, board.total])

  return <dialog className="closing-bell" ref={dialog} aria-labelledby="closing-title"
    lang={english ? 'en' : 'ko'} onCancel={event => { event.preventDefault(); onExit() }}
    onKeyDown={event => {
      if (event.key === 'Enter' && event.repeat) event.preventDefault()
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      sound()
      dialog.current?.querySelectorAll<HTMLButtonElement>('nav button')[event.key === 'ArrowLeft' ? 0 : 1].focus()
    }}>
    <header>
      <h2 id="closing-title">
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" shapeRendering="crispEdges">
          <path d="M9 1h2v2h2v1h2v2h1v6h1v2h1v2H2v-2h1v-2h1V6h1V4h2V3h2zM8 17h4v2H8z" />
          <path fill="#fff3c6" d="M6 6h2V5h2v2H8v5H6zM1 3h2v2H1zM0 6h2v3H0zM17 3h2v2h-2zM18 6h2v3h-2z" />
          <path fill="#c78143" d="M4 13h12v1H4z" />
        </svg>
        {english ? 'Market closed' : '장 마감'}
      </h2>
      <span>1997 – 2006&emsp;{english ? '10 turns' : '10턴 완료'}</span>
    </header>
    <div className="closing-owner">
      <bdi>{player?.nickname ?? user?.nickname ?? demoName ?? (english ? 'Preview' : '미리보기')}</bdi>
      {outcome ? <span data-outcome={outcome}>{outcomeLabel(outcome, english)}</span>
        : failed ? <button onClick={() => { setFailed(false); retry(n => n + 1) }}>
          {english ? 'Retry result' : '결과 다시 조회'}</button>
        : user && <small role="status">{english ? 'Checking result…' : '결과 확인 중...'}</small>}
    </div>
    <div className="closing-total">
      {english ? 'Final assets' : '이번 생의 총자산'}
      <strong>{total === undefined ? '–' : money(total) + won}</strong>
      <span className={direction(rate)}>
        {total !== undefined && <>{signedProfit(total)}{won}&emsp;({rate})</>}
      </span>
    </div>
    <dl>
      <dt>{english ? 'Starting assets' : '시작 자산'}</dt><dd>{money(startingCash)}{won}</dd>
      <dt>{english ? 'Final cash' : '보유 현금'}</dt><dd>{money(board.cash)}{won}</dd>
    </dl>
    {unsaved && <small role="status">{english ? 'Could not save on this browser.' : '이 브라우저에 기록을 저장하지 못했어요.'}</small>}
    <nav className="solo-actions">
      <button onClick={onExit}>{english ? 'Exit' : '나가기'}</button>
      <button onClick={onReplay}>{english ? 'Play again' : '다시 하기'}</button>
    </nav>
  </dialog>
}
