import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react'
import openingBell from '../assets/audio/opening-bell.m4a?url'
import { useMenuSettings } from './useMenuSettings'

export const MusicContext = createContext<ReturnType<typeof useMenuMusic>['controls'] | null>(null)

export function useMusicControls() {
  const controls = useContext(MusicContext)
  if (!controls) throw new Error('MusicContext is missing')
  return controls
}

function useMenuMusic(src = openingBell, paused = false) {
  const player = useRef<HTMLAudioElement>(null)
  const previousVolume = useRef(35)
  const [playing, setPlaying] = useState(false)
  const volume = useMenuSettings(state => state.music)
  const english = useMenuSettings(state => state.english)
  const enabled = volume > 0 && !paused

  const start = useCallback(() => {
    const audio = player.current
    if (!audio?.paused || !audio.volume) return
    void audio.play().catch(error => {
      if (audio !== player.current || !audio.paused || !audio.volume) return
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
        console.warn('배경 음악 재생 실패', error.name)
      }
    })
  }, [])

  // 첫 화면을 그리기 전에 저장된 음량을 적용한 뒤 재생한다.
  useLayoutEffect(() => {
    player.current!.volume = volume / 100
    if (volume > 0) previousVolume.current = volume
  }, [volume])

  useLayoutEffect(() => {
    if (!enabled) return
    const audio = player.current!

    // 자동 재생이 차단되면 첫 입력에서 재시도한다. 화면 이동이나 음량 조절로 곡을 재시작하지 않는다.
    const inputs = new AbortController()
    const options = { signal: inputs.signal }
    audio.addEventListener('playing', () => inputs.abort(), options)
    window.addEventListener('click', start, options)
    window.addEventListener('keydown', start, options)
    start()

    return () => {
      inputs.abort()
      audio.pause()
    }
  }, [enabled, start])

  const audible = enabled && playing
  return {
    audio: (
      <audio
        ref={player}
        src={src}
        autoPlay={enabled}
        preload={enabled ? 'auto' : 'none'}
        loop
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
    ),
    controls: {
      start,
      button: (
        <button
          type="button"
          className="menu-music"
          aria-label={english ? 'Music' : '배경 음악'}
          aria-pressed={audible}
          title={english ? (audible ? 'Mute music' : 'Play music') : (audible ? '배경 음악 끄기' : '배경 음악 켜기')}
          onMouseDown={event => event.preventDefault()}
          onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
          }}
          onClick={event => {
            event.stopPropagation()
            if (!enabled) useMenuSettings.setState({ music: previousVolume.current })
            else if (audible) useMenuSettings.setState({ music: 0 })
            else start()
          }}
        >
          <i /><i /><i /><i /><i />
        </button>
      ),
    },
  }
}

export default useMenuMusic
