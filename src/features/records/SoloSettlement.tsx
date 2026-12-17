import { useEffect, useState, type ReactNode } from 'react'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { assetReturn, direction, money } from '../../utils/format'
import { Fireworks } from '../market/MilestoneBurst'
import { outcomeLabel, signedProfit, type FinalRanking } from './results'
import { getSoloRanks, type SoloRanks } from './soloRanks'
import { HallOfFame } from './HallOfFame'
import { Laurel, Spark, Trophy } from './RankingStage'
import './SoloSettlement.css'

type Props = {
  gameId:string, player:FinalRanking, member:boolean, unsaved:boolean, children:ReactNode,
  hall:boolean, showHall:(open:boolean)=>void, onExit:()=>void, onReplay:()=>void
}

export default function SoloSettlement({gameId, player, member, unsaved, children, hall, showHall, onExit, onReplay}:Props) {
  const en = useMenuSettings(s => s.english)
  const [ranks, setRanks] = useState<SoloRanks|null>()
  const [attempt, retry] = useState(0)
  const won = en ? ' KRW' : '원'
  const rate = assetReturn(player.asset)

  useEffect(() => {
    if (!member) return
    let active = true
    let timer:number
    // 게임 종료 이벤트 직후에는 비동기 저장이 끝나지 않아 204가 올 수 있다.
    async function check(left:number) {
      try {
        const data = await getSoloRanks(gameId)
        if (!active) return
        if (!data && left > 0) timer = window.setTimeout(() => void check(left-1), 600)
        else setRanks(data ?? null)
      } catch {
        if (active) setRanks(null)
      }
    }
    void check(5)
    return () => { active = false; window.clearTimeout(timer) }
  }, [member, gameId, attempt])

  if (hall) return <HallOfFame resultMonth={ranks?.month} onBack={() => showHall(false)} />
  return <>
    {ranks?.personalBest && <div className="result-fire"><Fireworks record /></div>}
    <section className="closing-bell solo-settlement">
      {children}
      <div className="closing-owner">
        <bdi>{player.nickname}</bdi>
        <span data-outcome={player.outcome}>{outcomeLabel(player.outcome,en)}</span>
      </div>
      <div className="result-total">
        {ranks?.personalBest ? <>
          <div className="result-laurels"><Laurel /><Laurel /></div>
          <div className="result-best"><Spark />{en ? 'New personal best!' : '개인 최고 기록 경신!'}<Spark /></div>
        </> : en ? 'Final assets' : '이번 생의 총자산'}
        <div className="result-sum" data-long={money(player.asset).length > 11} data-wide={money(player.asset).length > 15}>{money(player.asset)}{won}</div>
        <div className={direction(rate)}>{signedProfit(player.asset)}{won}<i />{rate}</div>
      </div>
      <div className="result-ranks" role="status">
        {!member ? en ? 'Sign in before your next game to join the rankings.' : '로그인 후 플레이한 판부터 순위에 등록됩니다.'
          : ranks === undefined ? en ? 'Checking your rankings...' : '순위 확인 중...'
          : ranks === null ? <button onClick={() => {setRanks(undefined); retry(n => n+1)}}>
            {en ? 'Rankings unavailable · Retry' : '순위를 확인하지 못했어요 · 다시 조회'}</button>
          : [ranks.monthly,ranks.yearly,ranks.allTime].map((entry,i) =>
            <div key={i}>{(en ? ['Monthly','Yearly','All time'] : ['월간 순위','연간 순위','역대 순위'])[i]}
              <span data-long={money(entry.rank).length + money(entry.participants).length > 11}>{money(entry.rank)}{!en && '위'} / {money(entry.participants)}{!en && '명'}</span>
            </div>)}
      </div>
      <div className="result-rise">
        {unsaved ? en ? 'Could not save on this browser.' : '이 브라우저에 기록을 저장하지 못했어요.'
          : ranks && ranks.monthlyRise > 0 ? <><i className="rank-arrow" />
            {en ? 'Monthly rank up by ' + money(ranks.monthlyRise) : '월간 순위 ' + money(ranks.monthlyRise) + '계단 상승'}</>
          : ranks ? en ? 'Ranked by your best finish in each period' : '기간별 개인 최고 자산 기준' : null}
      </div>
      <nav>
        <button onClick={onReplay}>{en ? 'Play again' : '다시 하기'}</button>
        <button data-hall onClick={() => showHall(true)}><Trophy />{en ? 'Hall of Fame' : '명예의 전당'}</button>
        <button onClick={onExit}>{en ? 'Main menu' : '메인 메뉴'}</button>
      </nav>
    </section>
  </>
}
