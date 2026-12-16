import { useEffect, useState } from 'react'
import { normalizedName, validName, accountErrors } from './memberApi'
import { api, RequestError } from './market/soloApi'
import { useMenuSettings } from './menuSettings'

type Props = {
  value: string
  current?: string
  busy: boolean
  onChange: (value: string) => void
  onTaken: (taken: boolean) => void
}

// 조회 결과는 안내용이다. 동시 가입·변경 충돌은 저장 시 서버가 최종 판정한다.
export default function NicknameField({value, current, busy, onChange, onTaken}: Props) {
  const en = useMenuSettings(s => s.english)
  const [composing, setComposing] = useState(false)
  const [check, setCheck] = useState<{name: string, status: string}>()
  const name = normalizedName(value)
  const same = current !== undefined && normalizedName(current).toLowerCase() === name.toLowerCase()
  const lookup = !composing && !same && validName(name)
  useEffect(() => {
    if (!lookup) return
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const {available} = await api<{available:boolean}>('auth/nickname?' + new URLSearchParams({nickname:name}))
        if (active) {
          onTaken(!available)
          setCheck({name, status:available ? 'OK' : 'NICKNAME_TAKEN'})
        }
      } catch (error) {
        if (active) setCheck({name, status:error instanceof RequestError ? error.message : 'FAILED'})
      }
    }, 500)
    return () => { active = false; window.clearTimeout(timer) }
  }, [lookup, name, onTaken, value])

  const status = lookup && check?.name === name ? check.status : ''
  const message = status === 'OK' ? (en ? 'Available' : '사용 가능')
    : status ? accountErrors[status]?.[en ? 1 : 0] ?? (en ? 'Check unavailable' : '조회할 수 없어요.')
    : lookup ? (en ? 'Checking…' : '확인 중…') : (en ? '2–12 characters' : '2~12자')
  return <label className="nickname-field">
    {current === undefined ? (en ? 'Nickname' : '닉네임') : (en ? 'New nickname' : '새 닉네임')}
    <small role="status" data-check={status}>{message}</small>
    <input autoFocus readOnly={busy} autoComplete="off" spellCheck={false} name="nickname"
      aria-label={current === undefined ? (en ? 'Nickname' : '닉네임') : (en ? 'New nickname' : '새 닉네임')}
      onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}
      value={value} onChange={event => { setCheck(undefined); onTaken(false); onChange(event.target.value) }} />
  </label>
}
