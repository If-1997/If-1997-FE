import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { useNavigate } from 'react-router-dom'
import { moveSelection } from '../../utils/menuKeys'
import CapacityPicker from './CapacityPicker'
import RoomChat from '../chat/RoomChat'
import type { ChatLine } from '../game/types'
import MenuHeader from '../../components/MenuHeader'
import { RequestError } from '../../api/client'
import type { Identity } from '../auth/authApi'
import {
  canStart, createRoom, getRoom, joinRoom, leaveLobby, lobbySeats, mySeat, previewRoom,
  setCapacity, setLobbyReady, startGame, type Lobby, type Preview,
} from './roomApi'
import { roomEvents } from '../../api/websocket'
import { useMenuSettings } from '../../hooks/useMenuSettings'

const validCode = /^[A-HJKMNP-Z2-9]{6}$/
type Props = {
  ref: Ref<{ back: (source:'outside'|'back') => void }>
  user: Identity | null | undefined
  invite: string
  onBack: () => void
  onAccess: (access:'host'|'join', code:string) => void
}
const errors: Record<string,[string,string]> = {
  LEAVE_FAILED:['퇴장 실패 · 다시 눌러 주세요.', 'Could not leave. Retry.'],
  GAME_START_FAILED:['시작 실패 · 다시 눌러 주세요.', 'Start failed. Retry.'],
  NOT_HOST:['방장만 할 수 있어요.', 'Host only.'],
  INVALID_CAPACITY:['현재 인원 이상의 정원을 선택해 주세요.', 'Check the room capacity.'],
  PLAYERS_NOT_READY:['모두 접속하고 준비해 주세요.', 'Everyone must be online and ready.'],
  NOT_IN_ROOM:['이미 나간 방입니다.', 'You left the room.'],
  INVALID_REQUEST:['초대 코드 6자리를 확인해 주세요.', 'Check the six-character code.'],
  ALREADY_IN_ROOM:['참여 중인 방이 있습니다.', 'Already in a room.'],
  GAME_ALREADY_STARTED:['이미 시작한 게임이에요.', 'Game already started.'],
  ROOM_NOT_FOUND:['종료됐거나 존재하지 않는 방입니다.', 'Room closed or not found.'],
  ROOM_FULL:['빈자리가 없어요.', 'Room full.'],
  NOT_ENOUGH_PLAYERS:['두 명부터 시작할 수 있어요.', 'At least two players required.'],
  UNAUTHENTICATED:['로그인 후 다시 입장해 주세요.', 'Sign in again.'],
  LOGIN_REQUIRED:['회원만 방을 만들 수 있어요.', 'Sign in to create a room.'],
}

