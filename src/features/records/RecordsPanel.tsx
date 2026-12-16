import { useEffect, useState } from 'react'
import MenuHeader from '../../components/MenuHeader'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { useMenuSound } from '../../hooks/useMenuSound'
import { RequestError } from '../../api/client'
import { getIdentity } from '../auth/authApi'
import { formatRate, guestStats, memberStats, outcomeLabel, pageSize, signedProfit, type Mode } from './results'
import { assetReturn, direction, money } from '../../utils/format'
import './RecordsPanel.css'

async function loadHistory(mode: Mode, page: number) {
  const user = await getIdentity()
  if (user.type === 'GUEST') {
    const stats = guestStats(user, mode)
    const start = page * pageSize
    return {user, ...stats, averageReturn:null, winRate:null, totalPages:Math.ceil(stats.recent.length / pageSize),
      rows: stats.recent.slice(start, start + pageSize).map((r,i) => ({
        id:r.gameId, date:String(start+i+1).padStart(2,'0'), amount:r.asset, profit:signedProfit(r.asset),
        rate:assetReturn(r.asset), rank:r.rank, outcome:r.outcome,
      }))}
  }
  const stats = await memberStats(mode,page)
  return {user, ...stats, rows:stats.records.map(r => ({
    id:r.gameId, date:new Intl.DateTimeFormat('sv-SE',{year:'2-digit',month:'2-digit',day:'2-digit'}).format(r.finishedAt),
    amount:r.finalAsset, profit:(r.profit > 0 ? '+' : '') + money(r.profit),
    rate:formatRate(r.returnRate), rank:r.rank, outcome:r.outcome,
  }))}
}
type History = Awaited<ReturnType<typeof loadHistory>> | 'login' | 'failed'

export default function RecordsPanel({ onBack, onLogin }: { onBack: () => void, onLogin: () => void }) {
  const en = useMenuSettings(s => s.english)
  const sound = useMenuSound()
  const [mode, setMode] = useState<Mode>('SINGLE')
  const [history, setHistory] = useState<History>()
  const [page, setPage] = useState(0)
  const [attempt, retry] = useState(0)
  const solo = mode === 'SINGLE'
  const stats = typeof history === 'object' ? history : undefined
  const pages = stats?.totalPages ?? 0
  const member = stats?.user.type === 'USER'
  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (active) void loadHistory(mode, page).then(data => { if (active) setHistory(data) }, err => {
        if (active) setHistory(err instanceof RequestError && ['UNAUTHENTICATED','LOGIN_REQUIRED'].includes(err.message)
          ? 'login' : 'failed')
      })
    })
    return () => { active = false }
  }, [mode, page, attempt])

  // 다른 탭에서 로그아웃하거나 계정이 바뀌면 이전 사람의 기록을 남겨 두지 않는다.
  useEffect(() => {
    function refresh() {
      setHistory(undefined)
      setPage(0)
      retry(n => n + 1)
    }
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [])

  function move(next: number, nextMode = mode) {
    if (next === page && nextMode === mode) return
    sound()
    setHistory(undefined)
    setPage(next)
    setMode(nextMode)
  }

  return <div className="title-screen__display">
    <section className="main-menu records" aria-labelledby="menu-heading" onKeyDown={event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('.records-tabs button')
        buttons[solo ? 1 : 0].focus()
        move(0, solo ? 'MULTI' : 'SINGLE')
      }
      if (event.key === 'PageUp' && page > 0) move(page-1)
      if (event.key === 'PageDown' && page+1 < pages) move(page+1)
    }}>
      <MenuHeader>{en ? 'My records' : '내 기록'}</MenuHeader>
      <div className="records-tabs">
        {(['SINGLE', 'MULTI'] as const).map((value, i) => <button key={value} autoFocus={!i}
          aria-pressed={value === mode} data-active={value === mode} onClick={() => move(0,value)}>
          {(en ? ['Solo', 'Multiplayer'] : ['혼자 하기', '함께 하기'])[i]}</button>)}
      </div>
      <div className="records-body" aria-live="polite">
        {!history ? <p>{en ? 'Loading...' : '기록 조회 중...'}</p>
          : history === 'login' ? <p>{en ? 'Sign in to see your history.' : '로그인하면 전체 기록을 볼 수 있어요.'}
            <button onClick={onLogin}>{en ? 'Sign in' : '로그인'} ▶</button></p>
          : history === 'failed' ? <p>{en ? 'Records unavailable.' : '기록을 불러오지 못했어요.'}
            <button onClick={() => { setHistory(undefined); retry(n => n+1) }}>{en ? 'Retry' : '다시 조회'}</button></p>
          : !stats?.plays ? <p>{en ? 'No completed games yet.' : '아직 완료한 게임이 없어요.'}
            <small>{en ? 'Finish 10 turns to see your results.' : '10턴을 마치면 여기에 결과가 표시됩니다.'}</small></p>
          : <>
            <div className="records-stats">
              <span>{en ? 'Played' : '플레이'} <b>{money(stats.plays)}{en ? '' : '판'}</b></span>
              <span>{en ? 'Best' : '최고'} <b>{stats.bestAsset === null ? '–' : money(stats.bestAsset) + (en ? '' : '원')}</b></span>
              {member && <span>{en ? 'Avg' : '평균'} <b>{formatRate(stats.averageReturn)}</b></span>}
              {!solo && <span>{en ? 'Wins' : '1등'} <b>{stats.wins}{en ? '' : '회'} {member && '(' + stats.winRate?.toFixed(2) + '%)'}</b></span>}
            </div>
            <div className="records-row records-labels">
              <span>{member ? en ? 'Date' : '종료일' : en ? 'No.' : '최근 순'}</span>
              <span>{en ? 'Assets (KRW)' : '총자산(원)'}</span><span>{en ? 'Profit' : '손익(원)'}</span>
              <span>{en ? 'Return' : '수익률'}</span><span>{en ? 'Result' : '결과'}{!solo && (en ? '/Rank' : '/순위')}</span>
            </div>
            {stats.rows.map(row => <div key={row.id} className="records-row">
              <span>{row.date}</span><span>{money(row.amount)}</span>
              <span className={direction(row.profit)}>{row.profit}</span>
              <span className={direction(row.rate)}>{row.rate}</span>
              <span>{row.outcome ? outcomeLabel(row.outcome,en) : '–'}{!solo && ' / ' + row.rank + (en ? '' : '위')}</span>
            </div>)}
          </>}
      </div>
      <div className="records-foot">
        <button onClick={onBack}><kbd>ESC</kbd>{en ? 'Back' : '돌아가기'}</button>
        {stats && <span><bdi>{stats.user.nickname}</bdi>
          {!member && (en ? ' · Browser · Last 10' : ' · 이 브라우저 최근 10판')}</span>}
        {pages > 1 && <div>
          <button aria-label={en ? 'Previous' : '이전'} disabled={!page} onClick={() => move(page-1)}>◀</button>
          {page + 1}/{pages}
          <button aria-label={en ? 'Next' : '다음'} disabled={page+1 >= pages} onClick={() => move(page+1)}>▶</button>
        </div>}
      </div>
    </section>
  </div>
}
