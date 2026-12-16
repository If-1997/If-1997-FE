import { useEffect, useRef } from 'react'
import { useFullscreen } from '../hooks/useFullscreen'
import { useMenuSettings } from '../hooks/useMenuSettings'
import './Fullscreen.css'

export function FullscreenNotice() {
  const failed = useFullscreen(state => state.failed)
  const english = useMenuSettings(state => state.english)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!failed) return
    // 설정 대화상자 위에도 표시하되 포커스와 Esc는 가져오지 않는다.
    const box = ref.current!
    box.showPopover?.()
    const timer = window.setTimeout(() => useFullscreen.setState({ failed: false }), 3000)
    return () => {
      window.clearTimeout(timer)
      box.hidePopover?.()
    }
  }, [failed])

  return failed && <div ref={ref} className="fullscreen-notice" role="status" popover="manual">
    {english ? 'Fullscreen unavailable.' : '전체 화면을 전환할 수 없어요.'}
  </div>
}
