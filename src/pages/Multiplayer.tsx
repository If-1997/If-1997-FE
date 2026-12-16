import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { useNavigate } from 'react-router-dom'
import { moveSelection } from './menuKeys'
import RoomChat from './RoomChat'
import type { ChatLine, Participant } from './market/model'
import './Multiplayer.css'
import MenuHeader from './MenuHeader'
import { api, leaveLobby, RequestError, type Identity } from './market/soloApi'
import { roomEvents } from './market/roomEvents'
import { useMenuSettings } from './menuSettings'
import SoloMarket, { SoloStatus } from './market/SoloMarket'

type Lobby = {
  inviteCode: string, status: 'LOBBY' | 'PLAYING' | 'FINISHED', hostSeat: number,
  participants: Participant[]
}
type Preview = Pick<Lobby,'status'> & {hostNickname:string, playerCount:number, maxPlayers:number}
const validCode = /^[A-HJKMNP-Z2-9]{6}$/
type Props = {
  ref: Ref<{ back: () => void }>
  user: Identity | null | undefined
  invite: string
  onBack: () => void
  onAccess: (access:'host'|'join', code:string) => void
}
const errors: Record<string,[string,string]> = {
  LEAVE_FAILED:['퇴장 실패 · 다시 눌러 주세요.', 'Could not leave. Retry.'],
  GAME_START_FAILED:['시작 실패 · 다시 눌러 주세요.', 'Start failed. Retry.'],
  NOT_HOST:['방장만 시작할 수 있어요.', 'Only the host can start.'],
  NOT_IN_ROOM:['이미 나간 방입니다.', 'You left the room.'],
  INVALID_REQUEST:['초대 코드 6자리를 확인해 주세요.', 'Check the six-character code.'],
  ALREADY_IN_ROOM:['참여 중인 방이 있습니다.', 'Already in a room.'],
  GAME_ALREADY_STARTED:['이미 시작한 게임이에요.', 'Game already started.'],
  ROOM_NOT_FOUND:['방을 찾을 수 없어요.', 'Room not found.'],
  ROOM_FULL:['빈자리가 없어요.', 'Room full.'],
  NOT_ENOUGH_PLAYERS:['두 명부터 시작할 수 있어요.', 'At least two players required.'],
  UNAUTHENTICATED:['로그인 후 다시 입장해 주세요.', 'Sign in again.'],
  LOGIN_REQUIRED:['회원만 방을 만들 수 있어요.', 'Sign in to create a room.'],
}

async function mySeat(room:Lobby) {
  // 이미 참여한 방에 입장하면 서버는 새 자리를 만들지 않고 내 자리 번호를 반환한다.
  const {seat} = await api<{seat:number}>('rooms/by-code/'+room.inviteCode+'/join', {})
  return seat
}

