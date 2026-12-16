import { api, RequestError } from '../../api/client.ts'

export type Identity = {
  type: 'GUEST' | 'USER'
  id: string
  nickname: string
  roomId: string | null
  gameId: string | null
  mode: 'SINGLE' | 'MULTI' | null
}

export function getIdentity() {
  return api<Identity>('me')
}

export function loginGuest(nickname: string) {
  return api<Identity>('auth/guest', { nickname })
}

export function logoutUser() {
  return api<void>('auth/logout', {})
}

export function checkNickname(nickname: string) {
  return api<{available: boolean}>('auth/nickname?' + new URLSearchParams({nickname}))
}

type LoginProvider = 'google' | 'naver'

export function loginUrl(provider: LoginProvider, remember: boolean, returnTo: string) {
  const params = new URLSearchParams({remember: String(remember), returnTo})
  return '/api/auth/' + provider + '/login?' + params
}

export function signupUrl(provider: LoginProvider) {
  return '/api/auth/' + provider + '/signup'
}

// 기존 쿠키가 있으면 /auth/guest는 입력한 이름을 무시한다.
// 방을 떠난 손님이 새 판을 시작할 때만 새 손님으로 전환한다.
export async function guestForNewGame(user: Identity, nickname: string) {
  if (!nickname || user.nickname.normalize('NFC') === nickname || user.type !== 'GUEST' ||
      user.roomId || user.gameId || user.mode) return user
  await logoutUser()
  const guest = await loginGuest(nickname)
  if (guest.nickname !== nickname || guest.roomId || guest.gameId || guest.type !== 'GUEST') {
    throw new RequestError('IDENTITY_CHANGED')
  }
  return guest
}
