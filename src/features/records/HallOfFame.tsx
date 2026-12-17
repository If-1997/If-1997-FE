import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { useMenuSound } from '../../hooks/useMenuSound'
import { money } from '../../utils/format'
import { observeMarketScale } from '../market/marketScale'
import { formatRate } from './results'
import { achievedDate, getHall, moveMonth, type Hall, type Period } from './soloRanks'
import { Laurel, RankingStage, Spark, Trophy } from './RankingStage'
import './HallOfFame.css'

type Props = {onBack:()=>void, resultMonth?:string}

export function HallMenu({onBack}:Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const panel = dialog.current!
    const stopScaling = observeMarketScale(panel.closest<HTMLElement>('.stage')!, panel)
    panel.showModal()
    return () => {
      stopScaling()
      panel.close()
    }
  }, [])
  return <dialog ref={dialog} className="rank-dialog" aria-labelledby="hall-title"
    onCancel={e => {e.preventDefault(); onBack()}}>
    <RankingStage><HallOfFame onBack={onBack} /></RankingStage>
  </dialog>
}

const periods = ['MONTH','YEAR','ALL'] as const
const pageSize = 10

export function HallOfFame({onBack, resultMonth}:Props) {
  const en = useMenuSettings(s => s.english)
  const sound = useMenuSound()
  const [query, change] = useState<{period:Period, month?:string}>({period:'MONTH'})
  const [data, setData] = useState<Hall|null>()
  const [page, setPage] = useState(0)
  const {period} = query
  const pages = Math.max(1, Math.ceil((data?.entries.length ?? 0)/pageSize))
  const mine = data?.mine
  const won = en ? ' KRW' : '원'
  const month = data?.month ?? query.month
  const [year, m] = month?.split('-') ?? []
  const next = month && moveMonth(period, month, 1)

  useEffect(() => {
    let active = true
    // 저장이 끝나면 현재 선택한 기간을 다시 읽고 페이지와 포커스는 유지한다.
    const requestedMonth = query.month ?? (query.period === 'MONTH' ? resultMonth : undefined)
    getHall(query.period, requestedMonth).then(result => {
      if (active) setData(result)
    }).catch(() => { if (active) setData(null) })
    return () => { active = false }
  }, [query, resultMonth])

  function select(period:Period, month?:string) {
    sound()
    setPage(0)
    setData(undefined)
    change({period,month})
  }

  function turn(delta:number) {
    if (page + delta < 0 || page + delta >= pages) return
    sound()
    setPage(page + delta)
  }

  const arrow = (back:boolean, date:boolean) => {
    const label = date ? period === 'MONTH' ? en ? 'month' : '달' : en ? 'year' : '연도' : en ? 'page' : '페이지'
    return <button aria-label={(back ? en ? 'Previous ' : '이전 ' : en ? 'Next ' : '다음 ') + label}
      disabled={date ? !data || (back ? year === '0001' : !next || next > data.currentMonth)
        : back ? page === 0 : page + 1 === pages}
      onClick={() => date && month ? select(period, moveMonth(period,month,back ? -1 : 1)) : turn(back ? -1 : 1)}>
      <i className={back ? 'rank-arrow prev' : 'rank-arrow'} />
    </button>
  }

  return <section className="hall" onKeyDown={e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    turn(e.key === 'ArrowLeft' ? -1 : 1)
  }}>
    <div className="hall-mode">{en ? 'Solo' : '혼자 하기'} · TOP 50</div>
    <h2 id="hall-title"><Spark /><Trophy />{en ? 'Hall of Fame' : '명예의 전당'}<Spark /></h2>
    <div className="hall-panel">
      <div className="hall-controls">
        <div className="hall-tabs">{periods.map((p,i) =>
          <button key={p} autoFocus={i === 0} aria-pressed={period === p}
            onClick={() => {if (p !== period) select(p)}}>
            {(en ? ['Monthly','Yearly','All time'] : ['월간','연간','역대'])[i]}
          </button>)}</div>
        {period !== 'ALL' && <div className="hall-date">
          {arrow(true,true)}
          {month && (period === 'YEAR' ? year + (en ? '' : '년') : en ? month : year + '년 ' + Number(m) + '월')}
          {arrow(false,true)}
        </div>}
      </div>
      <div className="hall-list" aria-live="polite" aria-busy={data === undefined}>
        <table>
          <thead><tr>{(en ? ['Rank','Nickname','Final assets','Return','Date'] :
            ['순위','닉네임','최종 자산','수익률','달성일']).map(label => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{data?.entries.slice(page*pageSize,(page+1)*pageSize).map(row =>
            <tr key={row.rank} data-rank={row.rank} data-self={mine?.rank === row.rank}>
              <td>{row.rank <= 3 && <Laurel />}{row.rank}{row.rank <= 3 && <Laurel />}</td>
              <td><bdi title={row.nickname}>{row.nickname}</bdi></td>
              <td>{money(row.bestAsset)}{won}</td>
              <td className={row.returnRate < 0 ? 'loss' : 'gain'}>{formatRate(row.returnRate)}</td>
              <td>{achievedDate(row.achievedAt, period === 'ALL')}</td>
            </tr>)}</tbody>
        </table>
        {!data?.entries.length && <div className="hall-empty">
          {data === undefined ? en ? 'Loading...' : '순위 조회 중...'
            : data === null ? <button onClick={() => select(period,month)}>{en ? 'Could not load. Retry' : '순위 조회 실패 · 다시 시도'}</button>
            : en ? 'No records for this period.' : '이 기간에 완료한 기록이 없습니다.'}
        </div>}
      </div>
      <div className="hall-mine">
        <span><i className="rank-arrow" />{en ? 'Me' : '내 순위'}</span>
        {data && (mine ? <>
          <span>{money(mine.rank)}{!en && '위'} / {money(data.participants)}{!en && '명'}</span>
          <bdi title={mine.nickname}>{mine.nickname}</bdi>
          <span>{money(mine.bestAsset)}{won}</span>
          <span className={mine.returnRate < 0 ? 'loss' : 'gain'}>{formatRate(mine.returnRate)}</span>
          <span>{en ? 'Top ' : '상위 '}{data.topPercent?.toFixed(1)}%</span>
        </> : data.member ? en ? 'No solo record this period.' : '이 기간의 혼자 하기 기록이 없습니다.'
          : en ? 'Sign in before playing to enter the rankings.' : '로그인 후 혼자 하기를 완료하면 순위에 등록됩니다.')}
      </div>
    </div>
    <div className="hall-foot">
      <button onClick={onBack}><kbd>ESC</kbd>{en ? 'Back' : '돌아가기'}</button>
      <div>{arrow(true,false)}{page+1} / {pages}{arrow(false,false)}</div>
    </div>
  </section>
}