export default function Multiplayer({ref, user, invite, onBack, onAccess}:Props) {
  const en = useMenuSettings(s => s.english)
  const navigate = useNavigate()
  const [input, setInput] = useState(invite)
  const [created, setCreated] = useState('')
  const [room, setRoom] = useState<Lobby & {seat:number}>()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, copy] = useState(false)
  const [preview, setPreview] = useState<{code:string, data?:Preview, problem?:string}>()
  const [messages, setMessages] = useState<ChatLine[]>([])
  const [chatError, setChatError] = useState<string>()
  const [retry,reconnect] = useState(0)
  const channel = useRef<ReturnType<typeof roomEvents> | null>(null)
  const leaving = useRef(false)
  const seatRequest = useRef<{roomId:string, result:Promise<number>} | null>(null)
  const roomId = created || (user?.mode === 'MULTI' ? user.roomId : null)
  const code = input.trim().toUpperCase()
  function error(err:unknown) {
    setProblem(err instanceof RequestError ? err.message : 'FAILED')
  }
  const info = preview?.code === code ? preview : undefined
  const denied = info?.data && (info.data.status !== 'LOBBY' ? 'GAME_ALREADY_STARTED'
    : info.data.playerCount >= info.data.maxPlayers ? 'ROOM_FULL' : '')
  const alert = problem || (!roomId && (denied || info?.problem))
  useEffect(() => {
    if (roomId || !validCode.test(code)) return
    let active = true
    const timer = window.setTimeout(() => {
      void api<Preview>('rooms/by-code/'+code).then(data => {
        if (active) setPreview({code,data})
      }).catch(err => {
        if (active) setPreview({code,problem:err instanceof RequestError ? err.message : 'FAILED'})
      })
    }, 200)
    return () => { active = false; window.clearTimeout(timer) }
  }, [code,roomId])

  useEffect(() => {
    if (!roomId) return
    let active = true
    let latest = 0
    let seat: number | undefined
    let reconnectTimer = 0
    async function load() {
      if (leaving.current) return
      const request = ++latest
      const data = await api<Lobby>('rooms/'+roomId)
      if (!active || leaving.current || request !== latest) return
      if (data.status === 'PLAYING') return navigate('/multi',{replace:true})
      if (seatRequest.current?.roomId !== roomId) {
        seatRequest.current = {roomId:roomId!, result:mySeat(data)}
      }
      const pending = seatRequest.current
      try {
        seat = await pending.result
      } catch (err) {
        if (seatRequest.current === pending) seatRequest.current = null
        throw err
      }
      if (!active || leaving.current || request !== latest) return
      setRoom({...data,seat})
      setProblem('')
    }
    function reload() {
      void load().catch(err => { if (active && !leaving.current) error(err) })
    }
    const stream = roomEvents(roomId, event => {
      if (!active || leaving.current) return
      if (event.type === 'GAME_STARTED') void navigate('/multi',{replace:true})
      else if (event.type === 'CHAT') {
        const line = event.payload as ChatLine
        setMessages(previous => [...previous,line].slice(-50))
        if (line.seat === seat) setChatError(undefined)
      } else if (event.type === 'ERROR') setChatError((event.payload as {code:string}).code)
      else if (event.type === 'ROOM_CLOSED') setProblem('ROOM_NOT_FOUND')
      else if (['PLAYER_JOINED','PLAYER_LEFT','HOST_CHANGED','PLAYER_CONNECTION'].includes(event.type)) reload()
    }, err => {
      if (!active) return
      error(err)
      if (!(err instanceof RequestError)) reconnectTimer = window.setTimeout(() => reconnect(n => n+1),2000)
    })
    channel.current = stream
    void stream.ready.then(() => { if (active) reload() }).catch(() => {})
    window.addEventListener('focus',reload)
    return () => {
      active = false
      window.clearTimeout(reconnectTimer)
      window.removeEventListener('focus',reload)
      channel.current = null
      stream.close()
    }
  }, [roomId,navigate,retry])

  async function back() {
    if (busy || leaving.current) return
    if (!roomId || !user) return onBack()
    leaving.current = true
    setBusy(true)
    setProblem('')
    try {
      // 자리 조회도 /join을 사용하므로 퇴장 뒤에 뒤늦게 재입장하지 않도록 먼저 끝낸다.
      await seatRequest.current?.result.catch(() => {})
      const current = await leaveLobby(user, roomId)
      if (current.mode === 'MULTI' && current.gameId) return navigate('/multi',{replace:true})
      onBack()
    } catch (err) {
      if (err instanceof RequestError && ['IDENTITY_CHANGED','UNAUTHENTICATED'].includes(err.message)) return onBack()
      leaving.current = false
      error(err)
      if (!room) reconnect(n => n+1)
    } finally {
      setBusy(false)
    }
  }
  useImperativeHandle(ref, () => ({back}))

  async function action(kind:'create'|'join'|'start') {
    if (busy || leaving.current) return
    if (kind === 'create' && user?.type !== 'USER') return onAccess('host','')
    if (kind === 'join') {
      if (!validCode.test(code)) return setProblem('INVALID_REQUEST')
      if (!user) return onAccess('join',code)
    }
    setBusy(true)
    setProblem('')
    try {
      if (kind === 'create' || kind === 'join') {
        const result = kind === 'create' ? await api<{roomId:string}>('rooms',{mode:'MULTI'})
          : await api<{roomId:string}>('rooms/by-code/'+code+'/join',{})
        setCreated(result.roomId)
        navigate('/enter?multi=1',{replace:true})
      } else {
        await api('rooms/'+roomId+'/start',{})
        navigate('/multi',{replace:true})
      }
    } catch (err) {
      error(err)
    } finally {
      setBusy(false)
    }
  }

  async function copyInvite(value:string) {
    try {
      await navigator.clipboard.writeText(value)
      copy(true)
      window.setTimeout(() => copy(false),1800)
    } catch { setProblem('FAILED') }
  }

  return <div className="title-screen__display">
    <section className="main-menu access" aria-labelledby="menu-heading" onKeyDown={event => {
      if (!(event.target instanceof HTMLInputElement && roomId)) moveSelection(event)
    }}>
      <MenuHeader>{roomId ? en ? 'Lobby' : '대기실' : en ? 'Multiplayer' : '함께 하기'}</MenuHeader>
      <div className={roomId && room ? "lobby-body" : "access-body"}>
        {user === undefined || (roomId && !room) ? <p>{en ? 'Connecting...' : '접속 중...'}</p>
          : roomId && room ? <>
            <div className="invite-bar">
              <button title={en ? 'Copy code' : '초대 코드 복사'} onClick={() => copyInvite(room.inviteCode)}>
                <span>{en ? 'Code' : '초대 코드'}</span> {room.inviteCode}
              </button>
              <button onClick={() => copyInvite(location.origin+'/join/'+room.inviteCode)}>
                {copied ? en ? 'Copied' : '복사 완료' : en ? 'Copy link' : '초대 링크 복사'}
              </button>
            </div>
            <div className="lobby-columns">
              <ol aria-label={en ? 'Players' : '참가자'}>
                {[0,1,2,3].map(number => {
                  const p = room.participants.find(player => player.seat === number)
                  return <li key={number} data-self={number === room.seat} data-open={!p}>
                    <span>{number+1}P</span>
                    <bdi title={p?.nickname}>{p?.guest && <small>{en ? 'Guest ' : '손님 '}</small>}{p?.nickname ?? (en ? 'Empty' : '빈자리')}</bdi>
                    <small>{p && (!p.connected ? en ? 'Away' : '끊김' : p.seat === room.hostSeat
                      ? en ? 'Host' : '방장' : p.seat === room.seat ? en ? 'Me' : '나' : en ? 'In' : '접속')}</small>
                  </li>
                })}
              </ol>
              <RoomChat messages={messages} seat={room.seat} error={chatError} send={text => !!channel.current?.chat(text)} />
            </div>
            {room.hostSeat === room.seat ? <button className="lobby-start" disabled={busy || room.participants.length < 2}
              onClick={() => action('start')}>{room.participants.length < 2 ? en ? 'Waiting for players' : '참가자 대기 중' :
                en ? 'Start game' : '게임 시작'} ({room.participants.length}/4)</button>
              : <p>{en ? 'Waiting for the host...' : '방장이 게임을 시작할 때까지 기다려 주세요.'}</p>}
          </> : user?.mode === 'SINGLE' ? <p>{en ? 'Finish your solo game first.' : '진행 중인 혼자 하기 게임을 먼저 끝내 주세요.'}</p> : <>
            <button className="access-option" disabled={busy} onClick={() => action('create')}>
              {en ? 'Create room' : '방 만들기'} {user?.type !== 'USER' && (en ? '· Members only' : '· 회원 전용')}
            </button>
            <form onSubmit={event => { event.preventDefault(); void action('join') }}>
              <label>{en ? 'Invite code' : '초대 코드'} <small>{en ? 'Guests welcome' : '손님도 참가 가능'}</small>
                <input autoFocus maxLength={6} autoComplete="off" spellCheck={false} value={input}
                  onChange={e => { setInput(e.target.value.toUpperCase()); setProblem('') }} />
              </label>
              {info?.data && <p className="invite-preview"><bdi>{info.data.hostNickname}</bdi>
                {en ? ' • Host' : ' 님의 방'} · {info.data.playerCount}/{info.data.maxPlayers}</p>}
              <button className="access-option" disabled={busy}>{en ? 'Join room' : '방 참가'}</button>
            </form>
          </>}
      </div>
      <div className="access-foot">
        <button disabled={busy} onClick={back}><kbd>ESC</kbd>{en ? 'Back' : '돌아가기'}</button>
        {alert && <span role="alert">{errors[alert]?.[en ? 1 : 0] ?? (en ? 'Connection failed.' : '연결을 확인해 주세요.')}</span>}
        {roomId && problem === 'FAILED' && <button onClick={() => reconnect(n => n+1)}>{en ? 'Retry' : '재접속'}</button>}
        {roomId && <button disabled={busy} onClick={back}>{en ? 'Leave' : '방 나가기'}</button>}
      </div>
    </section>
  </div>
}

export function MultiGame() {
  const navigate = useNavigate()
  const scale = useMenuSettings(s => s.scale)
  const [game,setGame] = useState<{user:Identity,seat:number}>()
  const [failed,fail] = useState(false)
  const exit = () => navigate('/enter',{replace:true})
  useEffect(() => {
    let active = true
    async function restore() {
      const user = await api<Identity>('me')
      if (!active) return
      if (user.mode === 'MULTI' && user.roomId && !user.gameId) return navigate('/enter?multi=1',{replace:true})
      if (!user.roomId || !user.gameId || user.mode !== 'MULTI') return navigate('/enter',{replace:true})
      const room = await api<Lobby>('rooms/'+user.roomId)
      if (!active) return
      const seat = await mySeat(room)
      if (active) setGame({user,seat})
    }
    void restore().catch(() => { if (active) fail(true) })
    return () => { active = false }
  },[navigate])
  if (!game) return <main className="solo-loading"><SoloStatus message={failed ? '게임 정보를 불러올 수 없습니다.' : '게임 정보를 확인하고 있습니다...'} onBack={exit} /></main>
  return <SoloMarket {...game} scale={scale} onBack={exit} onReplay={exit} />
}
