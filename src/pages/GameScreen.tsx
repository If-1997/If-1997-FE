import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { preload } from 'react-dom'
import newspaper from '../assets/images/market-news.webp'
import pager from '../assets/images/market-pager.webp'
import type { Identity } from '../features/auth/authApi'
import type { Board } from '../features/game/types'
import ClosingBell from '../features/records/ClosingBell'
import './MainMenu.css'
import SoloLoading from '../features/game/SoloLoading'
import { assetMilestone } from '../features/market/assetMilestone'
import { observeMarketScale } from '../features/market/marketScale'
import MarketBoard from '../features/market/MarketBoard'
import { gameSession } from '../features/game/gameSession'
import { useMarketText } from '../hooks/useMarketText'
import { useEscape } from '../hooks/useFullscreen'
import GameLogo from '../components/GameLogo'
import SeoulNight from '../components/SeoulNight'

export function GameStatus({message,onBack}:{message:string,onBack:()=>void}) {
  const t = useMarketText()
  useEscape(onBack)
  return <>
    <SeoulNight />
    <section className="solo-turn">
      <span><GameLogo short /> {t('증권 전산망')}</span>
      <h1 role="status">{t(message)}</h1>
      <button onClick={onBack}><kbd>ESC</kbd> {t('메인 메뉴')}</button>
    </section>
  </>
}

export default function GameScreen({user,seat,scale,intro,restoringSolo,onBack:back,onReplay,onConflict}: {
  user: Identity, seat?:number, intro?:boolean, restoringSolo?:boolean, scale:number, onBack:()=>void, onReplay:()=>void, onConflict?:()=>void
}) {
  // 서버 상태를 기다리는 동안 첫 뉴스와 삐삐의 배경을 준비한다.
  preload(newspaper, { as: 'image' })
  preload(pager, { as: 'image' })
  const conflict = useEffectEvent(() => onConflict?.())
  const [board, update] = useState<Board>()
  const [milestone] = useState(() => assetMilestone(seat))
  const [effect, showEffect] = useState<'queued' | 'milestone' | 'bankrupt'>()
  const [error, fail] = useState('')
  const session = useRef<ReturnType<typeof gameSession> | null>(null)
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // 신문이나 주문 창 뒤에서 축하 연출이 끝나 버리지 않게 한다.
    if (effect !== 'queued') return
    const start = () => {
      if (!document.hidden && !container.current?.querySelector('dialog[open]')) showEffect('milestone')
    }
    const frame = requestAnimationFrame(start)
    document.addEventListener('close', start, true)
    document.addEventListener('visibilitychange', start)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('close', start, true)
      document.removeEventListener('visibilitychange', start)
    }
  }, [effect, board?.phase])

  useEffect(() => {
    if (effect !== 'milestone') return
    milestone.markShown()
    const timer = window.setTimeout(() => showEffect(undefined), 1500)
    return () => window.clearTimeout(timer)
  }, [effect, milestone])

  useEffect(() => {
    const stopScaling = observeMarketScale(container.current!)
    const connection = gameSession(user, next => {
      if (!next.syncing && next.phase !== 'FINISHED' && milestone.reached(next.gameId, next.total)) {
        showEffect('queued')
      }
      update(next)
    }, fail, conflict, seat)
    session.current = connection
    return () => {
      stopScaling()
      connection.stop()
    }
  }, [user, seat, milestone])

  // 게임 세션과 구독은 연출 중에도 유지한다. 늦게 입장하면 서버의 남은 뉴스 시간을 우선한다.
  const opening = intro && !error && (!board || (board.turn === 1 && board.phase === 'NEWS' && (board.seconds ?? 0) > 9))
  return <div ref={container} className="solo-loading solo-market" style={{width:scale+'vw',height:scale+'dvh'}}>
    {opening ? <SoloLoading nickname={user.nickname} multiplayer /> : board && !error ? <>
      <MarketBoard board={board} effect={effect === 'queued' ? undefined : effect}
        restoringSolo={restoringSolo} onChat={text => session.current?.chat(text) ?? false}
        onEmergencySell={index => session.current!.emergencySell(index)}
        onSpeed={speed => session.current?.changeSpeed(speed)} onPlay={() => session.current?.play()}
        onTrade={order => session.current?.trade(order) ?? false}
        onExit={back} />
      {board.phase === 'FINISHED' && <ClosingBell board={board} user={user} onExit={back} onReplay={onReplay}
        effect={effect === 'queued' ? 'milestone' : effect} onContinue={() => showEffect(undefined)}
        onResult={player => {
          // 마지막 주에 처음 1억을 넘긴 경우에도 결산창보다 먼저 보여 준다.
          if (player.outcome === 'BANKRUPT') showEffect('bankrupt')
          else if (milestone.reached(board.gameId, player.asset)) showEffect('queued')
        }} />}
    </> : <GameStatus message={error || '시장 정보를 받고 있습니다...'} onBack={back} />}
  </div>
}