export default function LobbyPanel({ref, user, invite, onBack, onAccess}:Props) {
  const en = useMenuSettings(s => s.english)
  const navigate = useNavigate()
  const [input, setInput] = useState(invite)
  const [capacity, chooseCapacity] = useState<number>()
  const refresh = useRef<() => Promise<void>>(undefined)
  const [created, setCreated] = useState('')
  const [room, setRoom] = useState<Lobby & {seat:number}>()
  const [problem, setProblem] = useState('')
  const [synced, setSynced] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, copy] = useState(false)
  const [preview, setPreview] = useState<{code:string, data?:Preview, problem?:string}>()
  const [messages, setMessages] = useState<ChatLine[]>([])
  const [chatError, setChatError] = useState<string>()
  const [retry,reconnect] = useState(0)
  const channel = useRef<ReturnType<typeof roomEvents> | null>(null)
  const leaving = useRef(false)
  const exitDialog = useRef<HTMLDialogElement>(null)
  const seatRequest = useRef<{roomId:string, result:Promise<number>} | null>(null)
  const roomId = created || (user?.mode === 'MULTI' ? user.roomId : null)
  const me = room?.participants.find(p => p.seat === room.seat)
  const host = room && room.hostSeat === room.seat
  const resumingGame = !created && !!user?.gameId
  const code = input.trim().toUpperCase()
  function error(err:unknown) {
    setProblem(err instanceof RequestError ? err.message : 'FAILED')
  }
  const info = preview?.code === code ? preview : undefined
  const expired = info?.problem === 'ROOM_NOT_FOUND'
  const denied = info?.data && (info.data.status !== 'LOBBY' ? 'GAME_ALREADY_STARTED'
    : info.data.playerCount >= info.data.maxPlayers ? 'ROOM_FULL' : '')
  const alert = problem || (!roomId && (denied || info?.problem))
  useEffect(() => {
    if (roomId || !validCode.test(code)) return
    let active = true
    const timer = window.setTimeout(() => {
      void previewRoom(code).then(data => {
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
    let connected = false
    let latest = 0
    let seat: number | undefined
    let reconnectTimer = 0
    function expiredRoom() {
      active = false
      connected = false
      latest++
      setRoom(undefined)
      setSynced(false)
      setProblem('ROOM_NOT_FOUND')
      stream.close()
    }
    const load = async () => {
      if (!connected || leaving.current) return
      const request = ++latest
      const data = await getRoom(roomId)
      if (!active || leaving.current || request !== latest) return
      // 참가 직후 구독이 완료되기 전에 시작한 방도 최초 연출을 보여 준다.
      if (data.status === 'PLAYING') return navigate('/multi', {
        replace:true, state:resumingGame ? null : {startedRoom:roomId},
      })
      if (seatRequest.current?.roomId !== roomId) {
        seatRequest.current = {roomId, result:mySeat(data)}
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
      setSynced(true)
      setProblem('')
    }
    refresh.current = load
    function reload() {
      void load().catch(err => {
        if (!active || leaving.current) return
        if (err instanceof RequestError && err.message === 'ROOM_NOT_FOUND') return expiredRoom()
        error(err)
      })
    }
    const stream = roomEvents(roomId, event => {
      if (!active || leaving.current) return
      if (event.type === 'GAME_STARTED') void navigate('/multi',{replace:true, state:{startedRoom:roomId}})
      else if (event.type === 'CHAT') {
        const line = event.payload as ChatLine
        setMessages(previous => [...previous,line].slice(-50))
        if (line.seat === seat) setChatError(undefined)
      } else if (event.type === 'ERROR') setChatError((event.payload as {code:string}).code)
      else if (event.type === 'ROOM_CLOSED') expiredRoom()
      else if (['PLAYER_JOINED','PLAYER_LEFT','HOST_CHANGED','PLAYER_CONNECTION','LOBBY_CHANGED'].includes(event.type)) reload()
    }, err => {
      if (!active) return
      connected = false
      latest++
      setSynced(false)
      error(err)
      // 참가 직후 게임이 끝나면 새 실시간 연결부터 거절될 수 있다.
      void getRoom(roomId).catch(reason => {
        if (active && !leaving.current && reason instanceof RequestError && reason.message === 'ROOM_NOT_FOUND') expiredRoom()
      })
      if (!(err instanceof RequestError)) reconnectTimer = window.setTimeout(() => {
        if (active) reconnect(n => n+1)
      },2000)
    })
    channel.current = stream
    void stream.ready.then(() => {
      if (!active) return
      connected = true
      reload()
    }).catch(() => {})
    window.addEventListener('focus',reload)
    return () => {
      active = false
      window.clearTimeout(reconnectTimer)
      window.removeEventListener('focus',reload)
      refresh.current = undefined
      channel.current = null
      stream.close()
    }
  }, [roomId,navigate,retry,resumingGame])

  function back(source:'outside'|'back') {
    if (busy || leaving.current) return
    if (!roomId || !user || problem === 'ROOM_NOT_FOUND') return onBack()
    if (source === 'back') exitDialog.current?.showModal()
  }

  async function leave() {
    exitDialog.current?.close()
    if (busy || leaving.current) return
    if (!roomId || !user || problem === 'ROOM_NOT_FOUND') return onBack()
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

  async function updateLobby(nextCapacity?:number) {
    if (!synced || busy || leaving.current || !roomId || !me) return
    setBusy(true)
    setProblem('')
    try {
      if (nextCapacity !== undefined) await setCapacity(roomId, nextCapacity)
      else if (me.readyRequestId) await setLobbyReady(roomId, me.readyRequestId, !me.ready)
      await refresh.current?.()
    } catch (err) {
      await refresh.current?.().catch(() => {})
      if (err instanceof RequestError && err.message === 'INVALID_REQUEST' && nextCapacity !== undefined) {
        setProblem('INVALID_CAPACITY')
      } else error(err)
    } finally {
      setBusy(false)
    }
  }

  async function action(kind:'create'|'join'|'start') {
    if (busy || leaving.current) return
    if (kind === 'create' && user?.type !== 'USER') return onAccess('host','')
    if (kind === 'join') {
      if (expired) return setProblem('ROOM_NOT_FOUND')
      if (!validCode.test(code)) return setProblem('INVALID_REQUEST')
      if (!user) return onAccess('join',code)
    }
    setBusy(true)
    setProblem('')
    try {
      if (kind === 'create' || kind === 'join') {
        let result
        if (kind === 'create') {
          if (!capacity) return
          result = await createRoom('MULTI', capacity)
        } else result = await joinRoom(code)
        setCreated(result.roomId)
        navigate('/enter?multi=1',{replace:true})
      } else {
        if (!roomId) return setProblem('NOT_IN_ROOM')
        if (!synced || !room || !canStart(room,room.seat)) return
        await startGame(roomId)
        navigate('/multi',{replace:true, state:{startedRoom:roomId}})
      }
    } catch (err) {
      if (kind === 'start') await refresh.current?.().catch(() => {})
      if (kind === 'join' && err instanceof RequestError && err.message === 'ROOM_NOT_FOUND') {
        setPreview({code, problem:err.message})
      }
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
      if (event.target instanceof Element && event.target.closest('dialog')) return
      if (event.target instanceof HTMLInputElement && roomId) return
      moveSelection(event)
    }}>
      <MenuHeader>{roomId ? en ? 'Lobby' : '대기실' : en ? 'Multiplayer' : '함께 하기'}</MenuHeader>
      <div className={roomId && room ? "lobby-body" : "access-body"}>
        {user === undefined || (roomId && !room) ? <p>{!alert && (en ? 'Connecting...' : '접속 중...')}</p>
          : roomId && room ? <>
            <div className="invite-bar">
              <button title={en ? 'Copy code' : '초대 코드 복사'} onClick={() => copyInvite(room.inviteCode)}>
                <span>{en ? 'Code' : '초대 코드'}</span> {room.inviteCode}
              </button>
              <div className="lobby-size">
                {en ? 'Players' : '인원'} {room.participants.length} /
                {host ? <CapacityPicker value={room.maxPlayers} players={room.participants.length}
                  disabled={!synced || busy} onChange={n => void updateLobby(n)} /> : room.maxPlayers}
              </div>
              <button onClick={() => copyInvite(location.origin+'/join/'+room.inviteCode)}>
                {copied ? en ? 'Copied' : '복사 완료' : en ? 'Copy link' : '초대 링크 복사'}
              </button>
            </div>
            <div className="lobby-columns">
              <ol data-dense={room.maxPlayers > 7} aria-label={en ? 'Players' : '참가자'}>
                {lobbySeats(room).map(number => {
                  const p = room.participants.find(player => player.seat === number)
                  const suffix = p?.nickname.match(/#(?:[2-9]|10)$/)?.[0]
                  return <li key={number} data-self={number === room.seat} data-open={!p}>
                    <span>{number+1}P</span>
                    <bdi title={p?.nickname}>
                      {p && (p.seat === room.hostSeat ? <small>{en ? 'Host ' : '방장 '}</small>
                        : p.guest && <small>{en ? 'Guest ' : '손님 '}</small>)}
                      <span>{suffix ? p?.nickname.slice(0,-suffix.length) : p?.nickname ?? (en ? 'Empty' : '빈자리')}</span>{suffix}
                    </bdi>
                    <small data-ready={p?.ready && p.connected}>{p && (!p.connected ? en ? 'Away' : '끊김'
                      : p.ready ? en ? 'Ready' : '준비 완료' : en ? 'Waiting' : '대기 중')}</small>
                  </li>
                })}
              </ol>
              <RoomChat messages={messages} seat={room.seat} error={chatError} send={text => !!channel.current?.chat(text)} />
            </div>
            <div className="lobby-actions">
              <span aria-live="polite">{en ? 'Ready' : '준비'} {room.participants.filter(p => p.ready && p.connected).length}/{room.participants.length}</span>
              <button disabled={!synced || busy || !me?.connected || !me.readyRequestId} aria-pressed={!!me?.ready} onClick={() => updateLobby()}>
                {me?.ready ? en ? 'Cancel ready' : '준비 취소' : en ? 'Ready' : '준비 완료'}
              </button>
              {host ? <button className="lobby-start" disabled={!synced || busy || !canStart(room,room.seat)}
                onClick={() => action('start')}>{room.participants.length < 2 ? en ? 'Waiting for players' : '참가자 대기 중'
                  : en ? 'Start game' : '게임 시작'}</button>
                : <span>{en ? 'Host starts the game' : '방장이 시작합니다'}</span>}
            </div>
          </> : user?.mode === 'SINGLE' ? <p>{en ? 'Finish your solo game first.' : '진행 중인 혼자 하기 게임을 먼저 끝내 주세요.'}</p> : <>
            <div className="lobby-create">
              <div className="lobby-size">{en ? 'Capacity' : '방 정원'}
                <CapacityPicker value={capacity} disabled={busy} onChange={chooseCapacity} />
              </div>
              <button className="access-option" disabled={busy || !capacity} onClick={() => action('create')}>
                {en ? 'Create room' : '방 만들기'} {user?.type !== 'USER' && (en ? '· Members only' : '· 회원 전용')}
              </button>
            </div>
            <form onSubmit={event => { event.preventDefault(); void action('join') }}>
              <label>{en ? 'Invite code' : '초대 코드'} <small>{en ? 'Guests welcome' : '손님도 참가 가능'}</small>
                <input autoFocus maxLength={6} autoComplete="off" spellCheck={false} value={input}
                  onChange={e => { setInput(e.target.value.toUpperCase()); setProblem('') }} />
              </label>
              {info?.data && <p className="invite-preview"><bdi>{info.data.hostNickname}</bdi>
                {en ? ' • Host' : ' 님의 방'} · {info.data.playerCount}/{info.data.maxPlayers}</p>}
              <button className="access-option" disabled={busy || expired}>{en ? 'Join room' : '방 참가'}</button>
            </form>
          </>}
      </div>
      <div className="access-foot">
        <button disabled={busy} onClick={() => back('back')}><kbd>ESC</kbd>{en ? 'Back' : '돌아가기'}</button>
        {alert && <span role="alert">{errors[alert]?.[en ? 1 : 0] ?? (en ? 'Connection failed.' : '연결을 확인해 주세요.')}</span>}
        {roomId && problem === 'FAILED' && <button onClick={() => reconnect(n => n+1)}>{en ? 'Retry' : '재접속'}</button>}
        {roomId && <button disabled={busy} onClick={() => back('back')}>{en ? 'Leave' : '방 나가기'}</button>}
      </div>
      {roomId && user && problem !== 'ROOM_NOT_FOUND' &&
        <dialog ref={exitDialog} className="lobby-dialog lobby-exit" aria-labelledby="lobby-exit-title"
          closedby="any" onKeyDown={event => moveSelection(event,true)}>
          <h2 id="lobby-exit-title">{en ? 'Leave this room?' : '정말 나가시겠습니까?'}</h2>
          <div>
            <button onClick={() => exitDialog.current?.close()}>{en ? 'No' : '아니오'}</button>
            <button disabled={busy} onClick={leave}>{en ? 'Yes' : '예'}</button>
          </div>
        </dialog>}
    </section>
  </div>
}
