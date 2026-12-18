import type { KeyboardEvent } from 'react'

export function moveSelection(event: KeyboardEvent<HTMLElement>, horizontal = false) {
  if (event.nativeEvent.isComposing || event.metaKey || event.altKey || event.ctrlKey) return
  if (event.key === 'Enter' && event.repeat) event.preventDefault()
  const next = event.key === 'ArrowDown' || (horizontal && event.key === 'ArrowRight')
  const previous = event.key === 'ArrowUp' || (horizontal && event.key === 'ArrowLeft')
  if (!next && !previous) return
  event.preventDefault()
  const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button:enabled,input:enabled,select:enabled')]
    .filter(control => !control.closest('dialog:not([open])'))
  const current = controls.indexOf(document.activeElement as HTMLElement)
  controls[(current + (next ? 1 : -1) + controls.length) % controls.length]?.focus()
}
