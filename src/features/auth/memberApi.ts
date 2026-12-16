import { api, RequestError } from '../../api/client.ts'
import { getIdentity } from './authApi.ts'

export const providers = ['GOOGLE', 'NAVER'] as const
export type Provider = typeof providers[number]
export type Account = {
  nickname: string
  nicknameChangeAllowedAt: string | null
  providers: Provider[]
}
export type PendingChange = {
  operation: 'LINK' | 'UNLINK' | 'MERGE'
  provider: Provider
  sourceNickname: string | null
  confirmation: string
}

// BE의 String.strip()과 같이 줄바꿈 없는 공백은 보존한다.
function isWhitespace(char: string) {
  const code = char.charCodeAt(0)
  return (code >= 9 && code <= 13) || (code >= 28 && code <= 31) ||
    (/\p{Z}/u.test(char) && ![0xa0, 0x2007, 0x202f].includes(code))
}

export function normalizedName(input: string) {
  let start = 0
  let end = input.length
  while (start < end && isWhitespace(input[start])) start++
  while (end > start && isWhitespace(input[end - 1])) end--
  return input.slice(start, end).normalize('NFC')
}

export function validName(name: string) {
  const length = Array.from(name).length
  return length >= 2 && length <= 12 && !/\p{Cc}/u.test(name)
}

export async function currentMember(id?: string) {
  const identity = await getIdentity()
  if (identity.type !== 'USER') throw new RequestError('LOGIN_REQUIRED')
  if (id && identity.id !== id) throw new RequestError('IDENTITY_CHANGED')
  return identity
}

export async function loadAccount(id?: string) {
  const identity = await currentMember(id)
  const account = await api<Account>('me/account')
  if (!account.providers?.length || !account.providers.every(p => providers.includes(p))) {
    throw new RequestError('ACCOUNT_CONFLICT')
  }
  return { identity, account }
}

export async function pendingChange() {
  const change = await api<PendingChange>('auth/account/pending')
  if (!providers.includes(change.provider) || !['LINK','UNLINK','MERGE'].includes(change.operation) ||
      !change.confirmation || (change.operation === 'MERGE' && !change.sourceNickname)) {
    throw new RequestError('ACCOUNT_VERIFICATION_FAILED')
  }
  return change
}

// 공급자 식별자와 확인값은 URL이나 저장소에 복사하지 않는다.
export async function startVerification(target: Provider, unlink: boolean) {
  const action = unlink ? 'unlink' : 'link'
  const {authorizationUrl} = await api<{authorizationUrl: string}>('auth/' + target.toLowerCase() + '/' + action, {})
  const url = new URL(authorizationUrl)
  // target은 연결·해제할 수단이다. 남길 수단을 먼저 인증하므로 구글이 대상이면 네이버로 시작한다.
  const expectedProofUrl = target === 'GOOGLE'
    ? 'https://nid.naver.com/oauth2.0/authorize'
    : 'https://accounts.google.com/o/oauth2/v2/auth'
  if (url.origin + url.pathname !== expectedProofUrl || url.username || url.password) {
    throw new RequestError('ACCOUNT_VERIFICATION_FAILED')
  }
  return url.href
}

export function confirmChange({operation, confirmation}: PendingChange) {
  return api<Account>('auth/account/confirm', {operation, confirmation})
}

export function renameMember(nickname: string) {
  return api<Account>('me/nickname', {nickname}, 'PATCH')
}

export const accountErrors: Record<string, [string, string]> = {
  NICKNAME_TAKEN: ['이미 사용 중인 닉네임이에요.', 'Nickname taken.'],
  NICKNAME_RATE_LIMITED: ['잠시 후 다시 조회해 주세요.', 'Too many checks. Try later.'],
  NICKNAME_COOLDOWN: ['아직 변경할 수 없어요.', 'Nickname change on cooldown.'],
  ACCOUNT_IN_ROOM: ['참여 중인 방에서 나온 뒤 시도해 주세요.', 'Leave the room first.'],
  ACCOUNT_RESULT_PENDING: ['기록 저장 중이에요. 잠시 후 다시 눌러 주세요.', 'Saving results. Retry shortly.'],
  ACCOUNT_OVERLAP: ['같은 판에 참가한 계정은 통합할 수 없어요.', 'Both accounts played in the same game.'],
  ACCOUNT_CONFLICT: ['계정 정보가 바뀌었어요. 다시 확인해 주세요.', 'Account changed. Reload your account.'],
  ACCOUNT_VERIFICATION_FAILED: ['두 계정을 다시 인증해 주세요.', 'Verify both accounts again.'],
  LAST_PROVIDER: ['로그인 수단을 하나 이상 남겨 주세요.', 'Keep at least one sign-in method.'],
  LOGIN_REQUIRED: ['회원 로그인이 필요해요.', 'Sign in as a member.'],
  UNAUTHENTICATED: ['인증이 만료됐어요. 다시 로그인해 주세요.', 'Session expired. Sign in again.'],
  IDENTITY_CHANGED: ['로그인 계정이 바뀌었어요.', 'Signed-in account changed.'],
  LOGIN_CANCELLED: ['인증을 취소했어요.', 'Verification cancelled.'],
  INVALID_STATE: ['인증이 만료됐어요. 다시 시도해 주세요.', 'Verification expired. Try again.'],
  INVALID_REQUEST: ['입력 내용을 확인해 주세요.', 'Check your input.'],
  SOCIAL_LOGIN_UNAVAILABLE: ['로그인 서비스에 연결할 수 없어요.', 'Sign-in service unavailable.'],
  LOGIN_RATE_LIMITED: ['잠시 후 다시 시도해 주세요.', 'Please try again later.'],
  LOGIN_CAPACITY: ['접속자가 많아요. 잠시 후 시도해 주세요.', 'Service busy. Try again later.'],
}
