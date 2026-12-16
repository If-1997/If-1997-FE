import { api, RequestError } from '../../api/client.ts'
import { getIdentity, type Identity } from '../auth/authApi.ts'
import type { Participant } from '../game/types.ts'

export type Lobby = {
  inviteCode: string, status: 'LOBBY' | 'PLAYING' | 'FINISHED', hostSeat: number,
  participants: Participant[]
}
export type Preview = Pick<Lobby,'status'> & {hostNickname:string, playerCount:number, maxPlayers:number}

export function createRoom(mode: NonNullable<Identity['mode']>) {
  return api<{roomId: string}>('rooms', {mode})
}

export function previewRoom(code: string) {
  return api<Preview>('rooms/by-code/' + code)
}

export function getRoom(roomId: string) {
  return api<Lobby>('rooms/' + roomId)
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
