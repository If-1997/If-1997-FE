import { Route, Routes } from 'react-router-dom'
import ComputerRoom from './pages/ComputerRoom'
import { MultiGame } from './pages/Multiplayer'
import MainMenu from './pages/MainMenu'
import SoloEntry from './pages/SoloEntry'
import { SoloChoicePreview } from './pages/SoloChoice'
import TitleScreen from './pages/TitleScreen'
import { FullscreenNotice } from './pages/Fullscreen'
import { useFullscreenEvents } from './pages/useFullscreen'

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
