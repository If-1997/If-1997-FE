import { useEffect, useRef, useState } from 'react'
import { useEscape } from '../hooks/useFullscreen'
import { Outlet, useMatch } from 'react-router-dom'
import coffeeSteam from '../assets/images/title/coffee-steam.png'
import titleImage from '../assets/images/title/title-screen-computer.png'
import useMenuMusic, { MusicContext } from '../hooks/useMenuMusic'
import { useMenuSettings } from '../hooks/useMenuSettings'
import './TitleScreen.css'

// 창문 안의 가로 위치와 낙하 주기. 먼 눈일수록 작고 느리다.
const snowLayers = [
  { depth: 'far', seconds: 13, positions: [32, 67, 22, 86, 53, 38, 72, 9, 49, 94, 61, 28, 83, 16, 57, 42, 76, 97] },
  { depth: 'middle', seconds: 9, positions: [81, 51, 19, 94, 36, 68, 26, 45, 88, 12, 59, 73] },
  { depth: 'near', seconds: 6, positions: [46, 85, 25, 71, 54, 14, 92] },
]

// 라우트가 바뀌어도 원화와 눈, 김, 삐삐는 처음부터 다시 재생하지 않는다.
function ComputerRoom() {
  const music = useMenuMusic()
  const title = useMatch('/')
  useEscape(undefined, Boolean(title))
  const scale = useMenuSettings(state => state.scale)
  const english = useMenuSettings(state => state.english)
  const artwork = useRef<HTMLImageElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    // 첫 접속에도 배경을 그릴 수 있는 프레임부터 모니터 켜기 연출을 시작한다.
    let cancelled = false
    let frame = 0
    function showRoom() {
      if (!cancelled) frame = requestAnimationFrame(() => setReady(true))
    }
    // 이미지 로드에 실패해도 메뉴 입력까지 막히지 않게 한다.
    artwork.current!.decode().then(showRoom, showRoom)
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <main
      className="title-screen stage"
      lang={english ? 'en' : 'ko'}
      style={{ width: scale + 'vw', height: scale + 'dvh' }}
    >
      <div className="title-screen__artwork" hidden={!ready}>
        <img ref={artwork} src={titleImage} alt="" width="1774" height="887" fetchPriority="high" />
        {ready && <MusicContext value={music.controls}><Outlet /></MusicContext>}
        {music.audio}
        <div className="title-screen__display" aria-hidden="true">
          <div className="title-screen__glass" />
        </div>
        <div className="title-screen__motion" aria-hidden="true">
          <div className="title-screen__snow">
            {snowLayers.map(({ depth, seconds, positions }) => (
              <div key={depth} className={`title-screen__snow-${depth}`}>
                {positions.map((left, index) => (
                  <span
                    key={left}
                    style={{
                      left: `${left}%`,
                      animationDuration: `${seconds + (index % 4) * 0.63}s, ${4 + (left % 6) * 0.7}s`,
                      animationDelay: `-${(index + 1) * 3.71}s`,
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="title-screen__steam">
            <img src={coffeeSteam} alt="" />
          </div>
          <div className="title-screen__pager" />
        </div>
      </div>
    </main>
  )
}

export default ComputerRoom
