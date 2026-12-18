import { useRef, type KeyboardEvent } from 'react'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { capacities } from './roomApi'

type Props = {
  value?: number
  players?: number
  disabled: boolean
  onChange: (value:number) => void
}

export default function CapacityPicker({ value, players, disabled, onChange }:Props) {
  const en = useMenuSettings(s => s.english)
  const min = Math.max(capacities[0], players ?? 0)
  const picker = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const label = en ? 'Room capacity' : '방 정원'
  const format = (n:number) => en ? String(n) : n + '명'
  const previous = value === undefined ? undefined : value - 1
  const next = value === undefined ? min : value + 1

  function openPicker() {
    const dialog = picker.current
    if (disabled || !dialog) return
    dialog.showModal()
    dialog.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus()
  }

  function select(n:number) {
    if (disabled || n < min || !capacities.includes(n)) return
    picker.current?.close()
    trigger.current?.focus()
    if (value !== n) onChange(n)
  }

  function gridKeys(event:KeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'Enter' && event.repeat) event.preventDefault()
    if (event.altKey || event.ctrlKey || event.metaKey || !(event.target instanceof HTMLButtonElement)) return
    const offsets:Record<string,number> = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-3, ArrowDown:3}
    const step = offsets[event.key]
    if (!step || !event.target.value) return
    event.preventDefault()
    const target = Number(event.target.value) + step
    event.currentTarget.querySelector<HTMLButtonElement>(`button[value="${target}"]`)?.focus()
  }

  return <div className="capacity-picker" role="group" aria-label={label}
    onKeyDown={event => {
      if (picker.current?.open || disabled || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'ArrowLeft' && previous !== undefined) select(previous)
      if (event.key === 'ArrowRight') select(next)
    }}>
    <button className="capacity-less" aria-label={en ? 'Decrease capacity' : '정원 줄이기'}
      disabled={disabled || previous === undefined || previous < min}
      onClick={() => previous !== undefined && select(previous)} />
    <button ref={trigger} className="capacity-value" aria-disabled={disabled} aria-haspopup="dialog"
      aria-label={label + ' ' + (value ?? (en ? 'Select' : '선택'))} onClick={openPicker}>
      {value === undefined ? en ? 'Select' : '선택' : players ? value : format(value)}
    </button>
    <button className="capacity-more" aria-label={en ? 'Increase capacity' : '정원 늘리기'}
      disabled={disabled || !capacities.includes(next)} onClick={() => select(next)} />
    <dialog className="lobby-dialog" aria-labelledby="capacity-title" closedby="any"
      ref={picker} onKeyDown={gridKeys}>
      <header><h2 id="capacity-title">{label}</h2>
        <small>{players ? en ? players + ' in room' : '현재 ' + format(players) : '2~10' + (en ? '' : '명')}</small>
      </header>
      <div className="capacity-grid">
        {capacities.map(n => <button key={n} value={n} disabled={disabled || n < min}
          aria-pressed={value === n} onClick={() => select(n)}>{format(n)}</button>)}
      </div>
      <footer><button onClick={() => picker.current?.close()}><kbd>ESC</kbd> {en ? 'Cancel' : '취소'}</button>
        <span>Enter {en ? 'Select' : '선택'}</span></footer>
    </dialog>
  </div>
}
