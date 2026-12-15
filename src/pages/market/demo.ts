import type { Identity } from './soloApi'

export const demo = import.meta.env.DEV && import.meta.env.MODE === 'market-preview'

// 이 브라우저의 체험 기록만 모은다. 닉네임은 저장하지 않는다.
export const demoGuest: Identity = {
  type: 'GUEST', id: 'local-demo', nickname: '', roomId: null, gameId: null, mode: null,
}
