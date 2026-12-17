import { useEffect, useState } from 'react'
import { useMenuSound } from '../../hooks/useMenuSound'
import { assetReturn, direction, money } from '../../utils/format'
import { Fireworks } from '../market/MilestoneBurst'
import { Laurel, Spark } from './RankingStage'
import { awardsFor } from './awards'
import { outcomeLabel, signedProfit, type FinalRanking } from './results'
import './Podium.css'

const revealAt = (index: number) => 600 + index * 850

type Props = {
  standings: FinalRanking[], player: FinalRanking, english: boolean, unsaved: boolean,
  awarded: boolean, finishAwards: (done: boolean) => void, onExit: () => void, onReview?: () => void
}

export default function Podium({standings, player, english: en, unsaved, awarded, finishAwards, onExit, onReview}: Props) {
  const {steps, rows} = awardsFor(standings)
  const [fire, setFire] = useState(false)
  const sound = useMenuSound()
  const won = en ? ' KRW' : '원'
  const place = (rank:number) => en ? '#' + rank : rank + '위'
  const rate = assetReturn(player.asset)
  const goldAt = revealAt(steps.length - 1)

  useEffect(() => {
    if (awarded) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const skip = () => finishAwards(true)
    // 결과를 기다리거나 파산 화면을 보는 동안 OS 설정이 바뀔 수도 있다.
    if (motion.matches) {
      const frame = requestAnimationFrame(skip)
      return () => cancelAnimationFrame(frame)
    }
    motion.addEventListener('change', skip)
    const timers = Array.from({length: steps.length}, (_, i) => window.setTimeout(() => {
      if (i === steps.length - 1) {
        setFire(true)
        sound('finish')
      } else sound('confirm')
    }, revealAt(i)))
    timers.push(window.setTimeout(skip, goldAt + 1700))
    return () => {
      motion.removeEventListener('change', skip)
      timers.forEach(id => clearTimeout(id))
    }
  }, [awarded, goldAt, steps.length, sound, finishAwards])

  return <section className="podium" data-playing={!awarded} data-compact={rows.length > 3}>
    {fire && !awarded && <div className="result-fire"><Fireworks record /></div>}
    <h2 id="closing-title"><Spark />{en ? 'Final awards' : '최종 시상식'}<Spark /></h2>
    <div className="podium-year">1997 - 2006</div>
    <div className="podium-steps">
      {steps.map(group => {
        const {rank,nickname,asset,outcome} = group[0]
        const mine = group.some(row => row.seat === player.seat)
        const amount = money(asset) + won
        return <div className="podium-step" data-rank={rank} key={rank}
          style={{animationDelay:revealAt(steps.length - rank)+'ms'}}>
          <div className="podium-prize" aria-hidden="true"><Spark /><Cup /><Spark /></div>
          <div className="podium-place"><Laurel />{place(rank)}<Laurel /></div>
          <div className="podium-name">
            {mine && <span>{en ? 'ME' : '나'}</span>}
            {group.length > 1 ? en ? group.length + ' tied' : '공동 ' + group.length + '명'
              : <bdi title={nickname} data-long={nickname.length > 10}>{nickname}</bdi>}
          </div>
          <div className="podium-amount" data-long={amount.length > 17}>{amount}</div>
          <div className="podium-outcome">{outcomeLabel(outcome,en)}</div>
        </div>
      })}
    </div>
    <div className="podium-results" style={{animationDelay:goldAt+300+'ms'}}>
      {rows.length > 0 && <ol className="podium-list" data-dense={rows.length > 7}
        aria-label={en ? 'Final standings' : '최종 순위'}>
        {rows.map(row => <li key={row.seat} data-self={row.seat === player.seat} data-rank={row.rank}>
          <span>{place(row.rank)}</span>
          <bdi title={row.nickname}>{row.nickname}</bdi>
          <span>{outcomeLabel(row.outcome,en)}</span>
          <span>{money(row.asset)}{won}</span>
        </li>)}
      </ol>}
      <div className="podium-mine" data-wide={money(player.asset).length > 15}>
        <span>{en ? 'My result' : '내 결과'} {place(player.rank)}</span>
        <span>{outcomeLabel(player.outcome,en)}</span>
        <span>{money(player.asset)}{won}</span>
        <span className={direction(rate)}>{signedProfit(player.asset)}{won} ({rate})</span>
      </div>
    </div>
    {unsaved && <small role="status">{en ? 'Not saved locally' : '브라우저 저장 실패'}</small>}
    <nav>
      {!awarded ? <button className="podium-skip" onClick={() => finishAwards(true)}>
        ESC {en ? 'Skip' : '건너뛰기'}
      </button> : <>
        <button onClick={onExit}>{en ? 'Exit' : '나가기'}</button>
        {onReview && <button onClick={onReview}>{en ? 'Market recap' : '경제와 소문'}</button>}
      </>}
    </nav>
  </section>
}

function Cup() {
  return <svg className="podium-cup" viewBox="0 0 40 38" shapeRendering="crispEdges">
    <path fill="var(--shade)" fillRule="evenodd" d="M8 1h24v3h7v10h-2v3h-3v2h-5v2h-3v2h-3v5h4v2h3v7H10v-7h3v-2h4v-5h-3v-2h-3v-2H6v-2H3v-3H1V4h7zM4 7v6h2v2h3V7zm27 0v8h3v-2h2V7z"/>
    <path fill="currentColor" d="M8 2h23v12h-2v4h-3v2h-3v2h-5v-1h-4v-2h-2v-3h-2V6H3v7H1V4h7zm23 2h8v9h-2V6h-6zM18 22h3v6h5v2H14v-2h4zM10 31h20v5H10z"/>
    <path fill="var(--shade)" d="M8 4h24v2H8zm19 2h3v8h-2v3h-3v2h-3v-2h2v-3h2V9h1zM17 23h6v2h-6z"/>
    <path fill="#101932" d="M11 32h18v4H11z"/>
    <path fill="var(--shine)" d="M8 1h24v2H8zm4 5h4v8h-3v-3h-1zm2 8h2v2h-2zM1 4h6v1H1zm32 0h6v1h-6zM16 28h6v1h-6zm0 5h8v2h-8zM18 25h1v3h-1z"/>
  </svg>
}
