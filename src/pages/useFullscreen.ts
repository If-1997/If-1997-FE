import { useEffect, useEffectEvent } from 'react'
import { create } from 'zustand'

const mac = /^Mac/i.test(navigator.platform)
export const fullscreenShortcut = mac
  ? { keys: 'Meta+Enter', label: 'Command + Return' }
  : { keys: 'Alt+Enter', label: 'Alt + Enter' }
type KeyboardLock = { lock(keys: string[]): Promise<void>, unlock(): void }

// 브라우저가 직접 전체 화면을 종료할 수 있으므로 실제 상태만 공유한다.
export const useFullscreen = create(() => ({
  active: Boolean(document.fullscreenElement),
  failed: false,
}))

export async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    useFullscreen.setState({ failed: true })
  }
}

export function useFullscreenEvents() {
  useEffect(() => {
    const { keyboard } = navigator as Navigator & { keyboard?: KeyboardLock }
    function sync() {
      const active = document.fullscreenElement === document.documentElement
      useFullscreen.setState({ active, failed: false })
      if (!active) keyboard?.unlock?.()
      else void keyboard?.lock?.(['Escape']).catch(() => {
        // 키보드 잠금이 거절되면 브라우저 기본 Esc 동작을 유지한다.
      })
    }

    function shortcut(event: KeyboardEvent) {
      if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 ||
          event.ctrlKey || event.shiftKey) return
      const matches = mac ? event.metaKey && !event.altKey : event.altKey && !event.metaKey
      if (!matches) return
      // 타이틀 시작, 닉네임 입력, 주문 제출보다 먼저 단축키를 소비한다.
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) void toggleFullscreen()
    }

    if (document.fullscreenElement) sync()
    window.addEventListener('keydown', shortcut, true)
    document.addEventListener('fullscreenchange', sync)
    return () => {
      window.removeEventListener('keydown', shortcut, true)
      document.removeEventListener('fullscreenchange', sync)
      if (document.fullscreenElement) keyboard?.unlock?.()
    }
  }, [])
}

// 일반 창에서는 기존처럼 keydown에서 처리한다. 전체 화면에서는 키를 놓을 때까지
// 뒤로 가기를 보류해 긴 입력이 대화상자를 닫거나 게임을 나가지 않게 한다.
export function useEscape(onBack?: () => void, enabled = true) {
  const back = useEffectEvent(() => onBack?.())
  useEffect(() => {
    if (!enabled) return
    let timer: number | undefined
    function clear() {
      window.clearTimeout(timer)
      timer = undefined
    }
    function down(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
          event.altKey || event.ctrlKey || event.metaKey) return
      if (event.repeat) {
        event.preventDefault()
        return
      }
      if (!document.fullscreenElement) {
        if (document.querySelector('dialog[open]')) return
        event.preventDefault()
        back()
        return
      }
      event.preventDefault()
      timer = window.setTimeout(() => {
        clear()
        if (document.fullscreenElement) void toggleFullscreen()
      }, 900)
    }
    function up(event: KeyboardEvent) {
      if (event.key !== 'Escape' || timer === undefined) return
      clear()
      const dialog = document.querySelector<HTMLDialogElement>('dialog[open]')
      if (dialog) dialog.requestClose()
      else back()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    document.addEventListener('fullscreenchange', clear)
    return () => {
      clear()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
      document.removeEventListener('fullscreenchange', clear)
    }
  }, [enabled])
}
