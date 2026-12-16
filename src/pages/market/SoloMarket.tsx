import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Identity } from './soloApi'
import type { Board } from './model'
import ClosingBell from './ClosingBell'
import MarketBoard from './MarketBoard'
import { soloSession } from './soloSession'
import { useMenuSound } from '../useMenuSound'
import { useMarketText } from './marketText'
import { useEscape } from '../useFullscreen'
import GameLogo from '../GameLogo'
import SeoulNight from '../SeoulNight'

export function SoloStatus({message,onBack}:{message:string,onBack:()=>void}) {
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

export default function SoloMarket({user,seat,scale,onBack:back,onReplay,onConflict}: {
  user: Identity, seat?:number, scale:number, onBack:()=>void, onReplay:()=>void, onConflict?:()=>void
}) {
  const conflict = useEffectEvent(() => onConflict?.())
  const sound = useMenuSound()
  const t = useMarketText()
  const [board, update] = useState<Board>()
  const [error, fail] = useState('')
  const session = useRef<ReturnType<typeof soloSession> | null>(null)
  const container = useRef<HTMLDivElement>(null)
  const confirmExit = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const root = container.current!
    const resize = () => {
      const ratio = Math.min(root.clientWidth / 1280, root.clientHeight / 720)
      root.style.setProperty('--market-scale', String(ratio))
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(root)
    const connection = soloSession(user, update, fail, conflict, seat)
    session.current = connection
    return () => {
      observer.disconnect()
      connection.stop()
    }
  }, [user, seat])

  return <div ref={container} className="solo-loading solo-market" style={{width:scale+'vw',height:scale+'dvh'}}>
    {board && !error ? <>
      <MarketBoard board={board} onChat={text => session.current?.chat(text) ?? false}
        onEmergencySell={index => session.current!.emergencySell(index)}
        onSpeed={speed => session.current?.changeSpeed(speed)} onPlay={() => session.current?.play()}
        onTrade={order => session.current?.trade(order) ?? false}
        onExit={() => {
          if (board.phase === 'FINISHED') return back()
          sound('confirm')
          confirmExit.current?.showModal()
        }} />
      <dialog className="solo-exit" ref={confirmExit} closedby="any" onClose={() => sound('close')}>
        <p>{t('진행 중인 게임을 나갈까요?')}</p>
        {board.table && <p>{t('나가도 게임은 계속됩니다. 함께 하기에서 다시 들어올 수 있어요.')}</p>}
        <form method="dialog">
          <button>{t('계속하기')}</button>
          <button type="button" onClick={back}>{t('나가기')}</button>
        </form>
      </dialog>
      {board.phase === 'FINISHED' && <ClosingBell board={board} user={user} onExit={back} onReplay={onReplay} />}
    </> : <SoloStatus message={error || '시장 정보를 받고 있습니다...'} onBack={back} />}
  </div>
}
