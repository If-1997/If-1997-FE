import { useRef, useState } from 'react'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import RoomChat from '../chat/RoomChat'
import { money } from '../../utils/format'
import type { Board, Table } from '../game/types'
import './TradingRoom.css'

type Props = {table:Table, seat:number, phase:Board['phase'], send:(text:string)=>boolean}

export default function TradingRoom({table,seat,phase,send}:Props) {
  const en = useMenuSettings(s => s.english)
  const [expanded, toggle] = useState(false)
  const control = useRef<HTMLButtonElement>(null)
  const {standings,participants,readySeats,messages,chatError,reconnecting} = table
  const pageSize = 4
  const pages = Math.ceil(participants.length / pageSize)
  const [selectedPage, setPage] = useState<number>()
  const mine = Math.max(0,participants.findIndex(p => p.seat === seat))
  const page = Math.min(selectedPage ?? Math.floor(mine / pageSize), Math.max(0,pages - 1))
  const last = messages.at(-1)
  function close() {
    toggle(false)
    control.current?.focus()
  }
  return <aside className="trading-room" aria-label={en ? 'Players and chat' : '참가자와 채팅'}
    onKeyDown={event => {
      if (event.key === 'Escape' && expanded && !event.nativeEvent.isComposing) {
        event.preventDefault()
        close()
      }
      event.stopPropagation()
    }}>
    {pages > 1 && <div className="trader-pages">
      <button aria-label={en ? 'Previous players' : '이전 참가자'} onClick={() => setPage((page+pages-1)%pages)}>◀</button>
      <span aria-live="polite">{page+1}/{pages}</span>
      <button aria-label={en ? 'Next players' : '다음 참가자'} onClick={() => setPage((page+1)%pages)}>▶</button>
    </div>}
    <ol className="traders">
      {participants.slice(page*pageSize, (page+1)*pageSize).map(p => {
        const ranking = standings?.rankings.find(row => row.seat === p.seat)
        const ready = readySeats.includes(p.seat)
        return <li key={p.seat} data-self={p.seat === seat} data-away={!p.connected}>
          <span className="trader-seat">{p.seat+1}P</span>
          <bdi title={p.nickname}>{p.nickname}</bdi>
          <span className="trader-state" data-ready={ready}>
            {!p.connected ? en ? 'Away' : '끊김' : phase === 'TRADING'
              ? ready ? en ? 'Ready' : '준비 완료' : en ? 'Trading' : '거래 중'
              : phase === 'NEWS' ? en ? 'News' : '뉴스' : en ? 'Watching' : '관전 중'}
          </span>
          <small>{ranking && standings
            ? (1996+standings.turn)+' · '+(en ? '#'+ranking.rank : ranking.rank+'위')+'  '+money(ranking.asset)+(en ? '' : '원')
            : en ? 'Awaiting first close' : '첫 결산 전'}</small>
        </li>
      })}
    </ol>
    <button ref={control} className="room-chat-open" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
      <span><svg width="22" height="18" viewBox="0 0 22 18" aria-hidden="true">
        <path fill="currentColor" fillRule="evenodd" d="M0 0H22V14H9L4 18V14H0ZM2 2V12H20V2ZM5 5H17V7H5ZM5 9H13V10H5Z"/>
      </svg>{en ? 'Chat' : '채팅'} {expanded ? '▼' : '▲'}</span>
      <small>{reconnecting ? en ? 'Reconnecting...' : '재접속 중...' : last ? last.nickname+'  '+last.text : en ? 'Open chat' : '대화하기'}</small>
    </button>
    {expanded && <section className="chat-window">
      <button onClick={close}>Esc&emsp;{en ? 'Close' : '닫기'}</button>
      <RoomChat messages={messages} seat={seat} error={chatError} send={send} focus />
    </section>}
  </aside>
}
