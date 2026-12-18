import type { KeyboardEvent } from 'react'
import { fullscreenShortcut, toggleFullscreen, useFullscreen } from '../../hooks/useFullscreen'
import { useMenuSettings } from '../../hooks/useMenuSettings'
import { useMarketText } from '../../hooks/useMarketText'
import MenuHeader from '../../components/MenuHeader'
import './SettingsPanel.css'

type Props = {
  onBack: () => void
  onExit?: () => void
  exitNotice?: string
  sound: (confirm?: boolean) => void
}

function SettingsPanel({ onBack, onExit, exitNotice, sound }: Props) {
  const settings = useMenuSettings()
  const { english } = settings
  const t = useMarketText()
  const fullscreen = useFullscreen(state => state.active)

  function handleKey(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const { key } = event
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault()
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(.menu-music), input'))
      const index = controls.indexOf(event.target as HTMLElement)
      const step = key === 'ArrowDown' ? 1 : -1
      controls[(index + step + controls.length) % controls.length].focus()
      sound()
    }
    if ((key === 'ArrowLeft' || key === 'ArrowRight') && event.target instanceof HTMLButtonElement) {
      if (event.target.classList.contains('settings__row') && !event.repeat) event.target.click()
    }
  }

  function slider(field: 'scale' | 'music' | 'effects', label: string) {
    const value = settings[field]
    const min = field === 'scale' ? 70 : 0
    return (
      <label className="settings__row">
        {label}
        <input
          type="range"
          min={min}
          max={100}
          step={5}
          value={value}
          aria-label={label}
          aria-valuetext={value + '%'}
          style={{ backgroundSize: ((value - min) / (100 - min)) * 100 + '% 100%' }}
          onChange={event => {
            useMenuSettings.setState({ [field]: event.target.valueAsNumber })
            if (field === 'effects') sound()
          }}
        />
        <b>{value}%</b>
      </label>
    )
  }

  return (
    <div className="title-screen__display">
      <section className="main-menu settings" aria-labelledby="menu-heading" onKeyDown={handleKey}>
        <MenuHeader>{english ? 'SETTINGS' : '환경 설정'}</MenuHeader>
        <div className="settings__list">
          <button type="button" autoFocus className="settings__row" aria-keyshortcuts={fullscreenShortcut.keys}
            title={fullscreenShortcut.label}
            onClick={() => { sound(); void toggleFullscreen() }}>
            {english ? 'Display' : '화면 모드'}
            <b>{english ? (fullscreen ? 'Fullscreen' : 'Windowed') : (fullscreen ? '전체 화면' : '창 모드')}</b>
          </button>
          {slider('scale', english ? 'Screen size' : '화면 크기')}
          <button
            type="button"
            className="settings__row"
            onClick={() => {
              useMenuSettings.setState({ english: !english })
              sound()
            }}
          >
            {english ? 'Language' : '언어'}
            <b>{english ? 'English' : '한국어'}</b>
          </button>
          {slider('music', english ? 'Music' : '음악 음량')}
          {slider('effects', english ? 'Effects' : '효과음 음량')}
        </div>
        <div className="settings__footer">
          <button type="button" onClick={onBack}>
            <kbd>ESC</kbd>{onExit ? t('계속하기') : english ? 'Back' : '돌아가기'}
          </button>
          <span role="status">
            {english ? '↑ ↓ Select   ← → Adjust' : '↑ ↓ 선택   ← → 조절'}
          </span>
          {onExit && <button type="button" onClick={onExit}>{t('나가기')}</button>}
          {exitNotice && <span className="settings__notice">{exitNotice}</span>}
        </div>
      </section>
    </div>
  )
}

export default SettingsPanel
