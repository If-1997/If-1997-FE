import { useEffect, useState } from 'react'
import { demo, demoGuest } from './market/demo'
import MenuHeader from './MenuHeader'
import { useMenuSettings } from './menuSettings'
import { useMenuSound } from './useMenuSound'
import { api, RequestError, type Identity } from './market/soloApi'
import { guestStats, outcomeLabel, validateStats, type Mode, type Stats } from './market/results'
import { assetReturn, direction, money } from './market/model'
import './RecordsPanel.css'

type History = { user: Identity, stats: Stats } | 'empty' | 'failed'

async function loadHistory(mode: Mode): Promise<History> {
  try {
    const user = demo ? demoGuest : await api<Identity>('me')
    const stats = user.type === 'GUEST' ? guestStats(user, mode) : validateStats(await api<Stats>('me/stats?mode=' + mode))
    return { user, stats }
  } catch (error) {
    return error instanceof RequestError && error.message === 'UNAUTHENTICATED' ? 'empty' : 'failed'
  }
}

export default function RecordsPanel({ onBack }: { onBack: () => void }) {
  const english = useMenuSettings(s => s.english)
  const sound = useMenuSound()
  const [mode, setMode] = useState<Mode>('SINGLE')
  const [history, setHistory] = useState<History>()
  const [page, setPage] = useState(0)
  const [attempt, retry] = useState(0)
  const solo = mode === 'SINGLE'
  const stats = typeof history === 'object' ? history.stats : undefined
  const pages = Math.ceil((stats?.recent.length ?? 0) / 3)
  const won = english ? ' KRW' : '원'

  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (active) void loadHistory(mode).then(data => { if (active) setHistory(data) })
    })
    return () => { active = false }
  }, [mode, attempt])

  return <div className="title-screen__display">
    <section className="main-menu records" aria-labelledby="menu-heading" onKeyDown={event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('.records-tabs button')
        const button = buttons[solo ? 1 : 0]
        button.focus()
        button.click()
      }
    }}>
      <MenuHeader>{english ? 'My records' : '내 기록'}</MenuHeader>
      <div className="records-tabs">
        {(['SINGLE', 'MULTI'] as const).map((value, i) => <button key={value} autoFocus={!i}
          aria-pressed={value === mode} data-active={value === mode} onClick={() => {
            if (value === mode) return
            sound()
            setHistory(undefined)
            setPage(0)
            setMode(value)
          }}>{(english ? ['Solo', 'Multiplayer'] : ['혼자 하기', '함께 하기'])[i]}</button>)}
      </div>
      <div className="records-body" aria-live="polite">
        {!history ? <p>{english ? 'Loading...' : '기록 조회 중...'}</p>
          : history === 'failed' ? <p>{english ? 'Records unavailable.' : '기록을 불러오지 못했어요.'}
            <button onClick={() => { setHistory(undefined); retry(n => n + 1) }}>{english ? 'Retry' : '다시 조회'}</button></p>
          : !stats?.plays ? <p>{english ? 'No completed games yet.' : '아직 완료한 게임이 없어요.'}
            <small>{english ? 'Finish 10 turns to see your results.' : '10턴을 마치면 여기에 결과가 표시됩니다.'}</small></p>
          : <>
            <div className="records-stats">
              <span>{english ? 'Played' : '플레이'} <b>{money(stats.plays)}{english ? '' : '판'}</b></span>
              {!solo && <span>{english ? 'Wins' : '1등'} <b>{money(stats.wins)}{english ? '' : '회'}</b></span>}
              <span>{english ? 'Best' : '최고 자산'} <b>{stats.bestAsset === null ? '–' : money(stats.bestAsset) + won}</b></span>
            </div>
            <div className="records-row records-labels">
              <span>{english ? 'Recent' : '최근 순'}</span><span>{english ? 'Assets' : '최종 자산'}</span>
              <span>{english ? 'Return' : '수익률'}</span><span>{solo ? english ? 'Result' : '결과' : english ? 'Rank' : '순위'}</span>
            </div>
            {stats.recent.slice(3 * page, 3 * page + 3).map((record, i) => {
              const rate = assetReturn(record.asset)
              return <div key={record.gameId ?? i} className="records-row">
                <span>{String(3 * page + i + 1).padStart(2, '0')}</span>
                <span>{money(record.asset)}{won}</span>
                <span className={direction(rate)}>{rate}</span>
                <span>{solo ? record.outcome ? outcomeLabel(record.outcome, english) : '–' : record.rank + (english ? '' : '위')}</span>
              </div>
            })}
          </>}
      </div>
      <div className="records-foot">
        <button onClick={onBack}><kbd>ESC</kbd>{english ? 'Back' : '돌아가기'}</button>
        {typeof history === 'object' && <span><bdi>{demo ? (english ? 'Demo' : '체험판') : history.user.nickname}</bdi>
          {history.user.type === 'GUEST' && (english ? ' · Browser' : ' · 이 브라우저')}</span>}
        {pages > 1 && <div>
          <button aria-label={english ? 'Previous' : '이전'} disabled={!page} onClick={() => setPage(page - 1)}>◀</button>
          {page + 1}/{pages}
          <button aria-label={english ? 'Next' : '다음'} disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>▶</button>
        </div>}
      </div>
    </section>
  </div>
}
