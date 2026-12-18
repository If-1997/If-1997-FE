import { api, RequestError } from '../../api/client.ts'
import { getIdentity, type Identity } from '../auth/authApi.ts'
import type { Participant } from '../game/types.ts'

export type Lobby = {
  inviteCode: string, status: 'LOBBY' | 'PLAYING' | 'FINISHED', hostSeat: number,
  maxPlayers: number, participants: (Participant & {ready:boolean, readyRequestId:string|null})[]
}
export type Preview = Pick<Lobby,'status'> & {hostNickname:string, playerCount:number, maxPlayers:number}

export const capacities = [2,3,4,5,6,7,8,9,10]

export function createRoom(...args: ['SINGLE'] | ['MULTI', number]) {
  const [mode,maxPlayers] = args
  if (mode === 'MULTI' && !capacities.includes(maxPlayers)) throw new RequestError('INVALID_CAPACITY')
  return api<{roomId: string}>('rooms', {mode, maxPlayers})
}

export function setCapacity(roomId:string, maxPlayers:number) {
  return api<void>('rooms/' + roomId + '/capacity', {maxPlayers})
}

export function setLobbyReady(roomId:string, requestId:string, ready:boolean) {
  return api<void>('rooms/' + roomId + '/ready', {requestId, ready})
}

export function canStart(room:Lobby, seat:number) {
  return room.status === 'LOBBY' && room.hostSeat === seat && room.participants.length >= 2 &&
    room.participants.every(player => player.connected && player.ready)
}

// 정원 축소 시 기존 좌석 번호를 유지하고, 남은 자리만 낮은 번호부터 채운다.
export function lobbySeats({participants,maxPlayers}:Lobby) {
  const seats = participants.map(p => p.seat)
  for (let n = 0; seats.length < maxPlayers; n++) {
    if (!seats.includes(n)) seats.push(n)
  }
  return seats.sort((a,b) => a-b)
}

// 종료된 방은 결과 조회용으로만 남아 있다. 과거 서버가 좌석을 반환해도 대기실로 복구하지 않는다.
function activeRoom<T extends Pick<Lobby,'status'>>(room:T) {
  if (room.status === 'FINISHED') throw new RequestError('ROOM_NOT_FOUND')
  return room
}

export function previewRoom(code: string) {
  return api<Preview>('rooms/by-code/' + code).then(activeRoom)
}

export function getRoom(roomId: string) {
  return api<Lobby>('rooms/' + roomId).then(activeRoom)
}

export function joinRoom(code: string) {
  return api<{roomId: string, seat: number}>('rooms/by-code/' + code + '/join', {})
}

export async function mySeat(room: Lobby) {
  // 재입장 요청은 기존 좌석 번호를 반환한다.
  return (await joinRoom(room.inviteCode)).seat
}

export function startGame(roomId: string) {
  return api<{gameId: string}>('rooms/' + roomId + '/start', {})
}

export function abandonRoom(roomId: string) {
  return api<void>('rooms/' + roomId + '/abandon', {})
}

export function leaveRoom(roomId: string) {
  return api<void>('rooms/' + roomId + '/leave', {})
}

export async function leaveLobby(player: Identity, roomId: string) {
  async function membership() {
    const current = await getIdentity('MULTI')
    if (current.id !== player.id || current.type !== player.type) throw new RequestError('IDENTITY_CHANGED')
    return current
  }
  const before = await membership()
  if (before.mode !== 'MULTI' || before.roomId !== roomId || before.gameId) return before

  // 게임이 시작되면 /leave가 204여도 자리가 유지된다. 응답 유실 때도 배정 상태로 판단한다.
  try {
    await leaveRoom(roomId)
  } catch (error) {
    if (error instanceof RequestError && error.message === 'UNAUTHENTICATED') throw error
  }
  const after = await membership()
  if (after.mode === 'MULTI' && after.roomId === roomId && !after.gameId) throw new RequestError('LEAVE_FAILED')
  return after
}
