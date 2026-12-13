import { Route, Routes } from 'react-router-dom'
import TitleScreen from './pages/TitleScreen'

function App() {
  return (
    <Routes>
      <Route path="/" element={<TitleScreen />} />
      <Route path="/enter" element={<main />} />
    </Routes>
  )
}

export default App
