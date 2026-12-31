import { api, RequestError } from '../../api/client.ts'

type Activity = { roomId: string, gameId: string | null, mode: 'SINGLE' | 'MULTI' }

export type Identity = {
  single?: Activity | null
  multi?: Activity | null
  type: 'GUEST' | 'USER'
  id: string
  nickname: string
  roomId: string | null
  gameId: string | null
  mode: 'SINGLE' | 'MULTI' | null
}

// 모드별 방 필드보다 먼저 도입한 mode가 있는 서버부터 /state를 지원한다.
export function supportsGameState(user: Identity) {
  return 'mode' in user
}

// 구버전 서버에 모드별 필드가 없으면 기존 단일 방 진입 규칙을 유지한다.
export function forMode(user: Identity, mode: Activity['mode']): Identity {
  const activity = mode === 'SINGLE' ? user.single : user.multi
  if (activity === undefined) return user
  return { ...user, roomId: activity?.roomId ?? null, gameId: activity?.gameId ?? null, mode: activity?.mode ?? null }
}

export async function getIdentity(mode?: Activity['mode']) {
  const user = await api<Identity>('me')
  return mode ? forMode(user, mode) : user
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
