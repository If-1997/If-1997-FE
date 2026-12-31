import type { Identity } from '../auth/authApi.ts'
import { mySeat, type Lobby } from './roomApi.ts'

// 사용자별로 마운트되는 대기실 안에서만 좌석과 게임 전환 상태를 공유한다.
export function lobbyEntry() {
  let pending: {roomId: string, seat?: number, result: Promise<number>} | undefined
  let started: string | undefined

  function joined(roomId: string, seat: number) {
    pending = {roomId, seat, result: Promise.resolve(seat)}
  }

  async function seatFor(roomId: string, room: Lobby) {
    if (pending?.roomId !== roomId) pending = {roomId, result: mySeat(room)}
    const request = pending
    try {
      request.seat = await request.result
      return request.seat
    } catch (error) {
      if (pending === request) pending = undefined
      throw error
    }
  }

  function startOnce(roomId: string, navigate: () => void) {
    if (started === roomId) return
    started = roomId
    navigate()
  }

  function transfer(roomId: string, user?: Pick<Identity, 'type' | 'id'> | null) {
    if (!user || pending?.roomId !== roomId || pending.seat === undefined) return
    return {roomId, id:user.id, type:user.type, seat:pending.seat}
  }

  return {joined, seatFor, startOnce, transfer, waitForSeat: () => pending?.result.catch(() => {})}
}

type SeatTransfer = Pick<Identity, 'id' | 'type'> & { roomId: string, seat: number }

export function transferredSeat(user: Identity, transfer?: SeatTransfer) {
  if (!transfer || transfer.roomId !== user.roomId || transfer.type !== user.type || transfer.id !== user.id) return
  const {seat} = transfer
  if (Number.isInteger(seat) && seat >= 0 && seat < 10) return seat
}
