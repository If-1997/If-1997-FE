import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { useMenuSound } from '../../hooks/useMenuSound'
import { assetReturn, direction, money, startingCash } from '../../utils/format'
import type { Board } from '../game/types'
import { outcomeLabel, saveGuestGame, signedProfit, gameResults, type FinalRanking, type Reveal } from './results'
import type { Identity } from '../auth/authApi'
import './ClosingBell.css'
import Bankruptcy from './Bankruptcy'
import SoloSettlement from './SoloSettlement'
import { RankingStage } from './RankingStage'
import Podium from './Podium'

type Props = {
  board: Board
  user?: Identity
  onExit: () => void
  onReplay: () => void
  effect?: 'milestone' | 'bankrupt'
  onResult: (player: FinalRanking) => void
  onContinue: () => void
}

export default function ClosingBell({ board, user, onExit, onReplay, effect, onResult, onContinue }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const english = useMenuSettings(s => s.english)
  const sound = useMenuSound()
  const [player, setPlayer] = useState<FinalRanking>()
  const [standings, setStandings] = useState<FinalRanking[]>([])
  const [reveal, setReveal] = useState<Reveal>()
  const [hall, showHall] = useState(false)
  const [review, showReview] = useState(false)
  const [awarded, finishAwards] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [failed, setFailed] = useState(false)
  const [unsaved, setUnsaved] = useState(false)
  const [attempt, retry] = useState(0)
  const multi = board.seat !== undefined
  const game = board.finishedGame
  const total = player?.asset ?? game?.asset ?? (!user ? board.total : undefined)
  const rate = total === undefined ? '' : assetReturn(total)
  const won = english ? ' KRW' : '원'

  const resolved = useEffectEvent(onResult)
  const stamped = effect === 'bankrupt' && player?.outcome === 'BANKRUPT'
  const solo = !multi && player && game && !stamped
  const waiting = Boolean(user && game && !player && !failed)
  // 마지막 주 돌파·상장폐지 연출 중에도 결과 조회와 손님 기록 저장은 진행한다.
  const pendingEffect = effect === 'milestone' || !!board.newlyDefaulted
  const podium = multi && player && !stamped && !pendingEffect && !review
  useLayoutEffect(() => {
    if (pendingEffect) return
    const panel = dialog.current!
    panel.showModal()
    return () => panel.close()
  }, [pendingEffect])

  useLayoutEffect(() => {
    if (pendingEffect || waiting) return
    const panel = dialog.current!
    panel.querySelector<HTMLButtonElement>(solo && !hall ? '[data-hall]' : 'button')?.focus({preventScroll:true})
  }, [pendingEffect, waiting, stamped, solo, hall, review, awarded])

  useEffect(() => {
    if (!multi && player && !effect && player.outcome !== 'BANKRUPT') sound('finish')
  }, [multi, player, effect, sound])

  useEffect(() => {
    if (!game || !user) return
    let active = true
    const { gameId, asset, rank, result: recovered } = game
    async function finish(owner: Identity) {
      if (!active) return
      // 결과 조회 전에 나가더라도 10턴의 확정 자산은 남긴다.
      if (asset !== undefined && rank !== undefined) {
        setUnsaved(saveGuestGame(owner, multi ? 'MULTI' : 'SINGLE', { gameId, asset, rank }) === false)
      }
      try {
        const {player:result, rankings, reveal} = await (attempt === 0 && recovered ? recovered : gameResults(gameId, board.seat))
        const saved = saveGuestGame(owner, multi ? 'MULTI' : 'SINGLE', {
          gameId, asset: result.asset, rank: result.rank, outcome: result.outcome,
        })
        if (!active) return
        setUnsaved(saved === false)
        setPlayer(result)
        resolved(result)
        setStandings(rankings)
        setReveal(reveal)
      } catch {
        if (active) setFailed(true)
      }
    }
    queueMicrotask(() => void finish(user))
    return () => { active = false }
  }, [game, user, attempt, board.seat, multi])

  return <dialog className={stamped ? 'bankruptcy' : waiting ? 'closing-pending' : solo || podium ? 'rank-dialog' : 'closing-bell'}
    ref={dialog} aria-labelledby={hall ? "hall-title" : "closing-title"}
    lang={english ? 'en' : 'ko'} onCancel={event => {
      event.preventDefault()
      if (stamped) onContinue()
      else if (hall) showHall(false)
      else if (podium && !awarded) finishAwards(true)
      else if (review) showReview(false)
      else onExit()
    }}
    onKeyDown={event => {
      if ((event.key === 'Enter' || event.key === 'Escape') && event.repeat) event.preventDefault()
      if (stamped || waiting || hall) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      sound()
      const buttons = Array.from(dialog.current!.querySelectorAll<HTMLButtonElement>('nav button'))
      const index = buttons.findIndex(button => button === document.activeElement)
      buttons[(index + (event.key === 'ArrowLeft' ? -1 : 1) + buttons.length) % buttons.length]?.focus()
    }}>
    {stamped ? <Bankruptcy asset={player.asset} english={english} onContinue={onContinue} />
      : waiting ? <span id="closing-title" role="status">{english ? 'Checking result…' : '결과 확인 중...'}</span>
      : podium ? <RankingStage>
        <Podium standings={standings} player={player} english={english} awarded={awarded}
          finishAwards={finishAwards} unsaved={unsaved} onExit={onExit}
          onReview={reveal ? () => showReview(true) : undefined} />
      </RankingStage>
      : solo && !pendingEffect ? <RankingStage>
        <SoloSettlement gameId={game.gameId} player={player} member={user?.type === 'USER'} unsaved={unsaved}
          hall={hall} showHall={showHall} onExit={onExit} onReplay={onReplay}>
          <ClosingTitle english={english} solo />
        </SoloSettlement>
      </RankingStage>
      : <>
    <ClosingTitle english={english} />
    <div className="closing-owner">
      <bdi>{player?.nickname ?? user?.nickname ?? (english ? 'Preview' : '미리보기')}</bdi>
      {player ? <span data-outcome={player.outcome}>{outcomeLabel(player.outcome, english)}{multi && (english ? ' · Rank ' + player.rank : ' · ' + player.rank + '위')}</span>
        : failed && <button onClick={() => { setFailed(false); retry(n => n + 1) }}>
          {english ? 'Retry result' : '결과 다시 조회'}</button>}
    </div>
    {review && reveal ? <MarketReview data={reveal} board={board} en={english} /> : <>
    <div className="closing-total">
      {english ? 'Final assets' : '이번 생의 총자산'}
      <strong>{total === undefined ? '–' : money(total) + won}</strong>
      <span className={direction(rate)}>
        {total !== undefined && <>{signedProfit(total)}{won}&emsp;({rate})</>}
      </span>
    </div>
    <dl>
      <dt>{english ? 'Starting assets' : '시작 자산'}</dt><dd>{money(startingCash)}{won}</dd>
      <dt>{english ? 'Final cash' : '보유 현금'}</dt><dd>{user && !board.stocks.length ? '–' : money(board.cash) + won}</dd>
    </dl>
    </>}
    {unsaved && <small role="status">{english ? 'Could not save on this browser.' : '이 브라우저에 기록을 저장하지 못했어요.'}</small>}
    <nav className="solo-actions">
      <button onClick={onExit}>{english ? 'Exit' : '나가기'}</button>
      {multi && reveal && <button onClick={() => showReview(!review)}>{review
        ? english ? 'Standings' : '최종 순위' : english ? 'Market recap' : '경제와 소문'}</button>}
      {!multi && <button onClick={onReplay}>{english ? 'Play again' : '다시 하기'}</button>}
    </nav>
    </>}
  </dialog>
}

