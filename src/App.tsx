import { Route, Routes } from 'react-router-dom'
import ComputerRoom from './pages/ComputerRoom'
// 대기실과 게임이 공유하는 채팅 스타일을 게임 화면의 덮어쓰기 규칙보다 먼저 불러온다.
import './features/chat/RoomChat.css'
import './features/lobby/LobbyPanel.css'
import { MultiGame } from './pages/Multiplayer'
import MainMenu from './pages/MainMenu'
import SoloEntry from './pages/SoloEntry'
import { SoloChoicePreview } from './features/game/SoloChoice'
import TitleScreen from './pages/TitleScreen'
import { FullscreenNotice } from './components/Fullscreen'
import { useFullscreenEvents } from './hooks/useFullscreen'

function App() {
  useFullscreenEvents()

  return <>
    <FullscreenNotice />
    <Routes>
      <Route element={<ComputerRoom />}>
        <Route path="/" element={<TitleScreen />} />
        <Route path="/enter" element={<MainMenu />} />
        <Route path="/join/:code" element={<MainMenu />} />
      </Route>
      {import.meta.env.DEV && <Route path="/solo/preview" element={<SoloChoicePreview />} />}
      <Route path="/multi" element={<MultiGame />} />
      <Route path="/solo" element={<SoloEntry />} />
    </Routes>
  </>
}

export default App
