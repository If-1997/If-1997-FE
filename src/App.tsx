import { useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import ComputerRoom from './pages/ComputerRoom'
import MainMenu from './pages/MainMenu'
import SoloEntry from './pages/SoloEntry'
import { SoloChoicePreview } from './pages/SoloChoice'
import TitleScreen from './pages/TitleScreen'
import { FullscreenNotice } from './pages/Fullscreen'
import { useFullscreenEvents } from './pages/useFullscreen'

function App() {
  const [lastNickname, setLastNickname] = useState('')

  useFullscreenEvents()

  return <>
    <FullscreenNotice />
    <Routes>
      <Route element={<ComputerRoom />}>
        <Route path="/" element={<TitleScreen />} />
        <Route path="/enter" element={<MainMenu initialName={lastNickname} onSolo={setLastNickname} />} />
      </Route>
      {import.meta.env.DEV && <Route path="/solo/preview" element={<SoloChoicePreview />} />}
      <Route path="/solo" element={<SoloEntry nickname={lastNickname} onIdentify={setLastNickname} />} />
    </Routes>
  </>
}

export default App
