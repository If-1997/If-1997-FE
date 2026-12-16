import { useEffect, useRef, useState } from 'react'
import type { ChatLine } from './market/model'
import { useMenuSettings } from './menuSettings'
import './RoomChat.css'

type Props = {
  messages: ChatLine[]
  seat: number
  error?: string
  send: (text:string) => boolean
  focus?: boolean
}

export default function RoomChat({messages,seat,error,send,focus}:Props) {
  const en = useMenuSettings(s => s.english)
  const [draft, setDraft] = useState('')
  const [offline, setOffline] = useState(false)
  const log = useRef<HTMLOListElement>(null)
  const follow = useRef(true)
  useEffect(() => {
    const list = log.current
    if (list && follow.current) list.scrollTop = list.scrollHeight
  }, [messages])
  const warning = error === 'CHAT_RATE_LIMITED'
    ? en ? 'Two messages per second.' : '채팅은 1초에 두 번까지 가능해요.'
    : error || offline ? en ? 'Unable to send.' : '채팅을 보낼 수 없어요.' : ''
  return <section className="room-chat" aria-label={en ? 'Room chat' : '채팅'}>
    <ol ref={log} role="log" onScroll={({currentTarget:l}) => {
      follow.current = l.scrollHeight - l.scrollTop - l.clientHeight < 16
    }}>
      {!messages.length && <li className="chat-empty">{en ? 'Say hello to the room.' : '참가자에게 인사를 건네 보세요.'}</li>}
      {messages.map((line,i) => <li key={line.sentAt+'-'+i} data-self={seat === line.seat}>
        <bdi>{line.nickname}</bdi> {line.text}
      </li>)}
    </ol>
    <form onSubmit={event => {
      event.preventDefault()
      if (!draft.trim()) return
      if (!send(draft)) return setOffline(true)
      follow.current = true
      setOffline(false)
      setDraft('')
    }}>
      <input autoFocus={focus} aria-label={en ? 'Message' : '채팅 입력'} autoComplete="off"
        placeholder={en ? 'Message...' : '채팅 입력...'} value={draft}
        onChange={event => setDraft(Array.from(event.target.value).slice(0,200).join(''))}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) event.stopPropagation()
          if (event.key === 'Enter' && event.repeat) event.preventDefault()
        }} />
      <button disabled={!draft.trim()}>{en ? 'Send' : '전송'}</button>
    </form>
    {warning && <small role="alert">{warning}</small>}
  </section>
}