function MarketReview({data,board,en}:{data:Reveal,board:Board,en:boolean}) {
  const {crisis,recovery,boomSector} = data.scenario
  const labels = en
    ? {WEAK:'Mild',NORMAL:'Moderate',STRONG:'Severe',FAST:'Fast',SLOW:'Slow',EXPORT:'Exports',INTERNET:'Internet',DOMESTIC:'Domestic'}
    : {WEAK:'약함',NORMAL:'보통',STRONG:'강함',FAST:'빠름',SLOW:'느림',EXPORT:'수출',INTERNET:'인터넷',DOMESTIC:'내수'}
  return <section className="market-review">
    <div>
      <span>{en ? 'Crisis' : '위기 강도'} <b>{labels[crisis]}</b></span>
      <span>{en ? 'Recovery' : '회복 속도'} <b>{labels[recovery]}</b></span>
      <span>{en ? 'Boom' : '호황 업종'} <b>{labels[boomSector]}</b></span>
    </div>
    <h3>{en ? 'My private tips' : '내 삐삐에 온 소문'}</h3>
    <ol>{data.rumors.map(r => <li key={r.turn}>
      <span>{1996+r.turn}</span>
      <span>{board.stocks.find(stock=>stock.code===r.companyCode)?.name ?? r.companyCode}</span>
      <span>{r.direction === 'UP' ? en ? 'Up' : '상승' : en ? 'Down' : '하락'}</span>
      <b data-genuine={r.genuine}>{r.genuine ? en ? 'True' : '사실' : en ? 'False' : '거짓'}</b>
    </li>)}</ol>
  </section>
}

function ClosingTitle({english,solo}:{english:boolean,solo?:boolean}) {
  return (
    <header>
      <h2 id="closing-title">
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" shapeRendering="crispEdges">
          <path d="M9 1h2v2h2v1h2v2h1v6h1v2h1v2H2v-2h1v-2h1V6h1V4h2V3h2zM8 17h4v2H8z" />
          <path fill="#fff3c6" d="M6 6h2V5h2v2H8v5H6zM1 3h2v2H1zM0 6h2v3H0zM17 3h2v2h-2zM18 6h2v3h-2z" />
          <path fill="#c78143" d="M4 13h12v1H4z" />
        </svg>
        {solo ? english ? 'Final results' : '최종 결산' : english ? 'Market closed' : '장 마감'}
      </h2>
      <span>1997 – 2006&emsp;{english ? '10 turns' : '10턴 완료'}</span>
    </header>
  )
}
